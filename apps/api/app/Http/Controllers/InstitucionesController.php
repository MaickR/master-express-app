<?php

namespace App\Http\Controllers;

use App\Actions\AdministrarInstitucion;
use App\Actions\DecidirSolicitudInstitucional;
use App\Http\Requests\GuardarInstitucion;
use App\Http\Requests\ReglasDeContacto;
use App\Http\Resources\InstitucionResource;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\SolicitudInstitucional;
use App\Models\VinculoInstitucional;
use App\Servicios\Nit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use InvalidArgumentException;

class InstitucionesController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store'];

    public function index(): JsonResponse
    {
        // * Comparte la concesión del ensayo de programación hasta aprobar el alcance institucional por rol.
        Gate::authorize('viewAny', Evento::class);

        return InstitucionResource::collection(Institucion::query()
            ->with(['sedes' => fn ($sedes) => $sedes->select('id', 'institucion_id', 'nombre')->orderBy('id')])
            ->orderBy('nombre')->orderBy('id')->get())
            ->response()->header('Cache-Control', 'no-store');
    }

    public function listado(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $filtros = $request->validate([
            'buscar' => ['nullable', 'string', 'max:120'],
            'vista' => ['nullable', 'in:todas,sin_cuenta,sin_nit'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $buscar = trim($filtros['buscar'] ?? '');
        $hoy = Evento::fechaOperativa();
        $proximos = fn ($eventos) => $eventos->whereNull('cancelado_en')->where('fecha', '>=', $hoy);
        $conEstado = fn (string $estado) => fn ($vinculos) => $vinculos->where('estado', $estado);
        $instituciones = Institucion::query()
            ->when($buscar !== '', fn (Builder $consulta) => $consulta->where(fn (Builder $filtro) => $filtro
                ->whereLike('nombre', $this->patron($buscar))->orWhereLike('ciudad', $this->patron($buscar))
                ->when($this->numeroDeNit($buscar), fn (Builder $nit, string $numero) => $nit->orWhereLike('nit', $numero.'%'))))
            ->when(($filtros['vista'] ?? null) === 'sin_cuenta', fn (Builder $consulta) => $consulta
                ->whereDoesntHave('vinculos', $conEstado(VinculoInstitucional::ACTIVO)))
            ->when(($filtros['vista'] ?? null) === 'sin_nit', fn (Builder $consulta) => $consulta->whereNull('nit'))
            ->withCount(['sedes', 'eventos as graduaciones_proximas' => $proximos])
            ->withExists(['vinculos as con_cuenta' => $conEstado(VinculoInstitucional::ACTIVO),
                'vinculos as invitada' => $conEstado(VinculoInstitucional::PENDIENTE)])
            ->withMin(['eventos as proxima_graduacion' => $proximos], 'fecha')
            ->orderBy('nombre')->orderBy('id')->paginate(15)->appends($filtros)
            ->through(fn (Institucion $fila): array => $fila->ficha() + [
                'total_sedes' => $fila->sedes_count,
                'cuenta' => $fila->con_cuenta ? 'con_cuenta' : ($fila->invitada ? 'invitada' : 'sin_cuenta'),
                'graduaciones_proximas' => $fila->graduaciones_proximas,
                'proxima_graduacion' => $fila->proxima_graduacion === null ? null : substr($fila->proxima_graduacion, 0, 10),
            ]);

        return response()->json($instituciones, headers: self::SIN_CACHE);
    }

    public function detalle(int $institucion): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);

        return response()->json(['data' => $this->ficha($institucion)], headers: self::SIN_CACHE);
    }

    public function store(GuardarInstitucion $request, AdministrarInstitucion $administrar): JsonResponse
    {
        $fila = $administrar->crear($request->user(), $request->datos());

        return response()->json(['data' => $this->ficha($fila->id)], 201, self::SIN_CACHE);
    }

    public function update(GuardarInstitucion $request, int $institucion, AdministrarInstitucion $administrar): JsonResponse
    {
        $administrar->editar($request->user(), $institucion, $request->datos());

        return response()->json(['data' => $this->ficha($institucion)], headers: self::SIN_CACHE);
    }

    public function agregarSede(Request $request, int $institucion, AdministrarInstitucion $administrar): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $datos = $request->validate(['nombre' => ReglasDeContacto::textoInstitucional(150)], ['nombre.*' => 'Escribe el nombre de la sede (hasta 150 caracteres).']);
        $administrar->agregarSede($request->user(), $institucion, $datos['nombre']);

        return response()->json(['data' => $this->ficha($institucion)], 201, self::SIN_CACHE);
    }

    public function renombrarSede(Request $request, int $institucion, int $sede, AdministrarInstitucion $administrar): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $datos = $request->validate(['nombre' => ReglasDeContacto::textoInstitucional(150)], ['nombre.*' => 'Escribe el nombre de la sede (hasta 150 caracteres).']);
        $administrar->renombrarSede($request->user(), $institucion, $sede, $datos['nombre']);

        return response()->json(['data' => $this->ficha($institucion)], headers: self::SIN_CACHE);
    }

    public function invitar(Request $request, int $institucion, DecidirSolicitudInstitucional $decision): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        if (is_string($request->input('email'))) {
            $request->merge(['email' => mb_strtolower(trim($request->input('email')))]);
        }
        $datos = $request->validate([
            'representante' => ReglasDeContacto::nombre(),
            'cargo' => ReglasDeContacto::textoInstitucional(100, obligatorio: false),
            'email' => ReglasDeContacto::correo(),
            'nivel' => ['nullable', 'in:principal,apoyo'],
            'sedes' => ['nullable', 'array', 'list', 'max:50'],
            'sedes.*' => ['integer', 'min:1', 'distinct'],
        ], [
            'representante.*' => 'Escribe el nombre completo de la persona.',
            'cargo.*' => 'Escribe el cargo (hasta 100 caracteres).',
            'email.*' => 'Escribe un correo válido.',
        ]);
        $decision->invitar($request->user(), $institucion, array_filter($datos, fn ($valor) => $valor !== null));

        return response()->json(['data' => $this->ficha($institucion)], 201, self::SIN_CACHE);
    }

    public function suspender(Request $request, int $vinculo, AdministrarInstitucion $administrar): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $datos = $request->validate(['motivo' => ['required', 'string', 'min:5', 'max:500']], ['motivo.*' => 'Escribe por qué suspendes el acceso.']);

        return $this->representante($administrar->suspender($request->user(), $vinculo, $datos['motivo']));
    }

    public function reactivar(Request $request, int $vinculo, AdministrarInstitucion $administrar): JsonResponse
    {
        return $this->representante($administrar->reactivar($request->user(), $vinculo));
    }

    public function alcance(Request $request, int $vinculo, AdministrarInstitucion $administrar): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $datos = $request->validate([
            'nivel' => ['required', 'in:principal,apoyo'],
            'sedes' => ['present', 'array', 'list', 'max:50'],
            'sedes.*' => ['integer', 'min:1', 'distinct'],
        ]);

        return $this->representante($administrar->cambiarAlcance($request->user(), $vinculo, $datos['nivel'], $datos['sedes']));
    }

    private function representante(VinculoInstitucional $vinculo): JsonResponse
    {
        return response()->json(['data' => $this->ficha($vinculo->institucion_id)], headers: self::SIN_CACHE);
    }

    /** @return array<string, mixed> */
    private function ficha(int $id): array
    {
        $fila = Institucion::query()->with([
            'sedes', 'vinculos' => fn ($vinculos) => $vinculos->with(['usuario.roles', 'sedesAsignadas', 'solicitud'])->orderBy('id'),
        ])->withCount(['eventos as eventos_activos' => fn ($eventos) => $eventos
            ->whereNull('cancelado_en')->where('fecha', '>=', Evento::fechaOperativa())])->find($id);
        abort_unless($fila, 404, 'La institución no existe.');

        return $fila->ficha() + [
            'nit_numero' => $fila->nit,
            'contacto_nombre' => $fila->contacto_nombre,
            'contacto_dato' => $fila->contacto_dato,
            'revision' => $fila->revision,
            'sedes' => $fila->sedes->map->only(['id', 'nombre'])->values(),
            'eventos_activos' => $fila->eventos_activos,
            'graduandos_inscritos' => Registro::query()->whereHas('ceremonia.evento', fn ($eventos) => $eventos
                ->where('institucion_id', $fila->id))->distinct()->count('graduando_id'),
            'representantes' => $fila->vinculos->map(fn (VinculoInstitucional $vinculo): array => [
                'id' => $vinculo->id,
                'solicitud_id' => $vinculo->solicitud_id,
                'cuenta_id' => $vinculo->user_id,
                'nombre' => $vinculo->usuario->name,
                'correo' => $vinculo->usuario->email,
                'cargo' => $vinculo->cargo,
                'nivel' => $vinculo->nivel,
                'sedes' => $vinculo->esPrincipal() ? [] : $vinculo->sedesAsignadas->map->only(['id', 'nombre'])->values(),
                'estado_acceso' => match (true) {
                    $vinculo->estado === VinculoInstitucional::SUSPENDIDO => 'suspendido',
                    $vinculo->estado === VinculoInstitucional::PENDIENTE => 'pendiente_activacion',
                    in_array('institucion', $vinculo->usuario->codigosDeSesion(), true) => 'habilitado',
                    default => 'sin_acceso',
                },
                'motivo_suspension' => $vinculo->motivo_suspension,
                'puede_renovar_activacion' => $vinculo->solicitud->puedeRenovarActivacion(),
                'aviso_reintentable' => $vinculo->solicitud->avisoReintentable(),
            ]),
        ];
    }

    private function patron(string $texto): string
    {
        return '%'.addcslashes($texto, '\\%_').'%';
    }

    private function numeroDeNit(string $texto): ?string
    {
        try {
            return Nit::normalizar($texto);
        } catch (InvalidArgumentException) {
            $numero = preg_replace('/[.\s]/', '', $texto);

            return preg_match('/\A[0-9]{3,10}\z/', $numero) === 1 ? $numero : null;
        }
    }
}
