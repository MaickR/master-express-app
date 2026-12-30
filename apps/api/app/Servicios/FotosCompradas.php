<?php

namespace App\Servicios;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Cuántas fotos trae cada compra y si ya está pagada. Todo sale de la venta, no del catálogo de hoy. */
final class FotosCompradas
{
    /** Una fila por venta: `digitales` e `impresas`, y `sin_definir` si algún paquete viejo no dice cuántas trae. */
    public static function porVenta(): Builder
    {
        return DB::table('lineas_venta')->groupBy('venta_id')->selectRaw('venta_id, SUM(COALESCE(fotos_digitales, 0)) digitales, SUM(COALESCE(fotos_impresas, 0)) impresas,
            MAX(CASE WHEN fotos_digitales IS NULL THEN 1 ELSE 0 END) sin_definir, MAX(CASE WHEN fotos_impresas IS NULL THEN 1 ELSE 0 END) impresas_sin_definir');
    }

    /** Cuando lo confirmado cubre el precio, la compra queda abierta para siempre. Se llama con la venta bloqueada. */
    public static function anotarPago(string $ventaId): void
    {
        $confirmado = (int) DB::table('abonos')->where('venta_id', $ventaId)->whereNotNull('confirmado_en')->lockForUpdate()->sum('importe_cop');
        DB::table('ventas')->where('id', $ventaId)->whereNull('pagada_en')->where('precio_cop', '<=', $confirmado)->update(['pagada_en' => now()->startOfSecond()]);
    }
}
