<?php

namespace App\Actions;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

final class ConsultarCaja
{
    public static function recaudos(Builder $abonos, ?Carbon $desde, Carbon $corte): Builder
    {
        return (clone $abonos)->where('confirmado_en', '<', $corte)
            ->when($desde, fn (Builder $q) => $q->where('confirmado_en', '>=', $desde));
    }

    public static function pagos(array $ambito, ?string $desde, string $hasta): Builder
    {
        return DB::table('pagos_gastos as p')->join('gastos as g', 'g.id', '=', 'p.gasto_id')
            ->whereIn('g.id', ConsultarGastos::filtrar($ambito)->select('gastos.id'))
            ->where('p.fecha_pago', '<=', $hasta)
            ->when($desde, fn (Builder $q, string $fecha) => $q->where('p.fecha_pago', '>=', $fecha));
    }

    public static function total(Builder $consulta, string $campo): string
    {
        return (clone $consulta)->selectRaw("CAST(COALESCE(SUM($campo), 0) AS CHAR) AS total")->first()->total;
    }

    public static function restar(string $primero, string $segundo): string
    {
        return DB::selectOne('SELECT CAST(CAST(? AS DECIMAL(65,0)) - CAST(? AS DECIMAL(65,0)) AS CHAR) AS diferencia',
            [$primero, $segundo])->diferencia;
    }
}
