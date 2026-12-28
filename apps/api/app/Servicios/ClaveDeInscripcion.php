<?php

namespace App\Servicios;

/** Clave de comparación. No modifica el nombre guardado ni fusiona inscripciones. */
class ClaveDeInscripcion
{
    public function plegar(string $valor, ?bool $conNormalizador = null): string
    {
        $limpio = preg_replace('/\s+/u', ' ', trim($valor)) ?? '';
        $limpio = mb_strtolower($limpio, 'UTF-8');
        $usar = $conNormalizador ?? class_exists(\Normalizer::class);
        if ($usar && class_exists(\Normalizer::class)) {
            $descompuesto = \Normalizer::normalize($limpio, \Normalizer::FORM_D);
            if (is_string($descompuesto)) {
                return preg_replace('/\p{Mn}/u', '', $descompuesto) ?? $limpio;
            }
        }

        return strtr($limpio, [
            'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n',
        ]);
    }

    public function par(string $nombre, string $programa): string
    {
        $nombre = $this->plegar($nombre);
        $programa = $this->plegar($programa);

        return strlen($nombre).':'.$nombre."\n".strlen($programa).':'.$programa;
    }
}
