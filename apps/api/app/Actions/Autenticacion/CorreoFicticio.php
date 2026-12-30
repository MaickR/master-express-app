<?php

namespace App\Actions\Autenticacion;

/** La única regla que dice qué correos son inventados: en local se quedan en el buzón del equipo y en producción se rechazan. */
final class CorreoFicticio
{
    /** El buzón repite esta lista en scripts/correo-de-pruebas.mjs. tests/correo-de-pruebas.mjs comprueba que sean iguales. */
    public const array DOMINIOS = ['example.invalid', 'equipo.masterexpress.com.co', 'personas.masterexpress.com.co'];

    /** Compara el dominio completo: un subdominio o un nombre parecido no cuenta. */
    public static function es(string $correo): bool
    {
        $arroba = strrpos($correo, '@');

        return $arroba !== false && in_array(strtolower(substr($correo, $arroba + 1)), self::DOMINIOS, true);
    }
}
