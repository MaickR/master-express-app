<?php

namespace App\Actions\Autenticacion;

use App\Http\Middleware\VigenciaSesionRecordada;
use App\Models\User;
use Closure;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Http\Requests\LoginRequest;

class IntentarAcceso
{
    public function handle(LoginRequest $request, Closure $next): mixed
    {
        $guard = Auth::guard('web');
        abort_if($guard->check(), 409, 'Ya hay una sesión activa.');

        $request->validate(['email' => ['max:255'], 'password' => ['max:255'], 'remember' => ['sometimes', 'boolean']]);
        $recordar = $request->boolean('remember');
        $duracion = config('auth.duracion_recuerdo');
        $guard->setRememberDuration($duracion);

        [$autenticado, $recordar] = DB::transaction(function () use ($guard, $request, $recordar): array {
            // Serializa la emisión de credenciales de sesión con la revocación.
            $cuenta = User::query()->where('email', $request->input('email'))->lockForUpdate()
                ->first(['id', 'cambio_clave_pendiente']);
            $recordar = $recordar && $cuenta !== null && ! $cuenta->cambio_clave_pendiente;

            $autenticado = $guard->attemptWhen(
                $request->only('email', 'password'),
                fn (User $usuario): bool => $usuario->activa && $usuario->codigosDeSesion() !== [],
                $recordar,
            );

            return [$autenticado, $recordar];
        });

        if (! $autenticado) {
            throw ValidationException::withMessages(['email' => 'Las credenciales no permiten iniciar sesión.']);
        }

        VigenciaSesionRecordada::registrarVersion($request->session(), $guard->user());

        if ($recordar) {
            $vence = now()->addMinutes($duracion)->timestamp;
            $request->session()->put(VigenciaSesionRecordada::VENCIMIENTO, $vence);
            $cookie = Cookie::queued($guard->getRecallerName());
            // Laravel cifra el vencimiento junto con los tres segmentos del recaller.
            Cookie::queue($cookie->withValue($cookie->getValue().'|'.$vence));
        }

        $respuesta = $next($request);
        // Fortify ya rotó el identificador. Un recuerdo de sesión no pasa por este paso.
        PruebaDeIdentidad::registrar($request->session(), $guard->user());
        if ($guard->user()->cambio_clave_pendiente) {
            PruebaDeCambioInicial::registrar($request->session(), $guard->user());
        }

        return $respuesta;
    }
}
