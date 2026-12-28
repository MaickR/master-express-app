<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\Peticion;
use App\Models\PeticionMensaje;
use App\Models\VinculoInstitucional;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** Avisa a quien envió la solicitud que Master Express respondió. El mensaje completo se lee en el portal. */
class AvisarPeticion implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    private const array ASUNTOS = [
        Peticion::APROBADA => 'Aprobamos tu solicitud',
        Peticion::NO_APROBADA => 'No aprobamos tu solicitud',
        Peticion::FALTA_DATO => 'Nos falta un dato de tu solicitud',
    ];

    public function __construct(private readonly int $peticionId) {}

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        // * Marcar y leer en un solo paso evita dos correos por la misma respuesta.
        if (Peticion::query()->whereKey($this->peticionId)->where('aviso', 'pendiente')->update(['aviso' => 'enviando']) !== 1) {
            return;
        }
        $peticion = Peticion::query()->with(['autor', 'institucion'])->findOrFail($this->peticionId);
        $asunto = match (true) {
            $peticion->tipo === 'consulta' && $peticion->estado === Peticion::APROBADA => 'Respondimos tu pregunta',
            default => self::ASUNTOS[$peticion->estado] ?? null,
        };
        $conAcceso = VinculoInstitucional::query()->where('user_id', $peticion->autor_id)
            ->where('institucion_id', $peticion->institucion_id)->where('estado', VinculoInstitucional::ACTIVO)->exists();
        if ($asunto === null || ! $conAcceso) {
            $this->cerrar(null);

            return;
        }
        $correo = $peticion->autor->email;
        try {
            throw_unless($transporte->habilitar($correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.peticion', 'text' => 'correo.peticion-texto'], [
                'asunto' => $asunto,
                'numero' => $peticion->numero(),
                'institucion' => $peticion->institucion->nombre,
                'texto' => $peticion->estado === Peticion::FALTA_DATO
                    ? $peticion->mensajes()->where('lado', PeticionMensaje::MASTER_EXPRESS)->get()->last()?->texto : $peticion->respuesta,
                'url' => $origen->paraCorreo($correo).'/',
            ], fn (Message $mensaje) => $mensaje->to($correo)->subject($asunto.' '.$peticion->numero().' | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
            $this->cerrar('enviado');
            HistorialCorreo::registrar('respuesta_solicitud', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $peticion->numero());
        } catch (Throwable) {
            $this->cerrar('fallido');
            HistorialCorreo::registrar('respuesta_solicitud', 'fallido', $peticion->numero());
            throw new RuntimeException('No se pudo avisar la respuesta de la solicitud.');
        }
    }

    private function cerrar(?string $estado): void
    {
        Peticion::query()->whereKey($this->peticionId)->where('aviso', 'enviando')->update(['aviso' => $estado]);
    }
}
