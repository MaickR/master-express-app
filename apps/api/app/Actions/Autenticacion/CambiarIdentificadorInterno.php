<?php

namespace App\Actions\Autenticacion;

use App\Models\EventoDeCuenta;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

final class CambiarIdentificadorInterno
{
    public function __construct(private DesafioDeCorreo $desafios, private RevocarSesiones $revocar) {}

    // La operación llamante mantiene la cuenta bloqueada dentro de la transacción.
    public function ejecutar(User $cuenta, string $correo): void
    {
        abort_unless($cuenta->identificadorSinBuzon(), 409, 'Esta cuenta conserva la verificación de su correo.');
        if ($correo === $cuenta->email) {
            throw ValidationException::withMessages(['email' => 'El identificador es el mismo.']);
        }
        if (User::query()->where('email', $correo)->whereKeyNot($cuenta->id)->exists()) {
            throw ValidationException::withMessages(['email' => 'Ese identificador ya está en uso.']);
        }

        $anterior = $cuenta->email;
        Password::broker()->deleteToken($cuenta);
        foreach ([$anterior, $correo] as $direccion) {
            $this->desafios->invalidar(DesafioDeCorreo::CAMBIO_CORREO, $direccion);
            $this->desafios->invalidar(DesafioDeCorreo::CAMBIO_CONTRASENA, $direccion);
            $this->desafios->invalidar(CorreoVigente::PROPOSITO, $direccion);
        }
        $cuenta->forceFill(['email' => $correo, 'email_verified_at' => null]);
        try {
            $this->revocar->ejecutar($cuenta);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Ese identificador ya está en uso.']);
        }
        Password::broker()->deleteToken($cuenta);
        EventoDeCuenta::create([
            'actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'cambiar-identificador',
        ]);
    }
}
