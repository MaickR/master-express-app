<?php

namespace App\Servicios;

use Illuminate\Support\Str;

/** Reconoce a la misma persona escrita distinto: sin tildes, en otro orden, con un nombre de menos o con una letra cambiada. */
final class NombresParecidos
{
    public static function coinciden(string $uno, string $otro): bool
    {
        [$a, $b] = [self::palabras($uno), self::palabras($otro)];
        [$corto, $largo] = count($a) <= count($b) ? [$a, $b] : [$b, $a];
        if (count($corto) < 2) {
            return $a === $b;
        }
        foreach ($corto as $palabra) {
            $pareja = null;
            foreach ($largo as $indice => $candidata) {
                if ($palabra === $candidata || (min(strlen($palabra), strlen($candidata)) >= 5 && levenshtein($palabra, $candidata) === 1)) {
                    $pareja = $indice;
                    break;
                }
            }
            if ($pareja === null) {
                return false;
            }
            unset($largo[$pareja]);
        }

        return true;
    }

    /** @return list<string> */
    private static function palabras(string $nombre): array
    {
        $limpio = Str::lower(Str::ascii($nombre));

        return array_values(array_filter(preg_split('/[^a-z]+/', $limpio) ?: [], fn (string $una): bool => $una !== '' && ! in_array($una, ['de', 'del', 'la', 'las', 'los', 'y'], true)));
    }
}
