<?php

namespace App\Servicios;

use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/** La única manera de dar por recibido un abono. Se llama con la venta y el abono bloqueados. */
final class Recaudos
{
    public static function confirmar(object $abono, User $actor): CarbonInterface
    {
        $instante = now()->utc()->startOfSecond();
        DB::table('abonos')->where('id', $abono->id)->update([
            'confirmado_por' => $actor->id, 'confirmado_en' => $instante, 'novedad' => null, 'novedad_por' => null, 'novedad_en' => null,
        ]);
        FotosCompradas::anotarPago($abono->venta_id);

        return $instante;
    }
}
