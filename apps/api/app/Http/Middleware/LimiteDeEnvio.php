<?php

namespace App\Http\Middleware;

use App\Servicios\AlmacenDeFotos;
use Illuminate\Http\Middleware\ValidatePostSize;

/** Una foto llega entera por PUT al almacén de este equipo. Lo demás conserva el límite de PHP. */
class LimiteDeEnvio extends ValidatePostSize
{
    protected function getPostMaxSize()
    {
        return request()->isMethod('PUT') && request()->is('api/almacen/subida') ? AlmacenDeFotos::MAXIMO_BYTES : parent::getPostMaxSize();
    }
}
