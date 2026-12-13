<?php

namespace App\Http\Requests;

use Illuminate\Http\Request;

final class NombreDeCuenta
{
    public const int MAXIMO_POR_CAMPO = 127;

    public static function reglas(string $grupo, array $condiciones = []): array
    {
        $parte = [
            ...$condiciones,
            ...ReglasDeContacto::nombre(self::MAXIMO_POR_CAMPO, 'required_without:'.$grupo.'.nombre'),
        ];

        return [
            $grupo.'.nombres' => $parte,
            $grupo.'.apellidos' => $parte,
            $grupo.'.nombre' => [...$condiciones,
                'required_without_all:'.$grupo.'.nombres,'.$grupo.'.apellidos',
                'prohibits:'.$grupo.'.nombres,'.$grupo.'.apellidos',
                'string', 'max:255', 'not_regex:/[\p{Cc}\p{Cf}]/u',
            ],
        ];
    }

    public static function entrada(Request $solicitud, array $datos): array
    {
        // Conserva controles de la entrada JSON para que la validación pueda rechazarlos.
        $original = $solicitud->isJson() ? json_decode($solicitud->getContent(), true) : [];
        foreach (['nombres', 'apellidos'] as $campo) {
            if (is_string($original[$campo] ?? null)) {
                $valor = preg_replace('/\A\p{Zs}+|\p{Zs}+\z/u', '', $original[$campo]);
                $datos[$campo] = $valor === '' ? null : $valor;
            }
        }

        return $datos;
    }
}
