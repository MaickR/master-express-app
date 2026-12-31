<?php

namespace App\Servicios;

use App\Models\MedioDePago;
use App\Models\Paquete;
use App\Models\Pedido;
use App\Models\Registro;
use App\Models\ReporteDePago;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Lo que el graduando compra y paga desde su portal. Se llama con la cuenta ya bloqueada por PortalGraduando::escribir. */
class PagosDelPortal
{
    public const string REPETIDO = 'Ese número de comprobante ya se usó. Revísalo.';

    public function __construct(private readonly PortalGraduando $portal) {}

    /** @return Collection<int, Paquete> */
    public function paquetes(): Collection
    {
        return Paquete::query()->where('activo', true)->where('vende_portal', true)->whereNull('retirado_en')->where('precio', '>', 0)
            ->orderBy('precio')->orderBy('id')->limit(60)->get();
    }

    /** Un pedido abierto del mismo paquete se reutiliza. Si ya lo compró, no se repite. */
    public function pedir(User $cuenta, array $datos): Pedido
    {
        $huella = self::huella($datos);
        if ($previo = Pedido::query()->where('user_id', $cuenta->id)->where('operation_id', $datos['operation_id'])->first()) {
            return $this->mismaOperacion($previo, $huella);
        }
        $registro = $this->portal->registros($cuenta)->lockForUpdate()->find($datos['registro_id']);
        abort_unless($registro !== null, 404, PortalGraduando::NO_DISPONIBLE);
        $this->exigirVigente($registro);
        abort_unless((bool) $registro->comercializable, 409, 'Master Express todavía revisa tu inscripción. Podrás comprar cuando termine.');

        $registros = CompraUnica::bloquear($registro->id);
        foreach (Pedido::query()->whereIn('registro_id', $registros)->where('paquete_id', $datos['paquete_id'])->where('estado', Pedido::ABIERTO)->orderBy('id')->lockForUpdate()->get() as $abierto) {
            if ($abierto->vencio()) {
                $abierto->cerrar(Pedido::VENCIDO);

                continue;
            }
            abort_unless($abierto->user_id === $cuenta->id, 409, 'Ya hay un pedido de ese paquete con tu documento. Escríbele a Master Express.');

            return $abierto;
        }
        $copia = CompraUnica::copiaPendiente($registros, (int) $datos['paquete_id']);
        if ($copia === null && ($comprada = CompraUnica::venta($registros, (int) $datos['paquete_id'])) !== null) {
            PorConfirmar::pedir('ya_lo_tienes', 'Ya tienes este paquete. Lo encuentras en «Mis paquetes».', ['venta_id' => $comprada->registro_id === $registro->id ? $comprada->id : null]);
        }

        $paquete = Paquete::query()->sharedLock()->find($datos['paquete_id']);
        abort_unless($paquete?->activo && $paquete->vende_portal && $paquete->retirado_en === null && $paquete->precio > 0, 409, 'Ese paquete ya no se vende aquí. Mira los demás.');
        abort_unless($paquete->revision === (int) $datos['revision'], 409, 'Ese paquete cambió. Mira el precio y el contenido de ahora.');
        $pedido = (new Pedido)->forceFill([
            'user_id' => $cuenta->id, 'registro_id' => $registro->id, 'paquete_id' => $paquete->id, 'revision_paquete' => $paquete->revision,
            'referencia' => $paquete->referencia, 'nombre_paquete' => $paquete->nombre, 'precio_cop' => $paquete->precio, 'componentes' => $paquete->componentes ?? [],
            'fotos_digitales' => $paquete->fotos_digitales, 'fotos_impresas' => $paquete->fotos_impresas, 'estado' => Pedido::ABIERTO, 'abierto' => 1,
            'vence_en' => now()->addDays(config('portal.dias_de_pedido')), 'operation_id' => $datos['operation_id'], 'huella' => $huella,
        ]);
        $pedido->saveOrFail();
        CompraUnica::usarCopia($copia, pedidoId: $pedido->id);

        return $pedido;
    }

    /** «Ya no lo quiero». Con un pago en camino no se cierra. */
    public function desistir(User $cuenta, int $pedidoId): void
    {
        $pedido = $this->pedido($cuenta, $pedidoId);
        if (in_array($pedido->estado, [Pedido::CERRADO, Pedido::VENCIDO], true)) {
            return;
        }
        abort_if($pedido->estado === Pedido::PAGADO, 409, 'Este pedido ya está pagado y es una compra.');
        abort_if($pedido->reportes()->whereIn('estado', ReporteDePago::SIN_RESOLVER)->exists(), 409, 'Estamos verificando un pago de este pedido. Espera la respuesta.');
        $pedido->cerrar(Pedido::CERRADO);
    }

