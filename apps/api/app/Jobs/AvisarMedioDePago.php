<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\Evento;
use App\Models\MedioDePago;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** Alguien cambió a dónde se paga: un correo a cada uno de los demás administradores. */
class AvisarMedioDePago implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly int $medioId, private readonly int $usuarioId) {}

    public static function encolar(MedioDePago $medio): void
    {
        try {
            $cola = app(TransporteDeCorreoSeguro::class)->colaPara('registro-institucion');
            foreach (self::administradores($medio->actor_id)->pluck('id') as $usuario) {
                Bus::dispatch((new self($medio->id, $usuario))->onConnection('database')->onQueue($cola));
            }
        } catch (Throwable) {
            HistorialCorreo::registrar('medio_de_pago', 'fallido', 'medio:'.$medio->id);
        }
    }

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $medio = MedioDePago::query()->with('actor')->find($this->medioId);
        $correo = $medio === null ? null : self::administradores($medio->actor_id)->find($this->usuarioId)?->email;
        if ($correo === null || ! Cache::store('database')->add("medio-de-pago:{$this->medioId}:{$this->usuarioId}", true, now()->addDay())) {
            return;
        }
        $momento = $medio->created_at->setTimezone('America/Bogota');
        $referencia = 'medio:'.$this->medioId;
        try {
            throw_unless($transporte->habilitar($correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], [
                'asunto' => 'Cambiaron los medios de pago', 'parrafo' => 'Desde ahora los graduandos ven estos datos cuando van a pagar.',
                'datos' => array_filter([
                    'Quién lo cambió' => $medio->actor->name, 'Cuándo' => Evento::fechaLarga($momento->toDateString()).', '.$momento->format('g:i').($momento->hour < 12 ? ' a. m.' : ' p. m.'),
                    'Qué' => match ($medio->tipo) {
                        MedioDePago::ENLACE => 'El enlace para tarjeta', MedioDePago::WHATSAPP => 'El número de WhatsApp', default => 'El QR y la cuenta',
                    },
                    'Ahora' => ! $medio->activo ? 'Apagado' : match ($medio->tipo) {
                        MedioDePago::ENLACE => parse_url($medio->enlace, PHP_URL_HOST), MedioDePago::WHATSAPP => $medio->numero,
                        default => $medio->banco.', cuenta terminada en '.substr($medio->numero, -4).', a nombre de '.$medio->titular,
                    },
                ]),
                'boton' => 'Revisar los medios de pago', 'url' => $origen->paraCorreo($correo).'/',
                'cierre' => 'Si no esperabas este cambio, entra ahora, corrígelo en «Medios de pago» y habla con quien lo hizo.',
            ], fn (Message $mensaje) => $mensaje->to($correo)->subject('Cambiaron los medios de pago | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
            HistorialCorreo::registrar('medio_de_pago', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $referencia);
        } catch (Throwable) {
            HistorialCorreo::registrar('medio_de_pago', 'fallido', $referencia);
            throw new RuntimeException('No se pudo avisar el cambio de los medios de pago.');
        }
    }

    private static function administradores(int $menos): mixed
    {
        return User::query()->where('activa', true)->whereKeyNot($menos)->whereHas('roles', fn ($roles) => $roles->where('codigo', 'administrador'));
    }
}
