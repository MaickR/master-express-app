<?php

namespace App\Servicios;

use App\Models\MedioDePago;
use App\Models\Pedido;
use App\Models\ReporteDePago;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Las compras de una cuenta de graduando. Nunca dice quién vendió ni en qué va una prenda. */
class ComprasDeGraduando
{
    public function __construct(private readonly PortalGraduando $portal) {}

    /** @return array{disponible: bool, se_puede_pagar: bool, copias: list<object>, ventas: list<array<string, mixed>>, pedidos: list<array<string, mixed>>} */
    public function todo(User $cuenta): array
    {
        if (! config('comercial.habilitado')) {
            return ['disponible' => false, 'se_puede_pagar' => false, 'copias' => [], 'ventas' => [], 'pedidos' => []];
        }
        $ceremonias = $this->portal->ceremonias($cuenta)->keyBy('id');
        $reportes = ReporteDePago::query()->where('user_id', $cuenta->id)->whereIn('registro_id', $ceremonias->keys())
            ->where(fn ($filas) => $filas->whereIn('estado', ReporteDePago::SIN_RESOLVER)->orWhere(fn ($uno) => $uno->where('estado', ReporteDePago::NO_LLEGO)->whereNull('visto_en')))
            ->orderBy('id')->get();

        return [
            'disponible' => true, 'se_puede_pagar' => MedioDePago::hayAlguno(),
            'copias' => DB::table('autorizaciones_de_copia')->whereIn('registro_id', $ceremonias->keys())->where('pendiente', 1)->get(['registro_id', 'paquete_id'])->all(),
            'ventas' => $this->ventas($ceremonias, $reportes->groupBy('venta_id')), 'pedidos' => $this->pedidos($cuenta, $ceremonias, $reportes->groupBy('pedido_id')),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function ventas(Collection $ceremonias, Collection $reportes): array
    {
        $ventas = DB::table('ventas')->whereNull('anulada_en')->whereIn('registro_id', $ceremonias->keys())->orderByDesc('created_at')->orderByDesc('folio')->get();
        $lineas = DB::table('lineas_venta')->whereIn('venta_id', $ventas->pluck('id'))->orderBy('posicion')->get()->groupBy('venta_id');
        $abonos = DB::table('abonos')->whereIn('venta_id', $ventas->pluck('id'))->orderBy('created_at')->orderBy('id')->get()->groupBy('venta_id');

        return $ventas->map(function (object $venta) use ($ceremonias, $lineas, $abonos, $reportes): array {
            $recibos = $abonos->get($venta->id, collect());
            $pagado = (int) $recibos->whereNotNull('confirmado_en')->sum('importe_cop');
            $regla = new ReglaDePago((int) $venta->precio_cop, (int) $recibos->sum('importe_cop'));

            return [
                'id' => $venta->id, 'folio' => FolioVenta::legible($venta->folio), 'fecha' => self::dia($venta->created_at), 'ceremonia' => self::ceremonia($ceremonias[$venta->registro_id]),
                'paquetes' => $lineas->get($venta->id, collect([$venta]))->map(fn (object $linea): array => ['paquete_id' => (int) $linea->paquete_id, 'nombre' => $linea->nombre_paquete]
                    + self::contenido(json_decode($linea->componentes, true, flags: JSON_THROW_ON_ERROR), $linea->fotos_digitales ?? null, $linea->fotos_impresas ?? null))->values()->all(),
                'total' => (string) $venta->precio_cop, 'pagado' => (string) $pagado, 'saldo' => (string) ($venta->precio_cop - $pagado),
                'minimo' => (string) $regla->minimo, 'maximo' => (string) $regla->maximo, 'falta' => (string) $regla->falta,
                'abonos' => $this->abonos($recibos), 'reportes' => $this->reportes($reportes->get($venta->id)),
            ];
        })->all();
    }

    /** Los que siguen en pie y los que se cerraron con un pago que no llegó y todavía no se ha visto. @return list<array<string, mixed>> */
    private function pedidos(User $cuenta, Collection $ceremonias, Collection $reportes): array
    {
        return Pedido::query()->where('user_id', $cuenta->id)->whereIn('registro_id', $ceremonias->keys())->whereNull('venta_id')
            ->where(fn ($pedidos) => $pedidos->where(fn ($uno) => $uno->enPie())->orWhereIn('id', $reportes->keys()->filter()))->orderByDesc('id')->get()
            ->map(fn (Pedido $pedido): array => [
                'id' => $pedido->id, 'folio' => $pedido->folio(), 'fecha' => self::dia($pedido->created_at), 'paquete_id' => $pedido->paquete_id, 'minimo' => (string) (new ReglaDePago($pedido->precio_cop, 0))->minimo, 'nombre' => $pedido->nombre_paquete, 'precio' => (string) $pedido->precio_cop,
                'abierto' => $pedido->estado === Pedido::ABIERTO && ! $pedido->vencio(), 'vence' => self::dia($pedido->vence_en), 'ceremonia' => self::ceremonia($ceremonias[$pedido->registro_id]),
                'reportes' => $this->reportes($reportes->get($pedido->id)),
            ] + self::contenido($pedido->componentes, $pedido->fotos_digitales, $pedido->fotos_impresas))->all();
    }

    /** Las fotos sin definir van en nulo: no se dice «0 fotos» de algo que nadie ha contado. @return array{contenido: list<array{nombre: string, cantidad: int}>, fotos: array{digitales: ?int, impresas: ?int}} */
    public static function contenido(array $componentes, ?int $digitales, ?int $impresas): array
    {
        return [
            'contenido' => array_map(fn (array $uno): array => ['nombre' => $uno['nombre'], 'cantidad' => (int) $uno['cantidad']], $componentes),
            'fotos' => ['digitales' => $digitales, 'impresas' => $impresas],
        ];
    }

    /** @return array<string, mixed> */
    private static function ceremonia(array $ceremonia): array
    {
        return collect($ceremonia)->only(['id', 'nombre', 'institucion', 'fecha', 'estado'])->all();
    }

    /** @return list<array<string, mixed>> */
    private function abonos(Collection $recibos): array
    {
        return $recibos->map(fn (object $abono): array => [
            'fecha' => self::dia($abono->created_at), 'valor' => (string) $abono->importe_cop, 'medio' => $abono->medio,
            'estado' => $abono->confirmado_en === null ? 'por_confirmar' : 'confirmado',
        ])->values()->all();
    }

    /** @param Collection<int, ReporteDePago>|null $reportes @return list<array<string, mixed>> */
    private function reportes(?Collection $reportes): array
    {
        return ($reportes ?? collect())->map(fn (ReporteDePago $uno): array => [
            'id' => $uno->id, 'estado' => $uno->estado, 'valor' => (string) $uno->importe_cop, 'medio' => $uno->medio, 'comprobante' => $uno->comprobante, 'quien_pago' => $uno->quien_pago,
            'fecha_pago' => $uno->fecha_pago->toDateString(), 'con_foto' => $uno->archivo !== null, 'es_pdf' => ArchivosPrivados::esPdf($uno->archivo), 'motivo' => $uno->motivo,
        ])->values()->all();
    }

    public static function dia(mixed $instante): string
    {
        return Carbon::parse($instante, 'UTC')->setTimezone('America/Bogota')->toDateString();
    }
}
