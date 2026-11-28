<?php

namespace App\Policies;

use App\Models\Gasto;
use App\Models\User;
use Illuminate\Auth\Access\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class GastoPolicy
{
    public function viewAny(User $actor): Response
    {
        if (! $actor->activa || $actor->cambio_clave_pendiente
            || ! in_array('administrador', $actor->codigosDeAcceso(), true)) {
            return Response::deny('Tu cuenta no tiene acceso a gastos.');
        }

        return config('gastos.habilitados') && DB::getDriverName() === 'mysql'
            && Schema::hasTable('gastos') && Schema::hasTable('auditoria_gastos')
            ? Response::allow()
            : Response::denyWithStatus(503, 'Los gastos todavía no están disponibles.');
    }

    public function view(User $actor, Gasto $gasto): Response
    {
        return $this->viewAny($actor);
    }

    public function create(User $actor): Response
    {
        return $this->viewAny($actor);
    }

    public function update(User $actor, Gasto $gasto): Response
    {
        return $this->view($actor, $gasto);
    }

    public function anular(User $actor, Gasto $gasto): Response
    {
        return $this->update($actor, $gasto);
    }
}
