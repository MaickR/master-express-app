<?php

namespace App\Jobs;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\ReporteDePago;
use App\Servicios\Comprobante;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** El graduando recibe correo solo si falta un dato o si el pago no llegó. Lo confirmado se ve en el portal. */
class AvisarPagoReportado implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly int $reporteId, private readonly string $estado, private readonly int $revision) {}

    /** La respuesta ya quedó guardada y está en el portal: un aviso que no se encola no la deshace. */
    public static function encolar(int $reporteId, string $estado): void
    {
        try {
            $revision = (int) ReporteDePago::query()->whereKey($reporteId)->value('revision');
            Bus::dispatch((new self($reporteId, $estado, $revision))->onConnection('database')->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('registro-graduando')));
        } catch (Throwable) {
            HistorialCorreo::registrar('pago_reportado', 'fallido', 'reporte:'.$reporteId);
        }
    }

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $reporte = ReporteDePago::query()->with(['cuenta', 'pedido'])->find($this->reporteId);
        // * Si corrigió o se resolvió antes del envío, este correo ya no dice la verdad.
        if ($reporte?->estado !== $this->estado || $reporte->revision !== $this->revision || ! $reporte->cuenta->activa
            || ! Cache::store('database')->add("pago-reportado:{$this->reporteId}:{$this->revision}", true, now()->addDay())) {
            return;
        }
        $correo = $reporte->cuenta->email;
        $falta = $this->estado === ReporteDePago::FALTA_DATO;
        $asunto = $falta ? 'Falta un dato de tu pago' : 'No encontramos tu pago';
        $referencia = 'reporte:'.$this->reporteId;
        try {
            throw_unless($transporte->habilitar($correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], [
                'asunto' => $asunto,
                'parrafo' => $falta ? 'Para encontrar tu pago en el banco necesitamos un dato más.' : 'Buscamos el pago que nos avisaste y no aparece en la cuenta de Master Express.',
                'datos' => ['Paquete' => $reporte->pedido?->nombre_paquete ?? self::paquetes($reporte->venta_id), 'Valor' => '$'.number_format($reporte->importe_cop, 0, ',', '.'), 'Medio' => Comprobante::MEDIOS[$reporte->medio], 'Comprobante' => $reporte->comprobante, ($falta ? 'Qué falta' : 'Motivo') => $reporte->motivo],
                'boton' => $falta ? 'Completar el dato' : 'Ver mis pagos', 'url' => $origen->paraCorreo($correo).'/portal/graduando?seccion=pagos',
                'cierre' => $falta ? 'Entra a «Mis pagos», corrige el aviso y vuelve a enviarlo.' : 'Si ya salió de tu cuenta, revisa el número del comprobante y avísanos otra vez desde «Mis pagos».',
            ], fn (Message $mensaje) => $mensaje->to($correo)->subject($asunto.' | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
            HistorialCorreo::registrar('pago_reportado', config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', $referencia);
        } catch (Throwable) {
            HistorialCorreo::registrar('pago_reportado', 'fallido', $referencia);
            throw new RuntimeException('No se pudo avisar la respuesta del pago.');
        }
    }

    private static function paquetes(?string $venta): string
    {
        return DB::table('lineas_venta')->where('venta_id', $venta)->orderBy('posicion')->pluck('nombre_paquete')->join(', ', ' y ') ?: (string) DB::table('ventas')->where('id', $venta)->value('nombre_paquete');
    }
}
