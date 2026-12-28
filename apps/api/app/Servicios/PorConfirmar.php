<?php

namespace App\Servicios;

use Illuminate\Http\Exceptions\HttpResponseException;

/** Detiene una escritura válida que la persona debe confirmar antes de repetirla. El código le dice a la pantalla qué preguntar. */
final class PorConfirmar
{
    /** @param array<string, mixed> $datos */
    public static function pedir(string $codigo, string $mensaje, array $datos = []): never
    {
        throw new HttpResponseException(response()->json(
            ['message' => $mensaje, 'codigo' => $codigo] + $datos, 409, ['Cache-Control' => 'no-store'],
        ));
    }
}
