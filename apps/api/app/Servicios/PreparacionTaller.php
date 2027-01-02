<?php

namespace App\Servicios;

use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Lo que Taller hace con un pedido: verlo, anotar terminadas, entregar toda la ceremonia y recibir lo prestado. */
class PreparacionTaller
{
    public function __construct(
        private readonly AmbitoTaller $ambito,
        private readonly TableroTaller $tablero,
        private readonly LibroTaller $libro,
        private readonly InventarioTaller $inventario,
        private readonly ProduccionTaller $produccion,
        private readonly BodegaTaller $bodega,
    ) {}

    /** «Ver pedido»: Taller se da por enterado. Si la ceremonia se canceló, lo terminado que no salió pasa a la bodega. */
    public function marcarVisto(User $actor, int $ceremonia, array $datos): array
    {
        return $this->libro->operar($actor, $datos['intencion'], 'pedido-visto', ['ceremonia' => $ceremonia, 'visto' => $datos['visto']], $ceremonia, function (User $cuenta) use ($ceremonia, $datos): array {
            $necesidad = DB::table('necesidades_preparacion')->where('ceremonia_id', $ceremonia)->lockForUpdate()->first();
            abort_if($necesidad === null, 404);
            $programacion = $this->ambito->programacion($ceremonia);
            abort_unless(hash_equals(TableroTaller::huellaVisto((int) $necesidad->revision, $programacion), $datos['visto']), 409, 'El pedido volvió a cambiar. Míralo como quedó.');
            $movimientos = [];
            $guardadas = 0;
            foreach ($programacion['cancelada'] ? $this->renglones($ceremonia) : [] as $fila) {
                $articulo = $this->articulo((int) $fila->articulo_id);
                $movimientos = [...$movimientos, ...$this->bodega->liberar($cuenta, $fila, $articulo, PHP_INT_MAX, $ceremonia, 'La ceremonia se canceló')];
                $porGuardar = $this->tablero->seHace($articulo) && PedidoDePrendas::esPrenda($articulo) ? $this->listas($fila) - (int) $fila->ingresadas_inventario : 0;
                if ($porGuardar > 0) {
                    $movimientos[] = $this->bodega->guardarTerminadas($cuenta, $articulo, $porGuardar, 'La ceremonia se canceló', $ceremonia, $fila->id, $this->tablero->lugares($cuenta->id));
                    DB::table('renglones_preparacion')->where('id', $fila->id)->update(['ingresadas_inventario' => $this->listas($fila), 'revision' => (int) $fila->revision + 1, 'updated_at' => now()]);
                    $guardadas += $porGuardar;
                }
            }
            DB::table('necesidades_preparacion')->where('id', $necesidad->id)->update(['revision_vista' => $necesidad->revision, 'programacion_vista' => json_encode($programacion, JSON_THROW_ON_ERROR), 'updated_at' => now()]);

            return ['resumen' => $guardadas > 0 ? 'La ceremonia se canceló. '.($guardadas === 1 ? 'La prenda terminada pasó' : 'Las '.$guardadas.' prendas terminadas pasaron').' a la bodega.' : 'Pedido visto.', 'movimientos' => $movimientos];
        });
    }

