<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\Peticion;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** Le confirma a quien la envió que su solicitud llegó. */
class AvisarPeticionRecibida implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly int $peticionId) {}

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $peticion = Peticion::query()->with(['autor', 'institucion'])->find($this->peticionId);
        if ($peticion?->estado !== Peticion::EN_REVISION || ! $peticion->respondePorCorreo()
            || ! Cache::store('database')->add('peticion-recibida:'.$this->peticionId, true, now()->addDay())) {
            return;
        }
        $correo = $peticion->autor->email;
        try {
            throw_unless($transporte->habilitar($correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], [
                'asunto' => 'Recibimos tu solicitud',
                'parrafo' => 'Master Express ya tiene '.$peticion->enPalabras().'. Te respondemos por este correo y en tu portal.',
                'datos' => ['Número' => $peticion->numero(), 'Institución' => $peticion->institucion->nombre],
                'boton' => 'Entrar a mi portal', 'url' => $origen->paraCorreo($correo).'/',
                'cierre' => 'Mientras respondemos, nada cambia. Puedes ver tu solicitud en «Solicitudes».',
            ], fn (Message $mensaje) => $mensaje->to($correo)->subject('Recibimos tu solicitud '.$peticion->numero().' | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
            HistorialCorreo::registrar('peticion_recibida', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $peticion->numero());
        } catch (Throwable) {
            HistorialCorreo::registrar('peticion_recibida', 'fallido', $peticion->numero());
            throw new RuntimeException('No se pudo confirmar la solicitud por correo.');
        }
    }
}
