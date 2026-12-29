<?php

namespace App\Servicios;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Las compras de una cuenta de graduando. Nunca dice quién vendió ni en qué va una prenda. */
class ComprasDeGraduando
{
    public function __construct(private readonly PortalGraduando $portal) {}

    /** @return array{disponible: bool, ventas: list<array<string, mixed>>} */
    public function todo(User $cuenta): array
    {
        if (! config('comercial.habilitado')) {
            return ['disponible' => false, 'ventas' => []];
        }

        return ['disponible' => true, 'ventas' => $this->ventas($cuenta)];
    }

    /** @return list<array<string, mixed>> */
    private function ventas(User $cuenta): array
    {
        $ceremonias = $this->portal->ceremonias($cuenta)->keyBy('id');
        $ventas = DB::table('ventas')->whereIn('registro_id', $ceremonias->keys())->orderByDesc('created_at')->orderByDesc('folio')->get();
        $lineas = DB::table('lineas_venta')->whereIn('venta_id', $ventas->pluck('id'))->orderBy('posicion')->get()->groupBy('venta_id');
        $abonos = DB::table('abonos')->whereIn('venta_id', $ventas->pluck('id'))->orderBy('created_at')->orderBy('id')->get()->groupBy('venta_id');

        return $ventas->map(function (object $venta) use ($ceremonias, $lineas, $abonos): array {
            $recibos = $abonos->get($venta->id, collect());
            $pagado = (int) $recibos->whereNotNull('confirmado_en')->sum('importe_cop');

            return [
                'id' => $venta->id, 'folio' => FolioVenta::legible($venta->folio), 'fecha' => self::dia($venta->created_at),
                'ceremonia' => collect($ceremonias[$venta->registro_id])->only(['id', 'nombre', 'institucion', 'fecha', 'estado'])->all(),
                'paquetes' => $lineas->get($venta->id, collect([$venta]))->map(self::contenido(...))->values()->all(),
                'total' => (string) $venta->precio_cop, 'pagado' => (string) $pagado, 'saldo' => (string) ($venta->precio_cop - $pagado),
                'abonos' => $this->abonos($recibos),
            ];
        })->all();
    }

    /** @return array{nombre: string, contenido: list<array{nombre: string, cantidad: int}>} */
    private static function contenido(object $linea): array
    {
        return [
            'nombre' => $linea->nombre_paquete,
            'contenido' => array_map(fn (array $uno): array => ['nombre' => $uno['nombre'], 'cantidad' => (int) $uno['cantidad']],
                json_decode($linea->componentes, true, flags: JSON_THROW_ON_ERROR)),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function abonos(Collection $recibos): array
    {
        return $recibos->map(fn (object $abono): array => [
            'fecha' => self::dia($abono->created_at), 'valor' => (string) $abono->importe_cop, 'medio' => $abono->medio,
            'estado' => $abono->confirmado_en === null ? 'por_confirmar' : 'confirmado',
        ])->values()->all();
    }

    private static function dia(string $instante): string
    {
        return Carbon::parse($instante, 'UTC')->setTimezone('America/Bogota')->toDateString();
    }
}
