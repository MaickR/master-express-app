<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerificarCuentaDeConsulta
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->query->has('cuenta_consulta')) {
            $cuenta = $request->query->all()['cuenta_consulta'];
            $actor = $request->user();
            abort_unless($actor && $cuenta === (string) $actor->getKey()
                && in_array('vendedor', $actor->codigosDeSesion(), true), 403);
        }

        return $next($request);
    }
}
