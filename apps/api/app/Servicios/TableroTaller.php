<?php

namespace App\Servicios;

use App\Models\Evento;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Cuántas prendas hay, cuántas faltan, cuántas están listas y cuántas faltan por volver.
 * * Administración y Taller leen estas mismas cuentas, y las escrituras comprueban sus límites con ellas.
 */
class TableroTaller
{
    /** Todo debe estar listo estos días antes de la ceremonia. Regla provisional: pregunta 114. */
    public const int DIAS_LISTA = 2;

    /** Una prenda que se presta está ocupada estos días antes y después de su ceremonia. Regla provisional: pregunta 115. */
    public const int DIAS_OCUPADA = 3;

    public const int POR_PAGINA = 5;

    private const int PERSONAS_POR_PAGINA = 10;

    public function __construct(private readonly ClaveDeInscripcion $claves, private readonly AmbitoTaller $ambito) {}

    // ---------------------------------------------------------------- Lecturas

    /** Producción de Administración: solo lo próximo que lleva prendas hechas en Taller. */
    public function produccion(): array
    {
        $ceremonias = $this->ceremonias(fn (Builder $consulta) => $this->proximas($consulta))
            ->filter(fn (array $fila): bool => collect($fila['prendas'])->contains('hace', true))
            ->map(fn (array $fila) => array_diff_key($fila, ['aviso' => 1]))->values()->all();

        return ['generado_en' => now()->toIso8601String(), 'data' => $ceremonias];
    }

