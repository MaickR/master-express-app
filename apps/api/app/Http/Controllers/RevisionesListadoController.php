<?php

namespace App\Http\Controllers;

use App\Actions\DecidirRevisionListado;
use App\Models\RevisionListado;
use App\Models\SolicitudInstitucional;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Filas de los listados que coinciden con una ficha existente y no se pudieron agregar solas. */
class RevisionesListadoController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store'];

    public function index(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $filtros = $request->validate(['vista' => ['nullable', 'in:por_decidir,resueltas'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $pendientes = ($filtros['vista'] ?? 'por_decidir') === 'por_decidir';
        $pagina = RevisionListado::query()->with(['ceremonia.evento.institucion', 'graduando', 'autor:id,name', 'responsable:id,name'])
            ->where('estado', $pendientes ? '=' : '<>', RevisionListado::PENDIENTE)
            ->when($pendientes, fn ($filas) => $filas->orderBy('id'), fn ($filas) => $filas->orderByDesc('decidida_en')->orderByDesc('id'))
            ->paginate(15)->appends($filtros)->through($this->presentar(...));

        return response()->json($pagina->toArray() + ['conteos' => [
            'por_decidir' => RevisionListado::query()->where('estado', RevisionListado::PENDIENTE)->count(),
            'resueltas' => RevisionListado::query()->where('estado', '<>', RevisionListado::PENDIENTE)->count(),
        ]], headers: self::SIN_CACHE);
    }

    public function decidir(Request $request, int $revision, DecidirRevisionListado $decidir): JsonResponse
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);
        $datos = $request->validate([
            'decision' => ['required', 'in:misma,otra,descartar'],
            'mensaje' => ['nullable', 'required_if:decision,descartar', 'string', 'min:5', 'max:1000'],
        ], ['mensaje.*' => 'Escribe por qué no se agrega. La institución lo lee.']);

        return response()->json(['data' => $this->presentar($decidir->ejecutar($request->user(), $revision, $datos['decision'], $datos['mensaje'] ?? null)
            ->load(['ceremonia.evento.institucion', 'graduando', 'autor:id,name', 'responsable:id,name']))], headers: self::SIN_CACHE);
    }

    /** @return array<string, mixed> */
    private function presentar(RevisionListado $fila): array
    {
        return [
            'id' => $fila->id, 'motivo' => $fila->motivo, 'estado' => $fila->estado, 'enviada_en' => $fila->created_at->toISOString(), 'autor' => $fila->autor->name,
            'institucion' => $fila->ceremonia->evento->institucion->ficha(),
            'evento' => ['id' => $fila->ceremonia->evento_id, 'fecha' => $fila->ceremonia->evento->fecha->toDateString()], 'ceremonia' => $fila->ceremonia->nombre,
            'recibido' => ['nombre' => $fila->nombre, 'tipo_documento' => $fila->tipo_documento, 'numero_documento' => $fila->numero_documento, 'programa' => $fila->datos['programa'] ?? null],
            'guardado' => $fila->graduando->only(['id']) + ['nombre' => $fila->graduando->nombre_completo] + $fila->graduando->only(['tipo_documento', 'numero_documento']),
            'respuesta' => $fila->respuesta, 'decidida_por' => $fila->responsable?->name, 'decidida_en' => $fila->decidida_en?->toISOString(),
        ];
    }
}
