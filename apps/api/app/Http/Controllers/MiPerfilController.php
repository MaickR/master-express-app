<?php

namespace App\Http\Controllers;

use App\Actions\Autenticacion\CambiarIdentificadorInterno;
use App\Actions\Autenticacion\CorreoVigente;
use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\PruebaDeCambioInicial;
use App\Actions\Autenticacion\PruebaDeIdentidad;
use App\Actions\Autenticacion\RevocarSesiones;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Actions\CorreoInterno;
use App\Actions\VincularGraduando;
use App\Http\Middleware\VigenciaSesionRecordada;
use App\Http\Requests\CambiarContrasenaPropia;
use App\Http\Requests\CambiarCorreoPropio;
use App\Http\Requests\CambiarIdentificadorPropio;
use App\Http\Requests\GuardarPerfil;
use App\Jobs\AvisarCambioDeCorreo;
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
            'nombres' => $cuenta->nombres, 'apellidos' => $cuenta->apellidos,
            'puede_editar_nombre' => ! $cuenta->roles()->whereNotIn('codigo', User::ROLES_INTERNOS)->exists(),
            'roles' => $cuenta->roles()->orderBy('codigo')->pluck('codigo'),
            'activa' => $cuenta->activa, 'principal' => (bool) $cuenta->principal,
            'correo_verificado' => $cuenta->email_verified_at !== null,
            'identificador_sin_buzon' => $cuenta->identificadorSinBuzon(),
            'prueba_vigente' => PruebaDeIdentidad::vigente($request->session(), $cuenta),
        ]], headers: ['Cache-Control' => 'no-store']);
    }

    public function guardar(GuardarPerfil $request)
    {
        DB::transaction(function () use ($request): void {
            $cuenta = $this->bloquear($request);
            abort_if($cuenta->roles()->whereNotIn('codigo', User::ROLES_INTERNOS)->exists(), 403);
            $cuenta->asignarNombreInterno($request->validated('perfil'), 'perfil');
            if ($cuenta->isDirty(['name', 'nombres', 'apellidos'])) {
                $cuenta->saveOrFail();
                EventoDeCuenta::create(['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'editar-perfil']);
            }
        }, 3);

        return response()->noContent(headers: ['Cache-Control' => 'no-store']);
    }

    /** El código va al correo de la cuenta. Nadie escribe aquí la contraseña actual. */
    public function solicitarCodigoDeContrasena(Request $request, DesafioDeCorreo $desafios, TransporteDeCorreoSeguro $transporte)
    {
        DB::transaction(function () use ($request, $desafios, $transporte): void {
            $cuenta = $this->bloquear($request, 'editarCuentaPropia');
            abort_if($cuenta->cambio_clave_pendiente, 403, 'Cambia tu contraseña temporal para continuar.');
            abort_if($cuenta->identificadorSinBuzon(), 409, 'Esta cuenta no tiene un correo donde recibir el código. Pide a Administración una contraseña temporal.');
            abort_unless($transporte->habilitar($cuenta->email), 503);
            $desafios->solicitar(DesafioDeCorreo::CAMBIO_CONTRASENA, $cuenta->email, $this->contextoCorreo($request, $cuenta), 'cambio-correo');
        }, 3);

        return response()->noContent(202, ['Cache-Control' => 'no-store']);
    }

    public function contrasena(CambiarContrasenaPropia $request, RevocarSesiones $revocar, DesafioDeCorreo $desafios)
    {
        $inicial = $request->routeIs('perfil.contrasena-inicial');
        $cuenta = DB::transaction(function () use ($request, $revocar, $inicial, $desafios): User|ValidationException {
            $cuenta = $this->bloquear($request, 'editarCuentaPropia');
            abort_unless($inicial === $cuenta->cambio_clave_pendiente, 409, 'El paso de actualización ya cambió. Recarga para continuar.');
            // * Revalidar dentro del bloqueo evita competir con un restablecimiento.
            if ($inicial) {
                abort_unless(PruebaDeCambioInicial::vigente($request->session(), $cuenta), 409,
                    'Venció la comprobación de tu contraseña temporal. Cierra sesión y vuelve a ingresar.');
            } elseif ($cuenta->identificadorSinBuzon()) {
                $this->exigirIngresoReciente($request, $cuenta);
            }
            $nueva = $request->validated('clave.password');
            if (Hash::check($nueva, $cuenta->password)) {
                throw ValidationException::withMessages(['clave.password' => 'Elige una contraseña diferente.']);
            }
            if (! $inicial && ! $cuenta->identificadorSinBuzon()) {
                $contexto = $this->contextoCorreo($request, $cuenta);
                try {
                    $desafios->confirmar(DesafioDeCorreo::CAMBIO_CONTRASENA, $cuenta->email, $contexto, (string) $request->validated('clave.codigo'));
                } catch (ValidationException) {
                    // La transacción se cierra para conservar el intento fallido.
                    return ValidationException::withMessages(['clave.codigo' => 'El código es incorrecto o venció. Revísalo o pide otro.']);
                }
                $desafios->usarVerificacion(DesafioDeCorreo::CAMBIO_CONTRASENA, $cuenta->email, $contexto, fn () => null, fn () => abort(409, 'El código ya se utilizó.'));
            }
            $cuenta->password = Hash::make($nueva);
            $cuenta->cambio_clave_pendiente = false;
            Password::broker()->deleteToken($cuenta);
            $revocar->ejecutar($cuenta);
            EventoDeCuenta::create(['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'cambiar-contrasena']);

            return $cuenta;
        }, 3);
        if ($cuenta instanceof ValidationException) {
            throw $cuenta;
        }

        return $this->renovarSesionActual($request, $cuenta);
    }

    public function cambiarIdentificador(CambiarIdentificadorPropio $request, CambiarIdentificadorInterno $cambio, CorreoInterno $correos)
    {
        try {
            $cuenta = DB::transaction(function () use ($request, $cambio, $correos): User {
                $cuenta = $this->bloquear($request);
                abort_if($cuenta->cambio_clave_pendiente, 403, 'Cambia tu contraseña temporal para continuar.');
                $this->exigirIngresoReciente($request, $cuenta);
                $correo = $request->validated('email');
                $correos->validar($correo, 'email');
                $cambio->ejecutar($cuenta, $correo);

                return $cuenta->fresh();
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Ese identificador ya está en uso.']);
        }

        return $this->renovarSesionActual($request, $cuenta);
    }

    public function solicitarCorreoVigente(CambiarCorreoPropio $request, CorreoVigente $vigente)
    {
        DB::transaction(function () use ($request, $vigente): void {
            $cuenta = $this->bloquear($request, 'editarCuentaPropia');
            $this->exigirBuzon($cuenta);
            $correo = $request->validated('email');
            $this->verificarDestino($cuenta, $correo);
            $vigente->solicitar($cuenta, $correo);
        }, 3);

        return response()->noContent(202, ['Cache-Control' => 'no-store']);
    }

    public function solicitarCorreo(CambiarCorreoPropio $request, DesafioDeCorreo $desafios, TransporteDeCorreoSeguro $transporte, CorreoVigente $vigente)
    {
        $correo = $request->validated('email');
        $error = DB::transaction(function () use ($request, $desafios, $transporte, $vigente, $correo): ?ValidationException {
            $cuenta = $this->bloquear($request, 'editarCuentaPropia');
            $this->exigirBuzon($cuenta);
            $this->verificarDestino($cuenta, $correo);
            abort_unless($transporte->habilitar($correo), 503);
            $emitir = fn () => $desafios->solicitar(DesafioDeCorreo::CAMBIO_CORREO, $correo, $this->contextoCorreo($request, $cuenta), 'cambio-correo');
            try {
                $vigente->autorizar($cuenta, $correo, $request->validated('codigo_actual'), $emitir);
            } catch (ValidationException) {
                // La transacción conserva los intentos fallidos del buzón vigente.
                return ValidationException::withMessages(['codigo_actual' => 'El código es incorrecto o venció. Revísalo o pide otro.']);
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
        $anterior = $request->user()->email;
        try {
            $cuenta = DB::transaction(function () use ($request, $desafios, $revocar, $correo): User|ValidationException {
                $cuenta = $this->bloquear($request, 'editarCuentaPropia');
                $this->exigirBuzon($cuenta);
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
                    VincularGraduando::intentar($cuenta->id);
                }, fn () => abort(409, 'El código ya se utilizó.'));

                return $cuenta;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Ese correo ya está en uso.']);
        }
        if ($cuenta instanceof ValidationException) {
            throw $cuenta;
        }
        AvisarCambioDeCorreo::encolar($cuenta->id, $anterior, AvisarCambioDeCorreo::ANTERIOR);

        return $this->renovarSesionActual($request, $cuenta);
    }

    private function renovarSesionActual(Request $request, User $cuenta)
    {
        $guard = Auth::guard('web');
        $sesion = $request->session();
        $sesion->flush();
        Cookie::queue(Cookie::forget($guard->getRecallerName()));
        // El guard destruye el ID previo y genera un token CSRF al iniciar la sesión renovada.
        $guard->login($cuenta);
        VigenciaSesionRecordada::registrarVersion($sesion, $cuenta);
        PruebaDeIdentidad::registrar($sesion, $cuenta);

        return response()->noContent(headers: ['Cache-Control' => 'no-store']);
    }

    public function guia(Request $request)
    {
        $datos = $request->validate([
            'rol' => ['required', 'in:administrador,colaborador,vendedor,finanzas,inventario,graduando,institucion'],
            'cuenta' => ['required', 'integer', 'min:1'],
        ]);
        $rol = $datos['rol'];
        $cuenta = $request->user();
        // La cuenta que abrió la guía debe ser la de la sesión. Nunca marca la guía de otra persona.
        abort_unless((int) $datos['cuenta'] === $cuenta->id, 409, 'La sesión cambió antes de guardar la guía.');
        abort_unless(in_array($rol, $cuenta->codigosDeSesion(), true), 403);
        DB::table('guias_rol')->insertOrIgnore(['user_id' => $cuenta->id, 'rol' => $rol, 'vista_en' => now()]);

        return response()->noContent(headers: ['Cache-Control' => 'no-store']);
    }

    /** Sin buzón no hay código: sirve haber entrado hace menos de diez minutos. */
    private function exigirIngresoReciente(Request $request, User $cuenta): void
    {
        abort_unless(PruebaDeIdentidad::vigente($request->session(), $cuenta), 409, 'Por seguridad, cierra sesión, vuelve a entrar y haz el cambio enseguida.');
    }

    private function exigirBuzon(User $cuenta): void
    {
        abort_if($cuenta->identificadorSinBuzon(), 409, 'Esta cuenta usa un identificador sin buzón. Cámbialo con «Cambiar identificador».');
    }

    private function verificarDestino(User $cuenta, string $correo): void
    {
        abort_if($cuenta->cambio_clave_pendiente, 403);
        if ($correo === $cuenta->email) {
            throw ValidationException::withMessages(['email' => 'Es el correo que ya tienes. Escribe el nuevo.']);
        }
        // Un graduando no sabe si otro correo tiene cuenta: a ese buzón le llega el aviso y la pantalla responde igual.
        if ($cuenta->codigosDeAcceso() !== []) {
            $this->verificarDisponibilidad($correo);
        }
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

    private function bloquear(Request $request, string $permiso = 'editarPerfil'): User
    {
        $cuenta = User::query()->lockForUpdate()->findOrFail($request->user()->id);
        abort_if($cuenta->version_sesion !== $request->user()->version_sesion, 401);
        Gate::forUser($cuenta)->authorize($permiso, User::class);

        return $cuenta;
    }
}
