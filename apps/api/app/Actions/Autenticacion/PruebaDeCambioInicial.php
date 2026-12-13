<?php

namespace App\Actions\Autenticacion;

use App\Models\User;
use Illuminate\Session\Store;

final class PruebaDeCambioInicial
{
    private const string CLAVE = 'prueba_de_cambio_inicial';

    public static function registrar(Store $sesion, User $cuenta): void
    {
        $sesion->put(self::CLAVE, [
            'cuenta' => $cuenta->id,
            'sesion' => $sesion->getId(),
            'version' => $cuenta->version_sesion,
            'vence' => now()->addMinutes(10)->timestamp,
        ]);
    }

    public static function vigente(Store $sesion, User $cuenta): bool
    {
        $prueba = $sesion->get(self::CLAVE);

        return is_array($prueba)
            && $prueba['cuenta'] === $cuenta->id
            && $prueba['sesion'] === $sesion->getId()
            && $prueba['version'] === $cuenta->version_sesion
            && $prueba['vence'] > now()->timestamp;
    }
}
