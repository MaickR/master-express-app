<?php

namespace App\Http\Middleware;

use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;

class VerificarSolicitudComercial extends PreventRequestForgery
{
    protected function hasValidOrigin($request): bool
    {
        // La cola conserva el token de la sesión verificada antes del POST.
        // Otra pestaña del mismo origen puede haber cambiado la cookie desde entonces.
        if ($request->is('api/comercial/ventas', 'api/comercial/ventas/*', 'api/comercial/gastos/*/pago', 'api/mi-perfil/contrasena', 'api/mi-perfil/contrasena/codigo', 'api/mi-perfil/contrasena-inicial', 'api/mi-perfil/identificador')) {
            return false;
        }

        return parent::hasValidOrigin($request);
    }
}
