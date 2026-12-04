<?php

namespace App\Http\Requests;

final class ContrasenaDeCuenta
{
    public static function reglas(): array
    {
        return ['bail', 'required', 'string', 'min:12', function ($campo, #[\SensitiveParameter] $valor, $fallar): void {
            if (strlen($valor) > 72 || str_contains($valor, "\0")) {
                $fallar('Tu contraseña es demasiado larga o contiene caracteres no válidos.');
            }
        }];
    }
}
