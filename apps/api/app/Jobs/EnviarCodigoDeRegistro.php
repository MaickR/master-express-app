<?php

namespace App\Jobs;

use App\Actions\Autenticacion\ConexionResend;
use App\Actions\Autenticacion\CorreoVigente;
use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Mail\SentMessage;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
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
        $etapa = 'validacion';
        try {
            $cuenta = User::query()->where('email', $this->correo);
            // Estos dos van al correo que la cuenta ya tiene. Los demás, a uno que todavía no es de nadie.
            $destinatarioValido = in_array($this->proposito, [CorreoVigente::PROPOSITO, DesafioDeCorreo::CAMBIO_CONTRASENA], true)
                ? $cuenta->where('activa', true)->exists()
                : ! $cuenta->exists();
            // * La pantalla responde igual que siempre. Solo quien abre ese buzón sabe que ya tiene cuenta.
            $yaTieneCuenta = in_array($this->proposito, [DesafioDeCorreo::GRADUANDO, DesafioDeCorreo::CAMBIO_CORREO], true) && User::query()->where('email', $this->correo)->where('activa', true)->exists();
            if (! ($destinatarioValido || $yaTieneCuenta) || ! $desafios->vigente($this->proposito, $this->correo, $this->emision)) {
                return;
            }
            $etapa = 'configuracion';
            if (! $transporte->habilitar($this->correo)) {
                throw new RuntimeException;
            }

            $etapa = 'reserva';
            // Una reejecución del mismo trabajo nunca vuelve a enviar su código.
            if (! Cache::store('database')->add('envio-otp:'.$this->emision, true, now()->addMinutes(DesafioDeCorreo::VIGENCIA_MINUTOS))) {
                return;
            }
            if (! $desafios->vigente($this->proposito, $this->correo, $this->emision)) {
                return;
            }

            $etapa = 'envio';
            $enviado = $yaTieneCuenta ? $this->avisarCuentaExistente() : Mail::send(
                ['html' => 'correo.verificacion', 'text' => 'correo.verificacion-texto'],
                [
                    'codigo' => $this->codigo,
                    'vigencia' => DesafioDeCorreo::VIGENCIA_MINUTOS,
                    'cambioDeCorreo' => match ($this->proposito) {
                        CorreoVigente::PROPOSITO => 'Escribe este código en MasterExpress Control para autorizar el cambio de tu correo. Después te pediremos otro, que llega al correo nuevo.',
                        DesafioDeCorreo::CAMBIO_CORREO => 'Escribe este código en MasterExpress Control para confirmar que este es tu correo nuevo.',
                        DesafioDeCorreo::CAMBIO_CONTRASENA => 'Escribe este código en MasterExpress Control para guardar tu contraseña nueva.',
                        default => null,
                    },
                ],
                fn (Message $mensaje) => $mensaje->to($this->correo)->subject(match ($this->proposito) {
                    DesafioDeCorreo::INSTITUCION => 'Tu código institucional | MasterExpress',
                    CorreoVigente::PROPOSITO => 'Autoriza el cambio de tu correo | MasterExpress',
                    DesafioDeCorreo::CAMBIO_CORREO => 'Confirma tu nuevo correo | MasterExpress',
                    DesafioDeCorreo::CAMBIO_CONTRASENA => 'Tu código para cambiar la contraseña | MasterExpress',
                    default => 'Tu código de verificación | MasterExpress',
                }),
            );
            if ($enviado === null) {
                $etapa = 'envio_cancelado';
                throw new RuntimeException;
            }
            HistorialCorreo::registrar($yaTieneCuenta ? 'cuenta_existente' : 'otp_'.$this->proposito, config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $this->emision);
        } catch (Throwable $error) {
            $codigo = ConexionResend::rechazo($error);
            Log::warning('No se procesó una emisión de verificación.', [
                'emision' => $this->emision,
                'tipo' => 'otp_'.$this->proposito,
                'etapa' => $etapa,
                'resultado' => $codigo !== null ? 'rechazo_smtp'
                    : ($etapa === 'envio' ? 'envio_sin_confirmar' : $etapa),
                'respuesta_smtp' => $codigo,
            ]);
            HistorialCorreo::registrar('otp_'.$this->proposito, 'fallido', $this->emision);
            // El transporte puede incluir el mensaje y las credenciales en sus excepciones.
            throw new RuntimeException('No se pudo procesar el correo de registro.');
        }
    }

    private function avisarCuentaExistente(): ?SentMessage
    {
        return Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], [
            'asunto' => 'Ya tienes cuenta',
            'parrafo' => $this->proposito === DesafioDeCorreo::CAMBIO_CORREO
                ? 'Alguien intentó usar este correo en otra cuenta, y ya tienes una en MasterExpress Control. Entra con tu contraseña de siempre.'
                : 'Alguien intentó crear una cuenta con este correo, y ya tienes una en MasterExpress Control. Entra con tu contraseña de siempre.',
            'datos' => [], 'boton' => 'Entrar a mi cuenta', 'url' => app(OrigenPublico::class)->paraCorreo($this->correo).'/',
            'cierre' => 'Si no recuerdas la contraseña, toca «¿Olvidaste tu contraseña?» en la pantalla de ingreso. Si no fuiste tú, ignora este mensaje: nadie entró a tu cuenta.',
        ], fn (Message $mensaje) => $mensaje->to($this->correo)->subject('Ya tienes cuenta | MasterExpress'));
    }
}
