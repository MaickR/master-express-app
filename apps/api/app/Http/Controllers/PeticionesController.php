<?php

namespace App\Http\Controllers;

use App\Actions\DecidirPeticion;
use App\Http\Requests\ActualizarEvento;
use App\Http\Requests\CrearEvento;
use App\Models\Peticion;
use App\Models\SolicitudInstitucional;
use App\Servicios\PresentarPeticion;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Bandeja de Administración: lo que piden las instituciones. */
class PeticionesController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store'];

    private const array VISTAS = [
        'por_decidir' => [Peticion::EN_REVISION],
        'esperando' => [Peticion::FALTA_DATO],
        'resueltas' => Peticion::RESUELTAS,
    ];

    public function index(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $filtros = $request->validate([
            'vista' => ['nullable', 'in:por_decidir,esperando,resueltas'],
            'buscar' => ['nullable', 'string', 'max:120'],
            'institucion_id' => ['nullable', 'integer', 'min:1'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $vista = $filtros['vista'] ?? 'por_decidir';
        $buscar = trim($filtros['buscar'] ?? '');
        $base = Peticion::query()
            ->when($filtros['institucion_id'] ?? null, fn (Builder $consulta, $id) => $consulta->where('institucion_id', $id))
            ->when($buscar !== '', fn (Builder $consulta) => $consulta->where(fn (Builder $filtro) => $filtro
                ->when(ctype_digit($buscar) && strlen($buscar) < 10, fn (Builder $numero) => $numero->orWhere('id', (int) $buscar))
                ->orWhereHas('institucion', fn (Builder $fila) => $fila->whereLike('nombre', '%'.addcslashes($buscar, '\\%_').'%'))));
        $conteos = array_map(fn (array $estados): int => (clone $base)->whereIn('estado', $estados)->count(), self::VISTAS);
        $pagina = $base->with(['institucion', 'sede', 'evento'])->whereIn('estado', self::VISTAS[$vista])
            // * Por decidir va primero lo que más ha esperado.
            ->when($vista === 'por_decidir', fn (Builder $consulta) => $consulta->orderBy('enviada_en')->orderBy('id'),
                fn (Builder $consulta) => $consulta->orderByDesc('updated_at')->orderByDesc('id'))
            ->paginate(15)->appends($filtros)
            ->through(fn (Peticion $fila): array => PresentarPeticion::resumen($fila) + ['institucion' => $fila->institucion->ficha()]);

        return response()->json($pagina->toArray() + ['conteos' => $conteos], headers: self::SIN_CACHE);
    }

    public function show(int $peticion): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $fila = Peticion::query()->where('estado', '<>', Peticion::BORRADOR)->find($peticion);
        abort_unless($fila, 404, 'La solicitud no existe.');

        return $this->detalle($fila);
    }

    public function aprobar(Request $request, int $peticion, DecidirPeticion $decidir): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $fila = Peticion::query()->where('estado', '<>', Peticion::BORRADOR)->find($peticion);
        abort_unless($fila, 404, 'La solicitud no existe.');
        $evento = is_array($request->json('evento')) ? $request->json('evento') : [];
        $unir = $request->json('unir_a') !== null;
        if ($fila->tipo === 'graduacion' && ! $unir) {
            // * La institución sale de la solicitud y la operación de esta decisión: el cliente no las elige.
            $request->merge(['evento' => ['institucion_id' => $fila->institucion_id, 'operation_id' => $request->json('operation_id')] + $evento]);
        }
        $datos = $request->validate([
            'operation_id' => ['required', 'uuid'],
            'mensaje' => [$fila->tipo === 'consulta' ? 'required' : 'nullable', 'string', 'max:1000'],
            ...match ($fila->tipo) {
                'graduacion' => ['unir_a' => ['nullable', 'integer', 'min:1'], 'confirmar_repetida' => ['sometimes', 'boolean']]
                    + ($unir ? [] : CrearEvento::reglas((int) ($evento['numero_ceremonias'] ?? 0))),
                'cambio' => ActualizarEvento::reglas(),
                'cancelacion' => ['revision' => ['required', 'integer', 'min:1']],
                'representante' => ['comprobacion' => ['required', 'string', 'min:10', 'max:500']],
                default => [],
            },
        ], CrearEvento::mensajes() + [
            'mensaje.*' => 'Escribe la respuesta (hasta 1000 caracteres).',
            'comprobacion.*' => 'Escribe cómo comprobaste a la persona, en al menos 10 caracteres.',
        ]);

        return $this->detalle($decidir->aprobar($request->user(), $peticion, $datos));
    }

    public function preguntar(Request $request, int $peticion, DecidirPeticion $decidir): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $datos = $request->validate(['operation_id' => ['required', 'uuid'], 'texto' => ['required', 'string', 'min:5', 'max:1000']],
            ['texto.*' => 'Escribe qué dato falta, entre 5 y 1000 caracteres.']);

        return $this->detalle($decidir->preguntar($request->user(), $peticion, $datos['texto'], $datos['operation_id']));
    }

    public function rechazar(Request $request, int $peticion, DecidirPeticion $decidir): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $datos = $request->validate(['operation_id' => ['required', 'uuid'], 'motivo' => ['required', 'string', 'min:5', 'max:1000']],
            ['motivo.*' => 'Escribe por qué no se aprueba, entre 5 y 1000 caracteres.']);

        return $this->detalle($decidir->rechazar($request->user(), $peticion, $datos));
    }

    private function detalle(Peticion $peticion): JsonResponse
    {
        return response()->json(['data' => PresentarPeticion::paraAdministracion($peticion->refresh())], headers: self::SIN_CACHE);
    }
}
