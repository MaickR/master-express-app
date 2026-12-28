<?php

namespace App\Http\Requests;

use App\Servicios\Nit;
use InvalidArgumentException;

final class ReglasDeContacto
{
    public static function correo(): array
    {
        return ['bail', 'required', 'string', 'email:rfc', 'max:254'];
    }

    public static function nombre(int $maximo = 150, string $requisito = 'required'): array
    {
        return ['bail', $requisito, 'string', 'max:'.$maximo, "regex:/\\A\\p{L}[\\p{L}\\p{M}\\p{Zs}\\p{Pd}.‘’']*\\z/u"];
    }

    public static function telefono(): array
    {
        return ['bail', 'required', 'string', 'max:30', 'regex:/\A\+?[0-9\h().-]+\z/u',
            function ($campo, $valor, $fallar): void {
                $digitos = preg_match_all('/[0-9]/', (string) $valor);
                if ($digitos < 7 || $digitos > 15) {
                    $fallar('Ingresa entre 7 y 15 dígitos. Puedes incluir el indicativo.');
                }
            }];
    }

    /** Acepta puntos, espacios, guion y dígito final. El controlador guarda el número solo. */
    public static function nit(bool $obligatorio = true): array
    {
        return ['bail', $obligatorio ? 'required' : 'nullable', 'string', 'max:30',
            function (string $campo, mixed $valor, \Closure $fallar): void {
                try {
                    Nit::normalizar((string) $valor);
                } catch (InvalidArgumentException $error) {
                    $fallar($error->getMessage());
                }
            }];
    }

    public static function textoInstitucional(int $maximo, bool $obligatorio = true): array
    {
        return ['bail', $obligatorio ? 'required' : 'nullable', 'string', 'max:'.$maximo,
            "regex:/\\A[\\p{L}\\p{M}\\p{N}][\\p{L}\\p{M}\\p{N}\\p{Zs}\\p{Pd}.&'’(),]*\\z/u"];
    }
}
