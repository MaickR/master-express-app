<?php

namespace App\Http\Controllers;

use App\Actions\DecidirSolicitudInstitucional;
use App\Http\Requests\CuerpoVacio;
use App\Http\Requests\RechazoInstitucional;
use App\Models\SolicitudInstitucional;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;

class DecisionInstitucionalController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $filtros = $request->validate([
            'estado' => ['sometimes', 'in:pendiente,aprobada,rechazada'],
            'buscar' => ['sometimes', 'nullable', 'string', 'max:160'],
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
        ]);
        $estado = $filtros['estado'] ?? SolicitudInstitucional::PENDIENTE;
        $consulta = SolicitudInstitucional::query()->where('estado', $estado);
        $buscar = trim($filtros['buscar'] ?? '');
        if ($buscar !== '') {
            $patron = '%'.strtr($buscar, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(function ($filtro) use ($patron): void {
                $filtro->whereRaw("razon_social LIKE ? ESCAPE '!'", [$patron])
                    ->orWhereRaw("nit LIKE ? ESCAPE '!'", [$patron])
                    ->orWhereRaw("representante_nombre LIKE ? ESCAPE '!'", [$patron])
                    ->orWhereRaw("email LIKE ? ESCAPE '!'", [$patron]);
            });
        }
        $consulta = $estado === SolicitudInstitucional::PENDIENTE
            ? $consulta->orderBy('id')
            : $consulta->orderByDesc('decidida_en')->orderByDesc('id');
        $pagina = $consulta->paginate(25);

        return response()->json([
            'data' => $pagina->getCollection()->map(fn (SolicitudInstitucional $solicitud): array => $solicitud->resumen())->values(),
            'hayMas' => $pagina->hasMorePages(),
            'total' => $pagina->total(),
            'ultimaPagina' => $pagina->lastPage(),
            'desde' => $pagina->firstItem(),
            'hasta' => $pagina->lastItem(),
        ], headers: ['Cache-Control' => 'no-store']);
    }

    public function comunicaciones(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $datos = $request->validate([
            'tipo' => ['sometimes', 'in:aprobada,rechazada'],
            'estado' => ['sometimes', 'in:pendiente,enviando,enviada,fallida'],
            'referencia' => ['sometimes', 'integer', 'min:1'],
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'desde' => ['sometimes', 'date_format:Y-m-d'],
            'hasta' => ['sometimes', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
        ]);
        $consulta = SolicitudInstitucional::query()->whereNotNull('notificacion_estado');
        foreach (['tipo' => 'estado', 'estado' => 'notificacion_estado', 'referencia' => 'id'] as $filtro => $columna) {
            if (isset($datos[$filtro])) {
                $consulta->where($columna, $datos[$filtro]);
            }
        }
        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $signo) {
            if (isset($datos[$campo])) {
                $fecha = Carbon::parse($datos[$campo], 'America/Bogota')->startOfDay();
                $consulta->where('decidida_en', $signo, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }
        $filas = $consulta->orderByDesc('decidida_en')->orderByDesc('id')
            ->paginate(25, ['id', 'razon_social', 'estado', 'email', 'decidida_en', 'notificacion_estado', 'notificacion_detalle'])
            ->through(fn (SolicitudInstitucional $fila) => [
                ...$fila->toArray(), 'reintentable' => $fila->avisoReintentable(),
            ]);

        return response()->json($filas, headers: ['Cache-Control' => 'no-store, private']);
    }

    public function historialComunicaciones(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        if (! Schema::hasTable('historial_comunicaciones')) {
            return response()->json(['disponible' => false], headers: ['Cache-Control' => 'no-store, private']);
        }
        $filtros = $request->validate([
            'tipo' => ['sometimes', 'string', 'max:32'],
            'estado' => ['sometimes', 'in:encolado,aceptado,fallido,procesado_local,completada'],
            'page' => ['sometimes', 'integer', 'between:1,100000'],
            'desde' => ['sometimes', 'date_format:Y-m-d'],
            'hasta' => ['sometimes', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
        ]);
        $consulta = DB::table('historial_comunicaciones');
        foreach (['tipo', 'estado'] as $campo) {
            if (isset($filtros[$campo])) {
                $consulta->where($campo, $filtros[$campo]);
            }
        }
        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $signo) {
            if (isset($filtros[$campo])) {
                $fecha = Carbon::parse($filtros[$campo], 'America/Bogota')->startOfDay();
                $consulta->where('created_at', $signo, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }

        return response()->json($consulta->orderByDesc('id')->paginate(25), headers: ['Cache-Control' => 'no-store, private']);
    }

    public function decisiones(): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $pagina = SolicitudInstitucional::query()->whereNotNull('decidida_en')
            ->with('responsable')->orderByDesc('decidida_en')->orderByDesc('id')->simplePaginate(25);

        return response()->json([
            'data' => $pagina->getCollection()->map(fn (SolicitudInstitucional $solicitud): array => [
                'id' => $solicitud->id,
                'estado' => $solicitud->estado,
                'tipo' => $solicitud->tipo,
                'razon_social' => $solicitud->razon_social,
                'nit' => $solicitud->nit,
                'sede' => $solicitud->sede_nombre,
                'email' => $solicitud->email,
                'en' => $solicitud->decidida_en?->toIso8601String(),
                'administrador' => [
                    'id' => $solicitud->decidida_por,
                    'nombre' => $solicitud->responsable?->name,
                ],
                'motivo' => $solicitud->motivo_rechazo,
            ])->values(),
            'hayMas' => $pagina->hasMorePages(),
        ], headers: ['Cache-Control' => 'no-store']);
    }

    public function show(int $solicitud): JsonResponse
    {
        Gate::authorize('viewAny', SolicitudInstitucional::class);
        $fila = SolicitudInstitucional::query()->find($solicitud);
        abort_unless($fila, 404, 'La solicitud no existe.');

        return response()->json(['data' => $fila->detalle()], headers: ['Cache-Control' => 'no-store']);
    }

    public function aprobar(CuerpoVacio $request, int $solicitud, DecidirSolicitudInstitucional $decision): JsonResponse
    {
        $fila = $decision->aprobar($request->user(), $solicitud);

        return response()->json(['data' => $fila->detalle()], headers: ['Cache-Control' => 'no-store']);
    }

    public function rechazar(RechazoInstitucional $request, int $solicitud, DecidirSolicitudInstitucional $decision): JsonResponse
    {
        $fila = $decision->rechazar($request->user(), $solicitud, $request->validated('motivo'));

        return response()->json(['data' => $fila->detalle()], headers: ['Cache-Control' => 'no-store']);
    }

    public function renovarActivacion(CuerpoVacio $request, int $solicitud, DecidirSolicitudInstitucional $decision): Response
    {
        $decision->renovarActivacion($request->user(), $solicitud);

        return response()->noContent(202, ['Cache-Control' => 'no-store']);
    }

    public function notificar(CuerpoVacio $request, int $solicitud, DecidirSolicitudInstitucional $decision): Response
    {
        $decision->reintentar($request->user(), $solicitud);

        return response()->noContent(202, ['Cache-Control' => 'no-store']);
    }
}
