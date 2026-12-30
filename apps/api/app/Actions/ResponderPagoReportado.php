<?php

namespace App\Actions;

use App\Jobs\AvisarPagoReportado;
use App\Models\Pedido;
use App\Models\ReporteDePago;
use App\Models\User;
use App\Servicios\CompraUnica;
use App\Servicios\Comprobante;
use App\Servicios\FolioVenta;
use App\Servicios\FotosCompradas;
use App\Servicios\PagosDelPortal;
use App\Servicios\PorConfirmar;
use App\Servicios\ReglaDePago;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Las cuatro respuestas de Finanzas a un pago reportado.
 * El orden de bloqueo es cuenta, inscripción, pedido, venta, reporte y abonos: la segunda persona espera y ve que ya está resuelto.
 */
class ResponderPagoReportado
{
    public const string LLEGO = 'llego';

    public const string YA_REGISTRADO = 'ya_registrado';

    /** @param array<string, mixed> $datos @return array<string, mixed> */
    public function ejecutar(User $actor, int $id, array $datos): array
    {
        $huella = PagosDelPortal::huella(['reporte' => $id] + $datos);

        $resultado = DB::transaction(function () use ($actor, $id, $datos, $huella): array {
            $finanzas = User::query()->lockForUpdate()->findOrFail($actor->id);
            abort_unless($finanzas->activa && $finanzas->version_sesion === $actor->version_sesion, 401, 'Tu sesión terminó.');
            abort_unless(in_array('finanzas', $finanzas->codigosDeAcceso(), true), 403);
            if ($previa = DB::table('eventos_de_reporte')->where('actor_id', $actor->id)->where('operation_id', $datos['operation_id'])->first()) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');

                return json_decode($previa->resultado, true, flags: JSON_THROW_ON_ERROR);
            }
            $visto = ReporteDePago::query()->find($id);
            abort_unless($visto !== null, 404, 'Ese pago no existe.');
            $registros = CompraUnica::bloquear($visto->registro_id);
            $pedido = $visto->pedido_id === null ? null : Pedido::query()->lockForUpdate()->findOrFail($visto->pedido_id);
            $ventaId = $pedido === null ? $visto->venta_id : $pedido->venta_id;
            $venta = $ventaId === null ? null : DB::table('ventas')->where('id', $ventaId)->lockForUpdate()->first();
            $reporte = ReporteDePago::query()->lockForUpdate()->findOrFail($id);
            abort_if($reporte->user_id === $actor->id, 403, 'Otra persona debe responder este pago.');
            abort_unless(in_array($reporte->estado, ReporteDePago::SIN_RESOLVER, true), 409, 'Este pago ya está resuelto. Recarga para ver la respuesta.');
            abort_unless($reporte->revision === (int) $datos['revision'], 409, 'El graduando corrigió este aviso. Míralo otra vez antes de responder.');

            $resultado = ['id' => $id, 'respuesta' => $datos['respuesta']] + match ($datos['respuesta']) {
                self::LLEGO => $this->llego($finanzas, $reporte, $pedido, $venta, $registros, $datos),
                self::YA_REGISTRADO => $this->yaRegistrado($reporte, $pedido, $datos['abono_id']),
                ReporteDePago::FALTA_DATO => $this->faltaDato($reporte, $datos['motivo']),
                ReporteDePago::NO_LLEGO => $this->noLlego($reporte, $datos['motivo']),
            };
            $reporte->forceFill(['revision' => $reporte->revision + 1] + ($reporte->estado === ReporteDePago::FALTA_DATO ? [] : ['resuelto_por' => $finanzas->id, 'resuelto_en' => now()]))->saveOrFail();
            PagosDelPortal::anotar($reporte, $finanzas, $datos['respuesta'], array_diff_key($datos, ['operation_id' => 0, 'respuesta' => 0]), $datos['operation_id'], $huella, $resultado);

            return $resultado;
        }, 3);
        if (in_array($datos['respuesta'], [ReporteDePago::FALTA_DATO, ReporteDePago::NO_LLEGO], true)) {
            AvisarPagoReportado::encolar($id, $datos['respuesta']);
        }

