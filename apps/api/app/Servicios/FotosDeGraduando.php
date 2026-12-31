<?php

namespace App\Servicios;

use App\Jobs\PrepararDescarga;
use App\Models\Foto;
use App\Models\FotoDePersona;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Las fotos y los envíos de una cuenta de graduando. Con saldo solo entrega la muestra. */
class FotosDeGraduando
{
    public const string FALTA_PAGAR = 'La descarga se abre cuando tu compra esté pagada y confirmada.';

    public function __construct(private readonly PortalGraduando $portal) {}

    /** Un bloque por compra que trae fotos. @return array<string, mixed> */
    public function todo(User $cuenta): array
    {
        if (! config('comercial.habilitado')) {
            return ['disponible' => false, 'compras' => []];
        }
        $ceremonias = $this->portal->ceremonias($cuenta)->keyBy('id');
        $ventas = DB::table('ventas')->whereNull('ventas.anulada_en')->joinSub(FotosCompradas::porVenta(), 'incluye', 'incluye.venta_id', '=', 'ventas.id')->whereIn('registro_id', $ceremonias->keys())
            ->orderByDesc('created_at')->orderByDesc('folio')->get(['ventas.id', 'folio', 'registro_id', 'precio_cop', 'pagada_en', 'created_at', 'digitales', 'impresas']);
        $ids = $ventas->pluck('id');
        $fotos = FotoDePersona::query()->with('foto')->whereIn('venta_id', $ids)->where('estado', FotoDePersona::PUBLICADA)->orderBy('id')->get()->groupBy('venta_id');
        $pagado = DB::table('abonos')->whereIn('venta_id', $ids)->whereNotNull('confirmado_en')->groupBy('venta_id')->selectRaw('venta_id, SUM(importe_cop) suma')->pluck('suma', 'venta_id');
        $paquetes = DB::table('lineas_venta')->whereIn('venta_id', $ids)->orderBy('posicion')->get(['venta_id', 'nombre_paquete'])->groupBy('venta_id');
        $envios = DB::table('envios_de_fotos')->whereIn('venta_id', $ids)->get()->keyBy('venta_id');

        return ['disponible' => true, 'compras' => $ventas->map(function (object $venta) use ($ceremonias, $fotos, $pagado, $paquetes, $envios): ?array {
            $suyas = $fotos->get($venta->id, new Collection);
            [$digitales, $impresas] = [(int) $venta->digitales, (int) $venta->impresas];
            if ($digitales + $impresas === 0 && $suyas->isEmpty()) {
                return null;
            }
            $pagada = $venta->pagada_en !== null;

            return [
                'venta_id' => $venta->id, 'folio' => FolioVenta::legible((int) $venta->folio), 'fecha' => ComprasDeGraduando::dia($venta->created_at),
                'paquetes' => $paquetes->get($venta->id, collect())->pluck('nombre_paquete')->all(),
                'ceremonia' => collect($ceremonias[$venta->registro_id])->only(['id', 'nombre', 'institucion', 'fecha', 'estado'])->all(),
                'digitales' => $digitales, 'impresas' => $impresas, 'pagada' => $pagada, 'saldo' => $pagada ? '0' : (string) max(0, $venta->precio_cop - (int) $pagado->get($venta->id, 0)),
                'estado' => match (true) {
                    $suyas->isEmpty() => 'en_preparacion', $pagada => 'listas', default => 'esperando_pago',
                },
                'fotos' => $suyas->map(fn (FotoDePersona $una): array => ['id' => $una->id, 'ancho' => $una->foto->ancho, 'alto' => $una->foto->alto, 'nueva' => $una->vista_en === null])->all(),
                'envio' => $impresas > 0 && $pagada ? self::envio($envios->get($venta->id)) : null,
            ];
        })->filter()->values()->all()];
    }

    /** @return array<string, mixed> */
    public static function envio(?object $envio): array
    {
        return $envio === null ? ['estado' => 'sin_datos'] : ['estado' => $envio->estado, 'modo' => $envio->modo, 'revision' => $envio->revision, 'motivo' => $envio->motivo]
            + collect((array) $envio)->only(['departamento', 'ciudad', 'direccion', 'barrio', 'indicaciones', 'recibe', 'celular', 'transportadora', 'guia', 'entregado_a'])->all();
    }

