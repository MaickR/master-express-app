<?php

namespace App\Http\Controllers;

use App\Actions\ConsultarGastos;
use App\Models\Evento;
use App\Models\Gasto;
use App\Models\Paquete;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;

class ReportesOperativosController extends Controller
{
    public function __invoke(Request $request, string $reporte): JsonResponse
    {
        Gate::authorize('gestionarCuentas', User::class);
        $fechas = ['desde' => ['sometimes', 'date_format:Y-m-d'],
            'hasta' => ['sometimes', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])]];
        $ambito = array_fill_keys(['institucion_id', 'evento_id', 'ceremonia_id'], ['sometimes', 'integer', 'min:1']);
        $reglas = match ($reporte) {
            'programacion' => $fechas + $ambito + ['sede_id' => ['sometimes', 'integer', 'min:1']],
            'recaudos' => $fechas + $ambito + ['paquete_id' => ['sometimes', 'integer', 'min:1'], 'medio' => ['sometimes', 'string', 'max:50']],
            'gastos' => $fechas + $ambito + ['categoria' => ['sometimes', 'string', 'max:80']],
            'paquetes' => [],
        };
        $datos = $request->validate($reglas + [
            'page' => ['sometimes', 'integer', 'between:1,100000'],
            'exportar' => ['sometimes', 'boolean'],
        ]);
        $filtros = array_intersect_key($datos, $reglas);
        $consulta = match ($reporte) {
            'programacion' => $this->programacion($filtros),
            'recaudos' => $this->recaudos($filtros),
            'gastos' => $this->gastos($filtros),
            'paquetes' => $this->paquetes(),
        };
        if ($request->boolean('exportar')) {
            $filas = $consulta->limit(1001)->get();
            abort_if($filas->count() > 1000, 422, 'Acota el informe a 1000 grupos.');

            return response()->json(['data' => $filas, 'filtros' => (object) $filtros,
                'generado_en' => now('America/Bogota')->toIso8601String()], headers: ['Cache-Control' => 'no-store, private']);
        }

        return response()->json($consulta->paginate(25), headers: ['Cache-Control' => 'no-store, private']);
    }

    private function programacion(array $filtros): Builder
    {
        Gate::authorize('viewAny', Evento::class);
        $consulta = DB::table('eventos as e')->join('instituciones as i', 'i.id', '=', 'e.institucion_id')
            ->leftJoin('sedes as s', 's.id', '=', 'e.sede_id')->leftJoin('ceremonias as c', 'c.evento_id', '=', 'e.id')
            ->leftJoin('registros as r', 'r.ceremonia_id', '=', 'c.id');
        $this->ambito($consulta, $filtros);
        if (isset($filtros['sede_id'])) {
            $consulta->where('s.id', $filtros['sede_id']);
        }
        foreach (['desde' => '>=', 'hasta' => '<='] as $campo => $operador) {
            if (isset($filtros[$campo])) {
                $consulta->where('e.fecha', $operador, $filtros[$campo]);
            }
        }

        return $consulta->groupBy('i.id', 'i.nombre', 's.id', 's.nombre')
            ->selectRaw('i.nombre AS institucion, s.nombre AS sede, COUNT(DISTINCT e.id) AS eventos, COUNT(DISTINCT c.id) AS ceremonias,
                COUNT(DISTINCT r.id) AS inscripciones, COUNT(DISTINCT r.graduando_id) AS graduandos')
            ->orderBy('i.nombre')->orderBy('i.id')->orderBy('s.id');
    }

    private function recaudos(array $filtros): Builder
    {
        abort_unless(config('comercial.habilitado'), 503);
        $consulta = DB::table('abonos as a')->join('ventas as v', 'v.id', '=', 'a.venta_id')
            ->join('registros as r', 'r.id', '=', 'v.registro_id')->join('ceremonias as c', 'c.id', '=', 'r.ceremonia_id')
            ->join('eventos as e', 'e.id', '=', 'c.evento_id')->whereNotNull('a.confirmado_en');
        $this->ambito($consulta, $filtros);
        if (isset($filtros['paquete_id'])) {
            $paquete = $filtros['paquete_id'];
            $consulta->where(function (Builder $filas) use ($paquete): void {
                $filas->where('v.paquete_id', $paquete);
                if (Schema::hasTable('lineas_venta')) {
                    $filas->orWhereExists(function (Builder $lineas) use ($paquete): void {
                        $lineas->selectRaw('1')->from('lineas_venta')
                            ->whereColumn('lineas_venta.venta_id', 'v.id')->where('lineas_venta.paquete_id', $paquete);
                    });
                }
            });
        }
        if (isset($filtros['medio'])) {
            $consulta->where('a.medio', $filtros['medio']);
        }
        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $operador) {
            if (isset($filtros[$campo])) {
                $fecha = Carbon::parse($filtros[$campo], 'America/Bogota')->startOfDay();
                $consulta->where('a.confirmado_en', $operador, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }

        return $consulta->groupBy('a.medio')->selectRaw('a.medio, COUNT(*) AS recibos, CAST(SUM(a.importe_cop) AS CHAR) AS recaudado_cop')
            ->orderBy('a.medio');
    }

    private function gastos(array $filtros): Builder
    {
        Gate::authorize('viewAny', Gasto::class);

        return ConsultarGastos::filtrar($filtros)->toBase()->groupBy('categoria')->selectRaw('categoria, COUNT(*) AS registros,
            CAST(SUM(CASE WHEN anulado_en IS NULL THEN importe_cop ELSE 0 END) AS CHAR) AS vigentes_cop,
            CAST(SUM(CASE WHEN anulado_en IS NOT NULL THEN importe_cop ELSE 0 END) AS CHAR) AS anulados_cop')->orderBy('categoria');
    }

    private function paquetes(): Builder
    {
        Gate::authorize('viewAny', Paquete::class);

        return DB::table('paquetes')->groupBy('activo')
            ->selectRaw("CASE WHEN activo = 1 THEN 'Activo' ELSE 'Inactivo' END AS estado, COUNT(*) AS paquetes")->orderByDesc('activo');
    }

    private function ambito(Builder $consulta, array $filtros): void
    {
        foreach (['institucion_id' => 'e.institucion_id', 'evento_id' => 'e.id', 'ceremonia_id' => 'c.id'] as $campo => $columna) {
            if (isset($filtros[$campo])) {
                $consulta->where($columna, $filtros[$campo]);
            }
        }
    }
}
