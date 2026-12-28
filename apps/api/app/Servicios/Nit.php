<?php

namespace App\Servicios;

use InvalidArgumentException;

/** El NIT se guarda como número solo. El dígito de verificación se calcula y nunca se guarda. */
final class Nit
{
    private const array PESOS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43];

    public const string LETRAS = 'El NIT solo lleva números.';

    public const string CORTO = 'Al NIT le faltan números. Escríbelo con o sin puntos y guion.';

    public const string LARGO = 'El NIT tiene números de más. Revísalo.';

    public static function digito(string $numero): int
    {
        $suma = 0;
        foreach (array_reverse(str_split($numero)) as $posicion => $cifra) {
            $suma += (int) $cifra * self::PESOS[$posicion];
        }
        $resto = $suma % 11;

        return $resto < 2 ? $resto : 11 - $resto;
    }

    /**
     * Devuelve el número solo. Diez dígitos sin guion se leen como nueve más el de verificación.
     *
     * @throws InvalidArgumentException con el mensaje que se le muestra a la persona.
     */
    public static function normalizar(string $entrada): string
    {
        $limpio = preg_replace('/[.\s]/u', '', $entrada) ?? '';
        if (preg_match('/\A[0-9]+(?:-[0-9]?)?\z/', $limpio) !== 1) {
            throw new InvalidArgumentException(preg_match('/\A[0-9-]+\z/', $limpio) === 1 ? self::LARGO : self::LETRAS);
        }
        [$numero, $digito] = array_pad(explode('-', $limpio), 2, '');
        $numero = ltrim($numero, '0');
        if ($digito === '' && strlen($numero) === 10) {
            [$numero, $digito] = [substr($numero, 0, 9), $numero[9]];
        }
        if (strlen($numero) < 8) {
            throw new InvalidArgumentException(self::CORTO);
        }
        if (strlen($numero) > 10) {
            throw new InvalidArgumentException(self::LARGO);
        }
        $correcto = self::digito($numero);
        if ($digito !== '' && (int) $digito !== $correcto) {
            throw new InvalidArgumentException("El último número no corresponde. Debería ser {$correcto}.");
        }

        return $numero;
    }

    public static function mostrar(?string $numero): ?string
    {
        if ($numero === null || preg_match('/\A[0-9]{1,10}\z/', $numero) !== 1) {
            return $numero;
        }

        return number_format((int) $numero, 0, '', '.').'-'.self::digito($numero);
    }
}
