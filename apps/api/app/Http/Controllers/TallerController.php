<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Servicios\AmbitoTaller;
use App\Servicios\ClaveDeInscripcion;
use App\Servicios\InventarioTaller;
use App\Servicios\ProduccionTaller;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class TallerController extends Controller
{
    public function __construct(
        private readonly AmbitoTaller $ambito,
        private readonly ClaveDeInscripcion $claves,
        private readonly ProduccionTaller $produccion,
        private readonly InventarioTaller $inventario,
    ) {}

    public function panel(Request $request): JsonResponse
    {
        $cuenta = $this->cuenta($request);
        $hoy = $this->ambito->fechaOperativa();
        $consulta = $this->ambito->agenda($cuenta)
            ->whereNull('evento.cancelado_en')
            ->where('evento.fecha', '>=', $hoy)
            ->orderBy('evento.fecha')->orderBy('ceremonia.hora')->orderBy('ceremonia.orden')->orderBy('ceremonia.id');
        $total = $this->ambito->ceremonias($cuenta)->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy)->count();
        $filas = $consulta->limit(12)->get();
        $tieneAmbito = $this->ambito->ceremonias($cuenta)->exists();

        return $this->responder([
            'hoy' => $hoy,
            'zona' => 'America/Bogota',
            'generado_en' => now()->toIso8601String(),
            'ambito' => $tieneAmbito ? 'con_ceremonias' : 'vacio',
            'produccion' => $this->produccion->resumen(
                $cuenta,
                $this->inventario->custodias($cuenta, [])['data'],
                fn (array $renglones): array => $this->inventario->salidasPosibles($cuenta, $renglones),
            ),
            'hay_mas' => $total > $filas->count(),
            'ceremonias' => $filas->map(fn ($fila) => $this->ambito->proyectarCeremonia($fila, $hoy))->values(),
        ]);
    }

    public function ceremonias(Request $request): JsonResponse
    {
        $cuenta = $this->cuenta($request);
        $filtros = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'institucion_id' => ['nullable', 'integer', 'min:1'],
            'sede_id' => ['nullable', 'integer', 'min:1'],
            'fecha' => ['nullable', 'date_format:Y-m-d'],
            'programacion' => ['nullable', 'in:vigente,historica,cancelada'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $hoy = $this->ambito->fechaOperativa();
        $programacion = $filtros['programacion'] ?? 'vigente';
        $consulta = $this->ambito->agenda($cuenta);
        $this->programacion($consulta, $programacion, $hoy);
        if (isset($filtros['institucion_id'])) {
            $consulta->where('institucion.id', $filtros['institucion_id']);
        }
        if (isset($filtros['sede_id'])) {
            $consulta->where('sede.id', $filtros['sede_id']);
        }
        if (isset($filtros['fecha'])) {
            $consulta->whereDate('evento.fecha', $filtros['fecha']);
        }
        if (($filtros['q'] ?? '') !== '') {
            $patron = $this->patron($filtros['q']);
            $consulta->where(fn (Builder $busqueda) => $busqueda
                ->whereRaw("ceremonia.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("institucion.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("sede.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("evento.lugar LIKE ? ESCAPE '!'", [$patron]));
        }
        $this->ordenar($consulta, $programacion);
        $pagina = $consulta->paginate(config('taller.pagina'));
        $opciones = $this->opciones($cuenta, $filtros, $programacion, $hoy);

        return $this->responder([
            'hoy' => $hoy,
            'generado_en' => now()->toIso8601String(),
            'programacion' => $programacion,
            'opciones' => $opciones,
            'data' => collect($pagina->items())->map(fn ($fila) => $this->ambito->proyectarCeremonia($fila, $hoy))->values(),
            'current_page' => $pagina->currentPage(),
            'last_page' => $pagina->lastPage(),
            'total' => $pagina->total(),
            'from' => $pagina->firstItem(),
            'to' => $pagina->lastItem(),
        ]);
    }

    public function ceremonia(Request $request, int $ceremonia): JsonResponse
    {
        $cuenta = $this->cuenta($request);
        $hoy = $this->ambito->fechaOperativa();
        $fila = $this->ambito->agenda($cuenta)->where('ceremonia.id', $ceremonia)->first();
        abort_if($fila === null, 404);

        return $this->responder(['data' => $this->ambito->proyectarCeremonia($fila, $hoy), 'generado_en' => now()->toIso8601String()]);
    }

    public function inscritos(Request $request, int $ceremonia): JsonResponse
    {
        $cuenta = $this->cuenta($request);
        $filtros = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'clasificacion' => ['nullable', 'in:efectivo,provisional'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        abort_unless($this->ambito->ceremonias($cuenta)->where('ceremonia.id', $ceremonia)->exists(), 404);
        $consulta = $this->inscritosDe($ceremonia);
        if (isset($filtros['clasificacion'])) {
            // * La misma regla que clasifica cada fila: confirmados + provisionales = total de la lista.
            $provisional = fn (Builder $fila) => $fila->where('registro.origen_operativo', 'provisional')
                ->where(fn (Builder $revision) => $revision->whereNull('registro.revision_operativa')->orWhere('registro.revision_operativa', '!=', 'resuelta'));
            $filtros['clasificacion'] === 'provisional' ? $consulta->where($provisional) : $consulta->whereNot($provisional);
        }
        if (($filtros['q'] ?? '') !== '') {
            $consulta->whereRaw("REGEXP_REPLACE(graduando.nombre_completo, '[[:space:]]+', ' ') LIKE ? ESCAPE '!'", [$this->patron($this->claves->plegar($filtros['q']))]);
        }
        $pagina = $consulta->orderBy('graduando.nombre_completo')->orderBy('registro.programa_academico')->orderBy('registro.id')
            ->paginate(config('taller.pagina'));
        $coincidencias = $this->coincidencias($ceremonia);

        return $this->responder([
            'generado_en' => now()->toIso8601String(),
            'data' => collect($pagina->items())->map(fn ($fila) => $this->inscripcion($fila, $coincidencias))->values(),
            'current_page' => $pagina->currentPage(),
            'last_page' => $pagina->lastPage(),
            'total' => $pagina->total(),
            'from' => $pagina->firstItem(),
            'to' => $pagina->lastItem(),
        ]);
    }

    public function inscrito(Request $request, int $ceremonia, int $registro): JsonResponse
    {
        $cuenta = $this->cuenta($request);
        abort_unless($this->ambito->ceremonias($cuenta)->where('ceremonia.id', $ceremonia)->exists(), 404);
        $fila = $this->inscritosDe($ceremonia)->where('registro.id', $registro)->first();
        abort_if($fila === null, 404);
        $proyeccion = $this->inscripcion($fila, $this->coincidencias($ceremonia));
        if ($proyeccion['coincidencia'] === 'indistinguible') {
            $proyeccion['vinculo_individual'] = 'diferido';
            $proyeccion['aviso'] = 'Hay otra inscripción con el mismo nombre y el mismo programa. No se puede confirmar a cuál persona corresponde una prenda.';
        }

        return $this->responder(['data' => $proyeccion, 'generado_en' => now()->toIso8601String()]);
    }

    private function cuenta(Request $request): User
    {
        $cuenta = $request->user();
        Gate::forUser($cuenta)->authorize('consultar-taller');

        return $cuenta;
    }

    private function programacion(Builder $consulta, string $programacion, string $hoy): void
    {
        if ($programacion === 'cancelada') {
            $consulta->whereNotNull('evento.cancelado_en');

            return;
        }
        $consulta->whereNull('evento.cancelado_en');
        if ($programacion === 'historica') {
            $consulta->where('evento.fecha', '<', $hoy);

            return;
        }
        $consulta->where('evento.fecha', '>=', $hoy);
    }

    private function ordenar(Builder $consulta, string $programacion): void
    {
        if ($programacion === 'vigente') {
            $consulta->orderBy('evento.fecha')->orderBy('ceremonia.hora')->orderBy('ceremonia.orden')->orderBy('ceremonia.id');

            return;
        }
        $consulta->orderByDesc('evento.fecha')->orderBy('ceremonia.orden')->orderBy('ceremonia.id');
    }

    /** @param array<string, mixed> $filtros */
    private function opciones(User $cuenta, array $filtros, string $programacion, string $hoy): array
    {
        $base = $this->ambito->ceremonias($cuenta);
        $this->programacion($base, $programacion, $hoy);
        $instituciones = (clone $base)->select('institucion.id', 'institucion.nombre')
            ->distinct()->orderBy('institucion.nombre')->orderBy('institucion.id')->get();
        $sedes = (clone $base)->when(isset($filtros['institucion_id']), fn (Builder $consulta) => $consulta->where('institucion.id', $filtros['institucion_id']))
            ->whereNotNull('sede.id')->select('sede.id', 'sede.nombre')->distinct()->orderBy('sede.nombre')->orderBy('sede.id')->get();

        return [
            'instituciones' => $instituciones->map(fn ($fila) => ['id' => (int) $fila->id, 'nombre' => $fila->nombre])->values(),
            'sedes' => $sedes->map(fn ($fila) => ['id' => (int) $fila->id, 'nombre' => $fila->nombre])->values(),
        ];
    }

    private function inscritosDe(int $ceremonia): Builder
    {
        return DB::table('registros as registro')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->where('registro.ceremonia_id', $ceremonia)
            ->select([
                'registro.id', 'graduando.nombre_completo', 'registro.programa_academico',
                'registro.origen_operativo', 'registro.revision_operativa',
            ]);
    }

    /** @return array{nombres: array<string, int>, programas: array<string, int>} */
    private function coincidencias(int $ceremonia): array
    {
        $filas = DB::table('registros as registro')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->where('registro.ceremonia_id', $ceremonia)
            ->get(['graduando.nombre_completo', 'registro.programa_academico']);
        $programas = [];
        $nombres = [];
        foreach ($filas as $fila) {
            $nombre = $this->claves->plegar($fila->nombre_completo);
            $par = $this->claves->par($fila->nombre_completo, (string) $fila->programa_academico);
            $programas[$par] = ($programas[$par] ?? 0) + 1;
            $nombres[$nombre] = ($nombres[$nombre] ?? 0) + 1;
        }

        return ['nombres' => $nombres, 'programas' => $programas];
    }

    /** @param array{nombres: array<string, int>, programas: array<string, int>} $coincidencias */
    private function inscripcion(object $fila, array $coincidencias): array
    {
        $nombre = $this->claves->plegar($fila->nombre_completo);
        $mismoPrograma = $coincidencias['programas'][$this->claves->par($fila->nombre_completo, (string) $fila->programa_academico)] ?? 1;
        $mismoNombre = $coincidencias['nombres'][$nombre] ?? 1;
        $coincidencia = $mismoPrograma > 1 ? 'indistinguible' : ($mismoNombre > 1 ? 'distinguible' : 'unica');
        $provisional = $fila->origen_operativo === 'provisional' && $fila->revision_operativa !== 'resuelta';

        return [
            'id' => (int) $fila->id,
            'nombre' => $fila->nombre_completo,
            'programa' => $fila->programa_academico,
            'clasificacion' => $provisional ? 'provisional' : 'efectivo',
            'coincidencia' => $coincidencia,
        ];
    }

    private function patron(string $texto): string
    {
        return '%'.strtr(trim($texto), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }

    private function responder(array $datos): JsonResponse
    {
        return response()->json($datos, headers: ['Cache-Control' => 'no-store, private']);
    }
}
