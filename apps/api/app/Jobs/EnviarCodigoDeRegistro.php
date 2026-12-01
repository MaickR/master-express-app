<?php

namespace App\Jobs;

use App\Actions\Autenticacion\CorreoVigente;
use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

class EnviarCodigoDeRegistro implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(
        private readonly string $correo,
        private readonly string $emision,
        #[\SensitiveParameter] private readonly string $codigo,
        private readonly string $proposito = DesafioDeCorreo::GRADUANDO,
    ) {}

    public function handle(DesafioDeCorreo $desafios, TransporteDeCorreoSeguro $transporte): void
    {
        if (! $transporte->permiteDestinatario($this->correo)) {
            return;
        }

        try {
            $cuenta = User::query()->where('email', $this->correo);
            $destinatarioValido = $this->proposito === CorreoVigente::PROPOSITO
                ? $cuenta->where('activa', true)->whereNull('principal')
                    ->whereHas('roles', fn ($roles) => $roles->whereIn('codigo', User::ROLES_INTERNOS))->exists()
                : ! $cuenta->exists();
            if (! $destinatarioValido || ! $desafios->vigente($this->proposito, $this->correo, $this->emision)) {
                return;
            }
            if (! $transporte->habilitar($this->correo)) {
                throw new RuntimeException;
            }

            Mail::send(
                ['html' => 'correo.verificacion', 'text' => 'correo.verificacion-texto'],
                [
                    'codigo' => $this->codigo,
                    'vigencia' => DesafioDeCorreo::VIGENCIA_MINUTOS,
                    'cambioDeCorreo' => match ($this->proposito) {
                        CorreoVigente::PROPOSITO => 'En Mi perfil, ingresa este código del correo vigente para autorizar el envío de un código al nuevo buzón.',
                        DesafioDeCorreo::CAMBIO_CORREO => 'En Mi perfil, ingresa este código para confirmar tu nuevo correo de acceso.',
                        default => null,
                    },
                ],
                fn (Message $mensaje) => $mensaje->to($this->correo)->subject(match ($this->proposito) {
                    DesafioDeCorreo::INSTITUCION => 'Tu código institucional | MasterExpress',
                    CorreoVigente::PROPOSITO => 'Autoriza el cambio de tu correo | MasterExpress',
                    DesafioDeCorreo::CAMBIO_CORREO => 'Confirma tu nuevo correo | MasterExpress',
                    default => 'Tu código de verificación | MasterExpress',
                }),
            );
            HistorialCorreo::registrar('otp_'.$this->proposito, config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $this->emision);
        } catch (Throwable) {
            HistorialCorreo::registrar('otp_'.$this->proposito, 'fallido', $this->emision);
            // El transporte puede incluir el mensaje y las credenciales en sus excepciones.
            throw new RuntimeException('No se pudo procesar el correo de registro.');
        }
    }
}
