<?php

namespace App\Http\Requests;

use App\Servicios\Nit;
use InvalidArgumentException;

final class ReglasDeContacto
{
    /** Al menos una letra y nada que parezca código o una fórmula de Excel. */
    public const NOMBRE_DE_PERSONA = '/\A[^<>={}]*\p{L}[^<>={}]*\z/u';

    public static function correo(): array
    {
        return ['bail', 'required', 'string', 'email:rfc', 'max:254'];
    }

    public static function nombre(int $maximo = 150, string $requisito = 'required'): array
    {
        return ['bail', $requisito, 'string', 'max:'.$maximo, "regex:/\\A\\p{L}[\\p{L}\\p{M}\\p{Zs}\\p{Pd}.‘’']*\\z/u"];
    }

    /** Diez dígitos. Antes de validar, la solicitud pasa por `Celular::normalizar`. */
    public static function telefono(bool $obligatorio = true): array
    {
        return ['bail', $obligatorio ? 'required' : 'nullable', 'string', 'regex:/\A[0-9]{10}\z/'];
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
