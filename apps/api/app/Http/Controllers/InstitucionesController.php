<?php

namespace App\Http\Controllers;

use App\Http\Resources\InstitucionResource;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\SolicitudInstitucional;
use App\Models\VinculoInstitucional;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class InstitucionesController extends Controller
{
    public function index(): JsonResponse
    {
        // * Comparte la concesión del ensayo de programación hasta aprobar el alcance institucional por rol.
        Gate::authorize('viewAny', Evento::class);

        return InstitucionResource::collection(Institucion::query()
            ->with(['sedes' => fn ($sedes) => $sedes->select('id', 'institucion_id', 'nombre')->orderBy('nombre')->orderBy('id')])
            ->orderBy('nombre')->orderBy('id')->get())
            ->response()->header('Cache-Control', 'no-store');
    }

    public function aprobadas(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $filtros = $request->validate(['buscar' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $buscar = trim($filtros['buscar'] ?? '');
        $instituciones = $this->consultaDeAprobadas()
            ->when($buscar !== '', fn (Builder $consulta) => $consulta->whereLike('nombre', '%'.addcslashes($buscar, '\\%_').'%'))
            ->withCount('sedes')
            ->orderBy('nombre')->orderBy('id')->paginate(15)->appends($filtros)
            ->through(fn (Institucion $fila): array => [
                'id' => $fila->id,
                'nombre' => $fila->nombre,
                'tipo' => $fila->tipo,
                'total_sedes' => $fila->sedes_count,
            ]);

        return response()->json($instituciones)->header('Cache-Control', 'no-store');
    }

    public function detalle(int $institucion): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $fila = $this->consultaDeAprobadas()->with([
            'sedes' => fn ($sedes) => $sedes->orderBy('nombre')->orderBy('id'),
            'vinculos' => fn ($vinculos) => $vinculos->whereHas('solicitud', $this->conSolicitudAprobada())
                ->with(['usuario', 'sede:id,nombre'])->orderBy('id'),
        ])->withCount(['eventos as eventos_activos' => fn ($eventos) => $eventos
            ->whereNull('cancelado_en')->where('fecha', '>=', Evento::fechaOperativa())])->findOrFail($institucion);

        $totalGraduandos = Registro::query()->whereHas('ceremonia.evento', fn ($eventos) => $eventos
            ->where('institucion_id', $fila->id))->distinct()->count('graduando_id');

        return response()->json(['data' => [
            'nombre' => $fila->nombre,
            'sedes' => $fila->sedes->pluck('nombre')->values(),
            'eventos_activos' => $fila->eventos_activos,
            'graduandos_inscritos' => $totalGraduandos,
            'representantes' => $fila->vinculos->map(fn (VinculoInstitucional $vinculo): array => [
                'id' => $vinculo->id,
                'nombre' => $vinculo->usuario->name,
                'correo' => $vinculo->usuario->email,
                'sede' => $vinculo->sede?->nombre,
                'estado_acceso' => match (true) {
                    $vinculo->estado === VinculoInstitucional::PENDIENTE => 'pendiente_activacion',
                    $vinculo->estado === VinculoInstitucional::ACTIVO
                        && in_array('institucion', $vinculo->usuario->codigosDeSesion(), true) => 'habilitado',
                    default => 'sin_acceso',
                },
            ]),
        ]])->header('Cache-Control', 'no-store');
    }

    private function consultaDeAprobadas(): Builder
    {
        return Institucion::query()->whereHas('vinculos.solicitud', $this->conSolicitudAprobada());
    }

    private function conSolicitudAprobada(): \Closure
    {
        return fn (Builder $solicitudes) => $solicitudes->where('estado', SolicitudInstitucional::APROBADA);
    }
}
