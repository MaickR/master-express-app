<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** El correo anterior se entera de que ya no abre la cuenta. Si lo cambió Administración, el nuevo también recibe un aviso. */
class AvisarCambioDeCorreo implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public const string ANTERIOR = 'anterior';

    public const string NUEVO = 'nuevo';

    public int $tries = 1;

    public function __construct(private readonly string $correo, private readonly string $destino, private readonly int $cuentaId) {}

    /** El cambio ya quedó guardado: un aviso que no se encola no lo deshace. */
    public static function encolar(int $cuentaId, string $correo, string $destino): void
    {
        try {
            Bus::dispatch((new self($correo, $destino, $cuentaId))->onConnection('database')->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('cambio-correo')));
        } catch (Throwable) {
            HistorialCorreo::registrar('correo_cambiado', 'fallido', 'cuenta:'.$cuentaId);
        }
    }

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $referencia = 'cuenta:'.$this->cuentaId;
        $anterior = $this->destino === self::ANTERIOR;
        $asunto = $anterior ? 'Tu cuenta ya no usa este correo' : 'Tu cuenta ahora usa este correo';
        try {
            throw_unless($transporte->habilitar($this->correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], [
                'asunto' => $asunto,
                'parrafo' => $anterior ? 'Cambiaron el correo de tu cuenta de MasterExpress Control. Desde ahora se entra con la dirección nueva.'
                    : 'Administración cambió el correo de tu cuenta de MasterExpress Control. Desde ahora entras con este correo y tu contraseña de siempre.',
                'datos' => [], 'boton' => 'Ir a MasterExpress', 'url' => $origen->paraCorreo($this->correo).'/',
                'cierre' => $anterior ? 'Si no pediste este cambio, escríbele a Master Express cuanto antes.' : 'Si no recuerdas la contraseña, toca «¿Olvidaste tu contraseña?» en la pantalla de ingreso.',
            ], fn (Message $mensaje) => $mensaje->to($this->correo)->subject($asunto.' | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
            HistorialCorreo::registrar('correo_cambiado', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $referencia);
        } catch (Throwable) {
            HistorialCorreo::registrar('correo_cambiado', 'fallido', $referencia);
            throw new RuntimeException('No se pudo avisar el cambio de correo.');
        }
    }
}
