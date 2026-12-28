<?php

namespace App\Servicios;

use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Inventario físico de Taller (ME-TAL-F3).
 *
 * Reglas de saldo, por artículo y ubicación:
 * - aptas incluye las apartadas que siguen en el almacén;
 * - disponibles = aptas − apartadas;
 * - dañadas y por inspeccionar no suman disponibilidad;
 * - las prestadas viven en custodias y no cuentan como existencia.
 *
 * Toda escritura bloquea, en este orden: cuenta, renglón, concesión de ceremonia, concesión de ubicación,
 * existencia y apartado o custodia. El movimiento, el saldo y la constancia se guardan en la misma transacción.
 */
class InventarioTaller
{
    private const UNIDAD = 'pieza';

    private const MAXIMO = 100000;

    public function __construct(private readonly ClaveDeInscripcion $claves) {}

    // ---------------------------------------------------------------- Lectura de Taller

    /** @return array<string, mixed> */
    public function ubicaciones(User $actor): array
    {
        $this->exigirOperador($actor);

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => $this->ubicacionesDe($actor->id)->map(fn ($fila) => [
                'id' => (int) $fila->id,
                'nombre' => $fila->nombre,
                'descripcion' => $fila->descripcion,
            ])->values()->all(),
        ];
    }

    /** @param array<string, mixed> $filtros */
    public function existencias(User $actor, array $filtros): array
    {
        $this->exigirOperador($actor);
        $ubicacion = $this->ubicacionLegible($actor->id, isset($filtros['ubicacion']) ? (int) $filtros['ubicacion'] : null);
        if ($ubicacion === null) {
            return ['generado_en' => now()->toIso8601String(), 'ubicacion' => null, 'data' => [], 'meta' => $this->metaVacia()];
        }

        return $this->tablaExistencias((int) $ubicacion->id, $filtros) + [
            'ubicacion' => ['id' => (int) $ubicacion->id, 'nombre' => $ubicacion->nombre],
        ];
    }

    /** @param array<string, mixed> $filtros */
    public function movimientos(User $actor, array $filtros): array
    {
        $this->exigirOperador($actor);
        $ubicaciones = $this->ubicacionesDe($actor->id)->pluck('id')->map(fn ($id) => (int) $id)->all();
        if (isset($filtros['ubicacion'])) {
            $ubicaciones = array_values(array_intersect($ubicaciones, [(int) $filtros['ubicacion']]));
        }

        return $this->tablaMovimientos($ubicaciones, $filtros);
    }

    public function movimiento(User $actor, int $movimiento): array
    {
        $this->exigirOperador($actor);
        $fila = $this->consultaMovimientos()->where('movimiento.id', $movimiento)->first();
        abort_if($fila === null || $this->concesionUbicacion($actor->id, (int) $fila->ubicacion_id, false) === null, 404);

        return ['generado_en' => now()->toIso8601String(), 'data' => $this->proyectarMovimiento($fila)];
    }

    /** Prestadas pendientes de devolución en las ubicaciones autorizadas. */
    public function custodias(User $actor, array $filtros): array
    {
        $this->exigirOperador($actor);
        $ubicaciones = $this->ubicacionesDe($actor->id)->pluck('id')->map(fn ($id) => (int) $id)->all();
        if (isset($filtros['ubicacion'])) {
            $ubicaciones = array_values(array_intersect($ubicaciones, [(int) $filtros['ubicacion']]));
        }

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => $this->custodiasPendientes(fn ($consulta) => $consulta->whereIn('custodia.ubicacion_id', $ubicaciones))->all(),
        ];
    }

    public function incidencias(User $actor, array $filtros): array
    {
        $this->exigirOperador($actor);
        $ubicaciones = $this->ubicacionesDe($actor->id)->pluck('id')->map(fn ($id) => (int) $id)->all();
        if (isset($filtros['ubicacion'])) {
            $ubicaciones = array_values(array_intersect($ubicaciones, [(int) $filtros['ubicacion']]));
        }

        return ['generado_en' => now()->toIso8601String(), 'data' => $this->listaIncidencias($ubicaciones, null)];
    }

    /**
     * Prendas físicas de una ceremonia: por necesidad, lo apartado, entregado y prestado, lo que falta cubrir
     * y lo disponible en las ubicaciones autorizadas del operador.
     */
    public function ceremonia(User $actor, int $ceremonia): array
    {
        $this->exigirOperador($actor);
        abort_if($this->concesionCeremonia($actor->id, $ceremonia, false) === null, 404);
        $cancelada = $this->ceremoniaCancelada($ceremonia);
        $ubicaciones = $this->ubicacionesDe($actor->id);
        $idsUbicacion = $ubicaciones->pluck('id')->map(fn ($id) => (int) $id)->all();

        return [
            'generado_en' => now()->toIso8601String(),
            'cancelada' => $cancelada,
            'data' => $this->prendasFisicas(fn ($consulta) => $consulta->where('necesidad.ceremonia_id', $ceremonia), $ubicaciones, $cancelada),
            'incidencias' => $this->listaIncidencias($idsUbicacion, $ceremonia),
        ];
    }

    /**
     * Cuántas prendas de cada trabajo se pueden entregar hoy y qué falta para las demás. Usa la misma lectura de la ceremonia:
     * Hoy nunca ofrece una entrega que la ficha o el servidor vayan a rechazar.
     *
     * @param  list<int>  $renglones  trabajos que la cuenta ya puede ver
     * @return array<int, array{entregables: int, sin_contar: int}>
     */
    public function salidasPosibles(User $actor, array $renglones): array
    {
        $this->exigirOperador($actor);
        $ubicaciones = $this->ubicacionesDe($actor->id);
        if ($renglones === [] || $ubicaciones->isEmpty()) {
            return [];
        }

        return collect($this->prendasFisicas(fn ($consulta) => $consulta->whereIn('renglon.id', $renglones), $ubicaciones, false))
            ->mapWithKeys(fn (array $fila) => [$fila['id'] => ['entregables' => $fila['entregables'], 'sin_contar' => $fila['sin_contar']]])->all();
    }

    /** @return list<array<string, mixed>> */
    private function prendasFisicas(callable $filtro, $ubicaciones, bool $cancelada): array
    {
        $idsUbicacion = $ubicaciones->pluck('id')->map(fn ($id) => (int) $id)->all();
        $consulta = DB::table('renglones_preparacion as renglon')
            ->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'renglon.necesidad_id')
            ->join('articulos_taller as articulo', 'articulo.id', '=', 'renglon.articulo_id');
        $filtro($consulta);
        $renglones = $consulta
            ->where('renglon.estado', 'confirmado')
            ->orderBy('renglon.id')
            ->get([
                'renglon.id', 'renglon.finalidad', 'renglon.cantidad_confirmada', 'renglon.colectivo_por_hacer', 'renglon.colectivo_en_elaboracion', 'renglon.colectivo_listas', 'renglon.ingresadas_inventario',
                'renglon.revision', 'renglon.especificacion', 'articulo.id as articulo_id', 'articulo.nombre as articulo', 'articulo.referencia',
                'articulo.variante', 'articulo.unidad_base', 'articulo.unidad_normalizada', 'articulo.modalidad', 'articulo.reutilizable',
                'articulo.activo',
            ]);
        $ids = $renglones->pluck('id')->map(fn ($id) => (int) $id)->all();
        $apartados = $ids === [] ? collect() : DB::table('apartados_taller as apartado')
            ->join('ubicaciones_taller as ubicacion', 'ubicacion.id', '=', 'apartado.ubicacion_id')
            ->whereIn('apartado.renglon_id', $ids)->orderBy('apartado.id')
            ->get(['apartado.*', 'ubicacion.nombre as ubicacion'])->groupBy('renglon_id');
        $listasIndividuales = $ids === [] ? collect() : DB::table('cubiertas_preparacion')->whereIn('renglon_id', $ids)->where('estado', 'lista')
            ->groupBy('renglon_id')->selectRaw('renglon_id, SUM(cantidad) as total')->pluck('total', 'renglon_id');
        $personas = $ids === [] ? collect() : $this->personasListas($ids);
        $salidas = $ids === [] ? collect() : DB::table('salidas_taller')->whereIn('renglon_id', $ids)
            ->groupBy('renglon_id', 'registro_id')->selectRaw('renglon_id, registro_id, SUM(cantidad) as total')->get()->groupBy('renglon_id');
        // * Existencias, movimientos y custodias se leen una vez para la ceremonia, no una vez por renglón y ubicación.
        $par = fn ($fila): string => $fila->articulo_id.'|'.$fila->ubicacion_id;
        $existencias = $ids === [] || $idsUbicacion === [] ? collect() : DB::table('existencias_taller')
            ->whereIn('articulo_id', $renglones->pluck('articulo_id')->unique()->all())->whereIn('ubicacion_id', $idsUbicacion)
            ->get()->keyBy($par);
        $personalizados = $renglones->where('modalidad', 'personalizado');
        $movimientos = $personalizados->isEmpty() || $idsUbicacion === [] ? collect() : DB::table('movimientos_inventario')
            ->whereIn('articulo_id', $personalizados->pluck('articulo_id')->unique()->all())->whereIn('ubicacion_id', $idsUbicacion)
            ->where(fn ($consulta) => $consulta->where('tipo', 'dano')
                ->orWhere(fn ($propio) => $propio->where('tipo', 'entrada_produccion')->whereIn('renglon_id', $ids)))
            ->orderBy('id')->get(['articulo_id', 'ubicacion_id', 'renglon_id', 'tipo', 'cantidad'])->groupBy($par);
        $custodias = $ids === [] ? collect() : DB::table('custodias_taller')->whereIn('renglon_id', $ids)->get()->groupBy('renglon_id');
        $abiertas = $ids === [] ? collect() : $this->filasCustodiasPendientes(fn ($consulta) => $consulta->whereIn('custodia.renglon_id', $ids))->groupBy('renglon_id');

        return $renglones->map(function ($fila) use ($apartados, $listasIndividuales, $personas, $salidas, $ubicaciones, $idsUbicacion, $cancelada, $existencias, $movimientos, $custodias, $abiertas) {
            $propios = $apartados->get($fila->id, collect());
            $pendientes = (int) $propios->sum('pendientes');
            $entregadas = (int) $propios->sum('entregadas');
            $prestadas = (int) $propios->sum('prestadas');
            $confirmadas = (int) $fila->cantidad_confirmada;
            // * Lo que ya viene hecho no se cuenta como terminado: puede salir todo lo confirmado que esté en la bodega.
            $deBodega = ProduccionTaller::saleDeBodega($fila->modalidad);
            $listas = $deBodega ? 0 : (int) $fila->colectivo_listas + (int) ($listasIndividuales[$fila->id] ?? 0);
            $porCubrir = max(0, $confirmadas - $pendientes - $entregadas - $prestadas);
            $porIngresar = $this->seHaceEnTaller($fila) ? max(0, $listas - (int) $fila->ingresadas_inventario) : 0;
            // * Tope de una entrega en un paso: lo ya separado más lo que todavía se puede separar.
            $alcanzan = fn (int $separadas, int $usables): int => $separadas + ($fila->activo ? min($porCubrir, $usables + $porIngresar) : 0);
            $disponibles = [];
            foreach ($ubicaciones as $ubicacion) {
                $clave = $fila->articulo_id.'|'.$ubicacion->id;
                $existencia = $existencias->get($clave);
                $contada = $existencia !== null && $existencia->conteo_inicial_en !== null;
                $libres = $contada ? (int) $existencia->aptas - (int) $existencia->apartadas : null;
                $usables = $libres;
                $restriccion = null;
                // ! Lo que se muestra usa la misma regla que al apartar: nunca se ofrece lo que se va a rechazar.
                if ($contada && $fila->modalidad === 'personalizado') {
                    [$garantizadas, $perdidasPorDano] = $this->saldoGarantizado($movimientos->get($clave, collect())
                        ->filter(fn ($movimiento) => $movimiento->tipo === 'dano' || (int) $movimiento->renglon_id === (int) $fila->id));
                    $usadas = (int) $propios->where('ubicacion_id', $ubicacion->id)
                        ->sum(fn ($apartado) => $apartado->pendientes + $apartado->entregadas + $apartado->prestadas);
                    $propias = max(0, $garantizadas - $usadas);
                    if ($propias < $libres) {
                        $usables = $propias;
                        $restriccion = $perdidasPorDano > 0 ? 'dano' : 'otro_trabajo';
                    }
                }
                $separadas = (int) $propios->where('ubicacion_id', $ubicacion->id)->sum('pendientes');
                $disponibles[] = [
                    'separadas' => $separadas,
                    'separadas_otras' => $contada ? max(0, (int) $existencia->apartadas - $separadas) : 0,
                    'danadas' => $contada ? (int) $existencia->danadas : 0,
                    'por_revisar' => $contada ? (int) $existencia->por_inspeccionar : 0,
                    'alcanzan' => $contada && ! $cancelada ? $alcanzan($separadas, $usables) : 0,
                    'ubicacion_id' => (int) $ubicacion->id,
                    'ubicacion' => $ubicacion->nombre,
                    'contada' => $contada,
                    'disponibles' => $usables,
                    'libres' => $libres,
                    'restriccion' => $restriccion,
                    'revision' => $existencia === null ? null : (int) $existencia->revision,
                ];
            }
            // * Sin ninguna ubicación contada no se sabe cuántas hay: no es lo mismo que un cero confirmado.
            $contadas = count(array_filter($disponibles, fn (array $sitio): bool => $sitio['contada']));
            $visibles = $contadas === 0 ? null : array_sum(array_column($disponibles, 'disponibles'));
            $salidasRenglon = $salidas->get($fila->id, collect());
            $porSalir = max(0, ($deBodega ? $confirmadas : $listas) - (int) $salidasRenglon->sum('total'));
            $salidasColectivas = (int) $salidasRenglon->whereNull('registro_id')->sum('total');
            $porPersona = $salidasRenglon->whereNotNull('registro_id')->mapWithKeys(fn ($s) => [(int) $s->registro_id => (int) $s->total]);
            $devueltas = (int) $custodias->get($fila->id, collect())->sum(fn ($c) => $c->devueltas_aptas + $c->devueltas_danadas + $c->devueltas_inspeccion);

            return [
                'id' => (int) $fila->id,
                'revision' => (int) $fila->revision,
                'finalidad' => $fila->finalidad,
                'articulo' => $this->nombreArticulo($fila),
                'articulo_id' => (int) $fila->articulo_id,
                'articulo_activo' => (bool) $fila->activo,
                'modalidad' => $fila->modalidad,
                'retornable' => $this->retornable($fila),
                'salida' => $this->retornable($fila) ? 'prestamo' : 'entrega',
                'unidad' => $fila->unidad_base,
                'admite_inventario' => $fila->unidad_normalizada === self::UNIDAD,
                'especificacion' => $this->decodificar($fila->especificacion),
                'produccion' => $this->seHaceEnTaller($fila),
                'de_bodega' => $deBodega,
                'confirmadas' => $confirmadas,
                'listas' => $listas,
                'ingresadas' => (int) $fila->ingresadas_inventario,
                'por_ingresar' => max(0, $listas - (int) $fila->ingresadas_inventario),
                'por_salir' => $porSalir,
                'entregables' => $contadas === 0 || $cancelada ? 0 : min($porSalir, $alcanzan((int) array_sum(array_column($disponibles, 'separadas')), (int) $visibles)),
                'apartadas' => $pendientes,
                'entregadas' => $entregadas,
                'prestadas' => $prestadas,
                'devueltas' => $devueltas,
                'pendientes_devolucion' => $prestadas - $devueltas,
                'por_cubrir' => $porCubrir,
                'disponibles' => $visibles,
                'faltantes' => $porCubrir === 0 ? 0 : ($visibles === null ? null : max(0, $porCubrir - $visibles)),
                'sin_contar' => count($disponibles) - $contadas,
                // Salidas posibles para el grupo: lo terminado o, si ya viene hecho, lo pedido sin nombre que aún no salió.
                'listas_sin_salida' => max(0, $this->colectivoQuePuedeSalir($fila, $deBodega) - $salidasColectivas),
                'ubicaciones' => $disponibles,
                'apartados' => $propios->map(fn ($apartado) => [
                    'id' => (int) $apartado->id,
                    'revision' => (int) $apartado->revision,
                    'ubicacion_id' => (int) $apartado->ubicacion_id,
                    'ubicacion' => $apartado->ubicacion,
                    'autorizada' => in_array((int) $apartado->ubicacion_id, $idsUbicacion, true),
                    'cantidad' => (int) $apartado->cantidad,
                    'pendientes' => (int) $apartado->pendientes,
                    'entregadas' => (int) $apartado->entregadas,
                    'prestadas' => (int) $apartado->prestadas,
                    'liberadas' => (int) $apartado->liberadas,
                ])->values()->all(),
                'personas' => $personas->get($fila->id, collect())->map(fn ($persona) => [
                    'registro_id' => (int) $persona->registro_id,
                    'nombre' => $persona->nombre_completo,
                    'programa' => $persona->programa_academico,
                    'listas' => (int) $persona->cantidad,
                    'salidas' => $porPersona[(int) $persona->registro_id] ?? 0,
                    'distinguible' => ! $persona->homonimo,
                ])->values()->all(),
                'custodias' => $abiertas->get($fila->id, collect())->map(fn ($custodia) => $this->proyectarCustodia($custodia))->values()->all(),
                'cancelada' => $cancelada,
            ];
        })->values()->all();
    }

    // ---------------------------------------------------------------- Escritura de Taller

    /** Conteo inicial de un artículo en una ubicación. Solo una vez por par. */
    public function contarInicial(User $actor, array $datos): array
    {
        $aptas = $this->cantidad($datos['aptas'] ?? 0, 'aptas', true);
        $danadas = $this->cantidad($datos['danadas'] ?? 0, 'danadas', true);
        $inspeccion = $this->cantidad($datos['por_inspeccionar'] ?? 0, 'por_inspeccionar', true);
        $ubicacion = (int) $datos['ubicacion_id'];
        $articuloId = (int) $datos['articulo_id'];
        $canonico = ['articulo_id' => $articuloId, 'ubicacion_id' => $ubicacion, 'aptas' => $aptas, 'danadas' => $danadas, 'por_inspeccionar' => $inspeccion];

        return $this->operar($actor, $datos['intencion'], 'conteo-inicial', $canonico, null, null, $ubicacion,
            function (User $cuenta, ?object $renglon, object $sitio) use ($articuloId, $aptas, $danadas, $inspeccion): array {
                $articulo = $this->articulo($articuloId, true);
                $existencia = $this->existencia($articulo->id, $sitio->id, true);
                abort_if($existencia->conteo_inicial_en !== null, 409, 'Estas prendas ya se habían contado en este lugar. Mira la cantidad que quedó anotada.');
                $ahora = now();
                DB::table('existencias_taller')->where('id', $existencia->id)->update([
                    'conteo_inicial_en' => $ahora, 'conteo_inicial_por' => $cuenta->id,
                    'aptas' => $aptas, 'danadas' => $danadas, 'por_inspeccionar' => $inspeccion,
                    'revision' => (int) $existencia->revision + 1, 'updated_at' => $ahora,
                ]);
                $total = $aptas + $danadas + $inspeccion;
                $texto = $total === 0
                    ? 'Quedó anotado que no hay '.$this->nombreArticulo($articulo).' en '.$sitio->nombre.'.'
                    : 'Quedaron contadas: '.$this->comoEstan($this->conteo($aptas, 'buena', 'buenas'), $aptas, $danadas, $inspeccion).'.';

                return [
                    'resumen' => $texto,
                    'movimientos' => [$this->movimientoNuevo('conteo_inicial', $cuenta, $articulo, $sitio, $existencia->id, $total, 'mixta', 'Primer conteo', [
                        'detalle' => ['aptas' => $aptas, 'danadas' => $danadas, 'por_inspeccionar' => $inspeccion],
                    ])],
                ];
            });
    }

    /** Entrada de material consumible o de prendas terminadas que llegan listas. */
    public function registrarEntrada(User $actor, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $tipo = $datos['tipo'];
        $motivo = $this->motivo($datos['motivo'] ?? '', 'motivo', 'Escribe de dónde llega el material o las prendas.');
        $ubicacion = (int) $datos['ubicacion_id'];
        $articuloId = (int) $datos['articulo_id'];
        $canonico = ['tipo' => $tipo, 'articulo_id' => $articuloId, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad, 'motivo' => $motivo];

        return $this->operar($actor, $datos['intencion'], 'entrada-inventario', $canonico, null, null, $ubicacion,
            function (User $cuenta, ?object $renglon, object $sitio) use ($articuloId, $cantidad, $tipo, $motivo): array {
                $articulo = $this->articulo($articuloId, true);
                if ($tipo === 'material') {
                    abort_unless($articulo->modalidad === 'consumible', 422, 'Esto es una prenda, no un material. Anótala como prenda que llegó.');
                } else {
                    abort_if($this->seHaceEnTaller($articulo), 422, 'Esta prenda se elabora en Taller. Guárdala desde su trabajo en Producción, para que no se cuente dos veces.');
                    abort_if($articulo->modalidad === 'consumible', 422, 'Esto es un material, no una prenda. Anótalo como material que llegó.');
                }
                $existencia = $this->existenciaContada($articulo->id, $sitio->id);
                $this->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas + $cantidad]);

                return [
                    'resumen' => $this->plural($cantidad, 'Entró', 'Entraron').' '.$cantidad.' '.$this->unidad($articulo, $cantidad).' de '.$this->nombreArticulo($articulo).' a '.$sitio->nombre.'.',
                    'movimientos' => [$this->movimientoNuevo($tipo === 'material' ? 'entrada_material' : 'entrada_prendas', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'apta', $motivo)],
                ];
            });
    }

    /** Lleva al inventario prendas listas de un trabajo de producción. No ocurre sola al terminar la producción. */
    public function ingresarProduccion(User $actor, int $renglonId, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $ubicacion = (int) $datos['ubicacion_id'];
        $canonico = ['renglon_id' => $renglonId, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'ingreso-produccion', $canonico, $renglonId, null, $ubicacion,
            fn (User $cuenta, ?object $renglon, object $sitio): array => $this->pasoGuardar($cuenta, $renglon, $sitio, $cantidad, (int) $datos['revision']));
    }

    /** @return array<string, mixed> */
    private function pasoGuardar(User $cuenta, object $renglon, object $sitio, int $cantidad, int $revision): array
    {
        abort_if((int) $renglon->revision !== $revision, 409, 'El trabajo cambió mientras registrabas. Revisa las cantidades y vuelve a registrar.');
        abort_unless($renglon->estado === 'confirmado' && $renglon->articulo_id !== null, 422, 'Este trabajo todavía no está confirmado.');
        $articulo = $this->articulo((int) $renglon->articulo_id, true);
        abort_unless($this->seHaceEnTaller($articulo), 422, 'Solo las prendas que se hacen en Taller se guardan desde Producción.');
        $listas = $this->listasDe($renglon);
        $libres = $listas - (int) $renglon->ingresadas_inventario;
        abort_if($cantidad > $libres, 422, $libres === 0
            ? 'Todas las terminadas de este trabajo ya están guardadas en la bodega.'
            : 'Solo hay '.$libres.' terminadas sin guardar en la bodega.');
        $existencia = $this->existenciaContada($articulo->id, $sitio->id);
        $this->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas + $cantidad]);
        DB::table('renglones_preparacion')->where('id', $renglon->id)->update([
            'ingresadas_inventario' => (int) $renglon->ingresadas_inventario + $cantidad,
            'revision' => (int) $renglon->revision + 1, 'updated_at' => now(),
        ]);
        $especificacion = $this->decodificar($renglon->especificacion);

        return [
            'resumen' => $this->plural($cantidad, 'Entró', 'Entraron').' '.$cantidad.' '.$this->unidad($articulo, $cantidad).' de '.$this->nombreArticulo($articulo).' desde «'.$renglon->finalidad.'» a '.$sitio->nombre.'.',
            'movimientos' => [$this->movimientoNuevo('entrada_produccion', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'apta', 'Prendas terminadas de «'.$renglon->finalidad.'»', [
                'renglon_id' => $renglon->id, 'ceremonia_id' => $this->ceremoniaDe($renglon), 'especificacion' => $especificacion,
            ])],
        ];
    }

    /** Consumo autorizado de material. */
    public function consumir(User $actor, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $motivo = $this->motivo($datos['motivo'] ?? '', 'motivo', 'Escribe para qué se usa el material.');
        $ubicacion = (int) $datos['ubicacion_id'];
        $articuloId = (int) $datos['articulo_id'];
        $canonico = ['articulo_id' => $articuloId, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad, 'motivo' => $motivo, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'consumo', $canonico, null, null, $ubicacion,
            function (User $cuenta, ?object $renglon, object $sitio) use ($articuloId, $cantidad, $motivo, $datos): array {
                $articulo = $this->articulo($articuloId, true);
                abort_unless($articulo->modalidad === 'consumible', 422, 'Solo se registra consumo de materiales. Las prendas salen por entrega o préstamo.');
                $existencia = $this->existenciaContada($articulo->id, $sitio->id, (int) $datos['revision']);
                $libres = (int) $existencia->aptas - (int) $existencia->apartadas;
                abort_if($cantidad > $libres, 422, 'Solo hay '.$libres.' '.$this->unidad($articulo, $libres).' '.$this->plural($libres, 'disponible', 'disponibles').' en '.$sitio->nombre.'.');
                $this->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas - $cantidad]);

                return [
                    'resumen' => $this->plural($cantidad, 'Se usó', 'Se usaron').' '.$cantidad.' '.$this->unidad($articulo, $cantidad).' de '.$this->nombreArticulo($articulo).'.',
                    'movimientos' => [$this->movimientoNuevo('consumo', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'apta', $motivo)],
                ];
            });
    }

    /** Separa por daño unidades aptas libres. No da de baja: quedan segregadas y con incidencia. */
    public function reportarDano(User $actor, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $motivo = $this->motivo($datos['motivo'] ?? '', 'motivo', 'Describe el daño.');
        $ubicacion = (int) $datos['ubicacion_id'];
        $articuloId = (int) $datos['articulo_id'];
        $canonico = ['articulo_id' => $articuloId, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad, 'motivo' => $motivo, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'dano', $canonico, null, null, $ubicacion,
            function (User $cuenta, ?object $renglon, object $sitio) use ($articuloId, $cantidad, $motivo, $datos): array {
                $articulo = $this->articulo($articuloId, false);
                $existencia = $this->existenciaContada($articulo->id, $sitio->id, (int) $datos['revision']);
                $libres = (int) $existencia->aptas - (int) $existencia->apartadas;
                abort_if($cantidad > $libres, 422, $libres === 0
                    ? 'No hay prendas buenas sin separar. Si la dañada está separada para una ceremonia, primero deja de separarla.'
                    : 'Solo hay '.$libres.' buenas sin separar. Si la dañada está separada para una ceremonia, primero deja de separarla.');
                $this->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas - $cantidad, 'danadas' => (int) $existencia->danadas + $cantidad]);

                return [
                    'resumen' => $this->plural($cantidad, 'Se puso aparte', 'Se pusieron aparte').' '.$cantidad.' '.$this->unidad($articulo, $cantidad).' por daño. Ya no '.$this->plural($cantidad, 'cuenta', 'cuentan').' para usar.',
                    'movimientos' => [$this->movimientoNuevo('dano', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'danada', $motivo)],
                    'incidencias' => [['tipo' => 'dano', 'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'cantidad' => $cantidad, 'descripcion' => $motivo]],
                ];
            });
    }

    /** Resuelve unidades por inspeccionar como aptas o dañadas. */
    public function inspeccionar(User $actor, array $datos): array
    {
        $aptas = $this->cantidad($datos['aptas'] ?? 0, 'aptas', true);
        $danadas = $this->cantidad($datos['danadas'] ?? 0, 'danadas', true);
        if ($aptas + $danadas === 0) {
            throw ValidationException::withMessages(['aptas' => 'Escribe cuántas están bien o dañadas.']);
        }
        $ubicacion = (int) $datos['ubicacion_id'];
        $articuloId = (int) $datos['articulo_id'];
        $canonico = ['articulo_id' => $articuloId, 'ubicacion_id' => $ubicacion, 'aptas' => $aptas, 'danadas' => $danadas, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'inspeccion', $canonico, null, null, $ubicacion,
            function (User $cuenta, ?object $renglon, object $sitio) use ($articuloId, $aptas, $danadas, $datos): array {
                $articulo = $this->articulo($articuloId, false);
                $existencia = $this->existenciaContada($articulo->id, $sitio->id, (int) $datos['revision']);
                $pendientes = (int) $existencia->por_inspeccionar;
                abort_if($aptas + $danadas > $pendientes, 422, 'Solo hay '.$pendientes.' por revisar.');
                $this->actualizarExistencia($existencia, [
                    'por_inspeccionar' => $pendientes - $aptas - $danadas,
                    'aptas' => (int) $existencia->aptas + $aptas,
                    'danadas' => (int) $existencia->danadas + $danadas,
                ]);

                return [
                    'resumen' => 'Quedaron revisadas: '.$aptas.' bien y '.$this->conteo($danadas, 'dañada', 'dañadas').'.',
                    'movimientos' => [$this->movimientoNuevo('inspeccion', $cuenta, $articulo, $sitio, $existencia->id, $aptas + $danadas, 'mixta', 'Revisión de prendas', [
                        'detalle' => ['aptas' => $aptas, 'danadas' => $danadas],
                    ])],
                ];
            });
    }

    /** Diferencia entre lo contado y lo registrado. Solo deja la incidencia: el saldo no se corrige en esta fase. */
    public function reportarDiferencia(User $actor, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $descripcion = $this->motivo($datos['descripcion'] ?? '', 'descripcion', 'Describe la diferencia que encontraste.', 240);
        $ubicacion = (int) $datos['ubicacion_id'];
        $articuloId = (int) $datos['articulo_id'];
        $canonico = ['articulo_id' => $articuloId, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad, 'descripcion' => $descripcion];

        return $this->operar($actor, $datos['intencion'], 'diferencia', $canonico, null, null, $ubicacion,
            function (User $cuenta, ?object $renglon, object $sitio) use ($articuloId, $cantidad, $descripcion): array {
                $articulo = $this->articulo($articuloId, false);
                $this->existenciaContada($articulo->id, $sitio->id);

                return [
                    'resumen' => 'Quedó avisado que las cuentas no cuadran. Las cantidades no cambiaron: Administración decide cómo corregirlas.',
                    'incidencias' => [['tipo' => 'diferencia', 'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'cantidad' => $cantidad, 'descripcion' => $descripcion]],
                ];
            });
    }

    /** Aparta para una necesidad confirmada solo lo disponible. Nunca automático. */
    public function apartar(User $actor, int $renglonId, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $ubicacion = (int) $datos['ubicacion_id'];
        $canonico = ['renglon_id' => $renglonId, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'apartar', $canonico, $renglonId, null, $ubicacion,
            fn (User $cuenta, ?object $renglon, object $sitio): array => $this->pasoSeparar($cuenta, $renglon, $sitio, $cantidad, (int) $datos['revision']));
    }

    /** Sin revisión cuando la entrega en un paso ya comprobó la existencia bloqueada. @return array<string, mixed> */
    private function pasoSeparar(User $cuenta, object $renglon, object $sitio, int $cantidad, ?int $revision, int $recienGuardadas = 0): array
    {
        abort_unless($renglon->estado === 'confirmado' && $renglon->articulo_id !== null, 422, 'Esta prenda todavía no está confirmada.');
        $ceremonia = $this->ceremoniaDe($renglon);
        abort_if($this->ceremoniaCancelada($ceremonia), 422, 'La ceremonia está cancelada: ya no se separan ni se entregan prendas. Lo prestado sí se puede recibir.');
        $articulo = $this->articulo((int) $renglon->articulo_id, true);
        $existencia = $this->existenciaContada($articulo->id, $sitio->id, $revision);
        $cubiertas = (int) DB::table('apartados_taller')->where('renglon_id', $renglon->id)->lockForUpdate()
            ->selectRaw('COALESCE(SUM(pendientes + entregadas + prestadas), 0) as total')->value('total');
        $porCubrir = (int) $renglon->cantidad_confirmada - $cubiertas;
        abort_if($porCubrir <= 0, 422, 'Esta ceremonia ya tiene separadas todas las que necesita.');
        abort_if($cantidad > $porCubrir, 422, 'Solo faltan '.$porCubrir.' por separar para esta ceremonia.');
        $libres = (int) $existencia->aptas - (int) $existencia->apartadas;
        abort_if($cantidad > $libres, 422, $libres === 0
            ? 'No hay '.$this->nombreArticulo($articulo).' disponibles en '.$sitio->nombre.'.'
            : 'Solo hay '.$libres.' disponibles en '.$sitio->nombre.'. Separa esa cantidad y anota las que faltan.');
        if ($articulo->modalidad === 'personalizado') {
            // ! Una prenda personalizada solo se aparta con lo que este trabajo llevó a ESTA ubicación: no se mezcla con las de otros trabajos.
            [$propias, $perdidasPorDano] = $this->propiasDelTrabajo((int) $renglon->id, $articulo->id, $sitio->id);
            // * Lo guardado en esta misma operación todavía no está entre los movimientos.
            $propias += $recienGuardadas;
            abort_if($cantidad > $propias, 422, match (true) {
                $perdidasPorDano > 0 => 'Esta prenda es personalizada: en '.$sitio->nombre.' se separaron piezas por daño sin saber de qué trabajo eran. De este trabajo '.($propias > 0 ? 'solo se pueden usar '.$propias.'.' : 'no queda ninguna que se pueda asegurar.'),
                $propias <= 0 => 'Esta prenda es personalizada: en '.$sitio->nombre.' no hay prendas de este trabajo. Guárdalas desde Producción o búscalas en el lugar donde están.',
                default => 'Esta prenda es personalizada: en '.$sitio->nombre.' solo hay '.$propias.' de este trabajo.',
            });
        }
        $this->actualizarExistencia($existencia, ['apartadas' => (int) $existencia->apartadas + $cantidad]);
        $ahora = now();
        $apartado = DB::table('apartados_taller')->insertGetId([
            'renglon_id' => $renglon->id, 'ceremonia_id' => $ceremonia, 'existencia_id' => $existencia->id,
            'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'cantidad' => $cantidad, 'pendientes' => $cantidad,
            'creado_por' => $cuenta->id, 'created_at' => $ahora, 'updated_at' => $ahora,
        ]);
        $faltan = $porCubrir - $cantidad;

        return [
            'resumen' => $this->plural($cantidad, 'Quedó separada', 'Quedaron separadas').' '.$cantidad.' para «'.$renglon->finalidad.'» en '.$sitio->nombre.'.'.($faltan > 0 ? ' '.$this->plural($faltan, 'Falta', 'Faltan').' '.$faltan.' por separar.' : ' Ya están todas.'),
            'movimientos' => [$this->movimientoNuevo('apartado', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'apta', 'Separadas para «'.$renglon->finalidad.'»', [
                'renglon_id' => $renglon->id, 'ceremonia_id' => $ceremonia, 'apartado_id' => $apartado,
            ])],
        ];
    }

    /**
     * Piezas personalizadas de un trabajo que siguen garantizadas en una ubicación. Un daño no dice de qué
     * trabajo era la pieza: se supone, en el peor caso, que era de este. Lo que ingresa después no puede serlo.
     * ! Restricción provisional mientras siguen abiertas las preguntas 42 y 46.
     *
     * @return array{int, int} garantizadas y descontadas por daño
     */
    /**
     * Prendas personalizadas que este trabajo llevó a la ubicación y aún no usó en un apartado.
     *
     * @return array{0: int, 1: int} usables y descontadas por daños sin trabajo identificable
     */
    private function propiasDelTrabajo(int $renglon, int $articulo, int $ubicacion): array
    {
        [$garantizadas, $perdidasPorDano] = $this->garantizadasDelTrabajo($renglon, $articulo, $ubicacion);
        $cubiertas = (int) DB::table('apartados_taller')->where('renglon_id', $renglon)->where('ubicacion_id', $ubicacion)
            ->selectRaw('COALESCE(SUM(pendientes + entregadas + prestadas), 0) as total')->value('total');

        return [max(0, $garantizadas - $cubiertas), $perdidasPorDano];
    }

    private function garantizadasDelTrabajo(int $renglon, int $articulo, int $ubicacion): array
    {
        $movimientos = DB::table('movimientos_inventario')->where('articulo_id', $articulo)->where('ubicacion_id', $ubicacion)
            ->where(fn ($consulta) => $consulta->where('tipo', 'dano')
                ->orWhere(fn ($propio) => $propio->where('tipo', 'entrada_produccion')->where('renglon_id', $renglon)))
            ->orderBy('id')->get(['tipo', 'cantidad']);

        return $this->saldoGarantizado($movimientos);
    }

    /**
     * Regla única para consultar y para apartar.
     *
     * @param  iterable<object>  $movimientos  entradas del trabajo y daños de la ubicación, en orden de registro
     * @return array{int, int} garantizadas y descontadas por daño
     */
    private function saldoGarantizado(iterable $movimientos): array
    {
        $garantizadas = $descontadas = 0;
        foreach ($movimientos as $movimiento) {
            if ($movimiento->tipo === 'entrada_produccion') {
                $garantizadas += (int) $movimiento->cantidad;

                continue;
            }
            $perdidas = min($garantizadas, (int) $movimiento->cantidad);
            $garantizadas -= $perdidas;
            $descontadas += $perdidas;
        }

        return [$garantizadas, $descontadas];
    }

    /** Libera unidades apartadas que todavía están en el almacén. Lo entregado o prestado no cambia. */
    public function liberar(User $actor, int $apartadoId, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $motivo = $this->motivo($datos['motivo'] ?? '', 'motivo', 'Escribe por qué ya no se separan.');
        $previo = DB::table('apartados_taller')->where('id', $apartadoId)->first(['renglon_id', 'ubicacion_id']);
        abort_if($previo === null, 404);
        $canonico = ['apartado_id' => $apartadoId, 'cantidad' => $cantidad, 'motivo' => $motivo, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'liberar', $canonico, (int) $previo->renglon_id, null, (int) $previo->ubicacion_id,
            function (User $cuenta, ?object $renglon, object $sitio) use ($apartadoId, $cantidad, $motivo, $datos): array {
                $articulo = $this->articulo((int) $renglon->articulo_id, false);
                $existencia = $this->existenciaBloqueada($articulo->id, $sitio->id);
                $apartado = $this->apartado($apartadoId, (int) $datos['revision']);
                abort_if($cantidad > (int) $apartado->pendientes, 422, $this->plural((int) $apartado->pendientes, 'Solo queda ', 'Solo quedan ').$apartado->pendientes.$this->plural((int) $apartado->pendientes, ' separada', ' separadas').' sin entregar.');
                $this->actualizarExistencia($existencia, ['apartadas' => (int) $existencia->apartadas - $cantidad]);
                DB::table('apartados_taller')->where('id', $apartado->id)->update([
                    'pendientes' => (int) $apartado->pendientes - $cantidad, 'liberadas' => (int) $apartado->liberadas + $cantidad,
                    'revision' => (int) $apartado->revision + 1, 'updated_at' => now(),
                ]);

                return [
                    'resumen' => $this->plural($cantidad, 'Dejó de estar separada', 'Dejaron de estar separadas').' '.$cantidad.'. '.$this->plural($cantidad, 'Se puede usar', 'Se pueden usar').' otra vez'.' en '.$sitio->nombre.'.',
                    'movimientos' => [$this->movimientoNuevo('liberacion', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'apta', $motivo, [
                        'renglon_id' => $renglon->id, 'ceremonia_id' => (int) $apartado->ceremonia_id, 'apartado_id' => $apartado->id,
                    ])],
                ];
            });
    }

    /**
     * Entrega definitiva o préstamo retornable desde un apartado. La clase de salida la decide el artículo:
     * las prendas reutilizables se prestan; las demás se entregan.
     */
    public function despachar(User $actor, int $apartadoId, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $registro = isset($datos['registro_id']) ? (int) $datos['registro_id'] : null;
        $previo = DB::table('apartados_taller')->where('id', $apartadoId)->first(['renglon_id', 'ubicacion_id']);
        abort_if($previo === null, 404);
        $canonico = ['apartado_id' => $apartadoId, 'cantidad' => $cantidad, 'registro_id' => $registro, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'salida', $canonico, (int) $previo->renglon_id, null, (int) $previo->ubicacion_id,
            fn (User $cuenta, ?object $renglon, object $sitio): array => $this->pasoEntregar($cuenta, $renglon, $sitio, $apartadoId, $cantidad, $registro, (int) $datos['revision']));
    }

    /** @return array<string, mixed> */
    private function pasoEntregar(User $cuenta, object $renglon, object $sitio, int $apartadoId, int $cantidad, ?int $registro, ?int $revision): array
    {
        $ceremonia = $this->ceremoniaDe($renglon);
        abort_if($this->ceremoniaCancelada($ceremonia), 422, 'La ceremonia está cancelada: no se entrega ni se presta. Lo prestado sí se puede recibir.');
        $articulo = $this->articulo((int) $renglon->articulo_id, false);
        $existencia = $this->existenciaBloqueada($articulo->id, $sitio->id);
        $apartado = $this->apartado($apartadoId, $revision);
        abort_if($cantidad > (int) $apartado->pendientes, 422, $this->plural((int) $apartado->pendientes, 'Solo queda ', 'Solo quedan ').$apartado->pendientes.$this->plural((int) $apartado->pendientes, ' separada', ' separadas').' para entregar.');
        $persona = $this->exigirListasParaSalir($renglon, $articulo, $registro, $cantidad);
        $prestamo = $this->retornable($articulo);
        $this->actualizarExistencia($existencia, [
            'aptas' => (int) $existencia->aptas - $cantidad,
            'apartadas' => (int) $existencia->apartadas - $cantidad,
        ]);
        DB::table('apartados_taller')->where('id', $apartado->id)->update([
            'pendientes' => (int) $apartado->pendientes - $cantidad,
            $prestamo ? 'prestadas' : 'entregadas' => (int) $apartado->{$prestamo ? 'prestadas' : 'entregadas'} + $cantidad,
            'revision' => (int) $apartado->revision + 1, 'updated_at' => now(),
        ]);
        $custodia = null;
        $ahora = now();
        if ($prestamo) {
            $custodia = DB::table('custodias_taller')->insertGetId([
                'apartado_id' => $apartado->id, 'renglon_id' => $renglon->id, 'ceremonia_id' => $ceremonia, 'existencia_id' => $existencia->id,
                'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'registro_id' => $registro, 'prestadas' => $cantidad,
                'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
        }
        DB::table('salidas_taller')->insert([
            'apartado_id' => $apartado->id, 'renglon_id' => $renglon->id, 'registro_id' => $registro,
            'tipo' => $prestamo ? 'prestamo' : 'entrega', 'cantidad' => $cantidad, 'custodia_id' => $custodia, 'created_at' => $ahora,
        ]);
        $destino = $persona === null ? '«'.$renglon->finalidad.'»' : $persona->nombre_completo;

        return [
            'resumen' => $this->fraseSalida($prestamo, $cantidad, $destino),
            'movimientos' => [$this->movimientoNuevo($prestamo ? 'prestamo' : 'entrega', $cuenta, $articulo, $sitio, $existencia->id, $cantidad, 'apta',
                ($prestamo ? 'Préstamo para ' : 'Entrega para ').$destino, [
                    'renglon_id' => $renglon->id, 'ceremonia_id' => $ceremonia, 'apartado_id' => $apartado->id, 'custodia_id' => $custodia,
                    'registro_id' => $registro, 'especificacion' => $this->decodificar($renglon->especificacion),
                ])],
        ];
    }

    /**
     * Entrega o préstamo en un solo paso: guarda en la bodega lo que falte, lo separa y registra la salida.
     * Todo ocurre en una transacción con las mismas reglas de las acciones sueltas: si algo falla, no queda nada.
     *
     * @param  array<string, mixed>  $datos
     * @return array<string, mixed>
     */
    public function entregar(User $actor, int $renglonId, array $datos): array
    {
        $cantidad = $this->cantidad($datos['cantidad'] ?? null, 'cantidad');
        $registro = isset($datos['registro_id']) ? (int) $datos['registro_id'] : null;
        $ubicacion = (int) $datos['ubicacion_id'];
        $canonico = ['renglon_id' => $renglonId, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad, 'registro_id' => $registro,
            'revision' => (int) $datos['revision'], 'revision_existencia' => (int) $datos['revision_existencia']];

        return $this->operar($actor, $datos['intencion'], 'entrega-completa', $canonico, $renglonId, null, $ubicacion,
            function (User $cuenta, ?object $renglon, object $sitio) use ($cantidad, $registro, $datos): array {
                abort_if((int) $renglon->revision !== (int) $datos['revision'], 409, 'El trabajo cambió mientras registrabas. Mira las cantidades y vuelve a intentarlo.');
                abort_unless($renglon->estado === 'confirmado' && $renglon->articulo_id !== null, 422, 'Esta prenda todavía no está confirmada.');
                abort_if($this->ceremoniaCancelada($this->ceremoniaDe($renglon)), 422, 'La ceremonia está cancelada: no se entrega ni se presta. Lo prestado sí se puede recibir.');
                $articulo = $this->articulo((int) $renglon->articulo_id, false);
                $existencia = $this->existenciaContada($articulo->id, $sitio->id, (int) $datos['revision_existencia']);
                $persona = $this->exigirListasParaSalir($renglon, $articulo, $registro, $cantidad);
                $separadas = DB::table('apartados_taller')->where('renglon_id', $renglon->id)->where('ubicacion_id', $sitio->id)
                    ->where('pendientes', '>', 0)->orderBy('id')->lockForUpdate()->get();
                $movimientos = [];
                $guardadas = 0;
                $nuevas = max(0, $cantidad - (int) $separadas->sum('pendientes'));
                if ($nuevas > 0) {
                    // * Solo se guarda lo que falta para esta cantidad: primero sale lo que ya está en la bodega.
                    $guardadas = max(0, $nuevas - $this->usables($renglon, $articulo, $existencia, $sitio->id));
                    if ($guardadas > 0) {
                        $porGuardar = $this->seHaceEnTaller($articulo) ? max(0, $this->listasDe($renglon) - (int) $renglon->ingresadas_inventario) : 0;
                        abort_if($guardadas > $porGuardar, 422, 'Ahora solo se pueden sacar '.($cantidad - $guardadas + $porGuardar).' de '.$sitio->nombre.' para esta ceremonia. No se guardó nada.');
                        $movimientos = $this->pasoGuardar($cuenta, $renglon, $sitio, $guardadas, (int) $renglon->revision)['movimientos'];
                    }
                    $movimientos = [...$movimientos, ...$this->pasoSeparar($cuenta, $renglon, $sitio, $nuevas, null, $guardadas)['movimientos']];
                }
                $porSalir = $cantidad;
                foreach (DB::table('apartados_taller')->where('renglon_id', $renglon->id)->where('ubicacion_id', $sitio->id)
                    ->where('pendientes', '>', 0)->orderBy('id')->get(['id', 'pendientes']) as $apartado) {
                    $parte = min($porSalir, (int) $apartado->pendientes);
                    if ($parte === 0) {
                        break;
                    }
                    $movimientos = [...$movimientos, ...$this->pasoEntregar($cuenta, $renglon, $sitio, (int) $apartado->id, $parte, $registro, null)['movimientos']];
                    $porSalir -= $parte;
                }
                abort_if($porSalir > 0, 422, 'No se pudo completar la entrega. No se guardó nada.');

                return ['resumen' => $this->fraseSalida($this->retornable($articulo), $cantidad, $persona === null ? '«'.$renglon->finalidad.'»' : $persona->nombre_completo),
                    'guardadas' => $guardadas, 'movimientos' => $movimientos];
            });
    }

    private function fraseSalida(bool $prestamo, int $cantidad, string $destino): string
    {
        return $prestamo
            ? $this->plural($cantidad, 'Se prestó', 'Se prestaron').' '.$cantidad.' para '.$destino.'. '.$this->plural($cantidad, 'Queda', 'Quedan').' por recibir cuando '.$this->plural($cantidad, 'vuelva', 'vuelvan').'.'
            : $this->plural($cantidad, 'Se entregó', 'Se entregaron').' '.$cantidad.' para '.$destino.'. La entrega es definitiva.';
    }

    /** «3 bien, 1 dañada y 2 por revisar», sin nombrar lo que está en cero. */
    private function comoEstan(string $buenas, int $aptas, int $danadas, int $inspeccion): string
    {
        return collect([$aptas > 0 ? $buenas : null, $danadas > 0 ? $this->conteo($danadas, 'dañada', 'dañadas') : null,
            $inspeccion > 0 ? $inspeccion.' por revisar' : null])->filter()->join(', ', ' y ');
    }

    private function seHaceEnTaller(object $articulo): bool
    {
        return in_array($articulo->modalidad, ['elaborado', 'personalizado'], true);
    }

    /** Lo que este trabajo puede tomar hoy de un lugar ya contado. Las personalizadas, solo las suyas. */
    private function usables(object $renglon, object $articulo, object $existencia, int $ubicacion): int
    {
        $libres = (int) $existencia->aptas - (int) $existencia->apartadas;

        return $articulo->modalidad === 'personalizado'
            ? min($libres, $this->propiasDelTrabajo((int) $renglon->id, (int) $articulo->id, $ubicacion)[0]) : $libres;
    }

    /** Unidades sin nombre que pueden salir, sin descontar las que ya salieron. */
    private function colectivoQuePuedeSalir(object $renglon, bool $deBodega): int
    {
        return (int) $renglon->colectivo_listas + ($deBodega ? (int) $renglon->colectivo_por_hacer + (int) $renglon->colectivo_en_elaboracion : 0);
    }

    /**
     * De lo que se hace en Taller solo sale lo terminado. Lo que ya viene hecho sale hasta la cantidad pedida.
     *
     * @return object|null la persona, si es para una
     */
    private function exigirListasParaSalir(object $renglon, object $articulo, ?int $registro, int $cantidad): ?object
    {
        $deBodega = ProduccionTaller::saleDeBodega($articulo->modalidad);
        if ($registro === null) {
            $salidas = (int) DB::table('salidas_taller')->where('renglon_id', $renglon->id)->whereNull('registro_id')->sum('cantidad');
            $listas = $this->colectivoQuePuedeSalir($renglon, $deBodega) - $salidas;
            abort_if($deBodega && $cantidad > $listas, 422, $listas <= 0
                ? 'Ya salieron todas las del grupo.'
                : 'Para el grupo solo '.$this->plural($listas, 'falta', 'faltan').' '.$listas.' por salir.');
            abort_if($cantidad > $listas, 422, $listas <= 0
                ? 'No hay prendas del grupo terminadas. Primero márcalas como terminadas en Producción.'
                : 'Del grupo solo hay '.$listas.$this->plural($listas, ' terminada', ' terminadas').' por entregar. Las demás todavía no están terminadas.');

            return null;
        }
        $persona = $this->personaLista((int) $renglon->id, $registro, $deBodega);
        $salidas = (int) DB::table('salidas_taller')->where('renglon_id', $renglon->id)->where('registro_id', $registro)->sum('cantidad');
        $listas = (int) $persona->cantidad - $salidas;
        abort_if($deBodega && $cantidad > $listas, 422, $listas <= 0
            ? $persona->nombre_completo.' ya recibió su prenda.'
            : 'Para '.$persona->nombre_completo.' solo '.$this->plural($listas, 'falta', 'faltan').' '.$listas.' por salir.');
        abort_if($cantidad > $listas, 422, $listas <= 0
            ? 'A '.$persona->nombre_completo.' ya se le entregó lo que estaba terminado.'
            : 'Para '.$persona->nombre_completo.' solo hay '.$listas.$this->plural($listas, ' terminada', ' terminadas').' por entregar.');

        return $persona;
    }

    /** Devolución completa o parcial de un préstamo, por condición. Siempre permitida, también si la ceremonia se canceló. */
    public function devolver(User $actor, int $custodiaId, array $datos): array
    {
        $aptas = $this->cantidad($datos['aptas'] ?? 0, 'aptas', true);
        $danadas = $this->cantidad($datos['danadas'] ?? 0, 'danadas', true);
        $inspeccion = $this->cantidad($datos['por_inspeccionar'] ?? 0, 'por_inspeccionar', true);
        if ($aptas + $danadas + $inspeccion === 0) {
            throw ValidationException::withMessages(['aptas' => 'Escribe cuántas llegaron y cómo llegaron.']);
        }
        $previo = DB::table('custodias_taller')->where('id', $custodiaId)->first(['ubicacion_id']);
        abort_if($previo === null, 404);
        $canonico = ['custodia_id' => $custodiaId, 'aptas' => $aptas, 'danadas' => $danadas, 'por_inspeccionar' => $inspeccion, 'revision' => (int) $datos['revision']];

        return $this->operar($actor, $datos['intencion'], 'devolucion', $canonico, null, null, (int) $previo->ubicacion_id,
            function (User $cuenta, ?object $renglon, object $sitio) use ($custodiaId, $aptas, $danadas, $inspeccion, $datos): array {
                $custodia = DB::table('custodias_taller')->where('id', $custodiaId)->first();
                $articulo = $this->articulo((int) $custodia->articulo_id, false);
                $existencia = $this->existenciaBloqueada($articulo->id, $sitio->id);
                $custodia = DB::table('custodias_taller')->where('id', $custodiaId)->lockForUpdate()->first();
                abort_if((int) $custodia->revision !== (int) $datos['revision'], 409, 'Este préstamo cambió mientras registrabas. Revisa lo pendiente y vuelve a registrar.');
                $pendiente = (int) $custodia->prestadas - (int) $custodia->devueltas_aptas - (int) $custodia->devueltas_danadas - (int) $custodia->devueltas_inspeccion;
                $total = $aptas + $danadas + $inspeccion;
                abort_if($total > $pendiente, 422, $pendiente === 0 ? 'Este préstamo ya se recibió completo.' : $this->plural($pendiente, 'Solo queda ', 'Solo quedan ').$pendiente.$this->plural($pendiente, ' prestada', ' prestadas').' por recibir.');
                $this->actualizarExistencia($existencia, [
                    'aptas' => (int) $existencia->aptas + $aptas,
                    'danadas' => (int) $existencia->danadas + $danadas,
                    'por_inspeccionar' => (int) $existencia->por_inspeccionar + $inspeccion,
                ]);
                DB::table('custodias_taller')->where('id', $custodia->id)->update([
                    'devueltas_aptas' => (int) $custodia->devueltas_aptas + $aptas,
                    'devueltas_danadas' => (int) $custodia->devueltas_danadas + $danadas,
                    'devueltas_inspeccion' => (int) $custodia->devueltas_inspeccion + $inspeccion,
                    'revision' => (int) $custodia->revision + 1, 'updated_at' => now(),
                ]);
                $quedan = $pendiente - $total;
                $condiciones = array_filter([$aptas > 0 ? 'apta' : null, $danadas > 0 ? 'danada' : null, $inspeccion > 0 ? 'por_inspeccionar' : null]);
                $renglonFila = DB::table('renglones_preparacion')->where('id', $custodia->renglon_id)->first(['finalidad']);
                $incidencias = $danadas > 0 ? [[
                    'tipo' => 'dano', 'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'ceremonia_id' => (int) $custodia->ceremonia_id,
                    'cantidad' => $danadas, 'descripcion' => 'Devueltas con daño de «'.$renglonFila->finalidad.'»',
                ]] : [];

                return [
                    'resumen' => $this->plural($total, 'Se recibió', 'Se recibieron').' '.$total.': '.$this->comoEstan($aptas.' bien', $aptas, $danadas, $inspeccion).'.'
                        .($quedan > 0 ? ' '.$this->plural($quedan, 'Queda', 'Quedan').' '.$quedan.' por recibir.' : ' Ya volvieron todas.'),
                    'movimientos' => [$this->movimientoNuevo('devolucion', $cuenta, $articulo, $sitio, $existencia->id, $total,
                        count($condiciones) === 1 ? array_values($condiciones)[0] : 'mixta', 'Vuelven de «'.$renglonFila->finalidad.'»', [
                            'renglon_id' => (int) $custodia->renglon_id, 'ceremonia_id' => (int) $custodia->ceremonia_id, 'apartado_id' => (int) $custodia->apartado_id,
                            'custodia_id' => $custodia->id, 'registro_id' => $custodia->registro_id === null ? null : (int) $custodia->registro_id,
                            'detalle' => ['aptas' => $aptas, 'danadas' => $danadas, 'por_inspeccionar' => $inspeccion],
                        ])],
                    'incidencias' => $incidencias,
                ];
            });
    }

    // ---------------------------------------------------------------- Administración

    public function listarUbicaciones(User $actor): array
    {
        $filas = DB::table('ubicaciones_taller as ubicacion')->orderByDesc('activa')->orderBy('nombre')->get();
        $concesiones = DB::table('concesiones_ubicacion_taller as concesion')
            ->join('users as cuenta', 'cuenta.id', '=', 'concesion.cuenta_id')
            ->where('concesion.marca_vigente', 1)->orderBy('cuenta.name')
            ->get(['concesion.id', 'concesion.ubicacion_id', 'concesion.cuenta_id', 'concesion.vigente_desde', 'cuenta.name'])->groupBy('ubicacion_id');

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => $filas->map(fn ($fila) => [
                'id' => (int) $fila->id,
                'nombre' => $fila->nombre,
                'descripcion' => $fila->descripcion,
                'activa' => (bool) $fila->activa,
                'revision' => (int) $fila->revision,
                'concesiones' => $concesiones->get($fila->id, collect())->map(fn ($c) => [
                    'id' => (int) $c->id, 'cuenta_id' => (int) $c->cuenta_id, 'cuenta' => $c->name,
                    'desde' => Carbon::parse($c->vigente_desde)->timezone('America/Bogota')->toIso8601String(),
                ])->values()->all(),
            ])->values()->all(),
        ];
    }

    public function crearUbicacion(User $actor, array $datos): array
    {
        $nombre = $this->nombreUbicacion($datos['nombre'] ?? '');
        $ahora = now();
        try {
            $id = DB::table('ubicaciones_taller')->insertGetId([
                'nombre' => $nombre, 'nombre_normalizado' => $this->claves->plegar($nombre),
                'descripcion' => $this->opcional($datos['descripcion'] ?? null, 160), 'activa' => true,
                'creada_por' => $actor->id, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['nombre' => 'Ya existe una ubicación con ese nombre.']);
        }

        return ['id' => $id, 'resumen' => 'Quedó creada la ubicación '.$nombre.'.'];
    }

    public function editarUbicacion(User $actor, int $ubicacion, array $datos): array
    {
        return DB::transaction(function () use ($ubicacion, $datos): array {
            $fila = DB::table('ubicaciones_taller')->where('id', $ubicacion)->lockForUpdate()->first();
            abort_if($fila === null, 404);
            abort_if((int) $fila->revision !== (int) $datos['revision'], 409, 'Otra persona cambió esta ubicación. Revisa los datos y vuelve a guardar.');
            $nombre = array_key_exists('nombre', $datos) ? $this->nombreUbicacion($datos['nombre']) : $fila->nombre;
            $activa = array_key_exists('activa', $datos) ? (bool) $datos['activa'] : (bool) $fila->activa;
            try {
                DB::table('ubicaciones_taller')->where('id', $ubicacion)->update([
                    'nombre' => $nombre, 'nombre_normalizado' => $this->claves->plegar($nombre),
                    'descripcion' => array_key_exists('descripcion', $datos) ? $this->opcional($datos['descripcion'], 160) : $fila->descripcion,
                    'activa' => $activa, 'revision' => (int) $fila->revision + 1, 'updated_at' => now(),
                ]);
            } catch (UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['nombre' => 'Ya existe una ubicación con ese nombre.']);
            }

            return ['id' => $ubicacion, 'resumen' => $activa ? 'Quedó guardada la ubicación.' : 'La ubicación quedó inactiva. Su historial se conserva y no admite movimientos nuevos.'];
        });
    }

    public function concederUbicacion(User $actor, User $cuenta, int $ubicacion): array
    {
        return $this->reintentar(fn (): array => DB::transaction(function () use ($actor, $cuenta, $ubicacion): array {
            $bloqueada = User::query()->whereKey($cuenta->id)->lockForUpdate()->first();
            if ($bloqueada === null || ! $bloqueada->activa || ! $bloqueada->roles()->where('codigo', 'inventario')->exists()) {
                throw ValidationException::withMessages(['cuenta_id' => 'Elige una cuenta Taller activa.']);
            }
            $sitio = DB::table('ubicaciones_taller')->where('id', $ubicacion)->lockForUpdate()->first();
            if ($sitio === null || ! $sitio->activa) {
                throw ValidationException::withMessages(['ubicacion_id' => 'Elige una ubicación activa.']);
            }
            $vigente = DB::table('concesiones_ubicacion_taller')->where('cuenta_id', $bloqueada->id)->where('ubicacion_id', $ubicacion)
                ->where('marca_vigente', 1)->lockForUpdate()->first();
            if ($vigente !== null) {
                return ['id' => (int) $vigente->id, 'resumen' => $bloqueada->name.' ya tenía acceso a '.$sitio->nombre.'.'];
            }
            $ahora = now();
            $id = DB::table('concesiones_ubicacion_taller')->insertGetId([
                'cuenta_id' => $bloqueada->id, 'ubicacion_id' => $ubicacion, 'vigente_desde' => $ahora, 'marca_vigente' => 1,
                'concedida_por' => $actor->id, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);

            return ['id' => $id, 'resumen' => $bloqueada->name.' ya puede registrar movimientos en '.$sitio->nombre.'.'];
        }));
    }

    public function revocarUbicacion(User $actor, int $concesion): array
    {
        return $this->reintentar(fn (): array => DB::transaction(function () use ($actor, $concesion): array {
            $fila = DB::table('concesiones_ubicacion_taller')->where('id', $concesion)->lockForUpdate()->first();
            abort_if($fila === null, 404);
            abort_if($fila->marca_vigente === null, 409, 'Esa autorización ya no está vigente.');
            $ahora = now();
            DB::table('concesiones_ubicacion_taller')->where('id', $concesion)->update([
                'marca_vigente' => null, 'revocada_en' => $ahora, 'revocada_por' => $actor->id, 'updated_at' => $ahora,
            ]);

            return ['id' => $concesion, 'resumen' => 'Se retiró el acceso. Lo registrado antes se conserva en el historial.'];
        }));
    }

    /** Supervisión de Administración: solo lectura. */
    public function supervisionExistencias(array $filtros): array
    {
        $ubicacion = isset($filtros['ubicacion'])
            ? DB::table('ubicaciones_taller')->where('id', (int) $filtros['ubicacion'])->first()
            : DB::table('ubicaciones_taller')->orderByDesc('activa')->orderBy('nombre')->first();
        if ($ubicacion === null) {
            return ['generado_en' => now()->toIso8601String(), 'ubicacion' => null, 'data' => [], 'meta' => $this->metaVacia()];
        }

        return $this->tablaExistencias((int) $ubicacion->id, $filtros) + [
            'ubicacion' => ['id' => (int) $ubicacion->id, 'nombre' => $ubicacion->nombre],
            'custodias' => $this->custodiasPendientes(fn ($consulta) => $consulta->where('custodia.ubicacion_id', $ubicacion->id))->all(),
            'incidencias' => $this->listaIncidencias([(int) $ubicacion->id], null),
        ];
    }

    public function supervisionMovimientos(array $filtros): array
    {
        $ubicaciones = isset($filtros['ubicacion'])
            ? [(int) $filtros['ubicacion']]
            : DB::table('ubicaciones_taller')->pluck('id')->map(fn ($id) => (int) $id)->all();

        return $this->tablaMovimientos($ubicaciones, $filtros);
    }

    // ---------------------------------------------------------------- Núcleo de escritura

    /**
     * @param  array<string, mixed>  $canonico
     * @param  callable(User, ?object, object): array<string, mixed>  $aplicar
     */
    private function operar(User $actor, string $intencion, string $accion, array $canonico, ?int $renglon, ?int $ceremonia, int $ubicacion, callable $aplicar): array
    {
        if (! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $intencion)) {
            throw ValidationException::withMessages(['intencion' => 'La operación no tiene un identificador válido.']);
        }
        $intencion = strtolower($intencion);
        ksort($canonico);
        $huella = hash('sha256', json_encode([$accion, $canonico], JSON_THROW_ON_ERROR));

        return $this->reintentar(fn (): array => DB::transaction(function () use ($actor, $intencion, $accion, $huella, $renglon, $ceremonia, $ubicacion, $aplicar): array {
            $cuenta = User::query()->whereKey($actor->id)->lockForUpdate()->first();
            abort_if($cuenta === null || ! $cuenta->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
            $fila = null;
            if ($renglon !== null) {
                $fila = DB::table('renglones_preparacion')->where('id', $renglon)->lockForUpdate()->first();
                abort_if($fila === null, 404);
                $ceremonia = $this->ceremoniaDe($fila);
            }
            if ($ceremonia !== null) {
                abort_if($this->concesionCeremonia($cuenta->id, $ceremonia, true) === null, 404);
            }
            abort_if($this->concesionUbicacion($cuenta->id, $ubicacion, true) === null, 404);
            $sitio = DB::table('ubicaciones_taller')->where('id', $ubicacion)->first();
            abort_if($sitio === null, 404);
            $previa = DB::table('operaciones_taller')->where('actor_id', $cuenta->id)->where('intencion', $intencion)->lockForUpdate()->first();
            if ($previa !== null) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'Esta operación ya se usó con otros datos.');
                $constancia = json_decode($previa->constancia, true, 512, JSON_THROW_ON_ERROR);
                $constancia['recuperada'] = true;
                $constancia['constancia'] = (int) $previa->id;

                return $constancia;
            }
            abort_unless((bool) $sitio->activa, 422, 'Este lugar ya no se usa. Elige otro o consulta con Administración.');
            $resultado = $aplicar($cuenta, $fila, $sitio);
            $movimientos = $resultado['movimientos'] ?? [];
            $incidencias = $resultado['incidencias'] ?? [];
            unset($resultado['movimientos'], $resultado['incidencias']);
            $ahora = now();
            $operacion = DB::table('operaciones_taller')->insertGetId([
                'actor_id' => $cuenta->id, 'intencion' => $intencion, 'accion' => $accion, 'huella' => $huella,
                'ceremonia_id' => $ceremonia, 'renglon_id' => $fila?->id, 'ubicacion_id' => $ubicacion,
                'constancia' => '{}', 'created_at' => $ahora,
            ]);
            $referencias = [];
            foreach ($movimientos as $movimiento) {
                $resultado['saldo'] = json_decode($movimiento['saldo'], true, 512, JSON_THROW_ON_ERROR);
                $movimiento['operacion_id'] = $operacion;
                $movimiento['created_at'] = $ahora;
                $id = DB::table('movimientos_inventario')->insertGetId($movimiento);
                $referencias[] = $this->referencia($id);
            }
            foreach ($incidencias as $incidencia) {
                $id = DB::table('incidencias_taller')->insertGetId($incidencia + [
                    'operacion_id' => $operacion, 'actor_id' => $cuenta->id, 'created_at' => $ahora, 'ceremonia_id' => $incidencia['ceremonia_id'] ?? null,
                ]);
                $referencias[] = 'IN-'.str_pad((string) $id, 6, '0', STR_PAD_LEFT);
            }
            $resultado['referencias'] = $referencias;
            $resultado['recuperada'] = false;
            $resultado['intencion'] = $intencion;
            $resultado['constancia'] = $operacion;
            $resultado['fecha'] = $ahora->copy()->timezone('America/Bogota')->toIso8601String();
            DB::table('operaciones_taller')->where('id', $operacion)->update(['constancia' => json_encode($resultado, JSON_THROW_ON_ERROR)]);

            return $resultado;
        }));
    }

    /** Se llama después de cambiar los saldos: cada movimiento guarda cómo quedó la bodega en ese paso. @param array<string, mixed> $extra */
    private function movimientoNuevo(string $tipo, User $cuenta, object $articulo, object $sitio, int $existencia, int $cantidad, ?string $condicion, string $motivo, array $extra = []): array
    {
        return [
            'tipo' => $tipo, 'actor_id' => $cuenta->id, 'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id,
            'existencia_id' => $existencia, 'cantidad' => $cantidad, 'unidad' => $articulo->unidad_base, 'condicion' => $condicion,
            'motivo' => mb_substr($motivo, 0, 180),
            'ceremonia_id' => $extra['ceremonia_id'] ?? null, 'renglon_id' => $extra['renglon_id'] ?? null,
            'apartado_id' => $extra['apartado_id'] ?? null, 'custodia_id' => $extra['custodia_id'] ?? null,
            'registro_id' => $extra['registro_id'] ?? null,
            'articulo_nombre' => mb_substr($this->nombreArticulo($articulo).' · '.$articulo->referencia, 0, 220),
            'ubicacion_nombre' => $sitio->nombre,
            'especificacion' => isset($extra['especificacion']) ? json_encode($extra['especificacion'], JSON_THROW_ON_ERROR) : null,
            'detalle' => isset($extra['detalle']) ? json_encode($extra['detalle'], JSON_THROW_ON_ERROR) : null,
            'saldo' => json_encode($this->saldo(DB::table('existencias_taller')->where('id', $existencia)->first()), JSON_THROW_ON_ERROR),
        ];
    }

    private function reintentar(callable $operacion): mixed
    {
        // * Dos personas registrando a la vez pueden chocar más de una vez seguida. Cada intento es una transacción completa.
        for ($intento = 1; ; $intento++) {
            try {
                return $operacion();
            } catch (QueryException $error) {
                $mensaje = $error->getMessage();
                $choque = str_contains($mensaje, '1213') || str_contains($mensaje, 'Deadlock') || str_contains($mensaje, 'operaciones_taller_intencion')
                    || str_contains($mensaje, 'existencias_taller_unicas');
                if (! $choque || $intento === 4) {
                    throw $error;
                }
                usleep(random_int(10, 40) * 1000 * $intento);
            }
        }
    }

    // ---------------------------------------------------------------- Apoyos de escritura

    private function articulo(int $id, bool $exigirActivo): object
    {
        $articulo = DB::table('articulos_taller')->where('id', $id)->first();
        abort_if($articulo === null, 404);
        abort_if($exigirActivo && ! $articulo->activo, 422, 'Esta prenda ya no se usa en el catálogo. Pide a Administración que la active.');
        abort_unless($articulo->unidad_normalizada === self::UNIDAD, 422, 'Esto se mide en '.$articulo->unidad_base.'. Por ahora la bodega solo cuenta piezas enteras.');

        return $articulo;
    }

    private function existencia(int $articulo, int $ubicacion, bool $crear): object
    {
        $fila = DB::table('existencias_taller')->where('articulo_id', $articulo)->where('ubicacion_id', $ubicacion)->lockForUpdate()->first();
        if ($fila === null && $crear) {
            $ahora = now();
            DB::table('existencias_taller')->insert(['articulo_id' => $articulo, 'ubicacion_id' => $ubicacion, 'created_at' => $ahora, 'updated_at' => $ahora]);
            $fila = DB::table('existencias_taller')->where('articulo_id', $articulo)->where('ubicacion_id', $ubicacion)->lockForUpdate()->first();
        }
        abort_if($fila === null, 422, 'Esta prenda no se ha contado en este lugar. Cuenta primero cuántas hay.');

        return $fila;
    }

    private function existenciaContada(int $articulo, int $ubicacion, ?int $revision = null): object
    {
        $fila = $this->existencia($articulo, $ubicacion, false);
        abort_if($fila->conteo_inicial_en === null, 422, 'Esta prenda no se ha contado en este lugar. Cuenta primero cuántas hay.');
        abort_if($revision !== null && (int) $fila->revision !== $revision, 409, 'Las cantidades de la bodega cambiaron mientras registrabas. Míralas y vuelve a intentarlo.');

        return $fila;
    }

    /** Existencia de un apartado o préstamo ya creado: puede pertenecer a un artículo que luego quedó inactivo. */
    private function existenciaBloqueada(int $articulo, int $ubicacion): object
    {
        return $this->existencia($articulo, $ubicacion, false);
    }

    private function apartado(int $id, ?int $revision): object
    {
        $fila = DB::table('apartados_taller')->where('id', $id)->lockForUpdate()->first();
        abort_if($fila === null, 404);
        abort_if($revision !== null && (int) $fila->revision !== $revision, 409, 'Estas prendas cambiaron mientras registrabas. Mira las cantidades y vuelve a intentarlo.');

        return $fila;
    }

    /** @param array<string, int> $cambios */
    private function actualizarExistencia(object $existencia, array $cambios): void
    {
        foreach ($cambios as $columna => $valor) {
            abort_if($valor < 0, 422, 'La operación dejaría un saldo negativo.');
        }
        $aptas = $cambios['aptas'] ?? (int) $existencia->aptas;
        $apartadas = $cambios['apartadas'] ?? (int) $existencia->apartadas;
        abort_if($apartadas > $aptas, 422, 'No puede haber más separadas que guardadas.');
        DB::table('existencias_taller')->where('id', $existencia->id)->update($cambios + [
            'revision' => (int) $existencia->revision + 1, 'updated_at' => now(),
        ]);
    }

    private function listasDe(object $renglon): int
    {
        return (int) $renglon->colectivo_listas
            + (int) DB::table('cubiertas_preparacion')->where('renglon_id', $renglon->id)->where('estado', 'lista')->sum('cantidad');
    }

    private function personaLista(int $renglon, int $registro, bool $deBodega): object
    {
        $persona = $this->personasListas([$renglon])->get($renglon, collect())->firstWhere('registro_id', $registro);
        abort_if($persona === null, 422, $deBodega ? 'Esa persona no tiene esta prenda a su nombre.' : 'Esa persona no tiene prendas terminadas en este trabajo. Revísalo en Producción.');
        abort_if($persona->homonimo, 422, 'Hay otra persona con el mismo nombre y programa en este trabajo. Pide a Administración que confirme cuál es antes de entregar.');

        return $persona;
    }

    /** Personas con prendas que pueden salir: terminadas o de las que ya vienen hechas, marcando las que no se pueden distinguir por nombre y programa. */
    private function personasListas(array $renglones)
    {
        $filas = DB::table('cubiertas_preparacion as cubierta')
            ->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->join('renglones_preparacion as renglon', 'renglon.id', '=', 'cubierta.renglon_id')
            ->join('articulos_taller as articulo', 'articulo.id', '=', 'renglon.articulo_id')
            ->whereIn('cubierta.renglon_id', $renglones)
            ->where(fn ($sale) => $sale->where('cubierta.estado', 'lista')->orWhereIn('articulo.modalidad', ProduccionTaller::DE_BODEGA))
            ->orderBy('graduando.nombre_completo')->orderBy('registro.id')
            ->get(['cubierta.renglon_id', 'cubierta.registro_id', 'cubierta.cantidad', 'graduando.nombre_completo', 'registro.programa_academico']);
        $todas = DB::table('cubiertas_preparacion as cubierta')
            ->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->whereIn('cubierta.renglon_id', $renglones)
            ->get(['cubierta.renglon_id', 'graduando.nombre_completo', 'registro.programa_academico']);
        $claves = $todas->countBy(fn ($f) => $f->renglon_id.'|'.$this->claves->plegar($f->nombre_completo).'|'.$this->claves->plegar((string) $f->programa_academico));

        return $filas->map(function ($fila) use ($claves) {
            $fila->homonimo = ($claves[$fila->renglon_id.'|'.$this->claves->plegar($fila->nombre_completo).'|'.$this->claves->plegar((string) $fila->programa_academico)] ?? 0) > 1;

            return $fila;
        })->groupBy('renglon_id');
    }

    private function cantidad(mixed $valor, string $campo, bool $ceroPermitido = false): int
    {
        if (is_string($valor) && preg_match('/^\d+$/', $valor)) {
            $valor = (int) $valor;
        }
        if (! is_int($valor) || $valor < ($ceroPermitido ? 0 : 1) || $valor > self::MAXIMO) {
            throw ValidationException::withMessages([$campo => $ceroPermitido
                ? 'Escribe un número entero entre 0 y 100.000.'
                : 'Escribe un número entero entre 1 y 100.000.']);
        }

        return $valor;
    }

    private function motivo(mixed $texto, string $campo, string $mensaje, int $maximo = 180): string
    {
        $limpio = trim(preg_replace('/\s+/u', ' ', (string) $texto) ?? '');
        if ($limpio === '') {
            throw ValidationException::withMessages([$campo => $mensaje]);
        }

        return mb_substr($limpio, 0, $maximo);
    }

    private function nombreUbicacion(mixed $texto): string
    {
        $limpio = trim(preg_replace('/\s+/u', ' ', (string) $texto) ?? '');
        if ($limpio === '' || mb_strlen($limpio) > 80) {
            throw ValidationException::withMessages(['nombre' => 'Escribe un nombre de hasta 80 caracteres.']);
        }

        return $limpio;
    }

    private function opcional(mixed $texto, int $maximo): ?string
    {
        $limpio = trim(preg_replace('/\s+/u', ' ', (string) ($texto ?? '')) ?? '');

        return $limpio === '' ? null : mb_substr($limpio, 0, $maximo);
    }

    // ---------------------------------------------------------------- Autorización

    private function exigirOperador(User $actor): void
    {
        abort_unless($actor->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
    }

    private function concesionCeremonia(int $cuenta, int $ceremonia, bool $bloquear): ?object
    {
        $consulta = DB::table('concesiones_taller')
            ->where('cuenta_id', $cuenta)->where('ceremonia_id', $ceremonia)->where('marca_vigente', 1)
            ->where('vigente_desde', '<=', now())
            ->where(fn ($vigencia) => $vigencia->whereNull('vigente_hasta')->orWhere('vigente_hasta', '>', now()))
            ->orderBy('id');
        if ($bloquear) {
            $consulta->lockForUpdate();
        }

        return $consulta->first();
    }

    public function concesionUbicacion(int $cuenta, int $ubicacion, bool $bloquear): ?object
    {
        $consulta = DB::table('concesiones_ubicacion_taller')
            ->where('cuenta_id', $cuenta)->where('ubicacion_id', $ubicacion)->where('marca_vigente', 1)
            ->where('vigente_desde', '<=', now())->orderBy('id');
        if ($bloquear) {
            $consulta->lockForUpdate();
        }

        return $consulta->first();
    }

    private function ubicacionesDe(int $cuenta)
    {
        return DB::table('ubicaciones_taller as ubicacion')
            ->join('concesiones_ubicacion_taller as concesion', 'concesion.ubicacion_id', '=', 'ubicacion.id')
            ->where('concesion.cuenta_id', $cuenta)->where('concesion.marca_vigente', 1)->where('concesion.vigente_desde', '<=', now())
            ->where('ubicacion.activa', true)
            ->orderBy('ubicacion.nombre')->distinct()
            ->get(['ubicacion.id', 'ubicacion.nombre', 'ubicacion.descripcion']);
    }

    private function ubicacionLegible(int $cuenta, ?int $pedida): ?object
    {
        $ubicaciones = $this->ubicacionesDe($cuenta);
        if ($pedida === null) {
            return $ubicaciones->first();
        }
        $fila = $ubicaciones->firstWhere('id', $pedida);
        abort_if($fila === null, 404);

        return $fila;
    }

    private function ceremoniaDe(object $renglon): int
    {
        return (int) DB::table('necesidades_preparacion')->where('id', $renglon->necesidad_id)->value('ceremonia_id');
    }

    private function ceremoniaCancelada(int $ceremonia): bool
    {
        return DB::table('ceremonias as ceremonia')->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->where('ceremonia.id', $ceremonia)->whereNotNull('evento.cancelado_en')->exists();
    }

    // ---------------------------------------------------------------- Proyecciones

    private function tablaExistencias(int $ubicacion, array $filtros): array
    {
        $consulta = DB::table('articulos_taller as articulo')
            ->leftJoin('existencias_taller as existencia', fn ($union) => $union->on('existencia.articulo_id', '=', 'articulo.id')->where('existencia.ubicacion_id', $ubicacion))
            ->where(fn ($q) => $q->where('articulo.activo', true)->orWhereNotNull('existencia.id'));
        if (! empty($filtros['articulo'])) {
            $consulta->where('articulo.id', (int) $filtros['articulo']);
        }
        $texto = trim((string) ($filtros['q'] ?? ''));
        if ($texto !== '') {
            $patron = '%'.strtr($texto, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(fn ($q) => $q->whereRaw("articulo.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("articulo.referencia LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("articulo.variante LIKE ? ESCAPE '!'", [$patron]));
        }
        $pagina = $consulta->orderBy('articulo.nombre')->orderBy('articulo.variante')->orderBy('articulo.id')
            ->paginate((int) config('taller.pagina', 20), [
                'articulo.id as articulo_id', 'articulo.nombre', 'articulo.referencia', 'articulo.variante', 'articulo.unidad_base',
                'articulo.unidad_normalizada', 'articulo.modalidad', 'articulo.reutilizable', 'articulo.activo',
                'existencia.id as existencia_id', 'existencia.conteo_inicial_en', 'existencia.aptas', 'existencia.danadas',
                'existencia.por_inspeccionar', 'existencia.apartadas', 'existencia.revision',
            ], 'page', (int) ($filtros['page'] ?? 1));
        $existencias = collect($pagina->items())->pluck('existencia_id')->filter()->map(fn ($id) => (int) $id)->all();
        $prestadas = $existencias === [] ? collect() : DB::table('custodias_taller')->whereIn('existencia_id', $existencias)
            ->groupBy('existencia_id')->selectRaw('existencia_id, SUM(prestadas - devueltas_aptas - devueltas_danadas - devueltas_inspeccion) as total')
            ->pluck('total', 'existencia_id');

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => collect($pagina->items())->map(function ($fila) use ($prestadas) {
                $contada = $fila->conteo_inicial_en !== null;

                return [
                    'articulo_id' => (int) $fila->articulo_id,
                    'articulo' => $this->nombreArticulo($fila),
                    'referencia' => $fila->referencia,
                    'unidad' => $fila->unidad_base,
                    'admite_inventario' => $fila->unidad_normalizada === self::UNIDAD,
                    'modalidad' => $fila->modalidad,
                    'retornable' => $this->retornable($fila),
                    'activo' => (bool) $fila->activo,
                    'contada' => $contada,
                    'conteo_inicial_en' => $contada ? Carbon::parse($fila->conteo_inicial_en)->timezone('America/Bogota')->toIso8601String() : null,
                    'revision' => $fila->revision === null ? null : (int) $fila->revision,
                    'aptas' => $contada ? (int) $fila->aptas : null,
                    'apartadas' => $contada ? (int) $fila->apartadas : null,
                    'disponibles' => $contada ? (int) $fila->aptas - (int) $fila->apartadas : null,
                    'danadas' => $contada ? (int) $fila->danadas : null,
                    'por_inspeccionar' => $contada ? (int) $fila->por_inspeccionar : null,
                    'prestadas' => $contada ? (int) ($prestadas[$fila->existencia_id] ?? 0) : null,
                ];
            })->values()->all(),
            'meta' => ['current_page' => $pagina->currentPage(), 'last_page' => $pagina->lastPage(), 'total' => $pagina->total(), 'per_page' => $pagina->perPage()],
        ];
    }

    private function consultaMovimientos()
    {
        return DB::table('movimientos_inventario as movimiento')
            ->join('users as actor', 'actor.id', '=', 'movimiento.actor_id')
            ->leftJoin('ceremonias as ceremonia', 'ceremonia.id', '=', 'movimiento.ceremonia_id')
            ->leftJoin('renglones_preparacion as renglon', 'renglon.id', '=', 'movimiento.renglon_id')
            ->leftJoin('registros as registro', 'registro.id', '=', 'movimiento.registro_id')
            ->leftJoin('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->select([
                'movimiento.*', 'actor.name as actor', 'ceremonia.nombre as ceremonia', 'renglon.finalidad', 'graduando.nombre_completo as persona',
            ]);
    }

    private function tablaMovimientos(array $ubicaciones, array $filtros): array
    {
        $consulta = $this->consultaMovimientos()->whereIn('movimiento.ubicacion_id', $ubicaciones === [] ? [0] : $ubicaciones);
        if (! empty($filtros['tipo'])) {
            $consulta->where('movimiento.tipo', $filtros['tipo']);
        }
        if (! empty($filtros['ceremonia'])) {
            $consulta->where('movimiento.ceremonia_id', (int) $filtros['ceremonia']);
        }
        // * Por identificador: dos artículos con nombres parecidos no se mezclan.
        if (! empty($filtros['articulo'])) {
            $consulta->where('movimiento.articulo_id', (int) $filtros['articulo']);
        }
        $texto = trim((string) ($filtros['q'] ?? ''));
        if ($texto !== '') {
            $patron = '%'.strtr($texto, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(fn ($q) => $q->whereRaw("movimiento.articulo_nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("movimiento.motivo LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("actor.name LIKE ? ESCAPE '!'", [$patron]));
        }
        $pagina = $consulta->orderByDesc('movimiento.id')->paginate((int) config('taller.pagina', 20), ['*'], 'page', (int) ($filtros['page'] ?? 1));

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => collect($pagina->items())->map(fn ($fila) => $this->proyectarMovimiento($fila))->values()->all(),
            'meta' => ['current_page' => $pagina->currentPage(), 'last_page' => $pagina->lastPage(), 'total' => $pagina->total(), 'per_page' => $pagina->perPage()],
        ];
    }

    private function proyectarMovimiento(object $fila): array
    {
        return [
            'id' => (int) $fila->id,
            'referencia' => $this->referencia((int) $fila->id),
            'tipo' => $fila->tipo,
            'fecha' => Carbon::parse($fila->created_at)->timezone('America/Bogota')->toIso8601String(),
            'actor' => $fila->actor,
            'articulo' => $fila->articulo_nombre,
            'ubicacion' => $fila->ubicacion_nombre,
            'cantidad' => (int) $fila->cantidad,
            'unidad' => $fila->unidad,
            'condicion' => $fila->condicion,
            'motivo' => $fila->motivo,
            'ceremonia' => $fila->ceremonia,
            'necesidad' => $fila->finalidad,
            'persona' => $fila->persona,
            'especificacion' => $this->decodificar($fila->especificacion),
            'detalle' => $this->decodificar($fila->detalle),
            'saldo' => $this->decodificar($fila->saldo),
        ];
    }

    private function custodiasPendientes(callable $filtro)
    {
        return $this->filasCustodiasPendientes($filtro)->map(fn ($fila) => $this->proyectarCustodia($fila))->values();
    }

    private function filasCustodiasPendientes(callable $filtro)
    {
        $consulta = DB::table('custodias_taller as custodia')
            ->join('renglones_preparacion as renglon', 'renglon.id', '=', 'custodia.renglon_id')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'custodia.ceremonia_id')
            ->join('articulos_taller as articulo', 'articulo.id', '=', 'custodia.articulo_id')
            ->join('ubicaciones_taller as ubicacion', 'ubicacion.id', '=', 'custodia.ubicacion_id')
            ->leftJoin('registros as registro', 'registro.id', '=', 'custodia.registro_id')
            ->leftJoin('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->whereRaw('custodia.prestadas > custodia.devueltas_aptas + custodia.devueltas_danadas + custodia.devueltas_inspeccion');
        $filtro($consulta);

        return $consulta->orderBy('custodia.id')->get([
            'custodia.*', 'renglon.finalidad', 'ceremonia.nombre as ceremonia', 'articulo.nombre', 'articulo.variante', 'articulo.referencia',
            'ubicacion.nombre as ubicacion', 'graduando.nombre_completo as persona',
        ]);
    }

    private function proyectarCustodia(object $fila): array
    {
        return [
            'id' => (int) $fila->id,
            'revision' => (int) $fila->revision,
            'ceremonia' => $fila->ceremonia,
            'ceremonia_id' => (int) $fila->ceremonia_id,
            'necesidad' => $fila->finalidad,
            'articulo' => $this->nombreArticulo($fila),
            'ubicacion' => $fila->ubicacion,
            'ubicacion_id' => (int) $fila->ubicacion_id,
            'persona' => $fila->persona,
            'prestadas' => (int) $fila->prestadas,
            'devueltas' => (int) $fila->devueltas_aptas + (int) $fila->devueltas_danadas + (int) $fila->devueltas_inspeccion,
            'pendientes' => (int) $fila->prestadas - (int) $fila->devueltas_aptas - (int) $fila->devueltas_danadas - (int) $fila->devueltas_inspeccion,
            'desde' => Carbon::parse($fila->created_at)->timezone('America/Bogota')->toIso8601String(),
        ];
    }

    private function listaIncidencias(array $ubicaciones, ?int $ceremonia): array
    {
        $consulta = DB::table('incidencias_taller as incidencia')
            ->join('articulos_taller as articulo', 'articulo.id', '=', 'incidencia.articulo_id')
            ->join('ubicaciones_taller as ubicacion', 'ubicacion.id', '=', 'incidencia.ubicacion_id')
            ->join('users as actor', 'actor.id', '=', 'incidencia.actor_id')
            ->whereIn('incidencia.ubicacion_id', $ubicaciones === [] ? [0] : $ubicaciones);
        if ($ceremonia !== null) {
            $consulta->where('incidencia.ceremonia_id', $ceremonia);
        }

        return $consulta->orderByDesc('incidencia.id')->limit(50)->get([
            'incidencia.*', 'articulo.nombre', 'articulo.variante', 'ubicacion.nombre as ubicacion', 'actor.name as actor',
        ])->map(fn ($fila) => [
            'id' => (int) $fila->id,
            'referencia' => 'IN-'.str_pad((string) $fila->id, 6, '0', STR_PAD_LEFT),
            'tipo' => $fila->tipo,
            'articulo' => $this->nombreArticulo($fila),
            'ubicacion' => $fila->ubicacion,
            'cantidad' => (int) $fila->cantidad,
            'descripcion' => $fila->descripcion,
            'actor' => $fila->actor,
            'fecha' => Carbon::parse($fila->created_at)->timezone('America/Bogota')->toIso8601String(),
        ])->values()->all();
    }

    /** @return array<string, int> */
    private function saldo(object $existencia): array
    {
        $prestadas = (int) DB::table('custodias_taller')->where('existencia_id', $existencia->id)
            ->selectRaw('COALESCE(SUM(prestadas - devueltas_aptas - devueltas_danadas - devueltas_inspeccion), 0) as total')->value('total');

        return [
            'aptas' => (int) $existencia->aptas,
            'apartadas' => (int) $existencia->apartadas,
            'disponibles' => (int) $existencia->aptas - (int) $existencia->apartadas,
            'danadas' => (int) $existencia->danadas,
            'por_inspeccionar' => (int) $existencia->por_inspeccionar,
            'prestadas' => $prestadas,
        ];
    }

    private function referencia(int $id): string
    {
        return 'MI-'.str_pad((string) $id, 6, '0', STR_PAD_LEFT);
    }

    private function retornable(object $articulo): bool
    {
        return $articulo->modalidad === 'reutilizable' || (bool) ($articulo->reutilizable ?? false);
    }

    private function nombreArticulo(object $articulo): string
    {
        $variante = trim((string) ($articulo->variante ?? ''));

        return $variante === '' ? (string) ($articulo->nombre ?? $articulo->articulo) : ($articulo->nombre ?? $articulo->articulo).' '.$variante;
    }

    private function conteo(int $cantidad, string $singular, string $plural): string
    {
        return $cantidad.' '.$this->plural($cantidad, $singular, $plural);
    }

    private function plural(int $cantidad, string $singular, string $plural): string
    {
        return $cantidad === 1 ? $singular : $plural;
    }

    private function unidad(object $articulo, int $cantidad): string
    {
        return $cantidad === 1 ? $articulo->unidad_base : ($articulo->unidad_base === 'pieza' ? 'piezas' : $articulo->unidad_base);
    }

    private function metaVacia(): array
    {
        return ['current_page' => 1, 'last_page' => 1, 'total' => 0, 'per_page' => (int) config('taller.pagina', 20)];
    }

    private function decodificar(mixed $valor): ?array
    {
        if ($valor === null || $valor === '') {
            return null;
        }
        if (is_array($valor)) {
            return $valor;
        }
        $datos = json_decode((string) $valor, true);

        return is_array($datos) ? $datos : null;
    }
}
