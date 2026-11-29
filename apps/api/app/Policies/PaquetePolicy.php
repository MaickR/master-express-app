<?php

namespace App\Policies;

use App\Models\User;
use Illuminate\Auth\Access\Response;
use Illuminate\Support\Facades\Schema;

class PaquetePolicy
{
    public function viewAny(User $actor): Response
    {
        if (! $actor->activa || $actor->cambio_clave_pendiente
            || ! array_intersect(['administrador', 'colaborador', 'vendedor'], $actor->codigosDeAcceso())) {
            return Response::deny('Tu cuenta no tiene acceso al catálogo de paquetes.');
        }

        return config('catalogo.habilitado') && Schema::hasTable('paquetes')
            ? Response::allow()
            : Response::denyWithStatus(503, 'El catálogo de paquetes todavía no está disponible.');
    }

    public function create(User $actor): Response
    {
        if (! in_array('administrador', $actor->codigosDeAcceso(), true)) {
            return Response::deny('Tu cuenta no puede modificar paquetes.');
        }

        return $this->viewAny($actor);
    }

    public function update(User $actor): Response
    {
        return $this->create($actor);
    }
}
