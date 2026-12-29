<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\Evento;
use App\Models\Peticion;
use App\Models\SolicitudInstitucional;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** Avisa a Master Express de lo que espera decisión: un registro, una graduación nueva, un cambio de fecha o una cancelación. */
class AvisarAdministracion implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    private const array ASUNTOS = [
        'graduacion' => 'Graduación nueva por aprobar', 'cambio' => 'Piden cambiar la fecha de una graduación', 'cancelacion' => 'Piden cancelar una graduación',
    ];

    private function __construct(private readonly string $clase, private readonly int $id) {}

    public static function registro(int $solicitud): void
    {
        self::encolar(new self('registro', $solicitud));
    }

    public static function peticion(Peticion $peticion): void
    {
        if ($peticion->interesaAdministracion()) {
            self::encolar(new self('peticion', $peticion->id));
        }
    }

    /** Lo pedido ya quedó guardado y está en la bandeja: un aviso que no se encola no lo deshace. */
    private static function encolar(self $aviso): void
    {
        if (blank(config('instituciones.correo_avisos'))) {
            return;
        }
        try {
            Bus::dispatch($aviso->onConnection('database')->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('registro-institucion')));
        } catch (Throwable) {
            HistorialCorreo::registrar('aviso_administracion', 'fallido', $aviso->clase.':'.$aviso->id);
        }
    }

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $correo = (string) config('instituciones.correo_avisos');
        $aviso = $correo === '' ? null : ($this->clase === 'registro' ? $this->delRegistro() : $this->deLaPeticion());
        if ($aviso === null || ! Cache::store('database')->add("aviso-administracion:{$this->clase}:{$this->id}", true, now()->addDay())) {
            return;
        }
        [$asunto, $parrafo, $datos] = $aviso;
        try {
            throw_unless($transporte->habilitar($correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], [
                'asunto' => $asunto, 'parrafo' => $parrafo, 'datos' => array_filter($datos), 'boton' => 'Abrir MasterExpress Control',
                'url' => $origen->paraCorreo($correo).'/', 'cierre' => 'La encuentras en «Solicitudes de instituciones».',
            ], fn (Message $mensaje) => $mensaje->to($correo)->subject($asunto.' | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
            HistorialCorreo::registrar('aviso_administracion', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $this->clase.':'.$this->id);
        } catch (Throwable) {
            HistorialCorreo::registrar('aviso_administracion', 'fallido', $this->clase.':'.$this->id);
            throw new RuntimeException('No se pudo avisar a Administración.');
        }
    }

    /** @return array{string, string, array<string, string|null>}|null */
    private function delRegistro(): ?array
    {
        $solicitud = SolicitudInstitucional::query()->find($this->id);

        return $solicitud?->estado !== SolicitudInstitucional::PENDIENTE ? null : [
            'Una institución quiere entrar', 'Llegó un registro y espera tu decisión.',
            ['Institución' => $solicitud->razon_social, 'Tipo' => $solicitud->tipo === 'colegio' ? 'Colegio' : 'Universidad', 'Ciudad' => $solicitud->ciudad],
        ];
    }

    /** @return array{string, string, array<string, string|null>}|null */
    private function deLaPeticion(): ?array
    {
        $peticion = Peticion::query()->with(['institucion', 'sede'])->find($this->id);
        if (! in_array($peticion?->estado, Peticion::ABIERTAS, true)) {
            return null;
        }
        $hoy = isset($peticion->antes['fecha']) ? Evento::fechaLarga($peticion->antes['fecha']) : null;

        return [self::ASUNTOS[$peticion->tipo], 'Llegó una solicitud y espera tu decisión.', [
            'Número' => $peticion->numero(), 'Institución' => $peticion->institucion->nombre, 'Sede' => $peticion->sede?->nombre,
            ...($peticion->tipo === 'cambio' ? ['Fecha actual' => $hoy, 'Fecha que piden' => $peticion->fechaPedida()] : ['Fecha' => $peticion->fechaPedida() ?? $hoy]),
        ]];
    }
}