    /** Lo que ve una cuenta de Taller: sus ceremonias con pedido, lo que falta y qué cambió. */
    public function deTaller(User $cuenta, string $vista = 'proximas', int $pagina = 1): array
    {
        abort_unless($cuenta->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
        $lugares = $this->lugares($cuenta->id);
        if ($vista === 'pasadas') {
            $base = $this->ambito->visibles($this->base(), $cuenta->id)->where('evento.fecha', '<', Evento::fechaOperativa())->whereNull('evento.cancelado_en');
            $hojas = $base->orderByDesc('evento.fecha')->orderByDesc('necesidad.id')->paginate(self::POR_PAGINA, ['necesidad.id'], 'page', $pagina);
            $ids = collect($hojas->items())->pluck('id')->all();
            $datos = $ids === [] ? collect() : $this->ceremonias(fn (Builder $consulta) => $consulta->whereIn('necesidad.id', $ids), $lugares)->reverse()->values();

            return ['generado_en' => now()->toIso8601String(), 'data' => $datos->all(),
                'meta' => ['current_page' => $hojas->currentPage(), 'last_page' => $hojas->lastPage(), 'total' => $hojas->total()]];
        }
        $datos = $this->ceremonias(fn (Builder $consulta) => $this->ambito->visibles($consulta, $cuenta->id)->where(function (Builder $vigente): void {
            $vigente->where(fn (Builder $proxima) => $this->proximas($proxima))
                ->orWhereExists(fn (Builder $fuera) => $this->sinVolver($fuera))
                ->orWhere(fn (Builder $cancelada) => $cancelada->whereNotNull('evento.cancelado_en')->where('evento.fecha', '>=', Evento::fechaOperativa()));
        }), $lugares)->reject(fn (array $fila): bool => $fila['situacion'] === 'cancelada' && $fila['aviso'] === null && collect($fila['prendas'])->sum('por_volver') === 0)
            ->reject(fn (array $fila): bool => $fila['prendas'] === [] && $fila['aviso'] === null)->values()->all();

        return ['generado_en' => now()->toIso8601String(), 'data' => $datos];
    }

    /**
     * Una ceremonia con lo que falta por prenda y, por páginas, qué lleva cada graduando.
     * * Solo nombre y grupo de la persona: Taller no recibe teléfono, correo, documento ni precios.
     */
    public function pedido(User $cuenta, int $ceremonia, string $ver = 'todos', int $pagina = 1): array
    {
        abort_unless($cuenta->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
        abort_unless($this->ambito->veCeremonia($cuenta->id, $ceremonia), 404);
        $pedido = $this->ceremonia($ceremonia, $this->lugares($cuenta->id));
        abort_if($pedido === null, 404);
        $prendas = collect($pedido['prendas'])->keyBy('renglon_id');
        $ids = $prendas->keys()->all() ?: [0];
        $salidas = DB::table('salidas_taller')->whereIn('renglon_id', $ids)->whereNotNull('registro_id')->groupBy('registro_id', 'renglon_id')
            ->selectRaw('registro_id, renglon_id, SUM(cantidad) as total')->get()->mapWithKeys(fn (object $una) => [$una->registro_id.'|'.$una->renglon_id => (int) $una->total]);
        $personas = DB::table('cubiertas_preparacion as cubierta')->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')->whereIn('cubierta.renglon_id', $ids)
            ->orderBy('graduando.nombre_completo')->orderBy('registro.id')
            ->get(['cubierta.registro_id', 'cubierta.renglon_id', 'cubierta.cantidad', 'cubierta.estado', 'graduando.nombre_completo', 'registro.programa_academico'])
            ->groupBy('registro_id')->map(fn (Collection $suyas): array => [
                'registro_id' => (int) $suyas[0]->registro_id, 'nombre' => $suyas[0]->nombre_completo, 'grupo' => trim((string) $suyas[0]->programa_academico) ?: null,
                'prendas' => $suyas->map(function (object $una) use ($prendas, $salidas): array {
                    $prenda = $prendas[$una->renglon_id];

                    return ['renglon_id' => (int) $una->renglon_id, 'nombre' => $prenda['nombre'], 'talla' => $prenda['talla'], 'cantidad' => (int) $una->cantidad, 'estado' => match (true) {
                        ($salidas[$una->registro_id.'|'.$una->renglon_id] ?? 0) >= (int) $una->cantidad => 'entregada',
                        $prenda['hace'] => $una->estado === 'lista' ? 'terminada' : 'por_hacer',
                        // * Si no alcanzan las guardadas no se sabe a quién le falta: solo se dice que está por entregar.
                        default => $prenda['faltan'] === 0 ? 'guardada' : 'por_entregar',
                    }];
                })->sortBy(fn (array $una) => $prendas->keys()->search($una['renglon_id']))->values()->all(),
            ])->values();
        $abierta = $pedido['situacion'] === 'proxima';
        $listas = [
            'todos' => $personas,
            'por_hacer' => $abierta ? $personas->filter(fn (array $una) => in_array('por_hacer', array_column($una['prendas'], 'estado'), true))->values() : collect(),
            'por_entregar' => $abierta ? $personas->filter(fn (array $una) => array_diff(array_column($una['prendas'], 'estado'), ['entregada']) !== [])->values() : collect(),
        ];
        $elegida = $listas[$ver];
        $ultima = max(1, (int) ceil($elegida->count() / self::PERSONAS_POR_PAGINA));
        $pagina = min($pagina, $ultima);

        return [
            'generado_en' => now()->toIso8601String(), 'ceremonia' => $pedido,
            'graduandos' => [
                'conteos' => array_map(fn (Collection $una) => $una->count(), $listas),
                'data' => $elegida->forPage($pagina, self::PERSONAS_POR_PAGINA)->values()->all(),
                'meta' => ['current_page' => $pagina, 'last_page' => $ultima, 'total' => $elegida->count(), 'per_page' => self::PERSONAS_POR_PAGINA],
            ],
            // Las que se pidieron solo por cantidad, sin decir para quién.
            'sin_nombre' => (int) $prendas->sum('pedidas') - (int) $personas->sum(fn (array $una) => array_sum(array_column($una['prendas'], 'cantidad'))),
        ];
    }

    /** @param null|Collection<int, int> $lugares */
    public function ceremonia(int $ceremonia, ?Collection $lugares = null): ?array
    {
        return $this->ceremonias(fn (Builder $consulta) => $consulta->where('ceremonia.id', $ceremonia), $lugares)->first();
    }

    /**
     * @param  callable(Builder): mixed  $filtro
     * @param  null|Collection<int, int>  $lugares  Lugares de donde la cuenta puede sacar prendas. Nulo: todos los activos.
     * @return Collection<int, array<string, mixed>>
     */
    public function ceremonias(callable $filtro, ?Collection $lugares = null): Collection
    {
        $consulta = $this->base();
        $filtro($consulta);
        $filas = $consulta->orderBy('evento.fecha')->orderBy('ceremonia.hora')->orderBy('necesidad.id')->get($this->columnas());
        $foto = $this->foto($filas->pluck('id')->map(fn ($id) => (int) $id)->all());

        return $filas->map(fn (object $fila) => $this->proyectar($fila, $foto, $lugares));
    }

    /**
     * Prendas de la bodega con lo guardado, lo que ya está pedido, lo prestado y lo dañado.
     *
     * @param  null|Collection<int, int>  $lugares
     */
    public function bodega(?Collection $lugares = null): array
    {
        $foto = $this->foto([], $lugares);
        $sitios = DB::table('ubicaciones_taller')->where('activa', true)->when($lugares !== null, fn ($sitio) => $sitio->whereIn('id', $lugares))
            ->orderBy('nombre')->get(['id', 'nombre']);
        $articulos = DB::table('articulos_taller')->where('unidad_normalizada', InventarioTaller::UNIDAD)->orderBy('nombre')->orderBy('id')->get();
        $prendas = $articulos->map(function (object $articulo) use ($foto, $sitios): ?array {
            $existencias = $foto->existencias->get($articulo->id, collect());
            $prestadas = (int) $foto->custodias->get($articulo->id, collect())->sum('fuera');
            $pedidas = (int) $foto->renglones->get($articulo->id, collect())->filter(fn (object $fila) => $fila->abierto)->sum('pendiente');
            if (! $articulo->activo && $existencias->sum(fn ($e) => $e->aptas + $e->danadas + $e->por_inspeccionar) + $prestadas + $pedidas === 0) {
                return null;
            }

            return $this->identidad($articulo) + [
                'activa' => (bool) $articulo->activo, 'revision' => (int) $articulo->revision, 'material' => $articulo->modalidad === 'consumible',
                'contada' => $existencias->contains(fn ($e) => $e->conteo_inicial_en !== null),
                'guardadas' => (int) $existencias->sum('aptas'), 'pedidas' => $pedidas, 'prestadas' => $prestadas,
                'danadas' => (int) $existencias->sum('danadas'), 'por_revisar' => (int) $existencias->sum('por_inspeccionar'),
                'lugares' => $sitios->map(function (object $sitio) use ($existencias): array {
                    $fila = $existencias->firstWhere('ubicacion_id', $sitio->id);

                    return ['id' => (int) $sitio->id, 'nombre' => $sitio->nombre, 'contada' => ($fila->conteo_inicial_en ?? null) !== null,
                        'revision' => $fila === null ? null : (int) $fila->revision, 'guardadas' => (int) ($fila->aptas ?? 0), 'separadas' => (int) ($fila->apartadas ?? 0),
                        'danadas' => (int) ($fila->danadas ?? 0), 'por_revisar' => (int) ($fila->por_inspeccionar ?? 0)];
                })->all(),
            ];
        })->filter()->values();

        return ['generado_en' => now()->toIso8601String(), 'lugares' => $sitios->map(fn ($s) => ['id' => (int) $s->id, 'nombre' => $s->nombre])->all(),
            'data' => $this->ordenar($prendas)->all()];
    }

    /** Prendas que Administración puede pedir, con las que alcanzan para esa ceremonia. @return Collection<int, array<string, mixed>> */
    public function catalogo(object $ceremonia, ?object $necesidad): Collection
    {
        $foto = $this->foto($necesidad === null ? [] : [(int) $necesidad->id]);
        $turno = $necesidad?->enviado_en === null ? null : [$necesidad->enviado_en, (int) $necesidad->id, 0];
        $propios = $foto->renglones->flatten(1)->where('necesidad_id', $necesidad?->id)->groupBy('articulo_id');
        $prendas = DB::table('articulos_taller')->where('modalidad', '!=', 'consumible')->where('unidad_normalizada', InventarioTaller::UNIDAD)
            ->where(fn (Builder $uso) => $uso->where('activo', true)->orWhereIn('id', $propios->keys()->all() ?: [0]))
            ->orderBy('nombre')->orderBy('id')->get()
            ->map(fn (object $articulo) => $this->identidad($articulo) + [
                'pedidas' => (int) $propios->get($articulo->id, collect())->sum('cantidad_confirmada'),
                'salieron' => (int) $propios->get($articulo->id, collect())->sum('salieron'),
                'salieron_sin_nombre' => (int) $propios->get($articulo->id, collect())->sum('salieron_sin_nombre'),
                'terminadas' => $this->seHace($articulo) ? (int) $propios->get($articulo->id, collect())->sum('terminadas') : null,
                'contada' => $foto->existencias->get($articulo->id, collect())->contains(fn ($e) => $e->conteo_inicial_en !== null),
                // * Las que quedan para esta ceremonia si se pidieran hoy, sin contar las que ya salieron.
                'alcanzan' => $this->seHace($articulo) ? null
                    : max(0, $this->disponible($foto, $articulo, substr((string) $ceremonia->fecha, 0, 10), $turno, $necesidad === null ? 0 : (int) $necesidad->id)),
            ]);

        return $this->ordenar($prendas);
    }

    /** Prendas terminadas que están en la bodega sin compromiso con otra ceremonia. @param null|Collection<int, int> $lugares */
    public function libresDeBodega(int $articulo, ?Collection $lugares = null): int
    {
        return $this->libres($this->foto([]), $articulo, $lugares);
    }

    // ---------------------------------------------------------------- Reglas comunes

    /** @return array<string, mixed> */
    public function identidad(object $articulo): array
    {
        return [
            'articulo_id' => (int) $articulo->id, ...$this->nombreYTalla($articulo),
            'familia' => $this->familia($articulo), 'hace' => $this->seHace($articulo), 'vuelve' => $this->vuelve($articulo),
        ];
    }

    /**
     * «Toga negra» y, aparte, su talla. La variante de un artículo puede ser una talla o un color: solo la talla va aparte.
     *
     * @return array{nombre: string, talla: ?string}
     */
    public function nombreYTalla(object $articulo): array
    {
        $variante = trim((string) ($articulo->variante ?? ''));
        preg_match('/^(.*?)[\s,·-]*(talla\s+\S+|(?<![^\s,·-])(?:\d?x{0,4}[sl]|m|\d{1,3}|[uú]nica))$/iu', $variante, $partes);
        $resto = $partes === [] ? $variante : $partes[1];
        $resto = preg_match('/^\p{Lu}\p{Ll}/u', $resto) ? mb_strtolower(mb_substr($resto, 0, 1)).mb_substr($resto, 1) : $resto;

        return ['nombre' => trim($articulo->nombre.' '.$resto), 'talla' => $partes[2] ?? null];
    }

    /** Prendas con el mismo nombre y color, y del mismo tipo, son una sola, con una fila por talla. */
    public function familia(object $articulo): string
    {
        return substr(hash('sha256', $this->claves->plegar($this->nombreYTalla($articulo)['nombre']).'|'.$articulo->modalidad.'|'.(int) $articulo->reutilizable), 0, 16);
    }

    public function seHace(object $articulo): bool
    {
        return in_array($articulo->modalidad, ['elaborado', 'personalizado'], true);
    }

    public function vuelve(object $articulo): bool
    {
        return $articulo->modalidad === 'reutilizable' || (bool) $articulo->reutilizable;
    }

    public function listaPara(string $fecha): string
    {
        return CarbonImmutable::parse($fecha)->subDays(self::DIAS_LISTA)->toDateString();
    }

    /** Colores y avisos según los días que faltan para la ceremonia. */
    public function urgencia(string $fecha): string
    {
        $dias = $this->dias(Evento::fechaOperativa(), $fecha);

        return match (true) {
            $dias < 0 => 'atrasado', $dias <= 5 => 'urgente', $dias <= 14 => 'pronto', default => 'con_tiempo',
        };
    }

    /** @return Collection<int, int> */
    public function lugares(int $cuenta): Collection
    {
        return $this->ambito->ubicaciones($cuenta)->pluck('id')->map(fn ($id) => (int) $id);
    }

    public function base(): Builder
    {
        return DB::table('necesidades_preparacion as necesidad')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'necesidad.ceremonia_id')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id');
    }

    public function sinVolver(Builder $consulta): Builder
    {
        return $consulta->selectRaw('1')->from('custodias_taller as custodia')->whereColumn('custodia.ceremonia_id', 'ceremonia.id')
            ->whereRaw('custodia.prestadas > custodia.devueltas_aptas + custodia.devueltas_danadas + custodia.devueltas_inspeccion + custodia.perdidas');
    }

    private function proximas(Builder $consulta): Builder
    {
        return $consulta->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', Evento::fechaOperativa())
            ->whereExists(fn (Builder $renglon) => $renglon->selectRaw('1')->from('renglones_preparacion')
                ->whereColumn('renglones_preparacion.necesidad_id', 'necesidad.id')->where('renglones_preparacion.estado', 'confirmado'));
    }

    /** @return list<string> */
    private function columnas(): array
    {
        return ['necesidad.id', 'necesidad.ceremonia_id', 'necesidad.revision', 'necesidad.enviado_en', 'necesidad.cambiado_en', 'necesidad.revision_vista',
            'necesidad.programacion_vista', 'ceremonia.nombre', 'ceremonia.hora', 'ceremonia.lugar', 'evento.lugar as lugar_evento', 'evento.fecha', 'evento.cancelado_en',
            'institucion.nombre as institucion'];
    }

    private function dias(string $desde, string $hasta): int
    {
        return (int) CarbonImmutable::parse($desde)->diffInDays(CarbonImmutable::parse($hasta), false);
    }

    /** Días para trabajar hasta la fecha en que deben estar listas, sin domingos. Al menos uno. */
    private function diasDeTrabajo(string $lista): int
    {
        $total = 0;
        for ($dia = CarbonImmutable::parse(Evento::fechaOperativa()); $dia->toDateString() <= $lista && $total < 400; $dia = $dia->addDay()) {
            $total += $dia->isSunday() ? 0 : 1;
        }

        return max(1, $total);
    }

    // ---------------------------------------------------------------- Cálculo

    /**
     * Todo lo que hace falta para las cuentas, en pocas consultas: los pedidos abiertos, los de $necesidades y la bodega.
     *
     * @param  list<int>  $necesidades
     * @param  null|Collection<int, int>  $lugares
     */
    private function foto(array $necesidades, ?Collection $lugares = null): object
    {
        $hoy = Evento::fechaOperativa();
        $renglones = $this->base()->join('renglones_preparacion as renglon', 'renglon.necesidad_id', '=', 'necesidad.id')
            ->join('articulos_taller as articulo', 'articulo.id', '=', 'renglon.articulo_id')
            ->where('renglon.estado', 'confirmado')->where('articulo.modalidad', '!=', 'consumible')
            ->where(fn (Builder $entra) => $entra->whereIn('necesidad.id', $necesidades === [] ? [0] : $necesidades)
                ->orWhere(fn (Builder $abierto) => $abierto->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy)))
            ->orderBy('renglon.id')
            ->get(['renglon.id', 'renglon.necesidad_id', 'renglon.articulo_id', 'renglon.revision', 'renglon.cantidad_confirmada', 'renglon.colectivo_listas',
                'renglon.ingresadas_inventario', 'necesidad.enviado_en', 'evento.fecha', 'evento.cancelado_en',
                'articulo.nombre', 'articulo.variante', 'articulo.modalidad', 'articulo.reutilizable', 'articulo.unidad_normalizada']);
        $ids = $renglones->pluck('id')->all() ?: [0];
        $listas = DB::table('cubiertas_preparacion')->whereIn('renglon_id', $ids)->where('estado', 'lista')->groupBy('renglon_id')->selectRaw('renglon_id, SUM(cantidad) as total')->pluck('total', 'renglon_id');
        $salidas = DB::table('salidas_taller')->whereIn('renglon_id', $ids)->groupBy('renglon_id')
            ->selectRaw('renglon_id, SUM(cantidad) as total, SUM(IF(registro_id IS NULL, cantidad, 0)) as sin_nombre')->get()->keyBy('renglon_id');
        $apartadas = DB::table('apartados_taller')->whereIn('renglon_id', $ids)->where('pendientes', '>', 0)->get(['renglon_id', 'ubicacion_id', 'pendientes'])->groupBy('renglon_id');
        $devoluciones = DB::table('custodias_taller')->whereIn('renglon_id', $ids)->groupBy('renglon_id')
            ->selectRaw('renglon_id, SUM(prestadas) as prestadas, SUM(devueltas_aptas + devueltas_inspeccion) as bien, SUM(devueltas_danadas) as danadas, SUM(perdidas) as perdidas')->get()->keyBy('renglon_id');
        foreach ($renglones as $fila) {
            $fila->fecha = substr((string) $fila->fecha, 0, 10);
            $fila->abierto = $fila->cancelado_en === null && $fila->fecha >= $hoy;
            $fila->terminadas = $this->seHace($fila) ? (int) $fila->colectivo_listas + (int) ($listas[$fila->id] ?? 0) : null;
            $fila->salieron = (int) ($salidas[$fila->id]->total ?? 0);
            $fila->salieron_sin_nombre = (int) ($salidas[$fila->id]->sin_nombre ?? 0);
            $fila->pendiente = max(0, (int) $fila->cantidad_confirmada - $fila->salieron);
            $fila->lugares_apartadas = $apartadas->get($fila->id, collect());
            $fila->apartadas = (int) $fila->lugares_apartadas->sum('pendientes');
            $fila->devolucion = $devoluciones->get($fila->id);
            $fila->turno = [(string) $fila->enviado_en, (int) $fila->necesidad_id, (int) $fila->id];
        }

        return (object) [
            'renglones' => $renglones->groupBy('articulo_id'),
            'existencias' => DB::table('existencias_taller as existencia')->join('ubicaciones_taller as sitio', 'sitio.id', '=', 'existencia.ubicacion_id')
                ->where('sitio.activa', true)->when($lugares !== null, fn ($sitio) => $sitio->whereIn('sitio.id', $lugares))
                ->get(['existencia.*'])->groupBy('articulo_id'),
            'custodias' => DB::table('custodias_taller as custodia')->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'custodia.ceremonia_id')
                ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')->join('ubicaciones_taller as sitio', 'sitio.id', '=', 'custodia.ubicacion_id')
                ->where('sitio.activa', true)->when($lugares !== null, fn ($sitio) => $sitio->whereIn('sitio.id', $lugares))
                ->whereRaw('custodia.prestadas > custodia.devueltas_aptas + custodia.devueltas_danadas + custodia.devueltas_inspeccion + custodia.perdidas')
                ->groupBy('custodia.articulo_id', 'evento.fecha')
                ->selectRaw('custodia.articulo_id, evento.fecha, SUM(custodia.prestadas - custodia.devueltas_aptas - custodia.devueltas_danadas - custodia.devueltas_inspeccion - custodia.perdidas) as fuera')
                ->get()->groupBy('articulo_id'),
        ];
    }

    /**
     * Las que quedan para una ceremonia: guardadas, más las que vuelven antes, menos las de otros pedidos que chocan y van primero.
     *
     * @param  null|array{0: string, 1: int, 2: int}  $turno  Cuándo se envió. Nulo: todavía no se ha enviado y va de último.
     * @param  int  $propia  Pedido que se está armando: sus renglones no compiten consigo mismos.
     */
    private function disponible(object $foto, object $articulo, string $fecha, ?array $turno, int $propia = 0, bool $soloGuardadas = false): int
    {
        $vuelve = $this->vuelve($articulo);
        $id = (int) ($articulo->articulo_id ?? $articulo->id);
        $total = (int) $foto->existencias->get($id, collect())->sum('aptas');
        if ($vuelve && ! $soloGuardadas) {
            $hoy = Evento::fechaOperativa();
            foreach ($foto->custodias->get($id, collect()) as $fuera) {
                $regreso = CarbonImmutable::parse($fuera->fecha)->addDays(self::DIAS_OCUPADA)->toDateString();
                // ! Una devolución atrasada no cuenta: nadie sabe cuándo vuelve.
                if ($regreso >= $hoy && $regreso < CarbonImmutable::parse($fecha)->subDays(self::DIAS_OCUPADA)->toDateString()) {
                    $total += (int) $fuera->fuera;
                }
            }
        }
        foreach ($foto->renglones->get($id, collect()) as $otro) {
            if (! $otro->abierto || (int) $otro->necesidad_id === $propia || ($turno !== null && $otro->turno === $turno)) {
                continue;
            }
            if ($vuelve && abs($this->dias($otro->fecha, $fecha)) > 2 * self::DIAS_OCUPADA) {
                continue;
            }
            $antes = $turno === null || $otro->turno < $turno;
            $total -= $antes ? max($otro->pendiente, $otro->apartadas) : $otro->apartadas;
        }

        return $total;
    }

    /** @param null|Collection<int, int> $lugares */
    private function libres(object $foto, int $articulo, ?Collection $lugares = null): int
    {
        $existencias = $foto->existencias->get($articulo, collect());
        $comprometidas = $foto->renglones->get($articulo, collect())->filter(fn (object $fila) => $fila->abierto)
            ->sum(fn (object $fila) => max($fila->apartadas, (int) $fila->ingresadas_inventario - $fila->salieron));
        $todas = (int) $existencias->sum('aptas') - $comprometidas;
        $propias = $lugares === null ? $existencias : $existencias->whereIn('ubicacion_id', $lugares);

        return max(0, min($todas, (int) $propias->sum(fn ($fila) => $fila->aptas - $fila->apartadas)));
    }

    /** @param null|Collection<int, int> $lugares */
    private function proyectar(object $fila, object $foto, ?Collection $lugares): array
    {
        $fecha = substr((string) $fila->fecha, 0, 10);
        $situacion = $fila->cancelado_en !== null ? 'cancelada' : ($fecha < Evento::fechaOperativa() ? 'pasada' : 'proxima');
        $lista = $this->listaPara($fecha);
        $prendas = $foto->renglones->flatten(1)->where('necesidad_id', $fila->id)
            ->map(fn (object $renglon) => $this->prenda($renglon, $foto, $lugares, $situacion, $lista));

        return [
            'ceremonia_id' => (int) $fila->ceremonia_id, 'ceremonia' => $fila->nombre, 'institucion' => $fila->institucion, 'fecha' => $fecha,
            'hora' => $fila->hora === null ? null : substr((string) $fila->hora, 0, 5), 'lugar' => $fila->lugar ?? $fila->lugar_evento,
            'situacion' => $situacion, 'urgencia' => $this->urgencia($fecha), 'dias' => $this->dias(Evento::fechaOperativa(), $fecha), 'lista_para' => $lista,
            'revision' => (int) $fila->revision, 'enviado_en' => $fila->enviado_en === null ? null : CarbonImmutable::parse($fila->enviado_en)->toIso8601String(),
            'prendas' => $this->ordenar($prendas)->all(),
            'aviso' => $this->aviso($fila),
        ];
    }

    /** @param null|Collection<int, int> $lugares @return array<string, mixed> */
    private function prenda(object $fila, object $foto, ?Collection $lugares, string $situacion, string $lista): array
    {
        $pedidas = (int) $fila->cantidad_confirmada;
        $hace = $this->seHace($fila);
        $guardadas = $foto->existencias->get($fila->articulo_id, collect());
        // ! Lo que se puede sacar hoy: sin las que están por volver, sin las separadas para otra ceremonia y solo de los lugares de esta cuenta.
        $aqui = $lugares === null ? $guardadas : $guardadas->whereIn('ubicacion_id', $lugares);
        $apartadas = (int) ($lugares === null ? $fila->apartadas : $fila->lugares_apartadas->whereIn('ubicacion_id', $lugares)->sum('pendientes'));
        $aLaMano = $apartadas + (int) $aqui->sum(fn ($e) => $e->aptas - $e->apartadas);
        if ($hace) {
            $listas = $fila->terminadas;
            $faltan = $pedidas - $listas;
            $porGuardar = max(0, $listas - (int) $fila->ingresadas_inventario);
            $entregables = min($listas - $fila->salieron, $aLaMano + $porGuardar);
        } else {
            $faltan = max(0, $fila->pendiente - max(0, $this->disponible($foto, $fila, $fila->fecha, $fila->turno)));
            $listas = $pedidas - $faltan;
            $entregables = min($fila->pendiente, $aLaMano, max($fila->apartadas, $this->disponible($foto, $fila, $fila->fecha, $fila->turno, soloGuardadas: true)));
        }
        $volvieron = $fila->devolucion;

        return ['renglon_id' => (int) $fila->id, 'revision' => (int) $fila->revision] + $this->identidad((object) (['id' => $fila->articulo_id] + (array) $fila)) + [
            'pedidas' => $pedidas, 'listas' => $listas, 'faltan' => $situacion === 'cancelada' ? 0 : $faltan, 'salieron' => $fila->salieron,
            'entregables' => $situacion === 'cancelada' || $fila->unidad_normalizada !== InventarioTaller::UNIDAD ? 0 : max(0, $entregables),
            'por_volver' => $volvieron === null ? 0 : (int) ($volvieron->prestadas - $volvieron->bien - $volvieron->danadas - $volvieron->perdidas),
            'volvieron' => (int) ($volvieron->bien ?? 0), 'danadas' => (int) ($volvieron->danadas ?? 0), 'perdidas' => (int) ($volvieron->perdidas ?? 0),
            'contada' => $guardadas->contains(fn ($e) => $e->conteo_inicial_en !== null),
            'libres_en_bodega' => $hace && $fila->modalidad === 'elaborado' ? $this->libres($foto, (int) $fila->articulo_id, $lugares) : 0,
            'por_dia' => $hace && $faltan > 0 && $situacion === 'proxima' ? (int) ceil($faltan / $this->diasDeTrabajo($lista)) : null,
        ];
    }

    /** Qué debe mirar Taller: un pedido nuevo, un cambio del pedido, o de fecha, hora, lugar o cancelación. */
    private function aviso(object $fila): ?array
    {
        $ahora = AmbitoTaller::programacionDe($fila);
        // * Identifica lo que se está mirando: si cambia antes de tocar «Ver pedido», Taller lo vuelve a ver.
        $visto = self::huellaVisto((int) $fila->revision, $ahora);
        if ($fila->programacion_vista === null) {
            return ['tipo' => 'nuevo', 'cambios' => $fila->cancelado_en === null ? [] : ['cancelada'], 'antes' => null, 'visto' => $visto];
        }
        $antes = json_decode((string) $fila->programacion_vista, true) ?: [];
        $cambios = array_values(array_filter(['fecha', 'hora', 'lugar', 'cancelada'], fn (string $campo): bool => ($antes[$campo] ?? null) !== $ahora[$campo]));
        if ((int) $fila->revision > (int) $fila->revision_vista) {
            array_unshift($cambios, 'prendas');
        }

        return $cambios === [] ? null : ['tipo' => 'cambio', 'cambios' => $cambios, 'antes' => $antes, 'visto' => $visto];
    }

    /** @param array{fecha: string, hora: ?string, lugar: ?string, cancelada: bool} $programacion */
    public static function huellaVisto(int $revision, array $programacion): string
    {
        return hash('sha256', json_encode([$revision, $programacion['fecha'], $programacion['hora'], $programacion['lugar'], $programacion['cancelada']], JSON_THROW_ON_ERROR));
    }

    /** Por nombre y, dentro de cada prenda, de la talla más pequeña a la más grande. */
    private function ordenar(Collection $prendas): Collection
    {
        $orden = ['2xs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl'];
        $peso = function (array $prenda) use ($orden): array {
            $talla = str_replace(['talla ', 'xxxl', 'xxl', 'xxs'], ['', '3xl', '2xl', '2xs'], $this->claves->plegar((string) $prenda['talla']));
            $lugar = array_search($talla, $orden, true);

            return [$this->claves->plegar($prenda['nombre']), $prenda['familia'], is_numeric($talla) ? (float) $talla : 1000.0, $lugar === false ? 100 : $lugar, $talla];
        };

        return $prendas->sort(fn (array $a, array $b): int => $peso($a) <=> $peso($b))->values();
    }
}
