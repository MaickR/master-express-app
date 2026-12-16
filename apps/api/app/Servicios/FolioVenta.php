<?php

namespace App\Servicios;

use Illuminate\Support\Facades\DB;

/** Folio interno estable de una venta. No es talonario, factura ni referencia bancaria. */
final class FolioVenta
{
    public const DIGITOS = 6;

    public const PATRON = '/^(?:V-?)?(\d{1,10})$/i';

    /** Se llama dentro de la transacción de la venta: un rollback devuelve el número. */
    public static function reservar(): int
    {
        $fila = DB::table('secuencias')->where('nombre', 'venta')->lockForUpdate()->first();
        // Un folio asignado fuera de la secuencia nunca se vuelve a emitir.
        $maximo = (int) DB::table('ventas')->max('folio');
        $siguiente = max((int) ($fila->valor ?? 0), $maximo) + 1;
        if ($fila) {
            DB::table('secuencias')->where('nombre', 'venta')->update(['valor' => $siguiente]);
        } else {
            DB::table('secuencias')->insert(['nombre' => 'venta', 'valor' => $siguiente]);
        }

        return $siguiente;
    }

    public static function legible(?int $numero): ?string
    {
        return $numero ? 'V-'.str_pad((string) $numero, self::DIGITOS, '0', STR_PAD_LEFT) : null;
    }

    /** Misma representación que `legible`. LPAD no recorta números de más de seis cifras. */
    public static function sql(string $columna): string
    {
        return "CASE WHEN $columna IS NULL THEN NULL ELSE CONCAT('V-', LPAD($columna, GREATEST(".self::DIGITOS.", CHAR_LENGTH($columna)), '0')) END";
    }

    /** Acepta V-000003, v3 o 000003. Devuelve null si el texto no es un folio. */
    public static function interpretar(string $texto): ?int
    {
        return preg_match(self::PATRON, trim($texto), $partes) ? (int) $partes[1] : null;
    }
}
