<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerificarCuentaDeConsulta
{
    public function handle(Request $request, Closure $next): Response
    {
        foreach (['cuenta_consulta' => 'vendedor', 'cuenta_finanzas' => 'finanzas'] as $campo => $rol) {
            if (! $request->query->has($campo)) {
                continue;
            }
            $cuenta = $request->query->all()[$campo];
            $actor = $request->user();
            abort_unless($actor && $cuenta === (string) $actor->getKey()
                && in_array($rol, $actor->codigosDeSesion(), true), 403);
        }

        return $next($request);
    }
}
