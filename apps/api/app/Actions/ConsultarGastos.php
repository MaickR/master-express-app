<?php

namespace App\Actions;

use App\Models\Gasto;
use Illuminate\Database\Eloquent\Builder;

class ConsultarGastos
{
    public static function pendientesDePago(): Builder
    {
        return self::filtrar(['estado' => 'registrado'])
            ->whereNotExists(fn ($pago) => $pago->selectRaw('1')->from('pagos_gastos')->whereColumn('gasto_id', 'gastos.id'));
    }

    public static function filtrar(array $filtros): Builder
    {
        $consulta = Gasto::query();
        if (isset($filtros['buscar'])) {
            $patron = '%'.strtr($filtros['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->whereRaw("(concepto LIKE ? ESCAPE '!' OR id LIKE ? ESCAPE '!')", [$patron, $patron]);
        }
        if (isset($filtros['evento_id'])) {
            $consulta->where(fn (Builder $q) => $q->where('evento_id', $filtros['evento_id'])
                ->orWhereHas('ceremonia', fn (Builder $ceremonia) => $ceremonia->where('evento_id', $filtros['evento_id'])));
        }
        if (isset($filtros['institucion_id'])) {
            $institucion = fn (Builder $q) => $q->where('institucion_id', $filtros['institucion_id']);
            $consulta->where(fn (Builder $q) => $q->whereHas('evento', $institucion)
                ->orWhereHas('ceremonia.evento', $institucion));
        }
        foreach (['categoria', 'ceremonia_id'] as $campo) {
            if (isset($filtros[$campo])) {
                $consulta->where($campo, $filtros[$campo]);
            }
        }
        if (isset($filtros['desde'])) {
            $consulta->where('fecha', '>=', $filtros['desde']);
        }
        if (isset($filtros['hasta'])) {
            $consulta->where('fecha', '<=', $filtros['hasta']);
        }

        return match ($filtros['estado'] ?? null) {
            'registrado' => $consulta->whereNull('anulado_en'),
            'anulado' => $consulta->whereNotNull('anulado_en'),
            default => $consulta,
        };
    }
}
