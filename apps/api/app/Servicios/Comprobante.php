<?php

namespace App\Servicios;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** El número que da el banco. Espacios, guiones y mayúsculas no lo hacen distinto. */
final class Comprobante
{
    /** Cómo se nombra cada medio en los abonos. */
    public const array MEDIOS = ['qr' => 'QR', 'transferencia' => 'Transferencia', 'consignacion' => 'Consignación', 'enlace' => 'Enlace de pago'];

    private const array EN_ABONOS = ['qr' => '%qr%', 'transferencia' => '%transferencia%', 'consignacion' => '%consignaci%', 'enlace' => '%enlace%'];

    public const string PATRON = '/\A(?=(?:[ -]*[0-9A-Za-z]){4})[0-9A-Za-z -]{4,40}\z/';

    public static function clave(string $numero): string
    {
        return strtoupper(str_replace([' ', '-'], '', $numero));
    }

    /** Abonos de cualquier venta que ya usan ese número en ese medio. Sin medio, en todos. */
    public static function abonos(string $clave, ?string $medio = null): Builder
    {
        return DB::table('abonos')->where('abonos.referencia_clave', $clave)
            ->when($medio !== null, fn (Builder $abonos) => $abonos->where('abonos.medio', 'like', self::EN_ABONOS[$medio]));
    }
}