    /** Suma las que se acaban de terminar y, si se quiere, usa las que estaban libres en la bodega. */
    public function terminar(User $actor, int $renglon, array $datos): array
    {
        $canonico = ['renglon' => $renglon, 'revision' => (int) $datos['revision'], 'hechas' => (int) ($datos['hechas'] ?? 0), 'de_bodega' => (int) ($datos['de_bodega'] ?? 0)];

        return $this->sobreRenglon($actor, $renglon, $datos['intencion'], 'terminadas', $canonico, function (User $cuenta, object $fila, object $articulo, int $ceremonia) use ($canonico): array {
            $total = $canonico['hechas'] + $canonico['de_bodega'];
            abort_if($total === 0, 422, 'Escribe cuántas terminaste.');
            $listas = $this->listas($fila);
            $faltan = (int) $fila->cantidad_confirmada - $listas;
            abort_if($total > $faltan, 422, $faltan === 0 ? 'Ya están todas terminadas.' : 'Solo '.$this->inventario->plural($faltan, 'falta 1', 'faltan '.$faltan).'. Escribe esa cantidad o menos.');
            if ($canonico['de_bodega'] > 0) {
                DB::table('existencias_taller')->where('articulo_id', $articulo->id)->orderBy('id')->lockForUpdate()->get(['id']);
                $libres = $articulo->modalidad === 'elaborado' ? $this->tablero->libresDeBodega((int) $articulo->id, $this->tablero->lugares($cuenta->id)) : 0;
                abort_if($canonico['de_bodega'] > $libres, 422, $libres === 0 ? 'En la bodega no hay de esa prenda sin pedir.' : 'En la bodega solo hay '.$libres.' sin pedir.');
            }
            [$registros, $cambios] = $this->marcar($fila, $total);

            return $this->guardarAvance($cuenta, $fila, $ceremonia, $cambios + ['ingresadas_inventario' => (int) $fila->ingresadas_inventario + $canonico['de_bodega']], 'por_hacer', 'lista', $total, $registros,
                $canonico['de_bodega'] > 0 ? 'de_bodega' : null, 'Se '.$this->inventario->plural($total, 'anotó 1 terminada', 'anotaron '.$total.' terminadas').'. '
                    .($total === $faltan ? 'Ya no falta ninguna.' : $this->inventario->plural($faltan - $total, 'Falta 1.', 'Faltan '.($faltan - $total).'.')));
        });
    }

    /** Fija cuántas están terminadas de verdad. No baja de las que ya salieron. */
    public function corregir(User $actor, int $renglon, array $datos): array
    {
        $canonico = ['renglon' => $renglon, 'revision' => (int) $datos['revision'], 'terminadas' => (int) $datos['terminadas']];

        return $this->sobreRenglon($actor, $renglon, $datos['intencion'], 'corregir-terminadas', $canonico, function (User $cuenta, object $fila, object $articulo, int $ceremonia) use ($canonico): array {
            $listas = $this->listas($fila);
            $total = $canonico['terminadas'];
            $salidas = $this->salidas((int) $fila->id);
            $salieron = (int) $salidas->sum();
            abort_if($total > (int) $fila->cantidad_confirmada, 422, 'El pedido es de '.$fila->cantidad_confirmada.'. Escribe esa cantidad o menos.');
            abort_if($total < $salieron, 422, 'Ya '.$this->inventario->plural($salieron, 'salió 1', 'salieron '.$salieron).'. No pueden quedar menos terminadas.');
            abort_if($total === $listas, 422, 'Ya dice '.$total.'. Cambia la cantidad o cierra.');
            $resumen = 'Se corrigió: hay '.$total.' de '.$fila->cantidad_confirmada.' terminadas.';
            if ($total > $listas) {
                [$registros, $cambios] = $this->marcar($fila, $total - $listas);

                return $this->guardarAvance($cuenta, $fila, $ceremonia, $cambios, 'por_hacer', 'lista', $total - $listas, $registros, 'correccion', $resumen);
            }
            // * Primero se quitan las que no tienen nombre y no han salido; después las de personas que no la han recibido.
            $sobran = $listas - $total;
            $colectivas = min($sobran, (int) $fila->colectivo_listas - (int) ($salidas[''] ?? 0));
            $registros = [];
            $resto = $sobran - $colectivas;
            foreach (DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->where('estado', 'lista')->orderByDesc('id')->get(['registro_id', 'cantidad']) as $una) {
                if ($resto >= (int) $una->cantidad && ! $salidas->has($una->registro_id)) {
                    $registros[] = (int) $una->registro_id;
                    $resto -= (int) $una->cantidad;
                }
            }
            abort_if($resto > 0, 422, 'Esa cantidad parte lo que lleva una persona. Escribe una distinta.');
            DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->whereIn('registro_id', $registros ?: [0])->update(['estado' => 'por_hacer', 'updated_at' => now()]);
            $separadas = (int) DB::table('apartados_taller')->where('renglon_id', $fila->id)->sum('pendientes');
            $movimientos = $this->bodega->liberar($cuenta, $fila, $articulo, $separadas - ($total - $salieron), $ceremonia, 'Se corrigió cuántas están terminadas');

            return $this->guardarAvance($cuenta, $fila, $ceremonia, [
                'colectivo_listas' => (int) $fila->colectivo_listas - $colectivas, 'colectivo_por_hacer' => (int) $fila->colectivo_por_hacer + $colectivas,
                'ingresadas_inventario' => min((int) $fila->ingresadas_inventario, $total),
            ], 'lista', 'por_hacer', $sobran, $registros, 'correccion', $resumen) + ['movimientos' => $movimientos];
        });
    }

