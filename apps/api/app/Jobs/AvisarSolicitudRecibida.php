<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\SolicitudInstitucional;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** Correo con el enlace para ver cómo va la solicitud. */
class AvisarSolicitudRecibida implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly int $solicitudId) {}

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $solicitud = SolicitudInstitucional::query()->find($this->solicitudId);
        if ($solicitud?->estado !== SolicitudInstitucional::PENDIENTE
            || ! Cache::store('database')->add('aviso-recepcion:'.$this->solicitudId, true, now()->addDay())) {
            return;
        }
        try {
            throw_unless($transporte->habilitar($solicitud->email), RuntimeException::class);
            $enviado = Mail::send(
                ['html' => 'correo.institucion-recibida', 'text' => 'correo.institucion-recibida-texto'],
                [
                    'razonSocial' => $solicitud->razon_social,
                    'url' => $origen->enlace('/estado-solicitud', $solicitud->email, [
                        'solicitud' => (string) $solicitud->id, 'clave' => $solicitud->claveDeSeguimiento(),
                    ]),
                ],
                fn (Message $mensaje) => $mensaje->to($solicitud->email)->subject('Recibimos tu solicitud | MasterExpress'),
            );
            throw_if($enviado === null, RuntimeException::class);
            HistorialCorreo::registrar('solicitud_recibida', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', (string) $solicitud->id);
        } catch (Throwable) {
            HistorialCorreo::registrar('solicitud_recibida', 'fallido', (string) $this->solicitudId);
            // La causa puede contener credenciales y el enlace.
            throw new RuntimeException('No se pudo enviar el aviso de recepción.');
        }
    }
}
