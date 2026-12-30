<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\Evento;
use App\Models\MovimientoGraduacion;
use App\Models\User;
use App\Models\VinculoInstitucional;
use App\Servicios\CambioEnPalabras;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** Administración cambió la fecha, la hora o el lugar, o canceló, sin que nadie lo pidiera: un correo a cada representante a cargo. */
class AvisarCambioDirecto implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly int $movimientoId, private readonly int $usuarioId) {}

    /** El cambio ya quedó guardado y está en el portal: un aviso que no se encola no lo deshace. */
    public static function encolar(?MovimientoGraduacion $movimiento): void
    {
        if ($movimiento === null || ($movimiento->accion !== 'cancelada' && CambioEnPalabras::cambios($movimiento) === [])) {
            return;
        }
        try {
            $cola = app(TransporteDeCorreoSeguro::class)->colaPara('registro-institucion');
            foreach (self::destinatarios($movimiento->evento) as $usuario) {
                Bus::dispatch((new self($movimiento->id, $usuario))->onConnection('database')->onQueue($cola));
            }
        } catch (Throwable) {
            HistorialCorreo::registrar('graduacion_cambiada', 'fallido', 'movimiento:'.$movimiento->id);
        }
    }

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $movimiento = MovimientoGraduacion::query()->with(['evento.institucion', 'evento.sede'])->find($this->movimientoId);
        $correo = User::query()->find($this->usuarioId)?->email;
        // * Entre el cambio y el envío pudo perder el acceso.
        if ($movimiento === null || $correo === null || ! self::destinatarios($movimiento->evento)->contains($this->usuarioId)
            || ! Cache::store('database')->add("cambio-directo:{$this->movimientoId}:{$this->usuarioId}", true, now()->addDay())) {
            return;
        }
        $evento = $movimiento->evento;
        $cancelada = $movimiento->accion === 'cancelada';
        $asunto = $cancelada ? 'Cancelamos una graduación' : 'Cambió una graduación';
        $referencia = 'movimiento:'.$this->movimientoId;
        try {
            throw_unless($transporte->habilitar($correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], [
                'asunto' => $asunto,
                'parrafo' => $cancelada ? 'Master Express canceló esta graduación.' : 'Master Express cambió esta graduación. Así estaba y así queda:',
                'datos' => array_filter(['Institución' => $evento->institucion->nombre, 'Sede' => $evento->sede?->nombre])
                    + ($cancelada ? $this->canceladaEnPalabras($evento) : CambioEnPalabras::datos($movimiento, CambioEnPalabras::cambios($movimiento))),
                'boton' => 'Entrar a mi portal', 'url' => $origen->paraCorreo($correo).'/',
                'cierre' => $cancelada ? 'El listado se conserva. Si tienes dudas, escríbenos desde «Solicitudes».' : 'Lo demás sigue igual. Si no les sirve, pide un cambio desde la graduación.',
            ], fn (Message $mensaje) => $mensaje->to($correo)->subject($asunto.' | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
            HistorialCorreo::registrar('graduacion_cambiada', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $referencia);
        } catch (Throwable) {
            HistorialCorreo::registrar('graduacion_cambiada', 'fallido', $referencia);
            throw new RuntimeException('No se pudo avisar el cambio de la graduación.');
        }
    }

    /** Los principales y quien maneja esa sede, una vez cada uno. @return Collection<int, int> */
    private static function destinatarios(Evento $evento): Collection
    {
        return VinculoInstitucional::query()->where('institucion_id', $evento->institucion_id)->where('estado', VinculoInstitucional::ACTIVO)
            ->where(fn ($vinculos) => $vinculos->where('nivel', VinculoInstitucional::PRINCIPAL)
                ->orWhereHas('sedesAsignadas', fn ($sedes) => $sedes->whereKey($evento->sede_id)))
            ->pluck('user_id')->map(fn ($id): int => (int) $id)->unique()->values()->toBase();
    }

    /** @return array<string, string> */
    private function canceladaEnPalabras(Evento $evento): array
    {
        $horas = $evento->ceremonias->pluck('hora')->filter()->map(fn (string $hora): string => CambioEnPalabras::hora($hora))->join(', ', ' y ');

        return [
            'Antes' => 'Programada para el '.Evento::fechaLarga($evento->fecha->toDateString()).($horas === '' ? '' : ', '.$horas).($evento->lugar === null ? '' : ', en '.$evento->lugar),
            'Ahora' => 'Cancelada',
        ];
    }
}