    /** Todo lo de una ceremonia sale en una sola operación, con el nombre de quien recibe. O se guarda todo o nada. */
    public function entregar(User $actor, int $ceremonia, array $datos): array
    {
        $recibe = trim(preg_replace('/\s+/u', ' ', $datos['recibe']) ?? '');
        $prendas = collect($datos['prendas'])->map(fn (array $una) => ['renglon' => (int) $una['renglon_id'], 'revision' => (int) $una['revision'], 'cantidad' => (int) $una['cantidad']])->sortBy('renglon')->values();
        $canonico = ['ceremonia' => $ceremonia, 'recibe' => $recibe, 'prendas' => $prendas->all()];

        return $this->libro->operar($actor, $datos['intencion'], 'entregar-ceremonia', $canonico, $ceremonia, function (User $cuenta) use ($ceremonia, $prendas, $recibe): array {
            abort_if($this->cancelada($ceremonia), 422, 'La ceremonia está cancelada: no se entrega nada. Lo prestado sí se puede recibir.');
            $filas = $this->renglones($ceremonia)->keyBy('id');
            $lugares = $this->tablero->lugares($cuenta->id);
            // ! Primero se bloquean las existencias y después se cuenta: así nadie más saca las mismas.
            DB::table('existencias_taller')->whereIn('articulo_id', $filas->pluck('articulo_id')->unique()->all() ?: [0])->orderBy('id')->lockForUpdate()->get(['id']);
            $cuentas = collect($this->tablero->ceremonia($ceremonia, $lugares)['prendas'] ?? [])->keyBy('renglon_id');
            $movimientos = [];
            $entregadas = [];
            foreach ($prendas as $una) {
                $fila = $filas->get($una['renglon']);
                $como = $cuentas->get($una['renglon']);
                abort_if($fila === null || $como === null || (int) $fila->revision !== $una['revision'], 409, 'El pedido cambió mientras lo entregabas. Míralo como quedó y vuelve a intentarlo.');
                $articulo = $this->articulo((int) $fila->articulo_id);
                abort_if($una['cantidad'] > $como['entregables'], 422, 'De '.$this->bodega->nombre($articulo).' ahora solo se '.$this->inventario->plural($como['entregables'], 'puede entregar 1', 'pueden entregar '.$como['entregables']).'. No se guardó nada.');
                $movimientos = [...$movimientos, ...$this->sacar($cuenta, $ceremonia, $fila, $articulo, $una['cantidad'], $lugares, $recibe)];
                $nombre = $this->tablero->nombreYTalla($articulo)['nombre'];
                $entregadas[$nombre] = ($entregadas[$nombre] ?? 0) + $una['cantidad'];
            }

            return ['resumen' => 'Se entregó: '.collect($entregadas)->map(fn (int $n, string $nombre) => $n.' de '.$nombre)->join(', ', ' y ').'. Recibió '.$recibe.'.', 'movimientos' => $movimientos];
        });
    }

