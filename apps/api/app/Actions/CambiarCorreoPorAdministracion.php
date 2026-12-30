<?php

namespace App\Actions;

use App\Actions\Autenticacion\CorreoVigente;
use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\RevocarSesiones;
use App\Jobs\AvisarCambioDeCorreo;
use App\Models\EventoDeCuenta;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

/** La persona perdió su correo y no puede recibir el código. Administración lo cambia con un motivo y sus sesiones se cierran. */
class CambiarCorreoPorAdministracion
{
    public function __construct(private readonly CorreoInterno $correos, private readonly DesafioDeCorreo $desafios, private readonly RevocarSesiones $revocar) {}

    public function ejecutar(User $administrador, int $cuentaId, string $correo, string $motivo): void
    {
        try {
            $anterior = DB::transaction(function () use ($administrador, $cuentaId, $correo, $motivo): string {
                Rol::query()->where('codigo', 'administrador')->lockForUpdate()->firstOrFail();
                $actor = User::query()->lockForUpdate()->findOrFail($administrador->id);
                abort_if($actor->version_sesion !== $administrador->version_sesion, 401, 'Tu sesión terminó.');
                Gate::forUser($actor)->authorize('gestionarCuentas', User::class);
                $cuenta = User::query()->lockForUpdate()->find($cuentaId);
                abort_unless($cuenta !== null, 404, 'Esa cuenta no existe.');
                abort_if($actor->is($cuenta), 409, 'Cambia tu correo desde Mi perfil.');
                abort_if($cuenta->principal, 409, 'La cuenta principal cambia su correo desde Mi perfil.');
                abort_if($cuenta->identificadorSinBuzon(), 409, 'Esta cuenta no usa un correo. Primero márcala con buzón.');
                abort_unless($cuenta->activa, 409, 'La cuenta está suspendida. Reactívala primero.');
                if ($cuenta->esInterna()) {
                    $this->correos->validar($correo, 'correo');
                }
                if (User::query()->where('email', $correo)->exists()) {
                    throw ValidationException::withMessages(['correo' => $correo === $cuenta->email ? 'Es el correo que ya tiene.' : 'Ese correo ya tiene una cuenta.']);
                }
                $anterior = $cuenta->email;
                Password::broker()->deleteToken($cuenta);
                foreach ([$anterior, $correo] as $direccion) {
                    $this->desafios->invalidar(DesafioDeCorreo::CAMBIO_CORREO, $direccion);
                    $this->desafios->invalidar(DesafioDeCorreo::CAMBIO_CONTRASENA, $direccion);
                    $this->desafios->invalidar(CorreoVigente::PROPOSITO, $direccion);
                }
                // Administración responde por la dirección: con ella la persona puede recuperar su contraseña.
                $cuenta->forceFill(['email' => $correo, 'email_verified_at' => now()]);
                $this->revocar->ejecutar($cuenta);
                EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $cuenta->id, 'accion' => 'corregir-correo', 'motivo' => $motivo]);

                return $anterior;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['correo' => 'Ese correo ya tiene una cuenta.']);
        }
        VincularGraduando::intentar($cuentaId);
        AvisarCambioDeCorreo::encolar($cuentaId, $anterior, AvisarCambioDeCorreo::ANTERIOR);
        AvisarCambioDeCorreo::encolar($cuentaId, $correo, AvisarCambioDeCorreo::NUEVO);
    }
}
