<?php

namespace App\Servicios;

use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Conteos, arreglos, bajas, faltantes y prendas nuevas. Los saldos y los movimientos se escriben con InventarioTaller. */
class BodegaTaller
{
    /** Cómo se nombra cada clase de prenda y en qué modalidad se guarda. */
    public const array CLASES = ['presta' => 'reutilizable', 'hace' => 'elaborado', 'llega' => 'terminado'];

    public function __construct(
        private readonly ClaveDeInscripcion $claves,
        private readonly AmbitoTaller $ambito,
        private readonly InventarioTaller $inventario,
        private readonly TableroTaller $tablero,
        private readonly LibroTaller $libro,
    ) {}

    // ---------------------------------------------------------------- Operaciones

    /** «Contar de nuevo» o «Corregir conteo»: fija cuántas hay guardadas de verdad. */
    public function contar(User $actor, array $datos, bool $administracion): array
    {
        $canonico = ['articulo' => (int) $datos['articulo_id'], 'ubicacion' => (int) $datos['ubicacion_id'], 'cantidad' => (int) $datos['cantidad'],
            'revision' => isset($datos['revision']) ? (int) $datos['revision'] : null];

        return $this->escribir($actor, $datos['intencion'], 'corregir-conteo', $canonico, $administracion, function (User $cuenta) use ($canonico): array {
            [$articulo, $sitio] = $this->lugarDe($canonico);
            $existencia = $this->inventario->existencia($articulo->id, $sitio->id, true);
            $contada = $existencia->conteo_inicial_en !== null;
            abort_if($contada ? (int) $existencia->revision !== $canonico['revision'] : $canonico['revision'] !== null && (int) $existencia->revision !== $canonico['revision'],
                409, 'La cantidad cambió mientras contabas. Mira cuántas dice ahora y vuelve a escribirla.');
            $antes = (int) $existencia->aptas;
            $ahora = $canonico['cantidad'];
            abort_if($ahora < (int) $existencia->apartadas, 422, 'Hay '.$existencia->apartadas.' separadas para una ceremonia. El conteo no puede ser menor.');
            $nombre = $this->nombre($articulo);
            if ($contada && $antes === $ahora) {
                return ['resumen' => 'La cuenta estaba bien: hay '.$ahora.' de '.$nombre.'.', 'ubicacion_id' => $sitio->id];
            }
            if (! $contada) {
                DB::table('existencias_taller')->where('id', $existencia->id)->update(['conteo_inicial_en' => now(), 'conteo_inicial_por' => $cuenta->id]);
            }
            $this->inventario->actualizarExistencia($existencia, ['aptas' => $ahora]);
            $motivo = $contada ? 'Conteo corregido: de '.$antes.' a '.$ahora : 'Primer conteo';

            return [
                'resumen' => 'Ahora hay '.$ahora.' de '.$nombre.'. El cambio quedó en Entradas y salidas.', 'ubicacion_id' => $sitio->id,
                'movimientos' => [$this->inventario->movimientoNuevo($contada ? 'ajuste' : 'conteo_inicial', $cuenta, $articulo, $sitio, $existencia->id, $contada ? abs($ahora - $antes) : $ahora, 'apta', $motivo,
                    ['detalle' => ['antes' => $antes, 'despues' => $ahora]])],
                'incidencias' => $contada ? [['tipo' => 'ajuste', 'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'cantidad' => abs($ahora - $antes), 'descripcion' => $motivo]] : [],
            ];
        });
    }

    /** Dañadas que ya se arreglaron: vuelven a contarse para usar. */
    public function arreglar(User $actor, array $datos): array
    {
        return $this->deDanadas($actor, $datos, 'arreglo', function (object $articulo, object $existencia, int $cantidad): array {
            return [['aptas' => (int) $existencia->aptas + $cantidad], 'Ya se arreglaron',
                $this->inventario->plural($cantidad, 'Volvió', 'Volvieron').' '.$cantidad.' de '.$this->nombre($articulo).' a la cuenta para usar.'];
        });
    }

    /** Dañadas que ya no sirven: salen de la cuenta y no vuelven. */
    public function darDeBaja(User $actor, array $datos): array
    {
        return $this->deDanadas($actor, $datos, 'baja', function (object $articulo, object $existencia, int $cantidad): array {
            return [[], 'Se dieron de baja', $this->inventario->plural($cantidad, 'Se dio', 'Se dieron').' de baja '.$cantidad.' de '.$this->nombre($articulo).'. Ya no '.$this->inventario->plural($cantidad, 'cuenta', 'cuentan').' en la bodega.'];
        });
    }

    /** Suma a la bodega las que se consiguieron para completar una ceremonia. */
    public function resolverFaltante(User $actor, int $ceremonia, array $datos): array
    {
        $prendas = collect($datos['prendas'])->map(fn (array $una) => ['renglon' => (int) $una['renglon_id'], 'cantidad' => (int) $una['cantidad']])->sortBy('renglon')->values();
        $canonico = ['ceremonia' => $ceremonia, 'ubicacion' => (int) $datos['ubicacion_id'], 'prendas' => $prendas->all()];

        return $this->libro->operar($actor, $datos['intencion'], 'resolver-faltante', $canonico, $ceremonia, function (User $cuenta) use ($ceremonia, $canonico, $prendas): array {
            $sitio = $this->sitio($canonico['ubicacion']);
            $filas = DB::table('renglones_preparacion as renglon')->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'renglon.necesidad_id')
                ->where('necesidad.ceremonia_id', $ceremonia)->where('renglon.estado', 'confirmado')->whereIn('renglon.id', $prendas->pluck('renglon'))->get(['renglon.id', 'renglon.articulo_id'])->keyBy('id');
            abort_if($filas->count() !== $prendas->count(), 422, 'El pedido cambió. Vuelve a abrir la ceremonia y mira qué falta.');
            abort_if($this->inventario->ceremoniaCancelada($ceremonia), 422, 'La ceremonia está cancelada: ya no hace falta conseguir prendas.');
            $movimientos = [];
            foreach ($prendas as $una) {
                $articulo = $this->inventario->articulo((int) $filas[$una['renglon']]->articulo_id, true);
                abort_if($this->tablero->seHace($articulo), 422, 'Esta prenda la hace Taller. Anótala como terminada cuando esté hecha.');
                $existencia = $this->inventario->existenciaContada($articulo->id, $sitio->id);
                $this->inventario->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas + $una['cantidad']]);
                $movimientos[] = $this->inventario->movimientoNuevo('entrada_prendas', $cuenta, $articulo, $sitio, $existencia->id, $una['cantidad'], 'apta', 'Se consiguieron para completar el pedido', ['ceremonia_id' => $ceremonia, 'renglon_id' => $una['renglon']]);
            }
            $total = (int) $prendas->sum('cantidad');

            return ['resumen' => $this->inventario->plural($total, 'Se sumó 1 prenda', 'Se sumaron '.$total.' prendas').' a la bodega.', 'movimientos' => $movimientos, 'ubicacion_id' => $sitio->id];
        }, fn (User $cuenta) => abort_unless($this->ambito->usaUbicacion($cuenta->id, $canonico['ubicacion'], true), 404));
    }

    /** Administración agrega una prenda, con sus tallas y cuántas hay de cada una. El código se genera solo. */
    public function agregarPrenda(User $actor, array $datos): array
    {
        $nombre = $this->limpio($datos['nombre']);
        $tallas = collect($datos['tallas'])->map(fn (array $una) => ['talla' => $this->limpio((string) ($una['talla'] ?? '')) ?: null, 'cantidad' => (int) $una['cantidad']])->values();
        $canonico = ['nombre' => $nombre, 'clase' => $datos['clase'], 'ubicacion' => (int) $datos['ubicacion_id'], 'tallas' => $tallas->all()];

        return $this->libro->administrar($actor, $datos['intencion'], 'agregar-prenda', $canonico, null, function (User $cuenta) use ($canonico, $nombre, $tallas): array {
            $sitio = $this->sitio($canonico['ubicacion']);
            $claves = $tallas->map(fn (array $una) => $this->claves->plegar((string) $una['talla']));
            if ($claves->unique()->count() !== $claves->count()) {
                throw ValidationException::withMessages(['tallas' => 'Escribiste la misma talla dos veces. Deja una sola con la cantidad completa.']);
            }
            if ($claves->count() > 1 && $claves->contains('')) {
                throw ValidationException::withMessages(['tallas' => 'Escribe la talla de cada una.']);
            }
            $modalidad = self::CLASES[$canonico['clase']];
            $iguales = DB::table('articulos_taller')->where('nombre', $nombre)->lockForUpdate()->get()
                ->filter(fn (object $fila) => $this->claves->plegar($fila->nombre) === $this->claves->plegar($nombre));
            $otra = $iguales->first(fn (object $fila) => $fila->modalidad !== $modalidad || (bool) $fila->reutilizable !== ($modalidad === 'reutilizable'));
            if ($otra !== null) {
                throw ValidationException::withMessages(['nombre' => 'Ya hay una prenda con ese nombre y se maneja de otra forma. Escribe un nombre distinto.']);
            }
            $existe = $iguales->first(fn (object $fila) => $claves->contains($fila->variante_normalizada));
            if ($existe !== null) {
                throw ValidationException::withMessages(['tallas' => $this->nombre($existe).($existe->activo ? ' ya está en la bodega. Para cambiar cuántas hay, usa «Corregir conteo».' : ' ya existe, pero dejó de usarse.')]);
            }
            $ahora = now();
            $referencia = $iguales->first()?->referencia;
            $movimientos = [];
            foreach ($tallas as $posicion => $una) {
                $provisional = $referencia ?? 'nueva-'.Str::random(20);
                $id = DB::table('articulos_taller')->insertGetId([
                    'nombre' => $nombre, 'referencia' => $provisional, 'referencia_normalizada' => $this->claves->plegar($provisional), 'variante' => $una['talla'], 'variante_normalizada' => $claves[$posicion],
                    'unidad_base' => InventarioTaller::UNIDAD, 'unidad_normalizada' => InventarioTaller::UNIDAD, 'modalidad' => $modalidad, 'reutilizable' => $modalidad === 'reutilizable',
                    'elaborado' => $modalidad === 'elaborado', 'campos_especificacion' => '[]', 'creado_por' => $cuenta->id, 'created_at' => $ahora, 'updated_at' => $ahora,
                ]);
                if ($referencia === null) {
                    $referencia = 'PR-'.str_pad((string) $id, 5, '0', STR_PAD_LEFT);
                    DB::table('articulos_taller')->where('id', $id)->update(['referencia' => $referencia, 'referencia_normalizada' => $this->claves->plegar($referencia)]);
                }
                $articulo = $this->inventario->articulo($id, true);
                $existencia = $this->abrir($cuenta, $articulo, $sitio);
                $this->inventario->actualizarExistencia($existencia, ['aptas' => $una['cantidad']]);
                $movimientos[] = $this->inventario->movimientoNuevo('conteo_inicial', $cuenta, $articulo, $sitio, $existencia->id, $una['cantidad'], 'apta', 'Prenda nueva');
            }
            $cuantas = $tallas->count();

            return ['resumen' => '«'.$nombre.'» ya está en la bodega'.($cuantas > 1 ? ', con '.$cuantas.' tallas' : '').'. Ya se puede pedir.', 'movimientos' => $movimientos, 'ubicacion_id' => $sitio->id];
        });
    }

    // ---------------------------------------------------------------- Apoyos de los pedidos

    /**
     * Deja libres prendas separadas que ya no hacen falta para un pedido.
     *
     * @return list<array<string, mixed>> movimientos
     */
    public function liberar(User $cuenta, object $renglon, object $articulo, int $cantidad, int $ceremonia, string $motivo): array
    {
        $movimientos = [];
        foreach ($cantidad <= 0 ? [] : DB::table('apartados_taller')->where('renglon_id', $renglon->id)->where('pendientes', '>', 0)->orderByDesc('id')->get(['id', 'existencia_id', 'ubicacion_id']) as $previo) {
            $existencia = DB::table('existencias_taller')->where('id', $previo->existencia_id)->lockForUpdate()->first();
            $apartado = DB::table('apartados_taller')->where('id', $previo->id)->lockForUpdate()->first();
            $parte = min($cantidad, (int) $apartado->pendientes);
            if ($parte === 0) {
                break;
            }
            $this->inventario->actualizarExistencia($existencia, ['apartadas' => (int) $existencia->apartadas - $parte]);
            DB::table('apartados_taller')->where('id', $apartado->id)->update(['pendientes' => (int) $apartado->pendientes - $parte, 'liberadas' => (int) $apartado->liberadas + $parte,
                'revision' => (int) $apartado->revision + 1, 'updated_at' => now()]);
            $sitio = DB::table('ubicaciones_taller')->where('id', $previo->ubicacion_id)->first();
            $movimientos[] = $this->inventario->movimientoNuevo('liberacion', $cuenta, $articulo, $sitio, $existencia->id, $parte, 'apta', $motivo, ['renglon_id' => $renglon->id, 'ceremonia_id' => $ceremonia, 'apartado_id' => $apartado->id]);
            $cantidad -= $parte;
        }

        return $movimientos;
    }

    /** Lleva a la bodega prendas terminadas de un pedido. @param null|Collection<int, int> $lugares @return array<string, mixed> movimiento */
    public function guardarTerminadas(User $cuenta, object $articulo, int $cantidad, string $motivo, int $ceremonia, int $renglon, ?Collection $lugares = null): array
    {
        $sitio = $this->lugarPara((int) $articulo->id, $lugares);
        $existencia = $this->abrir($cuenta, $articulo, $sitio);
        $this->inventario->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas + $cantidad]);

        return $this->inventario->movimientoNuevo('entrada_produccion', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'apta', $motivo, ['ceremonia_id' => $ceremonia, 'renglon_id' => $renglon]);
    }

    public function nombre(object $articulo): string
    {
        ['nombre' => $nombre, 'talla' => $talla] = $this->tablero->nombreYTalla($articulo);

        return $nombre.($talla === null ? '' : ', '.mb_strtolower(mb_substr($talla, 0, 1)).mb_substr($talla, 1));
    }

    /** Donde ya se guarda esa prenda o, si no se guarda en ninguno, el primer lugar que se use. */
    private function lugarPara(int $articulo, ?Collection $lugares): object
    {
        $sitio = DB::table('ubicaciones_taller as sitio')->leftJoin('existencias_taller as existencia', fn ($une) => $une->on('existencia.ubicacion_id', '=', 'sitio.id')->where('existencia.articulo_id', $articulo))
            ->where('sitio.activa', true)->when($lugares !== null, fn ($consulta) => $consulta->whereIn('sitio.id', $lugares))
            ->orderByRaw('existencia.conteo_inicial_en IS NULL')->orderByDesc('existencia.aptas')->orderBy('sitio.nombre')->first(['sitio.*']);
        abort_if($sitio === null, 422, 'No hay un lugar para guardar las prendas. Administración debe agregar uno en Bodega.');

        return $sitio;
    }

    /** Una prenda que todavía no se contaba en un lugar empieza en cero antes de la primera entrada. */
    private function abrir(User $cuenta, object $articulo, object $sitio): object
    {
        $existencia = $this->inventario->existencia((int) $articulo->id, (int) $sitio->id, true);
        if ($existencia->conteo_inicial_en === null) {
            DB::table('existencias_taller')->where('id', $existencia->id)->update(['conteo_inicial_en' => now(), 'conteo_inicial_por' => $cuenta->id]);
        }

        return $existencia;
    }

    /** @param callable(object, object, int): array{0: array<string, int>, 1: string, 2: string} $aplicar */
    private function deDanadas(User $actor, array $datos, string $tipo, callable $aplicar): array
    {
        $canonico = ['articulo' => (int) $datos['articulo_id'], 'ubicacion' => (int) $datos['ubicacion_id'], 'cantidad' => (int) $datos['cantidad'], 'revision' => (int) $datos['revision']];

        return $this->escribir($actor, $datos['intencion'], $tipo.'-danadas', $canonico, false, function (User $cuenta) use ($canonico, $tipo, $aplicar): array {
            [$articulo, $sitio] = $this->lugarDe($canonico);
            $existencia = $this->inventario->existenciaContada($articulo->id, $sitio->id, $canonico['revision']);
            $cantidad = $canonico['cantidad'];
            abort_if($cantidad > (int) $existencia->danadas, 422, (int) $existencia->danadas === 0 ? 'No hay dañadas de esta prenda.' : 'Solo hay '.$existencia->danadas.' dañadas.');
            [$cambios, $motivo, $resumen] = $aplicar($articulo, $existencia, $cantidad);
            $this->inventario->actualizarExistencia($existencia, $cambios + ['danadas' => (int) $existencia->danadas - $cantidad]);

            return [
                'resumen' => $resumen, 'ubicacion_id' => $sitio->id,
                'movimientos' => [$this->inventario->movimientoNuevo($tipo, $cuenta, $articulo, $sitio, $existencia->id, $cantidad, $tipo === 'arreglo' ? 'apta' : 'danada', $motivo)],
                'incidencias' => [['tipo' => $tipo, 'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'cantidad' => $cantidad, 'descripcion' => $motivo]],
            ];
        });
    }

    private function escribir(User $actor, string $intencion, string $accion, array $canonico, bool $administracion, callable $aplicar): array
    {
        return $administracion ? $this->libro->administrar($actor, $intencion, $accion, $canonico, null, $aplicar)
            : $this->libro->operar($actor, $intencion, $accion, $canonico, null, $aplicar, fn (User $cuenta) => abort_unless($this->ambito->usaUbicacion($cuenta->id, $canonico['ubicacion'], true), 404));
    }

    /** @return array{0: object, 1: object} */
    private function lugarDe(array $canonico): array
    {
        return [$this->inventario->articulo($canonico['articulo'], false), $this->sitio($canonico['ubicacion'])];
    }

    private function sitio(int $id): object
    {
        $sitio = DB::table('ubicaciones_taller')->where('id', $id)->first();
        abort_if($sitio === null || ! $sitio->activa, 422, 'Ese lugar ya no se usa. Elige otro.');

        return $sitio;
    }

    private function limpio(string $texto): string
    {
        return trim(preg_replace('/\s+/u', ' ', $texto) ?? '');
    }
}
