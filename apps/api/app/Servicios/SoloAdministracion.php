<?php

namespace App\Servicios;

use App\Models\User;
use Closure;
use Illuminate\Support\Facades\DB;

/** Lo que solo Administración puede ver y cambiar del portal del graduando. Cada lectura y cada escritura lo vuelve a revisar. */
final class SoloAdministracion
{
    public static function exigir(?User $actor): User
    {
        abort_unless($actor && $actor->activa && ! $actor->cambio_clave_pendiente && in_array('administrador', $actor->codigosDeAcceso(), true), 403);

        return $actor;
    }

    /** Escribe con la cuenta vigente. Dos administradores no se estorban: cada operación bloquea además lo que cambia. */
    public static function escribir(User $actor, Closure $cambio): mixed
    {
        return DB::transaction(function () use ($actor, $cambio): mixed {
            $vigente = User::query()->lockForUpdate()->find($actor->id);
            abort_if($vigente === null || $vigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');

            return $cambio(self::exigir($vigente));
        }, 3);
    }
}
