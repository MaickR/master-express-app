<?php

namespace App\Servicios;

final class DocumentoDeIdentidad
{
    /** Códigos de dos letras de graduandos. PT es el Permiso por Protección Temporal (PPT). */
    public const array TIPOS = ['CC', 'TI', 'CE', 'PA', 'PT'];

    /** Las cuentas guardan el nombre completo del tipo y los graduandos su código. Este es el único lugar donde se traducen. */
    public const array DE_CUENTA = [
        'cedula_ciudadania' => 'CC', 'tarjeta_identidad' => 'TI', 'cedula_extranjeria' => 'CE', 'pasaporte' => 'PA', 'ppt' => 'PT',
    ];

    public const string MENSAJE_TIPO = 'Selecciona cédula, tarjeta de identidad, cédula de extranjería, pasaporte o PPT junto con el número.';

    public const string MENSAJE_NUMERO = 'Escribe el documento sin puntos: de 1 a 30 dígitos. El pasaporte también admite letras.';

    public static function codigoDeCuenta(?string $tipo): ?string
    {
        return self::DE_CUENTA[$tipo ?? ''] ?? null;
    }

    /** El pasaporte es el único que admite letras. */
    public static function numeroValido(?string $tipo, string $numero): bool
    {
        return preg_match($tipo === 'PA' ? '/\A[A-Z0-9]{1,30}\z/' : '/\A[0-9]{1,30}\z/', $numero) === 1;
    }

    /** @return \Closure(string, mixed, \Closure): void */
    public static function reglaNumero(?string $tipo): \Closure
    {
        return function (string $campo, mixed $valor, \Closure $fallar) use ($tipo): void {
            if (! is_string($valor) || ! self::numeroValido($tipo, $valor)) {
                $fallar(self::MENSAJE_NUMERO);
            }
        };
    }

    /** Solo los últimos cuatro, y ninguno si el número es tan corto que quedaría completo. */
    public static function terminacion(?string $numero): ?string
    {
        return $numero === null ? null : (strlen($numero) > 4 ? substr($numero, -4) : '');
    }
}