    /** Lo que volvió de una ceremonia: bien, dañado o perdido. También si la ceremonia se canceló. */
    public function recibir(User $actor, int $ceremonia, array $datos): array
    {
        $prendas = collect($datos['prendas'])->map(fn (array $una) => ['renglon' => (int) $una['renglon_id'], 'faltaban' => (int) $una['faltaban'], 'bien' => (int) ($una['bien'] ?? 0),
            'danadas' => (int) ($una['danadas'] ?? 0), 'perdidas' => (int) ($una['perdidas'] ?? 0)])->sortBy('renglon')->values();

        return $this->libro->operar($actor, $datos['intencion'], 'recibir-ceremonia', ['ceremonia' => $ceremonia, 'prendas' => $prendas->all()], $ceremonia, function (User $cuenta) use ($ceremonia, $prendas): array {
            $filas = $this->renglones($ceremonia)->keyBy('id');
            $lugares = $this->tablero->lugares($cuenta->id);
            DB::table('existencias_taller')->whereIn('articulo_id', $filas->pluck('articulo_id')->unique()->all() ?: [0])->orderBy('id')->lockForUpdate()->get(['id']);
            $movimientos = $incidencias = [];
            $suma = ['bien' => 0, 'danadas' => 0, 'perdidas' => 0, 'faltan' => 0];
            foreach ($prendas as $una) {
                abort_unless($filas->has($una['renglon']), 409, 'El pedido cambió. Míralo como quedó y vuelve a intentarlo.');
                $custodias = DB::table('custodias_taller')->where('renglon_id', $una['renglon'])->orderBy('id')->lockForUpdate()->get()
                    ->each(fn (object $fila) => $fila->fuera = $fila->prestadas - $fila->devueltas_aptas - $fila->devueltas_danadas - $fila->devueltas_inspeccion - $fila->perdidas)->where('fuera', '>', 0);
                $fuera = (int) $custodias->sum('fuera');
                $total = $una['bien'] + $una['danadas'] + $una['perdidas'];
                $articulo = $this->articulo((int) $filas[$una['renglon']]->articulo_id);
                $nombre = $this->bodega->nombre($articulo);
                abort_if($fuera !== $una['faltaban'], 409, 'Otra persona ya anotó algunas de '.$nombre.'. Ahora '.$this->inventario->plural($fuera, 'falta 1', 'faltan '.$fuera).' por volver.');
                abort_if($total > $fuera, 422, 'De '.$nombre.' '.$this->inventario->plural($fuera, 'falta 1', 'faltan '.$fuera).' por volver. Entre bien, dañadas y perdidas no pueden sumar más.');
                foreach (['bien', 'danadas', 'perdidas'] as $clase) {
                    $suma[$clase] += $una[$clase];
                }
                $suma['faltan'] += $fuera - $total;
                $resto = ['bien' => $una['bien'], 'danadas' => $una['danadas'], 'perdidas' => $una['perdidas']];
                foreach ($custodias as $custodia) {
                    $cupo = (int) $custodia->fuera;
                    $parte = [];
                    foreach ($resto as $clase => $queda) {
                        $parte[$clase] = min($queda, $cupo);
                        $cupo -= $parte[$clase];
                        $resto[$clase] -= $parte[$clase];
                    }
                    if (array_sum($parte) > 0) {
                        abort_unless($lugares->contains((int) $custodia->ubicacion_id), 422, 'Esas prendas salieron de un lugar que no puedes usar. Pídele a Administración que lo revise en Bodega.');
                        [$nuevos, $avisos] = $this->regresar($cuenta, $custodia, $articulo, $parte);
                        $movimientos = [...$movimientos, ...$nuevos];
                        $incidencias = [...$incidencias, ...$avisos];
                    }
                }
            }
            abort_if($suma['bien'] + $suma['danadas'] + $suma['perdidas'] === 0, 422, 'Escribe cuántas volvieron.');

            return [
                'resumen' => 'Quedó anotado: '.collect([$suma['bien'].' bien', $suma['danadas'] > 0 ? $suma['danadas'].' '.$this->inventario->plural($suma['danadas'], 'dañada', 'dañadas') : null,
                    $suma['perdidas'] > 0 ? $suma['perdidas'].' '.$this->inventario->plural($suma['perdidas'], 'perdida', 'perdidas') : null])->filter()->join(', ', ' y ').'. '
                    .($suma['faltan'] > 0 ? $this->inventario->plural($suma['faltan'], 'Falta 1', 'Faltan '.$suma['faltan']).' por volver.' : 'Ya no falta ninguna.'),
                'movimientos' => $movimientos, 'incidencias' => $incidencias,
            ];
        });
    }

    // ---------------------------------------------------------------- Pasos

