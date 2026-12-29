<?php

namespace App\Http\Controllers;

use App\Http\Requests\GuardarPaquete;
use App\Http\Requests\ListarPaquetes;
use App\Http\Resources\PaqueteResource;
use App\Models\Paquete;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class PaquetesController extends Controller
{
    public function index(ListarPaquetes $request): JsonResponse
    {
        $filtros = $request->validated();
        $papeleraDisponible = Paquete::papeleraDisponible();
        $consulta = Paquete::query()->when($papeleraDisponible, fn ($filas) => $filas->whereNull('retirado_en'));
        if (! in_array('administrador', $request->user()->codigosDeAcceso(), true)) {
            $consulta->where('activo', true);
        }
        if (isset($filtros['estado'])) {
            $consulta->where('activo', $filtros['estado'] === 'activo');
        }
        if (isset($filtros['buscar'])) {
            $patron = '%'.strtr($filtros['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->whereRaw("(nombre LIKE ? ESCAPE '!' OR referencia LIKE ? ESCAPE '!')", [$patron, $patron]);
        }

        return PaqueteResource::collection($consulta->orderBy('id')->paginate(25)->appends($filtros))
            ->additional(['papelera_disponible' => $papeleraDisponible])
            ->response()->header('Cache-Control', 'no-store');
    }

    public function papelera(Request $request): JsonResponse
    {
        Gate::authorize('update', Paquete::class);
        abort_unless(Paquete::papeleraDisponible(), 503, 'La papelera aún no está habilitada.');
        $filtros = $request->validate([
            'buscar' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
        ]);
        $consulta = Paquete::query()->whereNotNull('retirado_en');
        if (filled($filtros['buscar'] ?? null)) {
            $patron = '%'.strtr($filtros['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->whereRaw("(nombre LIKE ? ESCAPE '!' OR referencia LIKE ? ESCAPE '!')", [$patron, $patron]);
        }

        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $operador) {
            if (isset($filtros[$campo])) {
                $fecha = Carbon::parse($filtros[$campo], 'America/Bogota')->startOfDay();
                $consulta->where('retirado_en', $operador, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }

        return PaqueteResource::collection($consulta->orderByDesc('retirado_en')->orderByDesc('id')->paginate(25)->appends($filtros))
            ->response()->header('Cache-Control', 'no-store, private');
    }

    public function restaurar(GuardarPaquete $request, string $paquete): JsonResponse
    {
        $registro = DB::transaction(function () use ($request, $paquete): Paquete {
            $actor = $this->autorizarEscritura($request->user(), 'update');
            abort_unless(Paquete::papeleraDisponible(), 503, 'La papelera aún no está habilitada.');
            $vigente = $this->buscar($paquete, bloquear: true);
            abort_if($vigente->retirado_en === null || $vigente->revision !== (int) $request->validated('revision'),
                409, 'Actualiza la papelera para revisar el estado vigente.');
            $vigente->forceFill(['retirado_en' => null, 'activo' => false, 'revision' => $vigente->revision + 1,
                'actualizado_por' => $actor->id])->saveOrFail();
            $this->auditar($vigente, $actor, 'restaurar-paquete');

            return $vigente;
        }, 3);

        return $this->detalle($registro);
    }

    public function show(string $paquete): JsonResponse
    {
        Gate::authorize('viewAny', Paquete::class);

        $registro = $this->buscar($paquete);
        abort_if($registro->retirado_en !== null, 404);
        abort_unless($registro->activo || in_array('administrador', request()->user()->codigosDeAcceso(), true), 404);

        return $this->detalle($registro);
    }

    public function store(GuardarPaquete $request): JsonResponse
    {
        try {
            $paquete = DB::transaction(function () use ($request): Paquete {
                $actor = $this->autorizarEscritura($request->user(), 'create');
                $paquete = new Paquete($request->validated());
                $paquete->forceFill(['creado_por' => $actor->id, 'actualizado_por' => $actor->id])->saveOrFail();

                return $paquete;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['referencia' => 'Ya existe un paquete con esta referencia.']);
        }

        return $this->detalle($paquete)->setStatusCode(201);
    }

    public function update(GuardarPaquete $request, string $paquete): JsonResponse
    {
        $datos = $request->validated();
        $resultado = DB::transaction(function () use ($request, $paquete, $datos): Paquete {
            $actor = $this->autorizarEscritura($request->user(), 'update');
            $vigente = $this->buscar($paquete, bloquear: true);
            abort_if($vigente->revision !== (int) $datos['revision'], 409, 'El paquete cambió. Vuelve a abrirlo para revisar la versión vigente.');

            abort_if($vigente->retirado_en !== null, 409, 'Restaura el paquete antes de modificarlo.');
            $vigente->fill(Arr::except($datos, ['revision']));
            if ($vigente->isDirty()) {
                $vigente->revision++;
                $vigente->actualizado_por = $actor->id;
                $vigente->saveOrFail();
            }

            return $vigente;
        }, 3);

        return $this->detalle($resultado);
    }

    public function retirar(GuardarPaquete $request, string $paquete): JsonResponse
    {
        $papeleraDisponible = Paquete::papeleraDisponible();
        $referenciado = DB::transaction(function () use ($request, $paquete, $papeleraDisponible): ?bool {
            $actor = $this->autorizarEscritura($request->user(), 'update');
            $vigente = $this->buscar($paquete, bloquear: true);
            abort_if($vigente->revision !== (int) $request->validated('revision'), 409, 'El paquete cambió. Revisa la versión vigente.');
            $referenciado = Schema::hasTable('ventas') ? DB::table('ventas')->where('paquete_id', $vigente->id)->exists()
                || (Schema::hasTable('lineas_venta') && DB::table('lineas_venta')->where('paquete_id', $vigente->id)->exists())
                || DB::table('pedidos')->where('paquete_id', $vigente->id)->exists() : null;
            if ($papeleraDisponible) {
                abort_if($vigente->retirado_en !== null, 409, 'El paquete ya está en la papelera.');
                $vigente->forceFill(['retirado_en' => now()]);
            }
            if ($vigente->activo || $papeleraDisponible) {
                $vigente->forceFill(['activo' => false, 'revision' => $vigente->revision + 1, 'actualizado_por' => $actor->id])->saveOrFail();
            }
            if ($papeleraDisponible) {
                $this->auditar($vigente, $actor, 'retirar-paquete');
            }

            return $referenciado;
        }, 3);

        return response()->json(['referenciado' => $referenciado, 'en_papelera' => $papeleraDisponible], headers: ['Cache-Control' => 'no-store, private']);
    }

    private function auditar(Paquete $paquete, User $actor, string $accion): void
    {
        DB::table('auditoria_paquetes')->insert(['paquete_id' => $paquete->id, 'actor_id' => $actor->id,
            'accion' => $accion, 'created_at' => now()]);
    }

    private function buscar(string $id, bool $bloquear = false): Paquete
    {
        $paquete = Paquete::query()->when($bloquear, fn ($consulta) => $consulta->lockForUpdate())->find($id);
        abort_unless($paquete, 404, 'El paquete no existe.');

        return $paquete;
    }

    private function autorizarEscritura(User $actor, string $permiso): User
    {
        $vigente = User::query()->lockForUpdate()->find($actor->id);
        abort_if(! $vigente || $vigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
        Gate::forUser($vigente)->authorize($permiso, Paquete::class);

        return $vigente;
    }

    private function detalle(Paquete $paquete): JsonResponse
    {
        return PaqueteResource::make($paquete)->response()->header('Cache-Control', 'no-store');
    }
}
