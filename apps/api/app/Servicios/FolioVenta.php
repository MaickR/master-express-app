<?php

namespace App\Servicios;

use Illuminate\Support\Facades\DB;

/** Folio interno estable de una venta. No es talonario, factura ni referencia bancaria. */
final class FolioVenta
{
    public static function reservar(): int
    {
        $fila = DB::table('secuencias')->where('nombre', 'venta')->lockForUpdate()->first();
        $siguiente = ((int) ($fila->valor ?? 0)) + 1;
        if ($fila) {
            DB::table('secuencias')->where('nombre', 'venta')->update(['valor' => $siguiente]);
        } else {
            DB::table('secuencias')->insert(['nombre' => 'venta', 'valor' => $siguiente]);
        }

        return $siguiente;
    }

    public static function legible(?int $numero): ?string
    {
        return $numero ? 'V-'.str_pad((string) $numero, 6, '0', STR_PAD_LEFT) : null;
    }
}