    /** El enlace de una foto, solo si es suya, está publicada y la versión le corresponde. */
    public function enlace(User $cuenta, int $id, string $version): string
    {
        $una = $this->publicada($cuenta, $id);
        $pagada = DB::table('ventas')->where('id', $una->venta_id)->whereNotNull('pagada_en')->exists();
        abort_if($version !== 'muestra' && ! $pagada, 409, self::FALTA_PAGAR);
        if ($version === 'original') {
            FotoDePersona::query()->whereKey($id)->whereNull('descargada_en')->update(['descargada_en' => now()]);
            $lugar = self::publicadas($una->venta_id)->pluck('id')->search($id);

            return AlmacenDeFotos::enlace($una->foto->ruta('original'), self::nombre((int) $lugar, $una->foto->tipo));
        }

        return AlmacenDeFotos::enlace($una->foto->ruta($version));
    }

    public function publicada(User $cuenta, int $id): FotoDePersona
    {
        $una = FotoDePersona::query()->with('foto')->whereIn('registro_id', $this->portal->registros($cuenta)->select('id'))->where('estado', FotoDePersona::PUBLICADA)->find($id);
        abort_unless($una?->foto->estado === Foto::LISTA, 404, PortalGraduando::NO_DISPONIBLE);

        return $una;
    }

    /** @param list<int> $ids */
    public function vistas(User $cuenta, array $ids): void
    {
        FotoDePersona::query()->whereKey($ids)->whereIn('registro_id', $this->portal->registros($cuenta)->select('id'))->where('estado', FotoDePersona::PUBLICADA)->whereNull('vista_en')->update(['vista_en' => now()]);
    }

    /** Un solo archivo con todas. Se arma en la cola y se vuelve a pedir hasta que esté. @return array{estado: string, url: ?string} */
    public function descargarTodas(User $cuenta, string $ventaId): array
    {
        $venta = $this->compra($cuenta, $ventaId);
        abort_if($venta->pagada_en === null, 409, self::FALTA_PAGAR);
        $fotos = self::publicadas($ventaId);
        abort_if($fotos->isEmpty(), 404, PortalGraduando::NO_DISPONIBLE);
        $conjunto = self::conjunto($fotos);
        $nueva = (string) Str::uuid();
        if (DB::table('descargas_de_fotos')->insertOrIgnore(['id' => $nueva, 'venta_id' => $ventaId, 'conjunto' => $conjunto, 'estado' => 'preparando', 'created_at' => now(), 'updated_at' => now()]) === 1) {
            PrepararDescarga::encolar($nueva);
        }
        $descarga = DB::table('descargas_de_fotos')->where('venta_id', $ventaId)->where('conjunto', $conjunto)->first();
        if ($descarga?->estado !== 'lista') {
            return ['estado' => 'preparando', 'url' => null];
        }
        DB::table('descargas_de_fotos')->where('id', $descarga->id)->update(['updated_at' => now()]);
        FotoDePersona::query()->whereKey($fotos->modelKeys())->whereNull('descargada_en')->update(['descargada_en' => now()]);

        return ['estado' => 'lista', 'url' => AlmacenDeFotos::enlace(AlmacenDeFotos::DESCARGAS."/{$descarga->id}.zip", 'Mis fotos de grado '.FolioVenta::legible((int) $venta->folio).'.zip')];
    }

    public function compra(User $cuenta, string $id, bool $bloquear = false): object
    {
        $venta = DB::table('ventas')->whereNull('anulada_en')->where('id', $id)->whereIn('registro_id', $this->portal->registros($cuenta)->select('id'))->when($bloquear, fn ($ventas) => $ventas->lockForUpdate())->first();
        abort_if($venta === null, 404, PortalGraduando::NO_DISPONIBLE);

        return $venta;
    }

    /** @return Collection<int, FotoDePersona> */
    public static function publicadas(string $venta): Collection
    {
        return FotoDePersona::query()->with('foto')->where('venta_id', $venta)->where('estado', FotoDePersona::PUBLICADA)->orderBy('id')->get();
    }

    /** @param Collection<int, FotoDePersona> $fotos */
    public static function conjunto(Collection $fotos): string
    {
        return hash('sha256', $fotos->map(fn (FotoDePersona $una): string => $una->id.':'.$una->publicada_en?->timestamp)->join(','));
    }

    public static function nombre(int $indice, string $tipo): string
    {
        return 'Foto de grado '.str_pad((string) ($indice + 1), 2, '0', STR_PAD_LEFT).'.'.$tipo;
    }
}
