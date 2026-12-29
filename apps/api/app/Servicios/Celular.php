<?php

namespace App\Servicios;

/** Celular de Colombia: diez dígitos. La misma regla en formularios, listados y correos. */
final class Celular
{
    public const string MENSAJE = 'Escribe los 10 dígitos del celular, sin espacios ni signos.';

    /** Quita espacios, signos y el +57. Lo que tenga letras se deja igual para que la regla lo rechace. */
    public static function normalizar(string $valor): string
    {
        if (preg_match('/\A[0-9\s\x{00A0}().+-]*\z/u', $valor) !== 1) {
            return $valor;
        }
        $digitos = preg_replace('/\D/', '', $valor) ?? '';

        return preg_match('/\A(?:00)?57(\d{10})\z/', $digitos, $partes) === 1 ? $partes[1] : $digitos;
    }

    public static function valido(string $valor): bool
    {
        return preg_match('/\A\d{10}\z/', $valor) === 1;
    }
}
