<?php

namespace App\Http\Controllers;

use App\Actions\ConsultarGastos;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ConciliacionController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $actor = $request->user();
        abort_unless($actor->activa && ! $actor->cambio_clave_pendiente
            && array_intersect(['administrador', 'finanzas'], $actor->codigosDeAcceso()), 403);
        if (! config('comercial.habilitado') || ! config('gastos.habilitados') || ! Schema::hasTable('pagos_gastos')) {
            return response()->json(['disponible' => false], headers: ['Cache-Control' => 'no-store, private']);
        }
        $hoy = now('America/Bogota')->toDateString();
        $filtros = $request->validate([
            'desde' => ['sometimes', 'date_format:Y-m-d', 'before_or_equal:'.$hoy],
            'hasta' => ['sometimes', 'date_format:Y-m-d', 'before_or_equal:'.$hoy, ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
            'institucion_id' => ['sometimes', 'integer', 'min:1'],
            'evento_id' => ['sometimes', 'integer', 'min:1'],
            'ceremonia_id' => ['sometimes', 'integer', 'min:1'],
        ]);
        $hasta = $filtros['hasta'] ?? $hoy;
        $desde = isset($filtros['desde']) ? Carbon::parse($filtros['desde'], 'America/Bogota')->utc() : null;
        $corte = Carbon::parse($hasta, 'America/Bogota')->addDay()->utc();
        $ambito = array_intersect_key($filtros, array_flip(['institucion_id', 'evento_id', 'ceremonia_id']));

        return DB::transaction(function () use ($filtros, $ambito, $desde, $hasta, $corte): JsonResponse {
            $ventas = DB::table('ventas as v')->join('registros as r', 'r.id', '=', 'v.registro_id')
                ->join('ceremonias as c', 'c.id', '=', 'r.ceremonia_id')->join('eventos as e', 'e.id', '=', 'c.evento_id')
                ->where('v.created_at', '<', $corte);
            foreach (['institucion_id' => 'e.institucion_id', 'evento_id' => 'e.id', 'ceremonia_id' => 'c.id'] as $campo => $columna) {
                if (isset($ambito[$campo])) {
                    $ventas->where($columna, $ambito[$campo]);
                }
            }
            $ventasPeriodo = (clone $ventas)->when($desde, fn (Builder $q) => $q->where('v.created_at', '>=', $desde));
            $abonos = DB::table('abonos')->whereIn('venta_id', (clone $ventas)->select('v.id'));
            $registrados = (clone $abonos)->where('created_at', '<', $corte)
                ->when($desde, fn (Builder $q) => $q->where('created_at', '>=', $desde));
            $recaudos = (clone $abonos)->where('confirmado_en', '<', $corte)
                ->when($desde, fn (Builder $q) => $q->where('confirmado_en', '>=', $desde));
            $gastos = ConsultarGastos::filtrar($ambito + ['hasta' => $hasta] + (isset($filtros['desde']) ? ['desde' => $filtros['desde']] : []));
            $vigentes = (clone $gastos)->where(fn ($q) => $q->whereNull('anulado_en')->orWhere('anulado_en', '>=', $corte));
            $pagos = DB::table('pagos_gastos as p')->join('gastos as g', 'g.id', '=', 'p.gasto_id')
                ->whereIn('g.id', ConsultarGastos::filtrar($ambito)->select('gastos.id'))
                ->where('p.fecha_pago', '<=', $hasta)
                ->when($filtros['desde'] ?? null, fn (Builder $q, string $fecha) => $q->where('p.fecha_pago', '>=', $fecha));
            $pagadosAlCorte = DB::table('pagos_gastos')->where('fecha_pago', '<=', $hasta)->select('gasto_id');
            $faltan = (clone $registrados)->where(fn (Builder $q) => $q->whereNull('confirmado_en')->orWhere('confirmado_en', '>=', $corte));
            $recaudado = $this->total($recaudos, 'importe_cop');
            $pagado = $this->total($pagos, 'g.importe_cop');

            return response()->json([
                'disponible' => true, 'filtros' => (object) $filtros, 'corte' => $hasta, 'zona' => 'America/Bogota',
                'generado_en' => now('America/Bogota')->toIso8601String(),
                'ventas' => $ventasPeriodo->count(),
                'vendido_cop' => $this->total($ventasPeriodo, 'v.precio_cop'),
                'abonado_cop' => $this->total($registrados, 'importe_cop'),
                'recaudado_cop' => $recaudado, 'abonos_pendientes' => $faltan->count(),
                'por_confirmar_cop' => $this->total($faltan, 'importe_cop'),
                'cartera_cop' => $this->restar($this->total($ventas, 'v.precio_cop'),
                    $this->total((clone $abonos)->where('confirmado_en', '<', $corte), 'importe_cop')),
                'gastos_registrados_cop' => $this->total($vigentes->toBase(), 'importe_cop'),
                'gastos_anulados_cop' => $this->total($gastos->where('anulado_en', '<', $corte)->toBase(), 'importe_cop'),
                'gastos_pagados_cop' => $pagado,
                'gastos_pendientes_cop' => $this->total((clone $vigentes)->whereNotIn('id', $pagadosAlCorte)->toBase(), 'importe_cop'),
                'resultado_caja_cop' => $this->restar($recaudado, $pagado),
                'gastos_por_categoria' => (clone $vigentes)->toBase()->groupBy('categoria')
                    ->selectRaw('categoria, CAST(SUM(importe_cop) AS CHAR) AS importe_cop')
                    ->orderByRaw('SUM(importe_cop) DESC')->orderBy('categoria')->limit(5)->get(),
                'recaudos_por_medio' => (clone $recaudos)->groupBy('medio')
                    ->selectRaw('medio, CAST(SUM(importe_cop) AS CHAR) AS importe_cop')
                    ->orderByRaw('SUM(importe_cop) DESC')->orderBy('medio')->limit(5)->get(),
            ], headers: ['Cache-Control' => 'no-store, private']);
        });
    }

    private function total(Builder $consulta, string $campo): string
    {
        return (clone $consulta)->selectRaw("CAST(COALESCE(SUM($campo), 0) AS CHAR) AS total")->first()->total;
    }

    private function restar(string $primero, string $segundo): string
    {
        return DB::selectOne('SELECT CAST(CAST(? AS DECIMAL(65,0)) - CAST(? AS DECIMAL(65,0)) AS CHAR) AS diferencia',
            [$primero, $segundo])->diferencia;
    }
}
