<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use RuntimeException;
use Throwable;

class EnviarEnlaceDeRecuperacion implements ShouldBeEncrypted, ShouldQueue
{
    use Dispatchable, Queueable;

    public int $tries = 1;

    public function __construct(private readonly string $correo) {}

    public function handle(): void
    {
        $transporte = app(TransporteDeCorreoSeguro::class);
        if (! $transporte->permiteDestinatario($this->correo)) {
            return;
        }

        $errorSeguro = 'No se pudo preparar el enlace de recuperación.';
        try {
            $entrega = DB::transaction(function () use ($transporte, &$errorSeguro): ?array {
                $usuario = User::query()->where('email', $this->correo)->lockForUpdate()->first();
                if (! $usuario?->puedeRecuperarContrasena()) {
                    return null;
                }

                $errorSeguro = 'La configuración del correo de recuperación es inválida.';
                if (! $transporte->habilitar($this->correo)) {
                    throw new RuntimeException;
                }
                $errorSeguro = 'No se pudo preparar el enlace de recuperación.';

                $resultado = Password::broker()->sendResetLink(
                    ['email' => $this->correo],
                    fn (User $cuenta, #[\SensitiveParameter] string $token): array => [$cuenta, $token],
                );

                return is_array($resultado) ? $resultado : null;
            }, 3);

            if ($entrega !== null) {
                [$usuario, $token] = $entrega;
                $errorSeguro = 'El transporte de correo de recuperación no confirmó la aceptación.';
                $usuario->sendPasswordResetNotification($token);
                HistorialCorreo::registrar('recuperacion', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado');
            }
        } catch (Throwable) {
            // Laravel persiste la excepción completa. La causa puede contener credenciales y el enlace.
            HistorialCorreo::registrar('recuperacion', 'fallido');
            throw new RuntimeException($errorSeguro);
        }
    }
}