    public function reportar(User $cuenta, array $datos, ?string $archivo): ReporteDePago
    {
        $huella = $this->huellaDelReporte($datos);
        if ($previo = ReporteDePago::query()->where('user_id', $cuenta->id)->where('operation_id', $datos['operation_id'])->first()) {
            ArchivosPrivados::borrar($archivo);

            return $this->mismaOperacion($previo, $huella);
        }
        [$registro, $pedido, $venta] = $this->destino($cuenta, $datos);
        $this->exigirVigente($registro);
        abort_unless(MedioDePago::hayAlguno(), 409, 'Todavía no se puede pagar por aquí. Master Express te avisará cómo hacerlo.');
        abort_if(ReporteDePago::query()->whereIn('estado', ReporteDePago::SIN_RESOLVER)
            ->when($venta !== null, fn ($reportes) => $reportes->where('venta_id', $venta->id), fn ($reportes) => $reportes->where('pedido_id', $pedido->id))->sharedLock()->exists(),
            409, 'Ya estamos verificando un pago de esta compra. Espera la respuesta antes de avisar otro.');
        $this->exigirValor($venta, $pedido, (int) $datos['valor']);
        self::exigirComprobante($archivo);
        $this->exigirComprobanteLibre($datos);
        $reporte = (new ReporteDePago)->forceFill(self::loReportado($datos) + [
            'user_id' => $cuenta->id, 'registro_id' => $registro->id, 'venta_id' => $venta?->id, 'pedido_id' => $pedido?->id, 'archivo' => $archivo,
            'operation_id' => $datos['operation_id'], 'huella' => $huella,
        ]);
        $reporte->saveOrFail();
        self::anotar($reporte, $cuenta, 'enviado', self::loReportado($datos), $datos['operation_id'], $huella, ['id' => $reporte->id]);

        return $reporte;
    }

    /** Solo se corrige cuando Finanzas pidió un dato. */
    public function corregir(User $cuenta, int $id, array $datos, ?string $archivo): ReporteDePago
    {
        $huella = $this->huellaDelReporte($datos + ['reporte' => $id]);
        $reporte = $this->reporte($cuenta, $id);
        if ($previa = DB::table('eventos_de_reporte')->where('actor_id', $cuenta->id)->where('operation_id', $datos['operation_id'])->first()) {
            ArchivosPrivados::borrar($archivo);
            abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');

            return $reporte;
        }
        abort_unless($reporte->estado === ReporteDePago::FALTA_DATO, 409, 'Este aviso de pago ya no se puede corregir.');
        // Si Finanzas solo pidió otro dato, el valor que ya avisó se conserva aunque la compra haya cambiado.
        if ((int) $datos['valor'] !== $reporte->importe_cop) {
            $this->exigirValor($reporte->venta_id === null ? null : DB::table('ventas')->where('id', $reporte->venta_id)->first(), $reporte->pedido, (int) $datos['valor']);
        }
        self::exigirComprobante($archivo ?? $reporte->archivo);
        $this->exigirComprobanteLibre($datos, $reporte->id);
        $anterior = $reporte->only(['importe_cop', 'medio', 'comprobante', 'quien_pago', 'archivo']) + ['fecha_pago' => $reporte->fecha_pago->toDateString(), 'pidieron' => $reporte->motivo];
        $reporte->forceFill(self::loReportado($datos) + [
            'archivo' => $archivo ?? $reporte->archivo, 'estado' => ReporteDePago::EN_VERIFICACION, 'motivo' => null, 'revision' => $reporte->revision + 1,
        ])->saveOrFail();
        self::anotar($reporte, $cuenta, 'corregido', ['antes' => $anterior] + self::loReportado($datos), $datos['operation_id'], $huella, ['id' => $id]);

        return $reporte;
    }

    /** «Entendido» en un pago que no llegó. */
    public function entendido(User $cuenta, int $id): void
    {
        $reporte = $this->reporte($cuenta, $id);
        if ($reporte->estado === ReporteDePago::NO_LLEGO && $reporte->visto_en === null) {
            $reporte->forceFill(['visto_en' => now()])->saveOrFail();
        }
    }

    /** @param array<string, mixed> $detalle @param array<string, mixed> $resultado */
    public static function anotar(ReporteDePago $reporte, User $actor, string $accion, array $detalle, string $operacion, string $huella, array $resultado): void
    {
        DB::table('eventos_de_reporte')->insert([
            'reporte_id' => $reporte->id, 'actor_id' => $actor->id, 'accion' => $accion, 'detalle' => json_encode($detalle, JSON_THROW_ON_ERROR),
            'operation_id' => $operacion, 'huella' => $huella, 'resultado' => json_encode($resultado, JSON_THROW_ON_ERROR), 'created_at' => now(),
        ]);
    }

    /** @param array<string, mixed> $datos */
    public static function huella(array $datos): string
    {
        ksort($datos);

        return hash('sha256', json_encode($datos, JSON_THROW_ON_ERROR));
    }

    public function reporte(User $cuenta, int $id, bool $bloquear = true): ReporteDePago
    {
        $reporte = ReporteDePago::query()->where('user_id', $cuenta->id)->whereIn('registro_id', $this->portal->registros($cuenta)->select('id'))
            ->when($bloquear, fn ($reportes) => $reportes->lockForUpdate())->find($id);
        abort_unless($reporte !== null, 404, PortalGraduando::NO_DISPONIBLE);

        return $reporte;
    }

