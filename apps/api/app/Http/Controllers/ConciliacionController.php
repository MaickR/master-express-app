<?php

namespace App\Http\Controllers;

use App\Actions\ConsultarCaja;
use App\Actions\ConsultarGastos;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ConciliacionController extends Controller
{
    /** Nombres de institución, evento y ceremonia que ya participan en ventas o gastos. */
    public function ambitos(Request $request): JsonResponse
    {
        $actor = $request->user();
        abort_unless($actor->activa && ! $actor->cambio_clave_pendiente
            && array_intersect(['administrador', 'finanzas'], $actor->codigosDeAcceso()), 403);
        $instituciones = DB::table('instituciones as i')
            ->where(fn ($q) => $q
                ->whereExists(fn ($s) => $s->selectRaw('1')->from('ventas as v')
                    ->join('registros as r', 'r.id', '=', 'v.registro_id')
                    ->join('ceremonias as c', 'c.id', '=', 'r.ceremonia_id')
                    ->join('eventos as e', 'e.id', '=', 'c.evento_id')
                    ->whereColumn('e.institucion_id', 'i.id'))
                ->orWhereExists(fn ($s) => $s->selectRaw('1')->from('gastos as g')
                    ->join('eventos as e', 'e.id', '=', 'g.evento_id')->whereColumn('e.institucion_id', 'i.id'))
                ->orWhereExists(fn ($s) => $s->selectRaw('1')->from('gastos as g')
                    ->join('ceremonias as c', 'c.id', '=', 'g.ceremonia_id')
                    ->join('eventos as e', 'e.id', '=', 'c.evento_id')->whereColumn('e.institucion_id', 'i.id')))
            ->orderBy('i.nombre')->orderBy('i.id')->get(['i.id', 'i.nombre']);
        $eventos = DB::table('eventos as ev')->join('instituciones as i', 'i.id', '=', 'ev.institucion_id')
            ->where(fn ($q) => $q
                ->whereExists(fn ($s) => $s->selectRaw('1')->from('ventas as v')
                    ->join('registros as r', 'r.id', '=', 'v.registro_id')
                    ->join('ceremonias as c', 'c.id', '=', 'r.ceremonia_id')->whereColumn('c.evento_id', 'ev.id'))
                ->orWhereExists(fn ($s) => $s->selectRaw('1')->from('gastos as g')->whereColumn('g.evento_id', 'ev.id'))
                ->orWhereExists(fn ($s) => $s->selectRaw('1')->from('gastos as g')
                    ->join('ceremonias as c', 'c.id', '=', 'g.ceremonia_id')->whereColumn('c.evento_id', 'ev.id')))
            ->orderBy('ev.fecha')->orderBy('ev.id')
            ->get(['ev.id', 'ev.fecha', 'ev.lugar', 'ev.institucion_id', 'i.nombre as institucion']);
        $ceremonias = DB::table('ceremonias as c')->join('eventos as e', 'e.id', '=', 'c.evento_id')
            ->where(fn ($q) => $q
                ->whereExists(fn ($s) => $s->selectRaw('1')->from('ventas as v')
                    ->join('registros as r', 'r.id', '=', 'v.registro_id')->whereColumn('r.ceremonia_id', 'c.id'))
                ->orWhereExists(fn ($s) => $s->selectRaw('1')->from('gastos as g')->whereColumn('g.ceremonia_id', 'c.id')))
            ->orderBy('c.nombre')->orderBy('c.id')
            ->get(['c.id', 'c.nombre', 'c.evento_id', 'e.institucion_id', 'e.fecha as evento_fecha', 'e.lugar as evento_lugar']);

        return response()->json([
            'instituciones' => $instituciones->map(fn (object $fila): array => [
                'id' => (int) $fila->id, 'nombre' => $fila->nombre,
            ])->values(),
            'eventos' => $eventos->map(fn (object $fila): array => [
                'id' => (int) $fila->id, 'fecha' => substr((string) $fila->fecha, 0, 10),
                'lugar' => $fila->lugar, 'institucion_id' => (int) $fila->institucion_id, 'institucion' => $fila->institucion,
            ])->values(),
            'ceremonias' => $ceremonias->map(fn (object $fila): array => [
                'id' => (int) $fila->id, 'nombre' => $fila->nombre, 'evento_id' => (int) $fila->evento_id,
                'institucion_id' => (int) $fila->institucion_id, 'evento_fecha' => substr((string) $fila->evento_fecha, 0, 10),
                'evento_lugar' => $fila->evento_lugar,
            ])->values(),
        ], headers: ['Cache-Control' => 'no-store, private']);
    }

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
                ->where('v.created_at', '<', $corte)
                // Igual que los gastos: una anulación posterior no cambia un corte anterior.
                ->where(fn (Builder $q) => $q->whereNull('v.anulada_en')->orWhere('v.anulada_en', '>=', $corte));
            foreach (['institucion_id' => 'e.institucion_id', 'evento_id' => 'e.id', 'ceremonia_id' => 'c.id'] as $campo => $columna) {
                if (isset($ambito[$campo])) {
                    $ventas->where($columna, $ambito[$campo]);
                }
            }
            // Regla provisional (pregunta 71): lo cancelado hasta el corte no es cartera. Una cancelación posterior no cambia un corte anterior.
            $canceladas = (clone $ventas)->where('e.cancelado_en', '<', $corte);
            $vivas = (clone $ventas)->where(fn (Builder $q) => $q->whereNull('e.cancelado_en')->orWhere('e.cancelado_en', '>=', $corte));
            $saldo = fn (Builder $grupo): string => ConsultarCaja::restar(ConsultarCaja::total($grupo, 'v.precio_cop'),
                ConsultarCaja::total(DB::table('abonos')->whereIn('venta_id', (clone $grupo)->select('v.id'))->where('confirmado_en', '<', $corte), 'importe_cop'));
            $ventasPeriodo = (clone $ventas)->when($desde, fn (Builder $q) => $q->where('v.created_at', '>=', $desde));
            $abonos = DB::table('abonos')->whereIn('venta_id', (clone $ventas)->select('v.id'));
            $registrados = (clone $abonos)->where('created_at', '<', $corte)
                ->when($desde, fn (Builder $q) => $q->where('created_at', '>=', $desde));
            $recaudos = ConsultarCaja::recaudos($abonos, $desde, $corte);
            $gastos = ConsultarGastos::filtrar($ambito + ['hasta' => $hasta] + (isset($filtros['desde']) ? ['desde' => $filtros['desde']] : []));
            $vigentes = (clone $gastos)->where(fn ($q) => $q->whereNull('anulado_en')->orWhere('anulado_en', '>=', $corte));
            $pagos = ConsultarCaja::pagos($ambito, $filtros['desde'] ?? null, $hasta);
            $pagadosAlCorte = DB::table('pagos_gastos')->where('fecha_pago', '<=', $hasta)->select('gasto_id');
            $faltan = (clone $registrados)->where(fn (Builder $q) => $q->whereNull('confirmado_en')->orWhere('confirmado_en', '>=', $corte));
            $recaudado = ConsultarCaja::total($recaudos, 'importe_cop');
            $pagado = ConsultarCaja::total($pagos, 'g.importe_cop');

            return response()->json([
                'disponible' => true, 'filtros' => (object) $filtros, 'corte' => $hasta, 'zona' => 'America/Bogota',
                'generado_en' => now('America/Bogota')->toIso8601String(),
                'ventas' => $ventasPeriodo->count(),
                'vendido_cop' => ConsultarCaja::total($ventasPeriodo, 'v.precio_cop'),
                'abonado_cop' => ConsultarCaja::total($registrados, 'importe_cop'),
                'recaudado_cop' => $recaudado, 'abonos_pendientes' => $faltan->count(),
                'por_confirmar_cop' => ConsultarCaja::total($faltan, 'importe_cop'),
                'cartera_cop' => $saldo($vivas), 'cartera_cancelada_cop' => $saldo($canceladas),
                'gastos_registrados_cop' => ConsultarCaja::total($vigentes->toBase(), 'importe_cop'),
                'gastos_anulados_cop' => ConsultarCaja::total($gastos->where('anulado_en', '<', $corte)->toBase(), 'importe_cop'),
                'gastos_pagados_cop' => $pagado,
                'gastos_pendientes_cop' => ConsultarCaja::total((clone $vigentes)->whereNotIn('id', $pagadosAlCorte)->toBase(), 'importe_cop'),
                'resultado_caja_cop' => ConsultarCaja::restar($recaudado, $pagado),
                'gastos_por_categoria' => (clone $vigentes)->toBase()->groupBy('categoria')
                    ->selectRaw('categoria, CAST(SUM(importe_cop) AS CHAR) AS importe_cop')
                    ->orderByRaw('SUM(importe_cop) DESC')->orderBy('categoria')->limit(5)->get(),
                'recaudos_por_medio' => (clone $recaudos)->groupBy('medio')
                    ->selectRaw('medio, CAST(SUM(importe_cop) AS CHAR) AS importe_cop')
                    ->orderByRaw('SUM(importe_cop) DESC')->orderBy('medio')->limit(5)->get(),
            ], headers: ['Cache-Control' => 'no-store, private']);
        });
    }
}