        return $resultado;
    }

    /** Crea el abono por lo que llegó, aunque sea menos de lo mínimo, y lo confirma. @param list<int> $registros @return array<string, mixed> */
    private function llego(User $finanzas, ReporteDePago $reporte, ?Pedido $pedido, ?object $venta, array $registros, array $datos): array
    {
        $otro = Comprobante::abonos($reporte->comprobante_clave, $reporte->medio)->join('ventas', 'ventas.id', '=', 'abonos.venta_id')->value('ventas.folio');
        abort_if($otro !== null, 409, 'Ese comprobante ya está en un abono de la venta '.FolioVenta::legible((int) $otro).'. Si es el mismo pago, responde «Ya estaba registrado».');

        $venta ??= $this->convertir($pedido, $reporte, $registros);
        // * Lectura con bloqueo: un abono que el vendedor acaba de guardar también cuenta.
        $abonado = (int) DB::table('abonos')->where('venta_id', $venta->id)->lockForUpdate()->sum('importe_cop');
        $maximo = (int) $venta->precio_cop - $abonado;
        $valor = (int) $datos['valor'];
        if ($maximo <= 0 && ! ($datos['todo_excedente'] ?? false)) {
            PorConfirmar::pedir('sin_saldo', 'Esta venta ya tiene todo su valor registrado. Mira si el vendedor ya registró este pago antes de guardarlo como dinero que sobra.', ['excedente_cop' => (string) $valor]);
        }
        $registrado = max(0, min($valor, $maximo));
        $abono = null;
        if ($registrado > 0) {
            $abono = (string) Str::uuid();
            $instante = now()->startOfSecond();
            DB::table('abonos')->insert([
                'id' => $abono, 'venta_id' => $venta->id, 'registrado_por' => $reporte->user_id, 'serie' => 'PORTAL-'.strtoupper($reporte->medio),
                'referencia_fisica' => $reporte->comprobante, 'medio' => Comprobante::MEDIOS[$reporte->medio], 'importe_cop' => $registrado,
                'confirmado_por' => $finanzas->id, 'confirmado_en' => $instante, 'created_at' => $instante,
            ]);
            FotosCompradas::anotarPago($venta->id);
            $this->operacion($finanzas->id, 'confirmar', $venta->id, $abono, $datos['operation_id'], (string) $registrado);
        }
        $reporte->forceFill([
            'estado' => ReporteDePago::CONFIRMADO, 'resolucion' => self::LLEGO, 'motivo' => null, 'venta_id' => $venta->id, 'abono_id' => $abono,
            'importe_visto_cop' => $valor, 'excedente_cop' => $valor - $registrado,
        ]);

        return ['folio' => FolioVenta::legible((int) $venta->folio), 'registrado_cop' => (string) $registrado, 'excedente_cop' => (string) ($valor - $registrado),
            'falta_cop' => (string) (new ReglaDePago((int) $venta->precio_cop, $abonado + $registrado))->falta];
    }

    /** El primer pago confirmado convierte el pedido en venta, con el precio que guardó y una sola vez. @param list<int> $registros */
    private function convertir(Pedido $pedido, ReporteDePago $reporte, array $registros): object
    {
        $autorizada = DB::table('autorizaciones_de_copia')->where('pedido_id', $pedido->id)->lockForUpdate()->value('id') ?? CompraUnica::copiaPendiente($registros, $pedido->paquete_id);
        $otra = $autorizada === null ? CompraUnica::venta($registros, $pedido->paquete_id) : null;
        abort_if($otra !== null, 409, 'Esa persona ya tiene este paquete en la venta '.FolioVenta::legible((int) ($otra->folio ?? 0)).'. Si es el mismo pago, responde «Ya estaba registrado». Si es otra copia, Administración debe autorizarla.');
        $id = (string) Str::uuid();
        $contenido = [
            'paquete_id' => $pedido->paquete_id, 'revision_paquete' => $pedido->revision_paquete, 'referencia' => $pedido->referencia,
            'nombre_paquete' => $pedido->nombre_paquete, 'precio_cop' => $pedido->precio_cop, 'componentes' => json_encode($pedido->componentes, JSON_THROW_ON_ERROR),
        ];
        DB::table('ventas')->insert($contenido + ['id' => $id, 'folio' => FolioVenta::reservar(), 'vendedor_id' => null, 'origen' => 'portal', 'registro_id' => $pedido->registro_id, 'created_at' => now()]);
        DB::table('lineas_venta')->insert($contenido + ['venta_id' => $id, 'posicion' => 1, 'fotos_digitales' => $pedido->fotos_digitales, 'fotos_impresas' => $pedido->fotos_impresas]);
        $pedido->forceFill(['venta_id' => $id])->cerrar(Pedido::PAGADO);
        CompraUnica::usarCopia($autorizada, $id, $pedido->id);
        $pedido->reportes()->whereNull('venta_id')->update(['venta_id' => $id]);
        $this->operacion($reporte->user_id, 'vender-portal', $id, null, (string) Str::uuid());

        return DB::table('ventas')->where('id', $id)->first();
    }

    /** Une el aviso con un abono que ya existe en la compra de esa persona. No crea otro. @return array<string, mixed> */
    private function yaRegistrado(ReporteDePago $reporte, ?Pedido $pedido, string $abonoId): array
    {
        $abono = DB::table('abonos')->join('ventas', 'ventas.id', '=', 'abonos.venta_id')->where('abonos.id', $abonoId)
            ->when($reporte->venta_id !== null, fn ($abonos) => $abonos->where('ventas.id', $reporte->venta_id), fn ($abonos) => $abonos->where('ventas.registro_id', $reporte->registro_id))
            ->first(['abonos.id', 'abonos.venta_id', 'abonos.confirmado_en', 'ventas.folio']);
        abort_unless($abono !== null, 404, 'Ese abono no es de esta compra.');
        abort_if(ReporteDePago::query()->where('abono_id', $abono->id)->exists(), 409, 'Ese abono ya está unido a otro pago reportado.');
        $reporte->forceFill(['estado' => ReporteDePago::CONFIRMADO, 'resolucion' => self::YA_REGISTRADO, 'motivo' => null, 'venta_id' => $abono->venta_id, 'abono_id' => $abono->id]);
        // El vendedor ya le vendió: el pedido sobra, salvo que tenga otro pago en camino.
        if ($pedido?->estado === Pedido::ABIERTO && $pedido->reportes()->whereKeyNot($reporte->id)->whereIn('estado', ReporteDePago::SIN_RESOLVER)->doesntExist()) {
            $pedido->cerrar(Pedido::CERRADO);
        }

        return ['folio' => FolioVenta::legible((int) $abono->folio), 'abono_confirmado' => $abono->confirmado_en !== null];
    }

    /** @return array<string, mixed> */
    private function faltaDato(ReporteDePago $reporte, string $motivo): array
    {
        $reporte->forceFill(['estado' => ReporteDePago::FALTA_DATO, 'motivo' => $motivo]);

        return [];
    }

    /** @return array<string, mixed> */
    private function noLlego(ReporteDePago $reporte, string $motivo): array
    {
        $reporte->forceFill(['estado' => ReporteDePago::NO_LLEGO, 'resolucion' => ReporteDePago::NO_LLEGO, 'motivo' => $motivo, 'vigente' => null]);

        return [];
    }

    private function operacion(int $actor, string $accion, string $venta, ?string $abono, string $operacion, ?string $importe = null): void
    {
        $resultado = ['venta_id' => $venta, 'abono_id' => $abono, 'accion' => $accion];
        DB::table('operaciones_comerciales')->insert($resultado + [
            'actor_id' => $actor, 'operation_id' => $operacion, 'huella' => PagosDelPortal::huella($resultado + ['importe' => $importe]),
            'resultado' => json_encode($resultado + ['importe_cop' => $importe], JSON_THROW_ON_ERROR), 'created_at' => now(),
        ]);
    }
}
