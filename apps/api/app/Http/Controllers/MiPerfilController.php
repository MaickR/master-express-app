<?php

namespace App\Http\Controllers;

use App\Actions\Autenticacion\CorreoVigente;
use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\RevocarSesiones;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Http\Middleware\VigenciaSesionRecordada;
use App\Http\Requests\CambiarContrasenaPropia;
use App\Http\Requests\CambiarCorreoPropio;
use App\Http\Requests\GuardarPerfil;
use App\Models\EventoDeCuenta;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

class MiPerfilController extends Controller
{
    public function show(Request $request)
    {
        Gate::authorize('editarPerfil', User::class);
        $cuenta = $request->user();

        return response()->json(['data' => [
            'nombre' => $cuenta->name, 'correo' => $cuenta->email,
            'roles' => $cuenta->roles()->orderBy('codigo')->pluck('codigo'),
            'activa' => $cuenta->activa, 'principal' => (bool) $cuenta->principal,
            'requiere_correo_actual' => $this->requiereCorreoActual($cuenta),
            'correo_verificado' => $cuenta->email_verified_at !== null,
        ]], headers: ['Cache-Control' => 'no-store']);
    }

    public function guardar(GuardarPerfil $request)
    {
        DB::transaction(function () use ($request): void {
            $cuenta = $this->bloquear($request);
            $cuenta->name = $request->validated('perfil.nombre');
            if ($cuenta->isDirty('name')) {
                $cuenta->saveOrFail();
                EventoDeCuenta::create(['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'editar-perfil']);
            }
        }, 3);

        return response()->noContent(headers: ['Cache-Control' => 'no-store']);
    }

    public function contrasena(CambiarContrasenaPropia $request, RevocarSesiones $revocar)
    {
        [$cuenta, $cambioInicial] = DB::transaction(function () use ($request, $revocar): array {
            $cuenta = $this->bloquear($request);
            // * Revalidar dentro del bloqueo evita competir con un restablecimiento.
            abort_unless(Hash::check($request->validated('clave.current_password'), $cuenta->password), 409);
            $nueva = $request->validated('clave.password');
            if (Hash::check($nueva, $cuenta->password)) {
                throw ValidationException::withMessages(['clave.password' => 'Elige una contraseña diferente.']);
            }
            $cuenta->password = $nueva;
            $cambioInicial = $cuenta->cambio_clave_pendiente;
            $cuenta->cambio_clave_pendiente = false;
            Password::broker()->deleteToken($cuenta);
            $revocar->ejecutar($cuenta);
            EventoDeCuenta::create(['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'cambiar-contrasena']);

            return [$cuenta, $cambioInicial];
        }, 3);

        if ($cambioInicial) {
            return $this->terminarSesion($request);
        }

        $guard = Auth::guard('web');
        $sesion = $request->session();
        $sesion->flush();
        Cookie::queue(Cookie::forget($guard->getRecallerName()));
        // El guard destruye el ID previo y genera un token CSRF al iniciar la sesión renovada.
        $guard->login($cuenta);
        VigenciaSesionRecordada::registrarVersion($sesion, $cuenta);

        return response()->noContent(headers: ['Cache-Control' => 'no-store']);
    }

    public function solicitarCorreoVigente(CambiarCorreoPropio $request, CorreoVigente $vigente)
    {
        DB::transaction(function () use ($request, $vigente): void {
            $cuenta = $this->bloquear($request);
            abort_unless($this->requiereCorreoActual($cuenta), 409);
            $this->reautenticarCorreo($request, $cuenta);
            $correo = $request->validated('email');
            $this->verificarDisponibilidad($correo);
            $vigente->solicitar($cuenta, $correo);
        }, 3);

        return response()->noContent(202, ['Cache-Control' => 'no-store']);
    }

    public function solicitarCorreo(CambiarCorreoPropio $request, DesafioDeCorreo $desafios, TransporteDeCorreoSeguro $transporte, CorreoVigente $vigente)
    {
        $correo = $request->validated('email');
        $error = DB::transaction(function () use ($request, $desafios, $transporte, $vigente, $correo): ?ValidationException {
            $cuenta = $this->bloquear($request);
            $this->reautenticarCorreo($request, $cuenta);
            $this->verificarDisponibilidad($correo);
            abort_unless($transporte->habilitar($correo), 503);
            $emitir = fn () => $desafios->solicitar(DesafioDeCorreo::CAMBIO_CORREO, $correo, $this->contextoCorreo($request, $cuenta), 'cambio-correo');
            if (! $this->requiereCorreoActual($cuenta)) {
                $emitir();

                return null;
            }
            $codigo = $request->validated('codigo_actual');
            if ($codigo === null) {
                return ValidationException::withMessages(['codigo_actual' => 'Ingresa el código del correo actual.']);
            }
            try {
                $vigente->autorizar($cuenta, $correo, $codigo, $emitir);
            } catch (ValidationException $error) {
                // La transacción conserva los intentos fallidos del buzón vigente.
                return ValidationException::withMessages(['codigo_actual' => $error->getMessage()]);
            }

            return null;
        }, 3);
        if ($error !== null) {
            throw $error;
        }

        return response()->noContent(202, ['Cache-Control' => 'no-store']);
    }

    public function confirmarCorreo(CambiarCorreoPropio $request, DesafioDeCorreo $desafios, RevocarSesiones $revocar)
    {
        $correo = $request->validated('email');
        try {
            $error = DB::transaction(function () use ($request, $desafios, $revocar, $correo): ?ValidationException {
                $cuenta = $this->bloquear($request);
                abort_if($cuenta->cambio_clave_pendiente, 403);
                $contexto = $this->contextoCorreo($request, $cuenta);
                try {
                    $desafios->confirmar(DesafioDeCorreo::CAMBIO_CORREO, $correo, $contexto, $request->validated('codigo'));
                } catch (ValidationException $error) {
                    // Conservar el intento fallido al cerrar la transacción.
                    return $error;
                }
                $desafios->usarVerificacion(DesafioDeCorreo::CAMBIO_CORREO, $correo, $contexto, function () use ($cuenta, $correo, $revocar): void {
                    $this->verificarDisponibilidad($correo);
                    Password::broker()->deleteToken($cuenta);
                    $cuenta->forceFill(['email' => $correo, 'email_verified_at' => now()]);
                    $revocar->ejecutar($cuenta);
                    EventoDeCuenta::create(['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'cambiar-correo']);
                }, fn () => abort(409, 'El código ya se utilizó.'));

                return null;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Ese correo ya está en uso.']);
        }
        if ($error !== null) {
            throw $error;
        }

        return $this->terminarSesion($request);
    }

    private function requiereCorreoActual(User $cuenta): bool
    {
        return ! $cuenta->principal && $cuenta->esInterna();
    }

    private function reautenticarCorreo(Request $request, User $cuenta): void
    {
        abort_if($cuenta->cambio_clave_pendiente, 403);
        abort_unless(Hash::check($request->validated('current_password'), $cuenta->password), 409);
    }

    private function verificarDisponibilidad(string $correo): void
    {
        if (User::query()->where('email', $correo)->exists()) {
            throw ValidationException::withMessages(['email' => 'Ese correo ya está en uso.']);
        }
    }

    private function contextoCorreo(Request $request, User $cuenta): string
    {
        return implode('|', [$request->session()->getId(), $cuenta->id, $cuenta->version_sesion]);
    }

    private function terminarSesion(Request $request)
    {
        Auth::guard('web')->logoutCurrentDevice();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent(headers: ['Cache-Control' => 'no-store']);
    }

    private function bloquear(Request $request): User
    {
        $cuenta = User::query()->lockForUpdate()->findOrFail($request->user()->id);
        abort_if($cuenta->version_sesion !== $request->user()->version_sesion, 401);
        Gate::forUser($cuenta)->authorize('editarPerfil', User::class);

        return $cuenta;
    }
}
