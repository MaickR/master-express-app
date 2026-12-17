<?php

namespace App\Policies;

use App\Models\User;
use Illuminate\Auth\Access\Response;

class ConcesionTallerPolicy
{
    public function consultar(User $actor): Response
    {
        return $actor->puedeOperarTaller()
            ? Response::allow()
            : Response::deny('Tu cuenta no tiene acceso a Taller.');
    }

    public function administrar(User $actor): Response
    {
        return $actor->activa && in_array('administrador', $actor->codigosDeAcceso(), true)
            ? Response::allow()
            : Response::deny('Tu cuenta no puede conceder ceremonias de Taller.');
    }
}
