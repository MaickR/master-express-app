<?php

namespace App\Servicios;

use App\Models\Evento;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** El pedido de prendas que Administración arma para una ceremonia y Taller prepara. */
class PedidoDePrendas
{
    public const array SERVICIOS_CON_PRENDAS = ['togas', 'birretes', 'estolas'];

    private const string FINALIDAD = 'Para la ceremonia';

    public function __construct(
        private readonly ClaveDeInscripcion $claves,
        private readonly TableroTaller $tablero,
        private readonly LibroTaller $libro,
        private readonly ProduccionTaller $produccion,
        private readonly BodegaTaller $bodega,
    ) {}

    // ---------------------------------------------------------------- Lecturas de Administración

    /** «Falta pedir», «En Taller» y las próximas que no pidieron prendas. */
    public function listar(string $vista, string $q, int $pagina): array
    {
        $consulta = $this->ceremonias($vista);
        if ($q !== '') {
            $patron = '%'.strtr($q, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(fn (Builder $busca) => $busca->whereRaw("institucion.nombre LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("ceremonia.nombre LIKE ? ESCAPE '!'", [$patron]));
        }
        $hojas = $consulta->orderBy('evento.fecha')->orderBy('ceremonia.hora')->orderBy('ceremonia.id')->paginate(TableroTaller::POR_PAGINA, [
            'ceremonia.id', 'ceremonia.nombre', 'ceremonia.hora', 'ceremonia.graduandos_previstos', 'evento.fecha', 'evento.cancelado_en', 'institucion.nombre as institucion',
            DB::raw('COALESCE(ceremonia.servicios, evento.servicios) as servicios'),
            DB::raw('(SELECT COUNT(*) FROM registros WHERE registros.ceremonia_id = ceremonia.id) as graduandos'),
        ], 'page', $pagina);
        $ids = collect($hojas->items())->pluck('id')->all();
        $avances = $vista !== 'taller' || $ids === [] ? collect()
            : $this->tablero->ceremonias(fn (Builder $pedidos) => $pedidos->whereIn('ceremonia.id', $ids))->keyBy('ceremonia_id');
        $nuevos = $avances->isEmpty() ? collect() : DB::table('registros')->join('necesidades_preparacion as necesidad', 'necesidad.ceremonia_id', '=', 'registros.ceremonia_id')
            ->whereIn('registros.ceremonia_id', $ids)->whereRaw('registros.created_at > COALESCE(necesidad.cambiado_en, necesidad.enviado_en)')
            ->groupBy('registros.ceremonia_id')->selectRaw('registros.ceremonia_id, COUNT(*) as total')->pluck('total', 'ceremonia_id');

        return [
            'generado_en' => now()->toIso8601String(),
            'conteos' => collect(['falta', 'taller', 'sin_prendas'])->mapWithKeys(fn (string $una) => [$una => $this->ceremonias($una)->count()])->all(),
            'data' => collect($hojas->items())->map(function (object $fila) use ($avances, $nuevos): array {
                $fecha = substr((string) $fila->fecha, 0, 10);

                return [
                    'ceremonia_id' => (int) $fila->id, 'ceremonia' => $fila->nombre, 'institucion' => $fila->institucion, 'fecha' => $fecha,
                    'hora' => $fila->hora === null ? null : substr((string) $fila->hora, 0, 5), 'cancelada' => $fila->cancelado_en !== null,
                    'urgencia' => $this->tablero->urgencia($fecha), 'graduandos' => (int) $fila->graduandos,
                    'esperados' => $fila->graduandos_previstos === null ? null : (int) $fila->graduandos_previstos,
                    'pidio' => $this->pidio($fila->servicios), 'prendas' => $avances->get($fila->id)['prendas'] ?? [],
                    'nuevos' => (int) ($nuevos[$fila->id] ?? 0),
                ];
            })->all(),
            'meta' => ['current_page' => $hojas->currentPage(), 'last_page' => $hojas->lastPage(), 'total' => $hojas->total()],
        ];
    }

    /** Todo lo que la pantalla necesita para armar o cambiar un pedido. */
    public function detalle(int $ceremonia): array
    {
        $fila = $this->fila($ceremonia);
        abort_if($fila === null, 404);
        $necesidad = DB::table('necesidades_preparacion')->where('ceremonia_id', $ceremonia)->first();
        $fecha = substr((string) $fila->fecha, 0, 10);
        $prendas = $this->tablero->catalogo($fila, $necesidad);
        $asignadas = $necesidad === null ? collect() : DB::table('cubiertas_preparacion as cubierta')->join('renglones_preparacion as renglon', 'renglon.id', '=', 'cubierta.renglon_id')
            ->where('renglon.necesidad_id', $necesidad->id)->where('renglon.estado', 'confirmado')
            ->whereIn('renglon.articulo_id', $prendas->pluck('articulo_id')->all() ?: [0])
            ->get(['cubierta.registro_id', 'renglon.articulo_id', 'renglon.id', 'cubierta.cantidad'])->groupBy('registro_id');
        $salidas = $necesidad === null ? collect() : DB::table('salidas_taller as salida')->join('renglones_preparacion as renglon', 'renglon.id', '=', 'salida.renglon_id')
            ->where('renglon.necesidad_id', $necesidad->id)->whereNotNull('salida.registro_id')->distinct()->get(['salida.registro_id', 'renglon.articulo_id'])
            ->mapWithKeys(fn (object $salida) => [$salida->registro_id.'|'.$salida->articulo_id => true]);
        [$compradas, $anuladas] = $this->compras($ceremonia, $prendas);
        $coincidencias = $this->produccion->coincidencias($ceremonia);
        $corte = $necesidad === null ? null : ($necesidad->cambiado_en ?? $necesidad->enviado_en);

        return [
            'generado_en' => now()->toIso8601String(),
            'ceremonia' => [
                'id' => $ceremonia, 'nombre' => $fila->nombre, 'institucion' => $fila->institucion, 'fecha' => $fecha,
                'hora' => $fila->hora === null ? null : substr((string) $fila->hora, 0, 5), 'lugar' => $fila->lugar ?? $fila->lugar_evento,
                'situacion' => $this->situacion($fila), 'lista_para' => $this->tablero->listaPara($fecha),
                'pidio' => $this->pidio($fila->servicios), 'esperados' => $fila->graduandos_previstos === null ? null : (int) $fila->graduandos_previstos,
            ],
            'pedido' => ['revision' => (int) ($necesidad->revision ?? 0), 'enviado' => $prendas->sum('pedidas') > 0],
            'prendas' => $prendas->all(),
            'personas' => $this->personas($ceremonia)->map(function (object $persona) use ($asignadas, $salidas, $compradas, $anuladas, $coincidencias, $corte): array {
                $propias = $asignadas->get($persona->id, collect());

                return [
                    'registro_id' => (int) $persona->id, 'nombre' => $persona->nombre_completo, 'grupo' => trim((string) $persona->programa_academico) ?: null,
                    // * No se marcan: falta confirmar el registro, o hay otra persona que no se puede distinguir.
                    'impedimento' => $this->impedimento($persona, $coincidencias),
                    'llego_despues' => $corte !== null && $persona->created_at !== null && $persona->created_at > $corte,
                    'compro' => $compradas[$persona->id] ?? [], 'ya_no_compro' => array_values(array_diff($anuladas[$persona->id] ?? [], $compradas[$persona->id] ?? [])),
                    'prendas' => $propias->map(fn (object $una) => ['articulo_id' => (int) $una->articulo_id, 'cantidad' => (int) $una->cantidad,
                        'salio' => $salidas->has($persona->id.'|'.$una->articulo_id)])->values()->all(),
                ];
            })->all(),
            'componentes_por_definir' => $this->componentes()->where('definida', false)->count(),
        ];
    }

    /** Componentes de los paquetes, con la prenda que es cada uno. */
    public function componentes(): Collection
    {
        $definidas = DB::table('prendas_de_componentes as relacion')->leftJoin('articulos_taller as articulo', 'articulo.id', '=', 'relacion.articulo_id')
            ->get(['relacion.paquete_id', 'relacion.componente_normalizado', 'relacion.articulo_id', 'articulo.id', 'articulo.nombre', 'articulo.variante', 'articulo.modalidad', 'articulo.reutilizable'])
            ->keyBy(fn (object $fila) => $fila->paquete_id.'|'.$fila->componente_normalizado);

        return DB::table('paquetes')->whereNull('retirado_en')->orderByDesc('activo')->orderBy('nombre')->get(['id', 'nombre', 'referencia', 'activo', 'componentes'])
            ->flatMap(function (object $paquete) use ($definidas): array {
                return collect(json_decode((string) $paquete->componentes, true) ?: [])->map(function (array $uno) use ($paquete, $definidas): array {
                    $clave = $this->claves->plegar((string) $uno['nombre']);
                    $relacion = $definidas->get($paquete->id.'|'.$clave);

                    return [
                        'clave' => $paquete->id.'|'.$clave, 'paquete_id' => (int) $paquete->id, 'paquete' => $paquete->nombre, 'referencia' => $paquete->referencia,
                        'activo' => (bool) $paquete->activo, 'componente' => $uno['nombre'], 'definida' => $relacion !== null,
                        'familia' => $relacion?->articulo_id === null ? null : $this->tablero->familia($relacion), 'prenda' => $relacion?->articulo_id === null ? null : $this->tablero->nombreYTalla($relacion)['nombre'],
                    ];
                })->unique('clave')->values()->all();
            })->sortBy(fn (array $fila) => $fila['definida'])->values();
    }

    public function relaciones(): array
    {
        $prendas = DB::table('articulos_taller')->where('activo', true)->where('modalidad', '!=', 'consumible')->orderBy('nombre')->orderBy('id')
            ->get(['id', 'nombre', 'variante', 'modalidad', 'reutilizable'])->unique(fn (object $articulo) => $this->tablero->familia($articulo))
            ->map(fn (object $articulo) => ['familia' => $this->tablero->familia($articulo), 'nombre' => $this->tablero->nombreYTalla($articulo)['nombre']])->values()->all();

        return ['generado_en' => now()->toIso8601String(), 'prendas' => $prendas, 'data' => $this->componentes()->all()];
    }

    // ---------------------------------------------------------------- Escrituras de Administración

    /** Dice qué prenda es un componente de un paquete. Sin prenda, queda dicho que no es una. */
    public function relacionar(User $actor, array $datos): array
    {
        $clave = $this->claves->plegar($datos['componente']);
        $canonico = ['paquete' => (int) $datos['paquete_id'], 'componente' => $clave, 'familia' => $datos['familia'] ?? null];

        return $this->libro->administrar($actor, $datos['intencion'], 'componente-prenda', $canonico, null, function (User $cuenta) use ($canonico, $clave): array {
            $componente = $this->componentes()->firstWhere('clave', $canonico['paquete'].'|'.$clave);
            abort_if($componente === null, 422, 'Ese paquete ya no trae ese producto. Vuelve a abrir la lista.');
            $articulo = null;
            if ($canonico['familia'] !== null) {
                $articulo = DB::table('articulos_taller')->where('activo', true)->where('modalidad', '!=', 'consumible')->orderBy('id')->get(['id', 'nombre', 'variante', 'modalidad', 'reutilizable'])
                    ->first(fn (object $fila) => $this->tablero->familia($fila) === $canonico['familia']);
                abort_if($articulo === null, 422, 'Esa prenda ya no se usa. Elige otra.');
            }
            DB::table('prendas_de_componentes')->upsert([[
                'paquete_id' => $canonico['paquete'], 'componente' => $componente['componente'], 'componente_normalizado' => $clave,
                'articulo_id' => $articulo?->id, 'definida_por' => $cuenta->id, 'created_at' => now(), 'updated_at' => now(),
            ]], ['paquete_id', 'componente_normalizado'], ['componente', 'articulo_id', 'definida_por', 'updated_at']);

            return ['resumen' => $articulo === null ? '«'.$componente['componente'].'» no es una prenda de Taller.' : '«'.$componente['componente'].'» ahora es la prenda «'.$this->tablero->nombreYTalla($articulo)['nombre'].'».'];
        });
    }

    /**
     * Guarda el pedido completo. Las prendas que no vienen quedan sin pedir.
     *
     * @param  array{intencion: string, revision: int, prendas: list<array{articulo_id: int, cantidad: int, registros?: list<int>}>}  $datos
     */
    public function guardar(User $actor, int $ceremonia, array $datos): array
    {
        $deseadas = collect($datos['prendas'])->map(function (array $una): array {
            $registros = array_values(array_unique(array_map('intval', $una['registros'] ?? [])));
            sort($registros);

            return ['articulo_id' => (int) $una['articulo_id'], 'cantidad' => (int) $una['cantidad'], 'registros' => $registros];
        })->sortBy('articulo_id')->values();
        $canonico = ['ceremonia' => $ceremonia, 'revision' => (int) $datos['revision'], 'prendas' => $deseadas->all()];

        return $this->libro->administrar($actor, $datos['intencion'], 'pedido-prendas', $canonico, $ceremonia, function (User $cuenta) use ($ceremonia, $datos, $deseadas): array {
            $fila = $this->bloquearCeremonia($ceremonia);
            $necesidad = DB::table('necesidades_preparacion')->where('ceremonia_id', $ceremonia)->lockForUpdate()->first();
            abort_if((int) ($necesidad->revision ?? 0) !== (int) $datos['revision'], 409, 'Otra persona cambió este pedido mientras lo armabas. Míralo como quedó y vuelve a hacer tu cambio.');
            abort_if($fila->cancelado_en !== null, 422, 'Esta ceremonia está cancelada. Ya no se piden prendas.');
            abort_if($this->situacion($fila) === 'pasada', 422, 'Esta ceremonia ya pasó. Su pedido no se puede cambiar.');
            $renglones = $necesidad === null ? collect() : DB::table('renglones_preparacion')->where('necesidad_id', $necesidad->id)->orderBy('id')->lockForUpdate()->get();
            $confirmados = $renglones->where('estado', 'confirmado')->groupBy('articulo_id');
            $articulos = DB::table('articulos_taller')->whereIn('id', $deseadas->pluck('articulo_id')->merge($confirmados->keys())->all() ?: [0])->orderBy('id')->get()->keyBy('id');
            $personas = $this->personas($ceremonia, true)->keyBy('id');
            $this->validar($deseadas, $articulos, $confirmados, $personas, $ceremonia);

            $ahora = now();
            $pedidas = $deseadas->filter(fn (array $una) => $una['cantidad'] > 0)->keyBy('articulo_id');
            abort_if($pedidas->isEmpty() && $confirmados->isEmpty(), 422, 'Marca al menos una prenda antes de enviar el pedido.');
            // * Quien vuelve a pedir después de dejar el pedido vacío toma un turno nuevo.
            $envia = $confirmados->isEmpty();
            if ($necesidad === null) {
                $id = DB::table('necesidades_preparacion')->insertGetId(['ceremonia_id' => $ceremonia, 'created_at' => $ahora, 'updated_at' => $ahora]);
                $necesidad = DB::table('necesidades_preparacion')->where('id', $id)->first();
            }
            $corte = $this->produccion->corte($ceremonia);
            $cambio = (object) ['cuenta' => $cuenta, 'necesidad' => (int) $necesidad->id, 'ceremonia' => $ceremonia, 'corte' => $corte, 'cambiados' => 0, 'movimientos' => [], 'sobrantes' => []];
            // * Las que se dejan de pedir van primero: así una persona puede cambiar de talla.
            foreach ($articulos->sortBy(fn (object $articulo) => $pedidas->has($articulo->id) ? 1 : 0) as $articulo) {
                if (self::esPrenda($articulo)) {
                    $this->ajustarArticulo($cambio, $articulo, $confirmados->get($articulo->id, collect()), $renglones, $pedidas->get($articulo->id));
                }
            }
            if ($cambio->cambiados === 0) {
                return ['resumen' => 'El pedido ya estaba así. No hubo cambios.', 'revision' => (int) $necesidad->revision, 'sobrantes' => []];
            }
            DB::table('necesidades_preparacion')->where('id', $necesidad->id)->update([
                'revision' => (int) $necesidad->revision + 1, 'updated_at' => $ahora,
            ] + ($envia ? ['enviado_por' => $cuenta->id, 'enviado_en' => $ahora, 'cambiado_en' => $necesidad->enviado_en === null ? null : $ahora] : ['cambiado_en' => $ahora]));
            $sobran = array_sum(array_column($cambio->sobrantes, 'cantidad'));

            return [
                'resumen' => ($pedidas->isEmpty() ? 'El pedido quedó sin prendas y Taller fue avisado.' : ($envia ? 'Pedido enviado. Taller ya lo puede ver.' : 'Se guardaron los cambios y Taller fue avisado.'))
                    .($sobran === 0 ? '' : ' '.($sobran === 1 ? 'Sobró 1 prenda terminada y entró a la bodega.' : 'Sobraron '.$sobran.' prendas terminadas y entraron a la bodega.')),
                'revision' => (int) $necesidad->revision + 1, 'sobrantes' => $cambio->sobrantes, 'movimientos' => $cambio->movimientos,
            ];
        });
    }

    // ---------------------------------------------------------------- Ajuste de un artículo

    /** @param null|array{cantidad: int, registros: list<int>} $deseada */
    private function ajustarArticulo(object $cambio, object $articulo, Collection $propios, Collection $todos, ?array $deseada): void
    {
        $cantidad = $deseada['cantidad'] ?? 0;
        $registros = $deseada['registros'] ?? [];
        if ($propios->isEmpty()) {
            if ($cantidad === 0) {
                return;
            }
            // * El renglón retirado o sin decidir vuelve a usarse: conserva su historial.
            $principal = $todos->where('articulo_id', $articulo->id)->sortByDesc(fn (object $fila) => $fila->finalidad_normalizada === $this->claves->plegar(self::FINALIDAD))->first();
            $this->ajustarRenglon($cambio, $articulo, $principal, $cantidad, $registros);

            return;
        }
        // * Taller pudo anotar la misma prenda en varios renglones. Aquí se ven como una: los adicionales se tocan solo si hace falta.
        $principal = $propios->first();
        $cubiertas = DB::table('cubiertas_preparacion')->whereIn('renglon_id', $propios->pluck('id'))->whereIn('registro_id', $registros ?: [0])->get(['renglon_id', 'registro_id', 'cantidad'])->groupBy('renglon_id');
        // Lo mínimo de cada renglón: lo que salió sin nombre y los nombres que lleva. Los nombres nuevos van al principal.
        $pisos = $propios->mapWithKeys(fn (object $fila) => [$fila->id => (int) DB::table('salidas_taller')->where('renglon_id', $fila->id)->whereNull('registro_id')->sum('cantidad') + (int) $cubiertas->get($fila->id, collect())->sum('cantidad')]);
        $pisos[$principal->id] += count(array_diff($registros, $cubiertas->flatten(1)->pluck('registro_id')->map(fn ($id) => (int) $id)->all()));
        foreach ($propios->skip(1)->reverse() as $otro) {
            $aqui = $cubiertas->get($otro->id, collect())->pluck('registro_id')->map(fn ($id) => (int) $id)->all();
            $minimo = $pisos->pull($otro->id);
            $parte = max($minimo, min((int) $otro->cantidad_confirmada, max(0, $cantidad - (int) $pisos->sum())));
            $this->ajustarRenglon($cambio, $articulo, $otro, $parte, $aqui);
            $cantidad -= $parte;
            $registros = array_values(array_diff($registros, $aqui));
        }
        $this->ajustarRenglon($cambio, $articulo, $principal, max(0, $cantidad), $registros);
    }

    /** @param list<int> $registros */
    private function ajustarRenglon(object $cambio, object $articulo, ?object $fila, int $cantidad, array $registros): void
    {
        $ahora = now();
        $nombre = $this->bodega->nombre($articulo);
        $hace = $this->tablero->seHace($articulo);
        $confirmado = $fila !== null && $fila->estado === 'confirmado';
        if ($cantidad === 0 && ! $confirmado) {
            return;
        }
        $cubiertas = $confirmado ? DB::table('cubiertas_preparacion as cubierta')->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')->where('cubierta.renglon_id', $fila->id)->orderBy('cubierta.id')
            ->get(['cubierta.id', 'cubierta.registro_id', 'cubierta.cantidad', 'cubierta.estado', 'graduando.nombre_completo']) : collect();
        $actuales = $cubiertas->pluck('registro_id')->map(fn ($id) => (int) $id)->all();
        $agregar = array_values(array_diff($registros, $actuales));
        $quitar = $cubiertas->whereNotIn('registro_id', $registros);
        $anterior = $confirmado ? (int) $fila->cantidad_confirmada : 0;
        if ($confirmado && $anterior === $cantidad && $agregar === [] && $quitar->isEmpty()) {
            return;
        }
        $salidas = $confirmado ? DB::table('salidas_taller')->where('renglon_id', $fila->id)->groupBy('registro_id')->selectRaw('registro_id, SUM(cantidad) as total')->get() : collect();
        $salieron = (int) $salidas->sum('total');
        $sinNombre = (int) $salidas->whereNull('registro_id')->sum('total');
        $recibio = $quitar->first(fn (object $una) => $salidas->contains('registro_id', $una->registro_id));
        abort_if($recibio !== null, 422, ($recibio->nombre_completo ?? '').' ya recibió '.$nombre.'. No se puede quitar ni cambiar de talla.');
        $conNombre = (int) $cubiertas->whereIn('registro_id', $registros)->sum('cantidad') + count($agregar);
        abort_if($cantidad < $salieron, 422, 'De '.$nombre.' ya salieron '.$salieron.' de la bodega. El pedido no puede bajar de ahí.');
        abort_if($cantidad < $conNombre + $sinNombre, 422, $sinNombre > 0
            ? 'De '.$nombre.' ya salieron '.$sinNombre.' sin nombre y hay '.$conNombre.' con nombre. Pide al menos '.($conNombre + $sinNombre).'.'
            : 'De '.$nombre.' hay '.$conNombre.' con nombre. Pide al menos esa cantidad.');

        // * Quitar un nombre no deshace la prenda: queda sin nombre, en el mismo paso.
        $colectivo = ['por_hacer' => $confirmado ? (int) $fila->colectivo_por_hacer : 0, 'en_elaboracion' => $confirmado ? (int) $fila->colectivo_en_elaboracion : 0,
            'lista' => $confirmado ? (int) $fila->colectivo_listas : 0];
        $listasAntes = $colectivo['lista'] + (int) $cubiertas->where('estado', 'lista')->sum('cantidad');
        foreach ($quitar as $una) {
            $colectivo[$una->estado] += (int) $una->cantidad;
        }
        // * Quien llega toma primero una terminada sin nombre que no haya salido, después una empezada y después una por hacer.
        $estados = [];
        $fijas = ['por_hacer' => 0, 'en_elaboracion' => 0, 'lista' => 0];
        if ($hace) {
            $fijas['lista'] = $sinNombre;
        } else {
            // En una prenda de bodega los pasos no cuentan: solo importa cuántas salieron sin nombre.
            $colectivo = ['por_hacer' => array_sum($colectivo), 'en_elaboracion' => 0, 'lista' => 0];
            $fijas['por_hacer'] = $sinNombre;
        }
        foreach ($agregar as $registro) {
            $toma = collect(['lista', 'en_elaboracion', 'por_hacer'])->first(fn (string $estado) => $colectivo[$estado] > $fijas[$estado]);
            $estados[$registro] = $hace ? ($toma ?? 'por_hacer') : 'por_hacer';
            if ($toma !== null) {
                $colectivo[$toma]--;
            }
        }
        $diferencia = $cantidad - $conNombre - array_sum($colectivo);
        if ($diferencia >= 0) {
            $colectivo['por_hacer'] += $diferencia;
        } else {
            foreach (['por_hacer', 'en_elaboracion', 'lista'] as $estado) {
                $baja = min(-$diferencia, $colectivo[$estado] - $fijas[$estado]);
                $colectivo[$estado] -= $baja;
                $diferencia += $baja;
            }
        }
        $listas = $hace ? $colectivo['lista'] + (int) $cubiertas->whereIn('registro_id', $registros)->where('estado', 'lista')->sum('cantidad')
            + count(array_keys($estados, 'lista', true)) : 0;
        if (! $hace) {
            $listasAntes = 0;
        }
        $ingresadas = $confirmado ? (int) $fila->ingresadas_inventario : 0;
        if ($confirmado) {
            // ! Lo separado para esta ceremonia y que ya no se pide vuelve a quedar libre.
            $separadas = (int) DB::table('apartados_taller')->where('renglon_id', $fila->id)->sum('pendientes');
            $cambio->movimientos = [...$cambio->movimientos, ...$this->bodega->liberar($cambio->cuenta, $fila, $articulo, max(0, $separadas - ($cantidad - $salieron)), $cambio->ceremonia, 'El pedido cambió')];
        }
        $sobran = $listasAntes - $listas;
        if ($sobran > 0) {
            $entran = min($sobran, max(0, $listasAntes - $ingresadas));
            $ingresadas -= $sobran - $entran;
            if ($entran > 0) {
                $cambio->movimientos[] = $this->bodega->guardarTerminadas($cambio->cuenta, $articulo, $entran, 'Sobraron al cambiar el pedido', $cambio->ceremonia, $fila->id);
            }
            $cambio->sobrantes[] = ['prenda' => $nombre, 'cantidad' => $sobran];
        }
        if ($quitar->isNotEmpty()) {
            DB::table('cubiertas_preparacion')->whereIn('id', $quitar->pluck('id'))->delete();
        }
        $datos = [
            'articulo_id' => $articulo->id, 'articulo_clave' => $articulo->id, 'estado' => $cantidad > 0 ? 'confirmado' : 'no_requerido', 'trabajo_abierto' => $cantidad > 0 ? 1 : 0,
            'cantidad_confirmada' => $cantidad > 0 ? $cantidad : null, 'colectivo_por_hacer' => $colectivo['por_hacer'], 'colectivo_en_elaboracion' => $colectivo['en_elaboracion'],
            'colectivo_listas' => $colectivo['lista'], 'ingresadas_inventario' => $ingresadas, 'corte_origen' => json_encode($cambio->corte, JSON_THROW_ON_ERROR), 'updated_at' => $ahora,
        ];
        if ($fila === null) {
            $revision = 1;
            $id = DB::table('renglones_preparacion')->insertGetId($datos + [
                'necesidad_id' => $cambio->necesidad, 'finalidad' => self::FINALIDAD, 'finalidad_normalizada' => $this->claves->plegar(self::FINALIDAD),
                'revision' => 1, 'revision_especificacion' => 1, 'created_at' => $ahora,
            ]);
        } else {
            [$id, $revision] = [(int) $fila->id, (int) $fila->revision + 1];
            DB::table('renglones_preparacion')->where('id', $id)->update($datos + ['revision' => $revision]);
        }
        foreach (array_chunk($agregar, 500) as $grupo) {
            DB::table('cubiertas_preparacion')->insert(array_map(fn (int $registro) => [
                'renglon_id' => $id, 'registro_id' => $registro, 'cantidad' => 1, 'estado' => $estados[$registro],
                'revision_especificacion' => (int) ($fila->revision_especificacion ?? 1), 'created_at' => $ahora, 'updated_at' => $ahora,
            ], $grupo));
        }
        $this->produccion->revision($id, $revision, $anterior === 0 ? null : $anterior, $cantidad === 0 ? null : $cantidad, $fila?->estado, $datos['estado'], $cambio->cuenta->id,
            $cantidad === 0 ? 'Administración dejó de pedir esta prenda.' : ($anterior === 0 ? 'Administración pidió la prenda.' : 'Administración cambió el pedido.'),
            ['pedido' => true, 'agregados' => $agregar, 'quitados' => $quitar->pluck('registro_id')->map(fn ($uno) => (int) $uno)->values()->all()]);
        if ($cantidad > 0) {
            $this->produccion->exigirInvariante($id);
        }
        $cambio->cambiados++;
    }

    private function validar(Collection $deseadas, Collection $articulos, Collection $confirmados, Collection $personas, int $ceremonia): void
    {
        $coincidencias = $this->produccion->coincidencias($ceremonia);
        $porFamilia = [];
        foreach ($deseadas as $una) {
            $articulo = $articulos->get($una['articulo_id']);
            abort_if($articulo === null || ! self::esPrenda($articulo), 422, 'Una de las prendas ya no se puede pedir. Vuelve a abrir el pedido.');
            $nombre = $this->bodega->nombre($articulo);
            abort_if(! $articulo->activo && ! $confirmados->has($articulo->id) && $una['cantidad'] > 0, 422, $nombre.' ya no se usa. Elige otra.');
            if (count($una['registros']) > $una['cantidad']) {
                throw ValidationException::withMessages(['prendas' => 'De '.$nombre.' marcaste '.count($una['registros']).' personas. Pide al menos esa cantidad.']);
            }
            $yaEstaban = $confirmados->has($articulo->id)
                ? DB::table('cubiertas_preparacion')->whereIn('renglon_id', $confirmados->get($articulo->id)->pluck('id'))->pluck('registro_id')->map(fn ($id) => (int) $id)->flip() : collect();
            $familia = $this->tablero->familia($articulo);
            foreach ($una['registros'] as $registro) {
                $persona = $personas->get($registro);
                abort_if($persona === null, 422, 'Una de las personas ya no está en esta ceremonia. Vuelve a abrir el pedido.');
                abort_if(isset($porFamilia[$familia][$registro]), 422, $persona->nombre_completo.' tiene dos tallas de '.$this->tablero->nombreYTalla($articulo)['nombre'].'. Deja solo una.');
                $porFamilia[$familia][$registro] = true;
                $impedimento = $yaEstaban->has($registro) ? null : $this->impedimento($persona, $coincidencias);
                abort_if($impedimento === 'por_confirmar', 422, 'Falta confirmar el registro de '.$persona->nombre_completo.'. Todavía no se le puede marcar una prenda.');
                abort_if($impedimento === 'repetida', 422, 'Hay otra persona llamada '.$persona->nombre_completo.' en el mismo grupo. Pide sus prendas por cantidad.');
            }
        }
    }

    // ---------------------------------------------------------------- Apoyos

    public static function esPrenda(object $articulo): bool
    {
        return $articulo->modalidad !== 'consumible' && $articulo->unidad_normalizada === InventarioTaller::UNIDAD;
    }

    private function ceremonias(string $vista): Builder
    {
        $hoy = Evento::fechaOperativa();
        $consulta = DB::table('ceremonias as ceremonia')->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id');
        $conPedido = fn (Builder $pedido) => $pedido->selectRaw('1')->from('necesidades_preparacion as necesidad')
            ->join('renglones_preparacion as renglon', 'renglon.necesidad_id', '=', 'necesidad.id')->join('articulos_taller as articulo', 'articulo.id', '=', 'renglon.articulo_id')
            ->whereColumn('necesidad.ceremonia_id', 'ceremonia.id')->where('renglon.estado', 'confirmado')->where('articulo.modalidad', '!=', 'consumible');
        if ($vista === 'taller') {
            return $consulta->whereExists($conPedido)->where(fn (Builder $sigue) => $sigue
                ->where(fn (Builder $proxima) => $proxima->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy))
                ->orWhereExists(fn (Builder $fuera) => $this->tablero->sinVolver($fuera)));
        }
        $servicios = collect(self::SERVICIOS_CON_PRENDAS)->map(fn (string $uno) => "JSON_CONTAINS(COALESCE(ceremonia.servicios, evento.servicios, JSON_ARRAY()), '\"{$uno}\"')")->implode(' OR ');

        return $consulta->whereNotExists($conPedido)->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy)
            ->whereRaw($vista === 'falta' ? "({$servicios})" : "NOT ({$servicios})");
    }

    /** @return list<string> */
    private function pidio(mixed $servicios): array
    {
        return array_values(array_intersect(self::SERVICIOS_CON_PRENDAS, json_decode((string) $servicios, true) ?: []));
    }

    private function situacion(object $fila): string
    {
        return $fila->cancelado_en !== null ? 'cancelada' : (substr((string) $fila->fecha, 0, 10) < Evento::fechaOperativa() ? 'pasada' : 'proxima');
    }

    private function fila(int $ceremonia): ?object
    {
        return DB::table('ceremonias as ceremonia')->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->where('ceremonia.id', $ceremonia)->first(['ceremonia.id', 'ceremonia.evento_id', 'ceremonia.nombre', 'ceremonia.hora', 'ceremonia.lugar', 'ceremonia.graduandos_previstos', 'evento.fecha',
                'evento.cancelado_en', 'evento.lugar as lugar_evento', 'institucion.nombre as institucion', DB::raw('COALESCE(ceremonia.servicios, evento.servicios) as servicios')]);
    }

    /** Un solo pedido se arma a la vez en cada ceremonia, y no se cancela mientras se guarda. */
    private function bloquearCeremonia(int $ceremonia): object
    {
        $evento = DB::table('ceremonias')->where('id', $ceremonia)->value('evento_id');
        abort_if($evento === null, 404);
        DB::table('eventos')->where('id', $evento)->sharedLock()->first(['id']);
        DB::table('ceremonias')->where('id', $ceremonia)->lockForUpdate()->first(['id']);

        return $this->fila($ceremonia) ?? abort(404);
    }

    private function personas(int $ceremonia, bool $bloquear = false): Collection
    {
        $consulta = DB::table('registros as registro')->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')->where('registro.ceremonia_id', $ceremonia)
            ->orderBy('graduando.nombre_completo')->orderBy('registro.id');
        if ($bloquear) {
            $consulta->sharedLock();
        }

        return $consulta->get(['registro.id', 'registro.programa_academico', 'registro.origen_operativo', 'registro.revision_operativa', 'registro.created_at', 'graduando.nombre_completo']);
    }

    private function impedimento(object $persona, array $coincidencias): ?string
    {
        if ($persona->origen_operativo === 'provisional' && $persona->revision_operativa !== 'resuelta') {
            return 'por_confirmar';
        }

        return $this->produccion->coincidencia($persona, $coincidencias) === 'indistinguible' ? 'repetida' : null;
    }

    /**
     * Prendas que trae lo que compró cada persona, y las de ventas que se anularon después.
     *
     * @return array{0: array<int, list<string>>, 1: array<int, list<string>>}
     */
    private function compras(int $ceremonia, Collection $prendas): array
    {
        $familias = DB::table('prendas_de_componentes as relacion')->join('articulos_taller as articulo', 'articulo.id', '=', 'relacion.articulo_id')
            ->get(['relacion.paquete_id', 'relacion.componente_normalizado', 'articulo.nombre', 'articulo.variante', 'articulo.modalidad', 'articulo.reutilizable'])
            ->mapWithKeys(fn (object $fila) => [$fila->paquete_id.'|'.$fila->componente_normalizado => $this->tablero->familia($fila)]);
        if ($familias->isEmpty()) {
            return [[], []];
        }
        $lineas = DB::table('ventas as venta')->join('registros as registro', 'registro.id', '=', 'venta.registro_id')->leftJoin('lineas_venta as linea', 'linea.venta_id', '=', 'venta.id')
            ->where('registro.ceremonia_id', $ceremonia)
            ->get(['venta.registro_id', 'venta.anulada_en', DB::raw('COALESCE(linea.paquete_id, venta.paquete_id) as paquete_id'), DB::raw('COALESCE(linea.componentes, venta.componentes) as componentes')]);
        $vigentes = $anuladas = [];
        foreach ($lineas as $linea) {
            foreach (json_decode((string) $linea->componentes, true) ?: [] as $uno) {
                $familia = $familias->get($linea->paquete_id.'|'.$this->claves->plegar((string) $uno['nombre']));
                if ($familia === null || ! $prendas->contains('familia', $familia)) {
                    continue;
                }
                $linea->anulada_en === null ? $vigentes[(int) $linea->registro_id][$familia] = $familia : $anuladas[(int) $linea->registro_id][$familia] = $familia;
            }
        }

        return [array_map('array_values', $vigentes), array_map('array_values', $anuladas)];
    }
}