    /**
     * Saca prendas de un renglón: primero las separadas para él, después las suyas y las recién terminadas.
     *
     * @param  Collection<int, int>  $lugares
     * @return list<array<string, mixed>> movimientos
     */
    private function sacar(User $cuenta, int $ceremonia, object $fila, object $articulo, int $cantidad, Collection $lugares, string $recibe): array
    {
        $hace = $this->tablero->seHace($articulo);
        $presta = $this->tablero->vuelve($articulo);
        $tipo = $presta ? 'prestamo' : 'entrega';
        $salidas = $this->salidas((int) $fila->id);
        $para = $this->quienes($fila, $hace, $salidas, $cantidad);
        $movimientos = [];
        $separadas = DB::table('apartados_taller')->where('renglon_id', $fila->id)->where('pendientes', '>', 0)->whereIn('ubicacion_id', $lugares)->orderBy('id')->lockForUpdate()->get();
        $resto = $cantidad - (int) $separadas->sum('pendientes');
        $ingresadas = (int) $fila->ingresadas_inventario;
        if ($hace && $resto > 0) {
            // * Solo entra a la bodega lo que falta: primero sale lo de este pedido que ya estaba guardado.
            $enBodega = max(0, $ingresadas - (int) $salidas->sum() - (int) DB::table('apartados_taller')->where('renglon_id', $fila->id)->sum('pendientes'));
            $guardar = min(max(0, $resto - min($enBodega, $this->sueltas($fila, $articulo, $lugares))), max(0, $this->listas($fila) - $ingresadas));
            if ($guardar > 0) {
                $movimientos[] = $this->bodega->guardarTerminadas($cuenta, $articulo, $guardar, 'Terminadas para la ceremonia', $ceremonia, $fila->id, $lugares);
                $ingresadas += $guardar;
            }
        }
        $lotes = [];
        $falta = $cantidad;
        foreach ($separadas as $apartado) {
            $parte = min($falta, (int) $apartado->pendientes);
            if ($parte > 0) {
                $lotes[] = [$parte, (int) $apartado->existencia_id, $apartado];
                $falta -= $parte;
            }
        }
        foreach ($falta > 0 ? DB::table('existencias_taller')->where('articulo_id', $articulo->id)->whereIn('ubicacion_id', $lugares)->orderByDesc('aptas')->orderBy('id')->get() : [] as $existencia) {
            // La recién guardada de una prenda personalizada todavía no está en los movimientos: se cuenta como propia.
            $usables = $articulo->modalidad === 'personalizado'
                ? min((int) $existencia->aptas - (int) $existencia->apartadas, $this->inventario->usables($fila, $articulo, $existencia, (int) $existencia->ubicacion_id)
                    + (int) collect($movimientos)->where('tipo', 'entrada_produccion')->where('existencia_id', $existencia->id)->sum('cantidad'))
                : (int) $existencia->aptas - (int) $existencia->apartadas;
            $parte = min($falta, max(0, $usables));
            if ($parte > 0) {
                $lotes[] = [$parte, (int) $existencia->id, null];
                $falta -= $parte;
            }
        }
        abort_if($falta > 0, 422, 'No alcanzan las guardadas de '.$this->bodega->nombre($articulo).'. No se guardó nada.');
        $ahora = now();
        $filasSalida = [];
        foreach ($lotes as [$parte, $existenciaId, $apartado]) {
            $existencia = DB::table('existencias_taller')->where('id', $existenciaId)->lockForUpdate()->first();
            $this->inventario->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas - $parte] + ($apartado === null ? [] : ['apartadas' => (int) $existencia->apartadas - $parte]));
            $comun = ['renglon_id' => $fila->id, 'ceremonia_id' => $ceremonia, 'existencia_id' => $existencia->id, 'articulo_id' => $articulo->id, 'ubicacion_id' => $existencia->ubicacion_id, 'created_at' => $ahora, 'updated_at' => $ahora];
            $columna = $presta ? 'prestadas' : 'entregadas';
            if ($apartado === null) {
                $apartadoId = DB::table('apartados_taller')->insertGetId($comun + ['cantidad' => $parte, 'pendientes' => 0, $columna => $parte, 'creado_por' => $cuenta->id]);
            } else {
                $apartadoId = (int) $apartado->id;
                DB::table('apartados_taller')->where('id', $apartadoId)->update(['pendientes' => (int) $apartado->pendientes - $parte, $columna => (int) $apartado->{$columna} + $parte, 'revision' => (int) $apartado->revision + 1, 'updated_at' => $ahora]);
            }
            $custodia = $presta ? DB::table('custodias_taller')->insertGetId($comun + ['apartado_id' => $apartadoId, 'prestadas' => $parte]) : null;
            $sitio = DB::table('ubicaciones_taller')->where('id', $existencia->ubicacion_id)->first();
            $movimientos[] = $this->inventario->movimientoNuevo($tipo, $cuenta, $articulo, $sitio, $existencia->id, $parte, 'apta', ($presta ? 'Se prestaron para la ceremonia' : 'Se entregaron para la ceremonia').'. Recibió '.$recibe, [
                'renglon_id' => $fila->id, 'ceremonia_id' => $ceremonia, 'apartado_id' => $apartadoId, 'custodia_id' => $custodia]);
            // Una fila por persona, todas en un solo envío a la base.
            for ($queda = $parte; $queda > 0;) {
                $clave = array_key_first($para);
                $toma = min($queda, $para[$clave]['cantidad']);
                $filasSalida[] = ['apartado_id' => $apartadoId, 'renglon_id' => $fila->id, 'registro_id' => $para[$clave]['registro_id'], 'tipo' => $tipo, 'cantidad' => $toma, 'recibe' => $recibe, 'custodia_id' => $custodia, 'created_at' => $ahora];
                $queda -= $toma;
                $para[$clave]['cantidad'] -= $toma;
                if ($para[$clave]['cantidad'] === 0) {
                    unset($para[$clave]);
                }
            }
        }
        foreach (array_chunk($filasSalida, 500) as $grupo) {
            DB::table('salidas_taller')->insert($grupo);
        }
        DB::table('renglones_preparacion')->where('id', $fila->id)->update(['ingresadas_inventario' => $ingresadas, 'revision' => (int) $fila->revision + 1, 'updated_at' => $ahora]);

        return $movimientos;
    }

    /** Quiénes reciben: primero las personas con nombre y después las que no tienen. @return array<int, array{registro_id: ?int, cantidad: int}> */
    private function quienes(object $fila, bool $hace, Collection $salidas, int $cantidad): array
    {
        $para = [];
        $personas = DB::table('cubiertas_preparacion as cubierta')->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->where('cubierta.renglon_id', $fila->id)->when($hace, fn ($listas) => $listas->where('cubierta.estado', 'lista'))
            ->orderBy('graduando.nombre_completo')->orderBy('registro.id')->get(['cubierta.registro_id', 'cubierta.cantidad']);
        foreach ($personas as $persona) {
            $falta = (int) $persona->cantidad - (int) ($salidas[$persona->registro_id] ?? 0);
            if ($falta > 0 && $falta <= $cantidad) {
                $para[] = ['registro_id' => (int) $persona->registro_id, 'cantidad' => $falta];
                $cantidad -= $falta;
            }
        }
        if ($cantidad > 0) {
            $sinNombre = ($hace ? (int) $fila->colectivo_listas : (int) $fila->colectivo_por_hacer + (int) $fila->colectivo_en_elaboracion + (int) $fila->colectivo_listas) - (int) ($salidas[''] ?? 0);
            abort_if($cantidad > $sinNombre, 422, 'Esa cantidad parte lo que lleva una persona. Escribe una distinta.');
            $para[] = ['registro_id' => null, 'cantidad' => $cantidad];
        }

        return $para;
    }

    /** @param array{bien: int, danadas: int, perdidas: int} $parte @return array{0: list<array<string, mixed>>, 1: list<array<string, mixed>>} */
    private function regresar(User $cuenta, object $custodia, object $articulo, array $parte): array
    {
        $existencia = DB::table('existencias_taller')->where('id', $custodia->existencia_id)->lockForUpdate()->first();
        $this->inventario->actualizarExistencia($existencia, ['aptas' => (int) $existencia->aptas + $parte['bien'], 'danadas' => (int) $existencia->danadas + $parte['danadas']]);
        DB::table('custodias_taller')->where('id', $custodia->id)->update([
            'devueltas_aptas' => (int) $custodia->devueltas_aptas + $parte['bien'], 'devueltas_danadas' => (int) $custodia->devueltas_danadas + $parte['danadas'],
            'perdidas' => (int) $custodia->perdidas + $parte['perdidas'], 'revision' => (int) $custodia->revision + 1, 'updated_at' => now(),
        ]);
        $sitio = DB::table('ubicaciones_taller')->where('id', $custodia->ubicacion_id)->first();
        $extra = ['renglon_id' => (int) $custodia->renglon_id, 'ceremonia_id' => (int) $custodia->ceremonia_id, 'apartado_id' => (int) $custodia->apartado_id, 'custodia_id' => (int) $custodia->id,
            'registro_id' => $custodia->registro_id === null ? null : (int) $custodia->registro_id];
        $movimientos = $incidencias = [];
        if ($parte['bien'] + $parte['danadas'] > 0) {
            $movimientos[] = $this->inventario->movimientoNuevo('devolucion', $cuenta, $articulo, $sitio, $existencia->id, $parte['bien'] + $parte['danadas'],
                $parte['danadas'] === 0 ? 'apta' : ($parte['bien'] === 0 ? 'danada' : 'mixta'), 'Volvieron de la ceremonia', $extra + ['detalle' => ['aptas' => $parte['bien'], 'danadas' => $parte['danadas'], 'por_inspeccionar' => 0]]);
        }
        if ($parte['perdidas'] > 0) {
            $movimientos[] = $this->inventario->movimientoNuevo('perdida', $cuenta, $articulo, $sitio, $existencia->id, $parte['perdidas'], null, 'No volvieron de la ceremonia', $extra);
        }
        foreach (['danadas' => ['dano', 'Daño en una ceremonia'], 'perdidas' => ['perdida', 'Pérdida en una ceremonia']] as $clase => [$tipo, $texto]) {
            if ($parte[$clase] > 0) {
                $incidencias[] = ['tipo' => $tipo, 'articulo_id' => $articulo->id, 'ubicacion_id' => $sitio->id, 'cantidad' => $parte[$clase], 'descripcion' => $texto];
            }
        }

        return [$movimientos, $incidencias];
    }

    /**
     * Pasa a terminadas primero las de quienes tienen nombre y después las que no.
     *
     * @return array{0: list<int>, 1: array<string, int>}
     */
    private function marcar(object $fila, int $cantidad): array
    {
        $registros = [];
        $personas = DB::table('cubiertas_preparacion as cubierta')->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->where('cubierta.renglon_id', $fila->id)->where('cubierta.estado', '!=', 'lista')->orderByRaw("cubierta.estado = 'por_hacer'")->orderBy('graduando.nombre_completo')->orderBy('registro.id')
            ->get(['cubierta.registro_id', 'cubierta.cantidad']);
        foreach ($personas as $persona) {
            if ((int) $persona->cantidad <= $cantidad) {
                $registros[] = (int) $persona->registro_id;
                $cantidad -= (int) $persona->cantidad;
            }
        }
        DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->whereIn('registro_id', $registros ?: [0])->update(['estado' => 'lista', 'updated_at' => now()]);
        $empezadas = min($cantidad, (int) $fila->colectivo_en_elaboracion);
        $nuevas = $cantidad - $empezadas;
        abort_if($nuevas > (int) $fila->colectivo_por_hacer, 422, 'Esa cantidad parte lo que lleva una persona. Escribe una distinta.');

        return [$registros, [
            'colectivo_en_elaboracion' => (int) $fila->colectivo_en_elaboracion - $empezadas, 'colectivo_por_hacer' => (int) $fila->colectivo_por_hacer - $nuevas,
            'colectivo_listas' => (int) $fila->colectivo_listas + $cantidad,
        ]];
    }

    /** @param array<string, int> $cambios @param list<int> $registros */
    private function guardarAvance(User $cuenta, object $fila, int $ceremonia, array $cambios, string $origen, string $destino, int $cantidad, array $registros, ?string $causa, string $resumen): array
    {
        $revision = (int) $fila->revision + 1;
        DB::table('renglones_preparacion')->where('id', $fila->id)->update($cambios + ['revision' => $revision, 'updated_at' => now()]);
        $this->produccion->exigirInvariante((int) $fila->id);
        $ambito = $registros === [] ? 'colectivo' : 'individual';
        $total = (int) $fila->cantidad_confirmada;
        $this->produccion->revision((int) $fila->id, $revision, $total, $total, 'confirmado', 'confirmado', $cuenta->id, $resumen, ['origen' => $origen, 'destino' => $destino, 'cantidad' => $cantidad, 'ambito' => $ambito, 'causa' => $causa]);

        return ['resumen' => $resumen, 'renglon_id' => (int) $fila->id, 'produccion' => [
            'renglon_id' => $fila->id, 'responsable_id' => $fila->responsable_id, 'ambito' => $ambito, 'origen' => $origen, 'destino' => $destino, 'cantidad' => $cantidad,
            'registros' => $registros === [] ? null : json_encode($registros, JSON_THROW_ON_ERROR), 'revision' => $revision, 'revision_especificacion' => (int) $fila->revision_especificacion,
            'especificacion' => $fila->especificacion, 'causa' => $causa,
        ]];
    }

    /** @param callable(User, object, object, int): array<string, mixed> $aplicar */
    private function sobreRenglon(User $actor, int $renglon, string $intencion, string $accion, array $canonico, callable $aplicar): array
    {
        $ceremonia = DB::table('renglones_preparacion as renglon')->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'renglon.necesidad_id')->where('renglon.id', $renglon)->value('necesidad.ceremonia_id');
        abort_if($ceremonia === null, 404);

        return $this->libro->operar($actor, $intencion, $accion, $canonico, (int) $ceremonia, function (User $cuenta) use ($renglon, $ceremonia, $canonico, $aplicar): array {
            abort_if($this->cancelada((int) $ceremonia), 422, 'La ceremonia está cancelada: ya no hay que hacer estas prendas.');
            $fila = DB::table('renglones_preparacion')->where('id', $renglon)->lockForUpdate()->first();
            abort_if($fila->estado !== 'confirmado' || (int) $fila->revision !== $canonico['revision'], 409, 'El pedido cambió mientras lo anotabas. Míralo como quedó y vuelve a intentarlo.');
            $articulo = $this->articulo((int) $fila->articulo_id);
            abort_unless($this->tablero->seHace($articulo), 422, 'Esta prenda no la hace Taller: sale de la bodega.');

            return $aplicar($cuenta, $fila, $articulo, (int) $ceremonia);
        });
    }

    /** @return Collection<int, object> renglones confirmados y bloqueados */
    private function renglones(int $ceremonia): Collection
    {
        return DB::table('renglones_preparacion')->whereIn('necesidad_id', DB::table('necesidades_preparacion')->where('ceremonia_id', $ceremonia)->pluck('id'))
            ->where('estado', 'confirmado')->orderBy('id')->lockForUpdate()->get();
    }

    private function articulo(int $id): object
    {
        return DB::table('articulos_taller')->where('id', $id)->first();
    }

    private function listas(object $fila): int
    {
        return (int) $fila->colectivo_listas + (int) DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->where('estado', 'lista')->sum('cantidad');
    }

    /** Cuántas salieron para cada persona. La clave vacía son las que salieron sin nombre. @return Collection<int|string, int> */
    private function salidas(int $renglon): Collection
    {
        return DB::table('salidas_taller')->where('renglon_id', $renglon)->groupBy('registro_id')->selectRaw('registro_id, SUM(cantidad) as total')->get()
            ->mapWithKeys(fn (object $fila) => [$fila->registro_id ?? '' => (int) $fila->total]);
    }

    /** @param Collection<int, int> $lugares */
    private function sueltas(object $fila, object $articulo, Collection $lugares): int
    {
        return (int) DB::table('existencias_taller')->where('articulo_id', $articulo->id)->whereIn('ubicacion_id', $lugares)->get()
            ->sum(fn (object $existencia) => $this->inventario->usables($fila, $articulo, $existencia, (int) $existencia->ubicacion_id));
    }

    /** El evento queda sujeto hasta terminar: no se cancela a mitad de la operación. */
    private function cancelada(int $ceremonia): bool
    {
        return DB::table('eventos')->where('id', DB::table('ceremonias')->where('id', $ceremonia)->value('evento_id'))->sharedLock()->value('cancelado_en') !== null;
    }
}
