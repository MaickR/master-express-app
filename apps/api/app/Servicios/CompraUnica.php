<?php

namespace App\Servicios;

use App\Models\Pedido;
use App\Models\ReporteDePago;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Un mismo paquete no se repite para la misma persona en la misma ceremonia. La persona se reconoce por su documento.
 * Siempre se llama dentro de una transacción y primero se bloquea la inscripción: así dos intentos a la vez dejan una sola compra.
 */
final class CompraUnica
{
    /** Bloquea la inscripción y su ceremonia, y devuelve las inscripciones de esa persona en ella. @return list<int> */
    public static function bloquear(int $registroId): array
    {
        $fila = DB::table('registros')->join('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')
            ->where('registros.id', $registroId)->lockForUpdate()->first(['registros.id', 'registros.ceremonia_id', 'graduandos.numero_documento']);
        abort_unless($fila !== null, 404);

        // * Las lecturas van con bloqueo: sin él, MySQL mostraría la foto del comienzo y no lo que acaba de guardar otra persona.
        return DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('registros.ceremonia_id', $fila->ceremonia_id)
            ->where(fn ($filas) => $filas->where('registros.id', $registroId)
                ->when(filled($fila->numero_documento), fn ($mismas) => $mismas->orWhere('graduandos.numero_documento', $fila->numero_documento)))
            ->sharedLock()->pluck('registros.id')->map(fn (mixed $id): int => (int) $id)->all();
    }

    /** La venta que ya tiene ese paquete. @param list<int> $registros */
    public static function venta(array $registros, int $paqueteId): ?object
    {
        return DB::table('ventas')->whereNull('anulada_en')->whereIn('registro_id', $registros)
            ->where(fn ($ventas) => $ventas->where('paquete_id', $paqueteId)
                ->orWhereExists(fn ($lineas) => $lineas->selectRaw('1')->from('lineas_venta')->whereColumn('lineas_venta.venta_id', 'ventas.id')->where('lineas_venta.paquete_id', $paqueteId)))
            ->orderByDesc('created_at')->sharedLock()->first(['id', 'folio', 'vendedor_id', 'registro_id', 'origen']);
    }

    /** La autorización de segunda copia que nadie ha usado. @param list<int> $registros */
    public static function copiaPendiente(array $registros, int $paqueteId): ?int
    {
        return DB::table('autorizaciones_de_copia')->whereIn('registro_id', $registros)->where('paquete_id', $paqueteId)->where('pendiente', 1)->lockForUpdate()->value('id');
    }

    public static function usarCopia(?int $copia, ?string $ventaId = null, ?int $pedidoId = null): void
    {
        if ($copia !== null) {
            DB::table('autorizaciones_de_copia')->where('id', $copia)->update(['pendiente' => null, 'venta_id' => $ventaId, 'pedido_id' => $pedidoId, 'usada_en' => now()]);
        }
    }

    /** Un pedido que se cerró sin comprar devuelve la autorización, salvo que ya haya otra lista. */
    public static function devolverCopia(int $pedidoId): void
    {
        $copia = DB::table('autorizaciones_de_copia')->where('pedido_id', $pedidoId)->whereNull('venta_id')->lockForUpdate()->first();
        if ($copia !== null && self::copiaPendiente([(int) $copia->registro_id], (int) $copia->paquete_id) === null) {
            DB::table('autorizaciones_de_copia')->where('id', $copia->id)->update(['pendiente' => 1, 'pedido_id' => null, 'usada_en' => null]);
        }
    }

    /**
     * Lo que se revisa antes de que un vendedor registre. Cierra los pedidos del portal que nadie ha pagado.
     *
     * @param  list<int>  $registros
     * @param  array<int, string>  $paquetes  Nombre por número de paquete.
     * @return array{copias: list<int>, cerrados: int}
     */
    public static function antesDeVender(User $vendedor, array $registros, array $paquetes): array
    {
        $copias = [];
        $cerrados = 0;
        foreach ($paquetes as $paqueteId => $nombre) {
            foreach (Pedido::query()->whereIn('registro_id', $registros)->where('paquete_id', $paqueteId)->where('estado', Pedido::ABIERTO)->orderBy('id')->lockForUpdate()->get() as $pedido) {
                if ($pedido->reportes()->whereIn('estado', ReporteDePago::SIN_RESOLVER)->sharedLock()->exists()) {
                    PorConfirmar::pedir('pago_en_camino', "Ya pidió «{$nombre}» en su portal y avisó un pago. Finanzas lo está verificando: espera su respuesta antes de vender ese paquete.", ['paquete_id' => $paqueteId]);
                }
                $pedido->cerrar(Pedido::CERRADO);
                $cerrados++;
            }
            $venta = self::venta($registros, $paqueteId);
            if ($venta === null) {
                continue;
            }
            $copia = self::copiaPendiente($registros, $paqueteId);
            if ($copia === null) {
                $propia = $venta->vendedor_id === $vendedor->id;
                $folio = FolioVenta::legible((int) $venta->folio);
                PorConfirmar::pedir('paquete_repetido', "Ya tiene «{$nombre}» en la venta {$folio}. ".match (true) {
                    $propia => 'Ábrela para registrar el abono.',
                    $venta->origen === 'portal' => 'La compró en su portal y la paga desde allí.',
                    default => 'La registró otra persona del equipo.',
                }.' Si necesita otra copia, pide a Administración que la autorice.', ['paquete_id' => $paqueteId, 'folio' => $folio, 'venta_id' => $propia ? $venta->id : null]);
            }
            $copias[] = $copia;
        }

        return ['copias' => $copias, 'cerrados' => $cerrados];
    }
}