    private function pedido(User $cuenta, int $id): Pedido
    {
        $pedido = Pedido::query()->where('user_id', $cuenta->id)->whereIn('registro_id', $this->portal->registros($cuenta)->select('id'))->lockForUpdate()->find($id);
        abort_unless($pedido !== null, 404, PortalGraduando::NO_DISPONIBLE);

        return $pedido;
    }

    /** Un pedido que ya se convirtió en venta recibe el pago en esa venta. @return array{Registro, ?Pedido, ?object} */
    private function destino(User $cuenta, array $datos): array
    {
        // * Primero la inscripción, como en las demás escrituras: si un vendedor vende lo mismo en este momento, uno espera al otro.
        $registroId = isset($datos['pedido_id']) ? Pedido::query()->where('user_id', $cuenta->id)->whereKey($datos['pedido_id'])->value('registro_id') : DB::table('ventas')->where('id', $datos['venta_id'])->value('registro_id');
        abort_unless($registroId !== null && $this->portal->registros($cuenta)->whereKey($registroId)->exists(), 404, PortalGraduando::NO_DISPONIBLE);
        CompraUnica::bloquear((int) $registroId);
        $pedido = isset($datos['pedido_id']) ? $this->pedido($cuenta, (int) $datos['pedido_id']) : null;
        if ($pedido !== null && $pedido->vencio()) {
            abort(409, 'Este pedido ya se cerró. Compra el paquete otra vez con el precio de ahora.');
        }
        abort_if($pedido?->estado === Pedido::CERRADO || $pedido?->estado === Pedido::VENCIDO, 409, 'Este pedido ya se cerró. Compra el paquete otra vez con el precio de ahora.');
        $ventaId = $pedido === null ? $datos['venta_id'] : $pedido->venta_id;
        $venta = $ventaId === null ? null : DB::table('ventas')->whereNull('anulada_en')->where('id', $ventaId)->whereIn('registro_id', $this->portal->registros($cuenta)->select('id'))->first();
        abort_if($pedido === null && $venta === null, 404, PortalGraduando::NO_DISPONIBLE);
        $registro = Registro::query()->with('ceremonia.evento')->findOrFail($venta->registro_id ?? $pedido->registro_id);

        return [$registro, $pedido, $venta];
    }

    private function exigirVigente(Registro $registro): void
    {
        abort_if($registro->ceremonia->evento->cancelado_en !== null, 409, 'Tu ceremonia fue cancelada y por ahora no se recibe otro pago. Escríbele a Master Express.');
    }

    private function exigirValor(?object $venta, ?Pedido $pedido, int $valor): void
    {
        $regla = $venta === null ? new ReglaDePago($pedido->precio_cop, 0)
            : new ReglaDePago((int) $venta->precio_cop, (int) DB::table('abonos')->where('venta_id', $venta->id)->sharedLock()->sum('importe_cop'));
        abort_if($regla->maximo === 0, 409, 'Esa compra ya tiene todo su valor registrado.');
        if (($rechazo = $regla->rechazo($valor)) !== null) {
            throw ValidationException::withMessages(['valor' => $rechazo]);
        }
    }

    private static function exigirComprobante(?string $archivo): void
    {
        if ($archivo === null) {
            throw ValidationException::withMessages(['imagen' => 'Agrega la foto o el PDF del comprobante.']);
        }
    }

    private function exigirComprobanteLibre(array $datos, ?int $propio = null): void
    {
        $clave = Comprobante::clave($datos['comprobante']);
        $repetido = ReporteDePago::query()->where('medio', $datos['medio'])->where('comprobante_clave', $clave)->where('vigente', 1)
            ->when($propio !== null, fn ($reportes) => $reportes->whereKeyNot($propio))->exists() || Comprobante::abonos($clave, $datos['medio'])->exists();
        if ($repetido) {
            throw ValidationException::withMessages(['comprobante' => self::REPETIDO]);
        }
    }

    /** @return array<string, mixed> */
    private static function loReportado(array $datos): array
    {
        return [
            'importe_cop' => (int) $datos['valor'], 'medio' => $datos['medio'], 'comprobante' => $datos['comprobante'], 'comprobante_clave' => Comprobante::clave($datos['comprobante']),
            'quien_pago' => $datos['quien_pago'], 'fecha_pago' => $datos['fecha_pago'],
        ];
    }

    private function huellaDelReporte(array $datos): string
    {
        return self::huella(['imagen' => isset($datos['imagen']) ? hash('sha256', $datos['imagen']) : null] + $datos);
    }

    /** @template T of Pedido|ReporteDePago @param T $previo @return T */
    private function mismaOperacion(Pedido|ReporteDePago $previo, string $huella): Pedido|ReporteDePago
    {
        abort_unless(hash_equals($previo->huella, $huella), 409, 'La operación tiene otro contenido.');

        return $previo;
    }
}
