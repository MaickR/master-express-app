<?php

namespace App\Http\Controllers;

use App\Actions\ConsultarCaja;
use App\Actions\ConsultarGastos;
use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Paquete;
use App\Models\Pedido;
use App\Models\ReporteDePago;
use App\Models\User;
use App\Servicios\AmbitoComercial;
use App\Servicios\CelularDeGraduando;
use App\Servicios\CompraUnica;
use App\Servicios\FolioVenta;
use App\Servicios\PagosDelPortal;
use App\Servicios\Recaudos;
use App\Servicios\ReglaDePago;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Consulta y contrato técnico del núcleo comercial.
 * Permanece apagado hasta una habilitación explícita.
 * Vendedor registra dentro de su ámbito. Finanzas confirma los abonos según las reglas provisionales autorizadas.
 */
class ComercialController extends Controller
{
    private const string AUTOR = "CASE WHEN ventas.origen = 'portal' THEN 'Portal' ELSE autor.name END";

    private function autorizar(User $actor, array $roles): void
    {
        abort_unless($actor->activa && ! $actor->cambio_clave_pendiente && $actor->roles()->whereIn('codigo', $roles)->exists(), 403);
        abort_unless(config('comercial.habilitado'), 503, 'La operación comercial aún no está disponible.');
    }

    /** Una venta anulada no cuenta en ninguna cifra: solo se ve al abrirla o al pedir las anuladas. */
    private function ventasVisibles(User $actor, bool $propias = false, ?bool $anuladas = false): Builder
    {
        $this->autorizar($actor, $propias ? ['vendedor'] : ['administrador', 'finanzas', 'vendedor']);
        $consulta = DB::table('ventas');
        if ($anuladas !== null) {
            $anuladas ? $consulta->whereNotNull('ventas.anulada_en') : $consulta->whereNull('ventas.anulada_en');
        }
        if ($propias || ! $actor->roles()->whereIn('codigo', ['administrador', 'finanzas'])->exists()) {
            $this->limitarAlVendedor($consulta, $actor);
        }

        return $consulta;
    }

    private function limitarAlVendedor(Builder $consulta, User $actor): Builder
    {
        return $consulta->where('ventas.vendedor_id', $actor->id)->whereExists(function (Builder $ambito) use ($actor): void {
            $ambito->selectRaw('1')->from('registros')->whereColumn('registros.id', 'ventas.registro_id');
            AmbitoComercial::restringir($ambito, $actor, 'registros.id', 'registros.ceremonia_id');
            if (Schema::hasColumn('registros', 'comercializable')) {
                $ambito->where('registros.comercializable', true);
            }
        });
    }

    private function importesPorVenta(): Builder
    {
        return DB::table('abonos')->groupBy('venta_id')->selectRaw('venta_id, SUM(importe_cop) abonado,
            SUM(CASE WHEN confirmado_en IS NOT NULL THEN importe_cop ELSE 0 END) confirmado,
            COUNT(CASE WHEN confirmado_en IS NULL THEN 1 END) por_confirmar');
    }

    private function consultar(User $actor, array $filtros, bool $propias = false, bool $anuladas = false): Builder
    {
        $consulta = $this->ventasVisibles($actor, $propias, $anuladas);
        $pagos = $this->importesPorVenta();
        if ($propias) {
            $pagos->whereIn('venta_id', (clone $consulta)->select('ventas.id'));
        }
        $consulta->leftJoinSub($pagos, 'pagos', 'pagos.venta_id', '=', 'ventas.id');
        $this->unirCanceladas($consulta);
        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $signo) {
            if (isset($filtros[$campo])) {
                $fecha = Carbon::parse($filtros[$campo], 'America/Bogota')->startOfDay();
                $consulta->where('ventas.created_at', $signo, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }

        return $consulta;
    }

    /** Regla provisional (pregunta 71): el saldo de una ceremonia cancelada no es cartera y se muestra aparte. */
    private function unirCanceladas(Builder $consulta): void
    {
        $consulta->leftJoinSub(DB::table('registros')->join('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')
            ->join('eventos', 'eventos.id', '=', 'ceremonias.evento_id')->whereNotNull('eventos.cancelado_en')
            ->select('registros.id as registro_id'), 'cancelada', 'cancelada.registro_id', '=', 'ventas.registro_id');
    }

    private function filtros(Request $request): array
    {
        return $request->validate([
            'desde' => ['sometimes', 'date_format:Y-m-d'],
            'hasta' => ['sometimes', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
        ]);
    }

    public function resumen(Request $request): JsonResponse
    {
        $fila = $this->agregado($request->user(), $this->filtros($request));

        return $this->respuesta($fila);
    }

    /** Quién vendió: el vendedor o el portal. Un pedido con pago avisado cuenta en lo avisado, aunque todavía no sea una venta. */
    public function origenes(Request $request): JsonResponse
    {
        $this->autorizar($request->user(), ['administrador', 'finanzas']);
        $filtros = $this->filtros($request);

        return DB::transaction(function () use ($request, $filtros): JsonResponse {
            $avisos = DB::table('reportes_de_pago')->whereIn('estado', ReporteDePago::SIN_RESOLVER);
            $ventas = $this->consultar($request->user(), $filtros)
                ->leftJoinSub((clone $avisos)->whereNotNull('venta_id')->groupBy('venta_id')->selectRaw('venta_id, SUM(importe_cop) avisado'), 'avisos', 'avisos.venta_id', '=', 'ventas.id')
                ->groupBy('ventas.origen')->selectRaw('ventas.origen, COUNT(*) ventas, SUM(ventas.precio_cop) vendido, SUM(COALESCE(avisos.avisado,0)) avisado,
                    SUM(COALESCE(pagos.abonado,0)) registrado, SUM(COALESCE(pagos.confirmado,0)) confirmado,
                    SUM(CASE WHEN cancelada.registro_id IS NOT NULL THEN ventas.precio_cop - COALESCE(pagos.confirmado,0) ELSE 0 END) cancelado')->get()->keyBy('origen');
            $pedidos = (clone $avisos)->whereNull('venta_id');
            foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $signo) {
                if (isset($filtros[$campo])) {
                    $fecha = Carbon::parse($filtros[$campo], 'America/Bogota')->startOfDay();
                    $pedidos->where('created_at', $signo, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
                }
            }
            $sinVenta = (int) $pedidos->sum('importe_cop');
            $filas = collect(['vendedor', 'portal'])->mapWithKeys(function (string $origen) use ($ventas, $sinVenta): array {
                $fila = $ventas->get($origen);
                $numero = fn (string $campo): int => (int) ($fila->$campo ?? 0);

                return [$origen => ['ventas' => $numero('ventas'), 'vendido_cop' => $numero('vendido'), 'avisado_cop' => $numero('avisado') + ($origen === 'portal' ? $sinVenta : 0),
                    'registrado_cop' => $numero('registrado'), 'confirmado_cop' => $numero('confirmado'), 'saldo_cop' => $numero('vendido') - $numero('confirmado') - $numero('cancelado'), 'saldo_cancelado_cop' => $numero('cancelado')]];
            });
            $total = collect($filas['vendedor'])->map(fn (int $valor, string $campo): int => $valor + $filas['portal'][$campo]);
            $presentar = fn (array $fila): array => collect($fila)->map(fn (int $valor, string $campo): int|string => $campo === 'ventas' ? $valor : (string) $valor)->all();

            return $this->respuesta(['vendedor' => $presentar($filas['vendedor']), 'portal' => $presentar($filas['portal']), 'total' => $presentar($total->all())]);
        });
    }

    /** Solo Administración autoriza otra copia de un paquete que esa persona ya tiene. Sirve una vez. */
    public function autorizarCopia(Request $request, string $venta): JsonResponse
    {
        $this->autorizar($request->user(), ['administrador']);
        $datos = $request->validate([
            'paquete_id' => ['required', 'integer', 'min:1'], 'motivo' => ['bail', 'required', 'string', 'min:5', 'max:300'], 'operation_id' => ['required', 'uuid'],
        ], ['motivo.*' => 'Escribe por qué necesita otra copia.']);
        $huella = PagosDelPortal::huella(['venta' => $venta] + $datos);

        return DB::transaction(function () use ($request, $venta, $datos, $huella): JsonResponse {
            $actor = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($actor->version_sesion === $request->user()->version_sesion, 401);
            $this->autorizar($actor, ['administrador']);
            if ($previa = DB::table('autorizaciones_de_copia')->where('actor_id', $actor->id)->where('operation_id', $datos['operation_id'])->first()) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');

                return $this->respuesta(['id' => $previa->id], 201);
            }
            $registro = DB::table('ventas')->where('id', $venta)->value('registro_id');
            abort_unless($registro !== null, 404, 'Esa venta no existe.');
            $registros = CompraUnica::bloquear((int) $registro);
            abort_unless(CompraUnica::venta($registros, (int) $datos['paquete_id']) !== null, 404, 'Ese paquete no está en esta venta.');
            abort_if(CompraUnica::copiaPendiente($registros, (int) $datos['paquete_id']) !== null, 409, 'Ya hay una segunda copia autorizada y todavía no se ha usado.');
            $id = DB::table('autorizaciones_de_copia')->insertGetId([
                'registro_id' => $registro, 'paquete_id' => $datos['paquete_id'], 'motivo' => trim($datos['motivo']), 'actor_id' => $actor->id,
                'operation_id' => $datos['operation_id'], 'huella' => $huella, 'created_at' => now(),
            ]);

            return $this->respuesta(['id' => $id], 201);
        }, 3);
    }

    public function panelFinanzas(Request $request): JsonResponse
    {
        $actor = $request->user();
        $this->autorizar($actor, ['finanzas']);

        return DB::transaction(function () use ($actor): JsonResponse {
            $ahora = now('America/Bogota');
            $hoy = $ahora->toDateString();
            $desde = $ahora->copy()->startOfDay()->utc();
            $corte = $desde->copy()->addDay();
            $acumulado = $this->agregado($actor, [], conPendientes: true);
            $ventas = DB::table('ventas')->whereNull('anulada_en')->where('created_at', '<', $corte);
            $abonos = DB::table('abonos')->whereIn('venta_id', (clone $ventas)->select('id'));
            $confirmado = ConsultarCaja::total(ConsultarCaja::recaudos($abonos, $desde, $corte), 'importe_cop');
            // Más de un día esperando: el vendedor ya entregó ese dinero.
            $atrasados = DB::table('abonos')->whereNull('confirmado_en')->whereNull('novedad')->where('created_at', '<', now()->subDay())
                ->selectRaw('COUNT(*) cantidad, CAST(COALESCE(SUM(importe_cop), 0) AS CHAR) importe')->first();
            $porCorregir = DB::table('abonos')->whereNull('confirmado_en')->whereNotNull('novedad')
                ->selectRaw('COUNT(*) cantidad, CAST(COALESCE(SUM(importe_cop), 0) AS CHAR) importe')->first();
            $gastos = ['disponible' => false];
            if (config('gastos.habilitados') && Schema::hasTable('pagos_gastos')) {
                $pendientes = ConsultarGastos::pendientesDePago()->toBase()
                    ->selectRaw('COUNT(*) cantidad, CAST(COALESCE(SUM(importe_cop), 0) AS CHAR) importe')->first();
                $pagado = ConsultarCaja::total(ConsultarCaja::pagos([], $hoy, $hoy), 'g.importe_cop');
                $gastos = [
                    'disponible' => true,
                    'pendientes' => (int) $pendientes->cantidad,
                    'pendiente_cop' => $pendientes->importe,
                    'resultado_caja_cop' => ConsultarCaja::restar($confirmado, $pagado),
                ];
            }

            return $this->respuesta([
                'hoy' => $hoy, 'zona' => 'America/Bogota', 'generado_en' => $ahora->toIso8601String(),
                'recibos' => [
                    'cantidad' => $acumulado['abonos_por_verificar'],
                    'por_verificar_cop' => $acumulado['por_verificar_cop'],
                    'atrasados' => (int) $atrasados->cantidad,
                    'atrasados_cop' => $this->textoEntero($atrasados->importe),
                    'por_corregir' => (int) $porCorregir->cantidad,
                    'por_corregir_cop' => $this->textoEntero($porCorregir->importe),
                ],
                'cartera' => array_intersect_key($acumulado, array_flip(['pendientes', 'saldo_cop', 'canceladas', 'saldo_cancelado_cop'])),
                'hoy_actividad' => [
                    'vendido_cop' => ConsultarCaja::total($ventas->where('created_at', '>=', $desde), 'precio_cop'),
                    'recaudado_cop' => $confirmado,
                ],
                'gastos' => $gastos,
            ]);
        });
    }

    public function panelVendedor(Request $request): JsonResponse
    {
        $actor = $request->user();
        $ahora = now('America/Bogota');
        $hoy = $ahora->toDateString();

        return DB::transaction(function () use ($actor, $ahora, $hoy): JsonResponse {
            $activas = $this->datosCeremonia($actor)->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy);
            $proxima = $this->ordenarCeremonias($this->proximas(clone $activas, $ahora))->first();
            $ambito = $this->ambitoInscripciones($actor);
            $graduandos = (clone $ambito)->selectRaw('COUNT(DISTINCT registro.graduando_id) as graduandos')->first()->graduandos;
            if (Schema::hasColumn('registros', 'comercializable')) {
                $ambito->where('registro.comercializable', true);
            }
            $inscripciones = (clone $ambito)->selectRaw('COUNT(DISTINCT registro.id) as inscripciones')->first()->inscripciones;

            return $this->respuesta([
                'programacion' => [
                    'ceremonias_activas' => $activas->count(),
                    'graduandos_asignados' => (int) $graduandos,
                    'inscripciones_atendibles' => (int) $inscripciones,
                    'proxima_ceremonia' => $proxima ? $this->estadoCeremonia($proxima, $hoy) : null,
                ],
                'cartera' => $this->agregado($actor, [], propias: true) + [
                    'recibos_por_corregir' => $this->ventasVisibles($actor, true)->join('abonos', 'abonos.venta_id', '=', 'ventas.id')
                        ->whereNull('abonos.confirmado_en')->whereNotNull('abonos.novedad')->count(),
                ],
            ]);
        });
    }

    public function inscripciones(Request $request): JsonResponse
    {
        $ambito = $this->ambitoInscripciones($request->user());
        $datos = $request->validate([
            'buscar' => ['sometimes', 'string', 'max:150'],
            'institucion_id' => ['sometimes', 'integer', 'min:1'],
            'ceremonia_id' => ['sometimes', 'integer', 'min:1'],
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'opciones' => ['sometimes', 'boolean'],
            'compra' => ['sometimes', 'in:sin-compra,debe,pagado'],
            'con_compra' => ['sometimes', 'boolean'],
            'por_pagina' => ['sometimes', 'integer', 'in:10,25'],
        ]);
        $consulta = $this->datosInscripcion(clone $ambito);
        $this->filtrarInstitucion($consulta, $datos);
        if (isset($datos['ceremonia_id'])) {
            $consulta->where('ceremonia.id', $datos['ceremonia_id']);
        }
        $this->buscarInscripcion($consulta, $datos);
        $conCompra = $request->boolean('con_compra');
        if ($conCompra || isset($datos['compra'])) {
            $this->unirCompras($consulta, $request->user(), $datos['compra'] ?? null);
        }
        // Para vender se busca a la persona en orden alfabético.
        $conCompra ? $consulta->orderBy('graduando.nombre_completo')->orderBy('registro.id') : $consulta->orderByDesc('registro.id');
        $pagina = $consulta->paginate((int) ($datos['por_pagina'] ?? 25));
        $comprados = $conCompra ? $this->paquetesComprados($request->user(), $pagina->getCollection()->pluck('id')->all()) : null;
        $pagina = $pagina->through(function (object $fila) use ($comprados): object {
            $fila = $this->presentarInscripcion($fila);
            if ($comprados !== null) {
                $fila->paquetes_comprados = $comprados->get($fila->id, []);
            }

            return $fila;
        })->toArray();
        if ($request->boolean('opciones')) {
            $pagina['opciones'] = $this->opcionesInscripcion($ambito, $datos, $request->user());
        }

        return $this->respuesta($pagina);
    }

    /** Quién ya compró en la ceremonia. El saldo solo se muestra en las ventas propias. */
    private function unirCompras(Builder $consulta, User $actor, ?string $filtro): void
    {
        $compras = DB::table('ventas')->leftJoinSub($this->importesPorVenta(), 'pagos', 'pagos.venta_id', '=', 'ventas.id')
            ->whereNull('ventas.anulada_en')->groupBy('ventas.registro_id')
            ->selectRaw('ventas.registro_id, SUM(ventas.precio_cop) precio, SUM(COALESCE(pagos.abonado, 0)) abonado,
                SUM(CASE WHEN ventas.vendedor_id = ? THEN ventas.precio_cop - COALESCE(pagos.abonado, 0) ELSE 0 END) saldo_propio,
                MIN(CASE WHEN ventas.vendedor_id = ? AND ventas.precio_cop > COALESCE(pagos.abonado, 0) THEN ventas.id END) venta_por_cobrar', [$actor->id, $actor->id]);
        $consulta->leftJoinSub($compras, 'compras', 'compras.registro_id', '=', 'registro.id')
            ->selectRaw("CASE WHEN compras.registro_id IS NULL THEN 'sin-compra' WHEN compras.precio > compras.abonado THEN 'debe' ELSE 'pagado' END compra,
                CAST(COALESCE(compras.saldo_propio, 0) AS CHAR) por_cobrar_cop, compras.venta_por_cobrar")
            ->selectRaw(CelularDeGraduando::sql('graduando').' as celular');
        match ($filtro) {
            'sin-compra' => $consulta->whereNull('compras.registro_id'),
            'debe' => $consulta->whereColumn('compras.precio', '>', 'compras.abonado'),
            'pagado' => $consulta->whereColumn('compras.precio', '<=', 'compras.abonado'),
            default => null,
        };
    }

    private function opcionesInscripcion(Builder $ambito, array $datos, User $actor): array
    {
        return [
            'instituciones' => $this->opcionesInstitucion($ambito),
            'ceremonias' => $this->opcionesCeremonia($this->filtrarInstitucion($ambito, $datos), $actor, $datos),
        ];
    }

    private function opcionesCeremonia(Builder $consulta, User $actor, array $datos): Collection
    {
        if (! AmbitoComercial::porCeremoniaDisponible()) {
            return $consulta->distinct()->orderBy('evento.fecha')->orderBy('ceremonia.nombre')->orderBy('ceremonia.id')
                ->get(['ceremonia.id', 'ceremonia.nombre', 'evento.fecha', 'institucion.nombre as institucion']);
        }
        $ceremonias = $this->filtrarInstitucion($this->datosCeremonia($actor)->whereNull('evento.cancelado_en'), $datos);

        return $ceremonias->get()->map(fn (object $fila): array => [
            'id' => $fila->id,
            'nombre' => $fila->nombre,
            'fecha' => $fila->fecha,
            'institucion' => $fila->institucion,
            'autorizacion' => $fila->autorizacion,
        ]);
    }

    public function inscripcion(Request $request, string $registro): JsonResponse
    {
        $ambito = $this->ambitoInscripciones($request->user());

        $fila = $this->presentarInscripcion($this->datosInscripcion($ambito)->selectRaw(CelularDeGraduando::sql('graduando').' as celular')->where('registro.id', $registro)->firstOrFail());
        $fila->paquetes_comprados = $this->paquetesComprados($request->user(), [(int) $registro])->get((int) $registro, []);

        return $this->respuesta($fila);
    }

    /** Lo que cada persona ya tiene o pidió en su portal. No dice cuánto debe en ventas de otros. @param list<int> $registros @return Collection<int, list<array<string, mixed>>> */
    private function paquetesComprados(User $actor, array $registros): Collection
    {
        $ventas = DB::table('ventas')->leftJoin('lineas_venta', 'lineas_venta.venta_id', '=', 'ventas.id')->whereNull('ventas.anulada_en')->whereIn('ventas.registro_id', $registros)
            ->get(['ventas.id', 'ventas.registro_id', 'ventas.folio', 'ventas.vendedor_id', 'ventas.origen', DB::raw('COALESCE(lineas_venta.paquete_id, ventas.paquete_id) paquete_id')]);
        $copias = DB::table('autorizaciones_de_copia')->whereIn('registro_id', $registros)->where('pendiente', 1)->get(['registro_id', 'paquete_id'])
            ->map(fn (object $una): string => $una->registro_id.':'.$una->paquete_id)->flip();
        $pedidos = Pedido::query()->whereIn('registro_id', $registros)->enPie()->withCount(['reportes as avisados' => fn ($reportes) => $reportes->whereIn('estado', ReporteDePago::SIN_RESOLVER)])->get();

        return collect([
            ...$ventas->map(fn (object $uno): array => [(int) $uno->registro_id, [
                'paquete_id' => (int) $uno->paquete_id, 'estado' => 'vendido', 'folio' => FolioVenta::legible((int) $uno->folio), 'venta_id' => $uno->vendedor_id === $actor->id ? $uno->id : null,
                'origen' => $uno->origen, 'copia_autorizada' => $copias->has($uno->registro_id.':'.$uno->paquete_id),
            ]]),
            ...$pedidos->map(fn (Pedido $uno): array => [(int) $uno->registro_id, [
                'paquete_id' => $uno->paquete_id, 'estado' => $uno->avisados > 0 ? 'pago_avisado' : 'pedido', 'folio' => null, 'venta_id' => null, 'origen' => 'portal', 'copia_autorizada' => false,
            ]]),
        ])->groupBy(0)->map(fn (Collection $suyos): array => $suyos->pluck(1)->all());
    }

    public function copiaVendedor(Request $request): JsonResponse
    {
        $actor = $request->user();
        $this->autorizar($actor, ['vendedor']);
        Gate::authorize('viewAny', Paquete::class);

        return DB::transaction(function () use ($actor): JsonResponse {
            $hoy = Evento::fechaOperativa();
            $ceremonias = $this->ordenarCeremonias($this->datosCeremonia($actor)
                ->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy))->limit(101)->get();
            $inscripciones = $this->datosInscripcion($this->ambitoInscripciones($actor))
                ->where('evento.fecha', '>=', $hoy)->orderByDesc('registro.id')->limit(1001)->get();
            $paquetes = Paquete::query()->where('activo', true)
                ->when(Paquete::papeleraDisponible(), fn ($filas) => $filas->whereNull('retirado_en'))
                ->orderBy('id')->limit(251)->get(['id', 'referencia', 'nombre', 'precio', 'revision', 'componentes', 'activo']);

            abort_if($ceremonias->count() > 100 || $inscripciones->count() > 1000 || $paquetes->count() > 250,
                422, 'La programación o el catálogo exceden el límite de la copia local.');

            return $this->respuesta([
                'cuenta' => $actor->id,
                'version' => 1,
                'ambito' => 'programacion-activa',
                'ceremonias' => $ceremonias->map(fn (object $fila) => $this->estadoCeremonia($fila, $hoy)),
                'inscripciones' => $inscripciones->map(fn (object $fila) => $this->presentarInscripcion($fila)),
                'paquetes' => $paquetes->map(fn (Paquete $paquete) => [
                    'id' => (string) $paquete->id,
                    'referencia' => $paquete->referencia,
                    'nombre' => $paquete->nombre,
                    'precio' => $paquete->precio,
                    'revision' => $paquete->revision,
                    'componentes' => $paquete->componentes ?? [],
                    'activo' => $paquete->activo,
                    'moneda' => 'COP',
                ]),
            ]);
        });
    }

    public function ceremonias(Request $request): JsonResponse
    {
        $consulta = $this->datosCeremonia($request->user());
        $datos = $request->validate([
            'buscar' => ['sometimes', 'string', 'max:150'],
            'institucion_id' => ['sometimes', 'integer', 'min:1'],
            'programacion' => ['sometimes', 'in:activa,historica,proxima,pasada'],
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'por_pagina' => ['sometimes', 'integer', 'in:3,10,25'],
            'opciones' => ['sometimes', 'boolean'],
            'con_compra' => ['sometimes', 'boolean'],
        ]) + $this->filtros($request);
        $ahora = now('America/Bogota');
        $hoy = $ahora->toDateString();
        $programacion = $datos['programacion'] ?? 'activa';
        if ($programacion === 'historica') {
            $consulta->where(fn (Builder $eventos) => $eventos->whereNotNull('evento.cancelado_en')->orWhere('evento.fecha', '<', $hoy));
        } elseif ($programacion === 'pasada') {
            $consulta->whereNull('evento.cancelado_en')->where('evento.fecha', '<', $hoy);
        } else {
            $consulta->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy);
            if ($programacion === 'proxima') {
                $this->proximas($consulta, $ahora);
            }
        }
        $opciones = $request->boolean('opciones') ? $this->opcionesInstitucion($consulta) : null;
        if ($request->boolean('con_compra')) {
            $actor = $request->user();
            $consulta->selectSub(DB::table('registros as compra')->whereColumn('compra.ceremonia_id', 'ceremonia.id')
                ->where(fn (Builder $ambito) => AmbitoComercial::restringir($ambito, $actor, 'compra.id', 'compra.ceremonia_id'))
                ->whereExists(fn (Builder $ventas) => $ventas->selectRaw('1')->from('ventas')->whereColumn('ventas.registro_id', 'compra.id')->whereNull('ventas.anulada_en'))
                ->selectRaw('count(*)'), 'con_compra');
        }
        $this->filtrarInstitucion($consulta, $datos);
        foreach (['desde' => '>=', 'hasta' => '<='] as $campo => $operador) {
            if (isset($datos[$campo])) {
                $consulta->where('evento.fecha', $operador, $datos[$campo]);
            }
        }
        $this->buscarEn($consulta, $datos, ['ceremonia.nombre', 'institucion.nombre', 'sede.nombre']);
        $pagina = $this->ordenarCeremonias($consulta, in_array($programacion, ['historica', 'pasada'], true) ? 'desc' : 'asc')
            ->paginate((int) ($datos['por_pagina'] ?? 25))->through(fn (object $fila) => $this->estadoCeremonia($fila, $hoy))->toArray();
        if ($opciones !== null) {
            $pagina['opciones'] = ['instituciones' => $opciones];
        }

        return $this->respuesta($pagina);
    }

    public function ceremonia(Request $request, string $ceremonia): JsonResponse
    {
        $fila = $this->datosCeremonia($request->user())->where('ceremonia.id', $ceremonia)->firstOrFail();

        return $this->respuesta($this->estadoCeremonia($fila, Evento::fechaOperativa()));
    }

    private function ambitoInscripciones(User $actor): Builder
    {
        $this->autorizar($actor, ['vendedor']);
        $consulta = DB::table('registros as registro')
            ->join('ceremonias as ceremonia', 'registro.ceremonia_id', '=', 'ceremonia.id')
            ->join('eventos as evento', 'ceremonia.evento_id', '=', 'evento.id')
            ->join('instituciones as institucion', 'evento.institucion_id', '=', 'institucion.id')
            ->leftJoin('sedes as sede', 'evento.sede_id', '=', 'sede.id')
            ->whereNull('evento.cancelado_en');
        AmbitoComercial::restringir($consulta, $actor);

        return $consulta;
    }

    private function datosInscripcion(Builder $consulta): Builder
    {
        $consulta = $consulta->join('graduandos as graduando', 'registro.graduando_id', '=', 'graduando.id')->select([
            'registro.id', 'graduando.nombre_completo as nombre', 'ceremonia.nombre as ceremonia',
            'ceremonia.id as ceremonia_id', 'institucion.id as institucion_id', 'institucion.nombre as institucion',
            'sede.nombre as sede', 'evento.fecha', 'ceremonia.hora', 'registro.programa_academico as programa',
        ]);
        if (Schema::hasColumn('registros', 'comercializable')) {
            $consulta->addSelect('registro.origen_operativo', 'registro.revision_operativa', 'registro.comercializable');
        }

        return $consulta;
    }

    private function datosCeremonia(User $actor): Builder
    {
        $this->autorizar($actor, ['vendedor']);
        $individuales = DB::table('asignaciones_comerciales as asignacion')
            ->join('registros as registro', 'asignacion.registro_id', '=', 'registro.id')
            ->where('asignacion.vendedor_id', $actor->id)->select('registro.ceremonia_id')->distinct();
        if (AmbitoComercial::porCeremoniaDisponible()) {
            $individuales->union(DB::table('autorizaciones_ceremonia')->where('vendedor_id', $actor->id)->select('ceremonia_id'));
        }
        $conteo = DB::table('registros as cuenta')->whereColumn('cuenta.ceremonia_id', 'ceremonia.id')
            ->where(fn (Builder $ambito) => AmbitoComercial::restringir($ambito, $actor, 'cuenta.id', 'cuenta.ceremonia_id'))
            ->selectRaw('count(*)');
        $lugarParticular = Ceremonia::disponeDeDatosParticulares() ? "NULLIF(ceremonia.lugar, '')" : 'NULL';
        $autorizacion = AmbitoComercial::porCeremoniaDisponible()
            ? "case when exists (select 1 from autorizaciones_ceremonia where ceremonia_id = ceremonia.id and vendedor_id = ?) then 'ceremonia' else 'individual' end"
            : "'individual'";

        return DB::query()->fromSub($individuales, 'autorizadas')
            ->join('ceremonias as ceremonia', 'autorizadas.ceremonia_id', '=', 'ceremonia.id')
            ->join('eventos as evento', 'ceremonia.evento_id', '=', 'evento.id')
            ->join('instituciones as institucion', 'evento.institucion_id', '=', 'institucion.id')
            ->leftJoin('sedes as sede', 'evento.sede_id', '=', 'sede.id')
            ->select('ceremonia.id', 'ceremonia.nombre', 'institucion.id as institucion_id', 'institucion.nombre as institucion',
                'sede.nombre as sede', 'evento.fecha', 'ceremonia.hora', 'evento.cancelado_en')
            ->selectRaw("COALESCE($lugarParticular, evento.lugar) as lugar, ($lugarParticular IS NOT NULL) as lugar_particular")
            ->selectSub($conteo, 'inscripciones_asignadas')
            ->selectRaw($autorizacion.' as autorizacion', AmbitoComercial::porCeremoniaDisponible() ? [$actor->id] : []);
    }

    private function presentarInscripcion(object $fila): object
    {
        if (property_exists($fila, 'comercializable')) {
            $fila->comercializable = (int) $fila->comercializable === 1;
        }

        return $fila;
    }

    private function buscarInscripcion(Builder $consulta, array $datos): void
    {
        if (! isset($datos['buscar'])) {
            return;
        }
        $buscar = $datos['buscar'];
        $patron = '%'.strtr($buscar, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $consulta->where(function (Builder $filas) use ($patron, $buscar): void {
            $filas->whereRaw("graduando.nombre_completo LIKE ? ESCAPE '!'", [$patron]);
            if (Schema::hasColumn('graduandos', 'nombres')) {
                $filas->orWhereRaw("graduando.nombres LIKE ? ESCAPE '!'", [$patron])
                    ->orWhereRaw("graduando.apellidos LIKE ? ESCAPE '!'", [$patron]);
            }
            if (preg_match('/\A[0-9]{1,30}\z/', $buscar) === 1) {
                $filas->orWhere('graduando.numero_documento', $buscar);
            }
        });
    }

    private function estadoCeremonia(object $fila, string $hoy): object
    {
        $fila->estado = (new Evento)->forceFill(['fecha' => $fila->fecha, 'cancelado_en' => $fila->cancelado_en])->estado($hoy);
        $fila->lugar_particular = (bool) $fila->lugar_particular;
        $fila->inscripciones_asignadas = (int) $fila->inscripciones_asignadas;
        unset($fila->cancelado_en);

        return $fila;
    }

    private function proximas(Builder $consulta, Carbon $ahora): Builder
    {
        return $consulta->where(fn (Builder $eventos) => $eventos->where('evento.fecha', '>', $ahora->toDateString())
            ->orWhere('ceremonia.hora', '>=', $ahora->toTimeString()));
    }

    private function ordenarCeremonias(Builder $consulta, string $direccion = 'asc'): Builder
    {
        return $consulta->orderBy('evento.fecha', $direccion)->orderByRaw('ceremonia.hora IS NULL')
            ->orderBy('ceremonia.hora')->orderBy('ceremonia.orden')->orderBy('ceremonia.id');
    }

    private function filtrarInstitucion(Builder $consulta, array $datos): Builder
    {
        return $consulta->when(isset($datos['institucion_id']), fn (Builder $filas) => $filas->where('institucion.id', $datos['institucion_id']));
    }

    private function opcionesInstitucion(Builder $consulta): Collection
    {
        return (clone $consulta)->select('institucion.id', 'institucion.nombre')
            ->distinct()->orderBy('institucion.nombre')->orderBy('institucion.id')->get();
    }

    private function buscarEn(Builder $consulta, array $datos, array $columnas): void
    {
        if (isset($datos['buscar'])) {
            $patron = '%'.strtr($datos['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(function (Builder $filas) use ($columnas, $patron): void {
                foreach ($columnas as $columna) {
                    $filas->orWhereRaw("$columna LIKE ? ESCAPE '!'", [$patron]);
                }
            });
        }
    }

    /** Coincidencia exacta con el folio de la venta. No busca recibos, cuentas ni UUID. */
    private function filtrarFolio(Builder $consulta, array $entrada): void
    {
        if (isset($entrada['folio'])) {
            $consulta->where('ventas.folio', FolioVenta::interpretar($entrada['folio']));
        }
    }

    private function conImportes(Builder $consulta): Builder
    {
        return $consulta->selectRaw('CAST(COALESCE(pagos.abonado,0) AS CHAR) abonado_cop,
            CAST(COALESCE(pagos.confirmado,0) AS CHAR) recaudado_cop,
            CAST(COALESCE(pagos.abonado,0) - COALESCE(pagos.confirmado,0) AS CHAR) por_verificar_cop,
            CAST(ventas.precio_cop - COALESCE(pagos.confirmado,0) AS CHAR) saldo_cop,
            CAST(ventas.precio_cop - COALESCE(pagos.abonado,0) AS CHAR) maximo_cop,
            cancelada.registro_id IS NOT NULL AS cancelada');
    }

    private function incluirAutoria(Builder $consulta, User $actor): void
    {
        $this->autorizar($actor, ['administrador', 'finanzas']);
        // El rol de hoy describe el estado de la cuenta. Nunca determina la autoría.
        // Una venta del portal no tiene vendedor: se conserva y se nombra «Portal».
        $consulta->leftJoin('users as autor', 'autor.id', '=', 'ventas.vendedor_id')
            ->selectRaw(self::AUTOR.' as vendedor')->addSelect('autor.activa as cuenta_activa', 'ventas.origen')
            ->selectSub(DB::table('rol_user')->join('roles', 'roles.id', '=', 'rol_user.rol_id')
                ->whereColumn('rol_user.user_id', 'autor.id')->where('roles.codigo', 'vendedor')
                ->selectRaw('COUNT(*)'), 'rol_vendedor');
    }

    public function index(Request $request): JsonResponse
    {
        $entrada = $request->validate([
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'atencion' => ['sometimes', 'in:saldo-pendiente,por-cobrar,abonos-por-confirmar,pagada,en-canceladas,anuladas'],
            'buscar' => ['sometimes', 'string', 'max:150'],
            'institucion_id' => ['sometimes', 'integer', 'min:1'],
            'ceremonia_id' => ['sometimes', 'integer', 'min:1'],
            'opciones' => ['sometimes', 'boolean'],
            'propias' => ['sometimes', 'boolean'],
            'historial' => ['sometimes', 'boolean', 'prohibits:propias'],
            'vendedor' => ['sometimes', 'string', 'max:150'],
            'vendedor_id' => ['sometimes', 'integer', 'min:1'],
            'folio' => ['sometimes', 'string', 'max:13', 'regex:'.FolioVenta::PATRON],
            'por_pagina' => ['sometimes', 'integer', 'in:10,25'],
        ]);
        $propias = $request->boolean('propias');
        $consulta = $this->consultar($request->user(), $this->filtros($request), $propias, ($entrada['atencion'] ?? null) === 'anuladas');
        $this->filtrarFolio($consulta, $entrada);
        $opciones = null;
        $consulta->select('ventas.id', 'ventas.registro_id', 'ventas.nombre_paquete', 'ventas.created_at', 'ventas.anulada_en', 'ventas.motivo_anulacion')
            ->selectRaw('CAST(ventas.precio_cop AS CHAR) precio_cop')
            ->selectRaw(FolioVenta::sql('ventas.folio').' as folio');
        if ($request->boolean('historial')) {
            $this->incluirAutoria($consulta, $request->user());
            $consulta->addSelect('ventas.vendedor_id');
            $this->buscarEn($consulta, ['buscar' => $entrada['vendedor'] ?? null], [self::AUTOR]);
            if (isset($entrada['vendedor_id'])) {
                $consulta->where('ventas.vendedor_id', $entrada['vendedor_id']);
            }
            $consulta->leftJoin('registros as inscripcion', 'inscripcion.id', '=', 'ventas.registro_id')
                ->leftJoin('graduandos as persona', 'persona.id', '=', 'inscripcion.graduando_id')
                ->leftJoin('ceremonias as suya', 'suya.id', '=', 'inscripcion.ceremonia_id')
                ->addSelect('persona.nombre_completo as nombre', 'suya.nombre as ceremonia')
                ->selectRaw(CelularDeGraduando::sql('persona').' as celular');
            $this->buscarEn($consulta, $entrada, ['persona.nombre_completo']);
        } elseif ($propias) {
            $ambito = $this->ambitoInscripciones($request->user());
            if ($request->boolean('opciones')) {
                $opciones = $this->opcionesInscripcion(clone $ambito, $entrada, $request->user());
            }
            $consulta->leftJoinSub($this->datosInscripcion($ambito), 'persona', 'persona.id', '=', 'ventas.registro_id')
                ->addSelect('persona.nombre', 'persona.institucion', 'persona.ceremonia', 'persona.fecha')
                ->leftJoin('registros as suyo', 'suyo.id', '=', 'ventas.registro_id')->leftJoin('graduandos as comprador', 'comprador.id', '=', 'suyo.graduando_id')
                ->selectRaw(CelularDeGraduando::sql('comprador').' as celular');
            $this->buscarVentas($consulta, $entrada);
            foreach (['institucion_id', 'ceremonia_id'] as $campo) {
                if (isset($entrada[$campo])) {
                    $consulta->where('persona.'.$campo, $entrada[$campo]);
                }
            }
        }
        match ($entrada['atencion'] ?? null) {
            'saldo-pendiente' => $consulta->whereNull('cancelada.registro_id')->whereRaw('ventas.precio_cop > COALESCE(pagos.confirmado, 0)'),
            // Lo que todavía no ha pagado: un pago que Finanzas aún no confirma ya no se vuelve a cobrar.
            'por-cobrar' => $consulta->whereNull('cancelada.registro_id')->whereRaw('ventas.precio_cop > COALESCE(pagos.abonado, 0)'),
            'en-canceladas' => $consulta->whereNotNull('cancelada.registro_id')->whereRaw('ventas.precio_cop > COALESCE(pagos.confirmado, 0)'),
            'pagada' => $consulta->whereRaw('ventas.precio_cop = COALESCE(pagos.confirmado, 0)'),
            'abonos-por-confirmar' => $consulta->whereRaw('pagos.abonado > pagos.confirmado'),
            default => null,
        };
        $pagina = $this->conImportes($consulta)->orderByDesc('ventas.created_at')->orderByDesc('ventas.id')->paginate((int) ($entrada['por_pagina'] ?? 25));
        // * Con llaves: each() se detiene si la función devuelve false.
        $pagina->getCollection()->each(function (object $fila): void {
            $fila->cancelada = (bool) $fila->cancelada;
        });
        $this->adjuntarResumenLineas($pagina->getCollection());
        $arreglo = $pagina->toArray();
        if ($opciones !== null) {
            $arreglo['opciones'] = $opciones;
        }

        return $this->respuesta($arreglo);
    }

    public function recibos(Request $request): JsonResponse
    {
        $entrada = $request->validate([
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'buscar' => ['sometimes', 'string', 'max:150'],
            'estado' => ['sometimes', 'in:por-verificar,confirmado'],
            'desde' => ['sometimes', 'date_format:Y-m-d'],
            'hasta' => ['sometimes', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
            'propias' => ['sometimes', 'boolean'],
            'folio' => ['sometimes', 'string', 'max:13', 'regex:'.FolioVenta::PATRON],
            'por_pagina' => ['sometimes', 'integer', 'in:10,25,50'],
            'vendedor_id' => ['sometimes', 'integer', 'min:1'],
            'medio' => ['sometimes', 'string', 'max:50'],
            'novedad' => ['sometimes', 'boolean'],
            'orden' => ['sometimes', 'in:antiguos'],
            // Las fechas pueden ser las del día en que Finanzas confirmó, para que sumen lo mismo que Cuentas.
            'por_fecha' => ['sometimes', 'in:confirmacion'],
        ]);
        $actor = $request->user();
        $propias = $request->boolean('propias');
        $consulta = $this->ventasVisibles($actor, $propias)
            ->join('abonos', 'ventas.id', '=', 'abonos.venta_id');
        $this->filtrarFolio($consulta, $entrada);
        if (isset($entrada['vendedor_id'])) {
            $consulta->where('abonos.registrado_por', $entrada['vendedor_id']);
        }
        if (isset($entrada['medio'])) {
            $consulta->where('abonos.medio', $entrada['medio']);
        }
        if (isset($entrada['novedad'])) {
            $request->boolean('novedad') ? $consulta->whereNotNull('abonos.novedad') : $consulta->whereNull('abonos.novedad');
        }
        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $signo) {
            if (isset($entrada[$campo])) {
                $fecha = Carbon::parse($entrada[$campo], 'America/Bogota')->startOfDay();
                $consulta->where(isset($entrada['por_fecha']) ? 'abonos.confirmado_en' : 'abonos.created_at', $signo, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }
        match ($entrada['estado'] ?? null) {
            'por-verificar' => $consulta->whereNull('abonos.confirmado_en'),
            'confirmado' => $consulta->whereNotNull('abonos.confirmado_en'),
            default => null,
        };
        $consulta->leftJoin('registros', 'registros.id', '=', 'ventas.registro_id')
            ->leftJoin('graduandos', 'graduandos.id', '=', 'registros.graduando_id')
            ->leftJoin('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id');
        $this->buscarEn($consulta, $entrada, ['graduandos.nombre_completo', 'abonos.referencia_fisica', 'abonos.serie']);
        $consulta->leftJoin('users as vendedor_venta', 'vendedor_venta.id', '=', 'ventas.vendedor_id');
        $consulta->select(
            'abonos.id', 'abonos.venta_id', 'abonos.serie', 'abonos.referencia_fisica', 'abonos.medio',
            'abonos.created_at', 'abonos.confirmado_en', 'abonos.registrado_por', 'abonos.novedad', 'abonos.parte', 'abonos.partes',
            'graduandos.nombre_completo as nombre', 'ceremonias.nombre as ceremonia',
        )->selectRaw(CelularDeGraduando::sql().' as celular')
            ->selectRaw('CAST((SELECT SUM(mismo.importe_cop) FROM abonos mismo WHERE mismo.serie = abonos.serie AND mismo.referencia_fisica = abonos.referencia_fisica) AS CHAR) recibo_total_cop')
            ->selectRaw("CASE WHEN ventas.origen = 'portal' THEN 'Portal' ELSE vendedor_venta.name END as vendedor")
            ->selectRaw('CAST(abonos.importe_cop AS CHAR) importe_cop')
            ->selectRaw(FolioVenta::sql('ventas.folio').' as folio');
        if (Schema::hasTable('lineas_venta')) {
            $consulta->selectSub(DB::table('lineas_venta')->selectRaw('COUNT(*)')->whereColumn('lineas_venta.venta_id', 'ventas.id'), 'lineas_total');
        } else {
            $consulta->selectRaw('1 as lineas_total');
        }
        isset($entrada['orden']) ? $consulta->orderBy('abonos.created_at')->orderBy('abonos.id') : $consulta->orderByDesc('abonos.created_at')->orderByDesc('abonos.id');
        $pagina = $consulta->paginate((int) ($entrada['por_pagina'] ?? 25));
        $pagina->setCollection($pagina->getCollection()->map(function (object $fila): object {
            $fila->importe_cop = $this->textoEntero($fila->importe_cop);
            $fila->recibo_total_cop = $this->textoEntero($fila->recibo_total_cop);
            $fila->lineas_total = (int) $fila->lineas_total;

            return $fila;
        }));

        return $this->respuesta($pagina);
    }

    /** Lo que falta por confirmar, según quién lo recibió y cómo le pagaron. Así se compara de una vez con lo que entregó. */
    public function recaudosPorVendedor(Request $request): JsonResponse
    {
        $this->autorizar($request->user(), ['finanzas']);
        $filas = DB::table('abonos')->join('users', 'users.id', '=', 'abonos.registrado_por')->whereNull('abonos.confirmado_en')->whereNull('abonos.novedad')
            ->groupBy('abonos.registrado_por', 'users.name', 'abonos.medio')->orderBy('users.name')->orderBy('abonos.medio')
            ->selectRaw('abonos.registrado_por vendedor_id, users.name vendedor, abonos.medio, COUNT(*) recibos, CAST(SUM(abonos.importe_cop) AS CHAR) importe_cop,
                MIN(abonos.created_at) desde')->get();

        return $this->respuesta(['data' => $filas->map(fn (object $fila): array => [
            'vendedor_id' => (int) $fila->vendedor_id, 'vendedor' => $fila->vendedor, 'medio' => $fila->medio, 'recibos' => (int) $fila->recibos,
            'importe_cop' => $this->textoEntero($fila->importe_cop), 'desde' => $fila->desde,
        ])->all()]);
    }

    public function informe(Request $request): JsonResponse
    {
        $this->autorizar($request->user(), ['administrador', 'finanzas']);
        $filtros = $this->filtros($request);

        return DB::transaction(function () use ($request, $filtros): JsonResponse {
            $consulta = $this->consultar($request->user(), $filtros)->select('ventas.id', 'ventas.nombre_paquete', 'ventas.created_at')
                ->selectRaw('CAST(precio_cop AS CHAR) precio_cop')
                ->selectRaw(FolioVenta::sql('ventas.folio').' as folio');
            $filas = $this->conImportes($consulta)
                ->orderBy('ventas.created_at')->orderBy('ventas.id')->limit(1001)->get();
            abort_if($filas->count() > 1000, 422, 'Acota la consulta a un máximo de 1000 ventas por archivo.');
            $nombres = $this->nombresPorVenta($filas->pluck('id'));

            return $this->respuesta([
                'generado_en' => now('America/Bogota')->toIso8601String(),
                'filtros' => (object) $filtros,
                'totales' => $this->agregado($request->user(), $filtros),
                'filas' => $filas->map(fn (object $fila): array => [
                    'id' => $fila->id,
                    'folio' => $fila->folio,
                    'paquete' => ($nombres->get($fila->id) ?? null) ? implode(' · ', $nombres->get($fila->id)) : $fila->nombre_paquete,
                    'lineas_total' => count($nombres->get($fila->id, [$fila->nombre_paquete])),
                    'precio_cop' => $this->textoEntero($fila->precio_cop),
                    'abonado_cop' => $this->textoEntero($fila->abonado_cop),
                    'recaudado_cop' => $this->textoEntero($fila->recaudado_cop),
                    'por_verificar_cop' => $this->textoEntero($fila->por_verificar_cop),
                    'saldo_cop' => $this->textoEntero($fila->saldo_cop),
                    'cancelada' => (bool) $fila->cancelada,
                    'maximo_cop' => $this->textoEntero($fila->maximo_cop),
                    'registrada_en' => $fila->created_at,
                ])->values(),
            ]);
        });
    }

    public function show(Request $request, string $venta): JsonResponse
    {
        $entrada = $request->validate([
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'atencion' => ['sometimes', 'in:abonos-por-confirmar'],
            'abono_id' => ['sometimes', 'uuid', 'prohibits:page,atencion,propias'],
            'propias' => ['sometimes', 'boolean'],
            'historial' => ['sometimes', 'boolean', 'prohibits:propias'],
        ]);

        if (isset($entrada['abono_id'])) {
            $this->autorizar($request->user(), ['finanzas']);
            abort_unless($request->boolean('historial'), 422);
        }

        return DB::transaction(fn () => $this->detalle($request, $venta, $entrada));
    }

    private function detalle(Request $request, string $venta, array $entrada): JsonResponse
    {
        $consulta = $this->ventasVisibles($request->user(), $request->boolean('propias'), null)->where('ventas.id', $venta)
            ->leftJoinSub($this->importesPorVenta(), 'pagos', 'pagos.venta_id', '=', 'ventas.id')
            ->select('ventas.*');
        $this->unirCanceladas($consulta);
        $historial = $request->boolean('historial');
        if ($historial) {
            $this->incluirAutoria($consulta, $request->user());
        }
        $fila = $this->conImportes($consulta)->firstOrFail();
        if (! isset($entrada['abono_id']) && $request->user()->roles()->where('codigo', 'vendedor')->exists() && $fila->vendedor_id === $request->user()->id) {
            $fila->inscripcion = $this->datosInscripcion($this->ambitoInscripciones($request->user()))
                ->where('registro.id', $fila->registro_id)->first();
        }
        $persona = DB::table('registros')->where('registros.id', $fila->registro_id)
            ->leftJoin('graduandos', 'graduandos.id', '=', 'registros.graduando_id')
            ->leftJoin('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')
            ->select('graduandos.nombre_completo as nombre', 'ceremonias.nombre as ceremonia')->selectRaw(CelularDeGraduando::sql().' as celular')->first();
        $fila->nombre = $persona?->nombre;
        $fila->ceremonia = $persona?->ceremonia;
        $fila->celular = $persona?->celular;
        $fila->anulada_por = $fila->anulada_por === null ? null : DB::table('users')->where('id', $fila->anulada_por)->value('name');
        $fila->cancelada = (bool) $fila->cancelada;
        $fila->folio = FolioVenta::legible(isset($fila->folio) ? (int) $fila->folio : null);
        $fila->componentes = json_decode($fila->componentes, true, flags: JSON_THROW_ON_ERROR);
        $fila->precio_cop = $this->textoEntero($fila->precio_cop);
        $fila->lineas = $this->lineasDeVenta($venta, $fila);
        $fila->lineas_total = count($fila->lineas);
        $fila->pago_reportado = $this->pagosReportados([$venta])->get($venta);
        $this->incluirMinimo($fila);
        if ($historial) {
            $copias = DB::table('autorizaciones_de_copia')->join('users', 'users.id', '=', 'autorizaciones_de_copia.actor_id')->where('registro_id', $fila->registro_id)
                ->whereIn('paquete_id', array_column($fila->lineas, 'paquete_id'))->orderByDesc('autorizaciones_de_copia.id')->get(['paquete_id', 'motivo', 'users.name as por', 'autorizaciones_de_copia.created_at as en', 'pendiente']);
            $fila->copias_autorizadas = $copias->map(fn (object $una): array => ['paquete_id' => (int) $una->paquete_id, 'motivo' => $una->motivo, 'por' => $una->por, 'en' => $una->en, 'usada' => $una->pendiente === null])->all();
        }
        $recibos = DB::table('abonos')->where('venta_id', $venta)
            ->when(isset($entrada['atencion']), fn (Builder $recibos) => $recibos->whereNull('confirmado_en'))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->select('id', 'serie', 'referencia_fisica', 'medio', 'created_at', 'confirmado_en', 'confirmado_por', 'registrado_por', 'novedad', 'parte', 'partes')
            ->selectRaw('CAST(importe_cop AS CHAR) importe_cop');
        if ($historial) {
            foreach (['registrado_por' => 'registrador', 'confirmado_por' => 'confirmador'] as $campo => $nombre) {
                $recibos->selectSub(DB::table('users')->select('name')->whereColumn('users.id', 'abonos.'.$campo), $nombre);
            }
        }
        if (isset($entrada['abono_id'])) {
            $recibos->where('abonos.id', $entrada['abono_id']);
        }
        $fila->recibos = $recibos->paginate(25);
        abort_if(isset($entrada['abono_id']) && $fila->recibos->isEmpty(), 404);
        $fila->recibos->setCollection($fila->recibos->getCollection()->map(function (object $recibo): object {
            $recibo->importe_cop = $this->textoEntero($recibo->importe_cop);

            return $recibo;
        }));

        return $this->respuesta($fila);
    }

    public function operar(Request $request, ?string $venta = null, ?string $abono = null): JsonResponse
    {
        $accion = $abono ? 'confirmar' : ($venta ? 'abonar' : 'vender');
        $roles = [$abono ? 'finanzas' : 'vendedor'];
        $this->autorizar($request->user(), $roles);
        $reglas = ['operation_id' => ['required', 'uuid']];
        if ($accion === 'vender') {
            $reglas += [
                'registro_id' => ['required', 'integer', 'min:1'],
                'lineas' => ['sometimes', 'array', 'min:1', 'max:20', 'prohibits:paquete_id,revision_paquete'],
                'lineas.*' => ['array:paquete_id,revision_paquete'],
                'lineas.*.paquete_id' => ['required', 'integer', 'min:1', 'distinct'],
                'lineas.*.revision_paquete' => ['required', 'integer', 'min:1'],
                'paquete_id' => ['required_without:lineas', 'integer', 'min:1'],
                'revision_paquete' => ['required_without:lineas', 'integer', 'min:1'],
            ];
        } elseif ($accion === 'abonar') {
            $reglas += [
                'importe_cop' => ['required', 'string', 'regex:/\A[1-9][0-9]{0,9}\z/'],
                'serie' => ['required', 'string', 'max:40'],
                'referencia_fisica' => ['required', 'string', 'max:64'],
                'medio' => ['required', 'string', 'max:50'],
                // Un solo recibo que paga las compras de varias personas: cada compra registra su parte.
                'parte' => ['sometimes', 'integer', 'min:1', 'lte:partes', 'required_with:partes'],
                'partes' => ['sometimes', 'integer', 'between:2,20', 'required_with:parte'],
            ];
        }
        $entrada = $request->all();
        if ($abono && $request->query->has('cuenta_finanzas')) {
            // El middleware contrasta este parámetro con la sesión. El cuerpo sigue siendo solo operation_id.
            $cuerpo = $request->isJson() ? $request->json() : $request->request;
            abort_if($cuerpo->has('cuenta_finanzas'), 422);
            unset($entrada['cuenta_finanzas']);
        }
        $datos = validator($entrada, $reglas)->validate();
        abort_if(array_diff_key($entrada, $reglas) !== [], 422);
        if ($accion === 'abonar') {
            $this->exigirImporte((string) $datos['importe_cop']);
        }
        $huella = hash('sha256', json_encode([$accion, $venta, $abono, $datos], JSON_THROW_ON_ERROR));

        try {
            return DB::transaction(function () use ($request, $datos, $venta, $abono, $roles, $accion, $huella): JsonResponse {
                $actor = User::lockForUpdate()->findOrFail($request->user()->id);
                abort_unless($actor->version_sesion === $request->user()->version_sesion, 401);
                $this->autorizar($actor, $roles);
                if ($accion === 'vender') {
                    AmbitoComercial::bloquearVendible($actor, (int) $datos['registro_id']);
                } else {
                    $propia = fn () => DB::table('ventas')->where('id', $venta)->when($accion === 'abonar', fn (Builder $consulta) => $this->limitarAlVendedor($consulta, $actor));
                    if ($accion === 'abonar') {
                        // * Primero la inscripción y después la venta, igual que al vender.
                        AmbitoComercial::bloquearVendible($actor, (int) $propia()->firstOrFail()->registro_id);
                    }
                    $fila = $propia()->lockForUpdate()->firstOrFail();
                }
                $previa = DB::table('operaciones_comerciales')->where('actor_id', $actor->id)->where('operation_id', $datos['operation_id'])->first();
                if ($previa) {
                    abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');

                    return $this->respuesta(json_decode($previa->resultado), $abono ? 200 : 201);
                }

                $constancia = [];
                if ($accion === 'vender') {
                    abort_unless(config('catalogo.habilitado'), 503);
                    abort_unless(Schema::hasTable('lineas_venta'), 503, 'La venta con líneas todavía no está disponible.');
                    $venta = (string) Str::uuid();
                    $cerrados = $this->registrarVenta($venta, $actor, (int) $datos['registro_id'], $this->lineasPedidas($datos));
                    if ($cerrados > 0) {
                        $constancia = ['pedidos_cerrados' => $cerrados];
                    }
                } elseif ($accion === 'abonar') {
                    abort_if($fila->anulada_en !== null, 409, 'Esta venta fue anulada.');
                    $regla = new ReglaDePago((int) $fila->precio_cop, (int) DB::table('abonos')->where('venta_id', $venta)->lockForUpdate()->sum('importe_cop'));
                    if (($rechazo = $regla->rechazo((int) $datos['importe_cop'])) !== null) {
                        throw ValidationException::withMessages(['importe_cop' => $rechazo]);
                    }
                    $this->exigirReciboLibre($actor, $datos);
                    $abono = (string) Str::uuid();
                    DB::table('abonos')->insert(['id' => $abono, 'venta_id' => $venta, 'registrado_por' => $actor->id,
                        'serie' => $datos['serie'], 'referencia_fisica' => $datos['referencia_fisica'], 'medio' => $datos['medio'],
                        'parte' => $datos['parte'] ?? 1, 'partes' => $datos['partes'] ?? 1, 'importe_cop' => $datos['importe_cop'], 'created_at' => now()]);
                } else {
                    $recibo = DB::table('abonos')->where('venta_id', $venta)->where('id', $abono)->lockForUpdate()->firstOrFail();
                    abort_if((int) $recibo->registrado_por === $actor->id, 403, 'Otra persona debe confirmar este recaudo.');
                    abort_if($recibo->confirmado_en !== null, 409);
                    $instante = Recaudos::confirmar($recibo, $actor);
                    $constancia = [
                        'operation_id' => $datos['operation_id'],
                        'importe_cop' => $this->textoEntero($recibo->importe_cop),
                        'confirmado_por' => $actor->id,
                        'confirmado_en' => $instante->toIso8601String(),
                    ];
                }
                $resultado = ['venta_id' => $venta, 'abono_id' => $abono, 'accion' => $accion];
                DB::table('operaciones_comerciales')->insert($resultado + ['actor_id' => $actor->id, 'operation_id' => $datos['operation_id'],
                    'huella' => $huella, 'resultado' => json_encode($resultado + $constancia, JSON_THROW_ON_ERROR), 'created_at' => now()]);

                return $this->respuesta($resultado + $constancia, $accion === 'confirmar' ? 200 : 201);
            }, 3);
        } catch (UniqueConstraintViolationException) {
            // El bloqueo del actor serializa reintentos. Nunca devolver resultados fuera de la autorización transaccional.
            abort(409, 'La referencia comercial ya está registrada.');
        }
    }

    /** @return array<string, int|string> */
    private function agregado(User $actor, array $filtros, bool $propias = false, bool $conPendientes = false): array
    {
        $consulta = $this->consultar($actor, $filtros, $propias)->selectRaw('COUNT(*) operaciones,
            COUNT(CASE WHEN precio_cop = COALESCE(confirmado,0) THEN 1 END) completas,
            COUNT(CASE WHEN precio_cop > COALESCE(confirmado,0) AND cancelada.registro_id IS NULL THEN 1 END) pendientes,
            COUNT(CASE WHEN precio_cop > COALESCE(confirmado,0) AND cancelada.registro_id IS NOT NULL THEN 1 END) canceladas,
            CAST(COALESCE(SUM(precio_cop),0) AS CHAR) vendido_cop,
            CAST(COALESCE(SUM(abonado),0) AS CHAR) abonado_cop,
            CAST(COALESCE(SUM(confirmado),0) AS CHAR) recaudado_cop,
            CAST(COALESCE(SUM(CASE WHEN cancelada.registro_id IS NULL THEN precio_cop - COALESCE(confirmado,0) END),0) AS CHAR) saldo_cop,
            CAST(COALESCE(SUM(CASE WHEN cancelada.registro_id IS NOT NULL THEN precio_cop - COALESCE(confirmado,0) END),0) AS CHAR) saldo_cancelado_cop');
        if ($propias || $conPendientes) {
            $consulta->selectRaw('COUNT(CASE WHEN abonado > confirmado THEN 1 END) ventas_por_verificar,
                COUNT(CASE WHEN cancelada.registro_id IS NULL AND precio_cop > COALESCE(abonado,0) THEN 1 END) por_cobrar,
                COALESCE(SUM(pagos.por_confirmar),0) abonos_por_verificar,
                CAST(COALESCE(SUM(abonado - confirmado),0) AS CHAR) por_verificar_cop,
                CAST(COALESCE(SUM(CASE WHEN cancelada.registro_id IS NULL THEN precio_cop - COALESCE(abonado,0) END),0) AS CHAR) maximo_cop');
        }
        $fila = $consulta->first();

        $totales = [
            'operaciones' => (int) $fila->operaciones,
            'completas' => (int) $fila->completas,
            'pendientes' => (int) $fila->pendientes,
            'canceladas' => (int) $fila->canceladas,
            'vendido_cop' => $this->textoEntero($fila->vendido_cop),
            'abonado_cop' => $this->textoEntero($fila->abonado_cop),
            'recaudado_cop' => $this->textoEntero($fila->recaudado_cop),
            'saldo_cop' => $this->textoEntero($fila->saldo_cop),
            'saldo_cancelado_cop' => $this->textoEntero($fila->saldo_cancelado_cop),
        ];

        return ($propias || $conPendientes) ? $totales + [
            'ventas_por_verificar' => (int) $fila->ventas_por_verificar,
            'por_cobrar' => (int) $fila->por_cobrar,
            'abonos_por_verificar' => (int) $fila->abonos_por_verificar,
            'por_verificar_cop' => $this->textoEntero($fila->por_verificar_cop),
            'maximo_cop' => $this->textoEntero($fila->maximo_cop),
        ] : $totales;
    }

    private function buscarVentas(Builder $consulta, array $datos): void
    {
        if (! isset($datos['buscar'])) {
            return;
        }
        $patron = '%'.strtr($datos['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $consulta->where(function (Builder $filas) use ($patron): void {
            $filas->whereRaw("persona.nombre LIKE ? ESCAPE '!'", [$patron]);
            if (Schema::hasTable('lineas_venta')) {
                $filas->orWhereExists(function (Builder $lineas) use ($patron): void {
                    $lineas->selectRaw('1')->from('lineas_venta')->whereColumn('lineas_venta.venta_id', 'ventas.id')
                        ->where(function (Builder $nombres) use ($patron): void {
                            $nombres->whereRaw("lineas_venta.nombre_paquete LIKE ? ESCAPE '!'", [$patron])
                                ->orWhereRaw("lineas_venta.referencia LIKE ? ESCAPE '!'", [$patron]);
                        });
                });
            }
        });
    }

    private function adjuntarResumenLineas(Collection $filas): void
    {
        $grupos = $this->gruposDeLineas($filas->pluck('id'));
        $reportados = $this->pagosReportados($filas->pluck('id')->all());
        $filas->each(function (object $fila) use ($grupos, $reportados): void {
            $fila->pago_reportado = $reportados->get($fila->id);
            $this->incluirMinimo($fila);
            $lineas = $grupos->get($fila->id);
            $fila->lineas = $lineas ? $lineas->map(fn (object $linea): array => [
                'paquete_id' => (int) $linea->paquete_id,
                'referencia' => $linea->referencia,
                'nombre_paquete' => $linea->nombre_paquete,
                'precio_cop' => $this->textoEntero($linea->precio_cop),
            ])->values()->all() : [[
                'nombre_paquete' => $fila->nombre_paquete,
                'precio_cop' => $this->textoEntero($fila->precio_cop),
            ]];
            $fila->lineas_total = count($fila->lineas);
        });
    }

    /** Lo que la pantalla ofrece sale de la misma regla que lo recibe. */
    private function incluirMinimo(object $fila): void
    {
        $regla = new ReglaDePago((int) $fila->precio_cop, (int) $fila->abonado_cop);
        $fila->minimo_cop = (string) $regla->minimo;
        $fila->falta_cop = (string) $regla->falta;
    }

    /** Lo que el graduando avisó y Finanzas todavía no responde. Sirve para no registrarlo dos veces. No es un abono. @param list<string> $ids */
    private function pagosReportados(array $ids): Collection
    {
        return DB::table('reportes_de_pago')->whereIn('venta_id', $ids)->whereIn('estado', ReporteDePago::SIN_RESOLVER)->groupBy('venta_id')
            ->selectRaw('venta_id, COUNT(*) cantidad, CAST(SUM(importe_cop) AS CHAR) importe_cop')->get()->keyBy('venta_id')
            ->map(fn (object $fila): array => ['cantidad' => (int) $fila->cantidad, 'importe_cop' => $this->textoEntero($fila->importe_cop)]);
    }

    /** @param  Collection<int, mixed>  $ids */
    private function nombresPorVenta(Collection $ids): Collection
    {
        return $this->gruposDeLineas($ids)->map(fn (Collection $lineas) => $lineas->pluck('nombre_paquete')->all());
    }

    /** @param  Collection<int, mixed>  $ids */
    private function gruposDeLineas(Collection $ids): Collection
    {
        if ($ids->isEmpty() || ! Schema::hasTable('lineas_venta')) {
            return collect();
        }

        return DB::table('lineas_venta')->whereIn('venta_id', $ids->all())->orderBy('posicion')->orderBy('id')
            ->get(['venta_id', 'paquete_id', 'referencia', 'nombre_paquete', 'precio_cop'])->groupBy('venta_id');
    }

    /** @return list<array<string, mixed>> */
    private function lineasDeVenta(string $venta, object $encabezado): array
    {
        $filas = Schema::hasTable('lineas_venta')
            ? DB::table('lineas_venta')->where('venta_id', $venta)->orderBy('posicion')->orderBy('id')->get()
            : collect();
        if ($filas->isEmpty()) {
            return [[
                'posicion' => 1,
                'paquete_id' => (int) $encabezado->paquete_id,
                'revision_paquete' => (int) $encabezado->revision_paquete,
                'referencia' => $encabezado->referencia,
                'nombre_paquete' => $encabezado->nombre_paquete,
                'precio_cop' => $encabezado->precio_cop,
                'componentes' => $encabezado->componentes,
            ]];
        }

        return $filas->map(fn (object $linea): array => [
            'posicion' => (int) $linea->posicion,
            'paquete_id' => (int) $linea->paquete_id,
            'revision_paquete' => (int) $linea->revision_paquete,
            'referencia' => $linea->referencia,
            'nombre_paquete' => $linea->nombre_paquete,
            'precio_cop' => $this->textoEntero($linea->precio_cop),
            'componentes' => json_decode($linea->componentes, true, flags: JSON_THROW_ON_ERROR),
            'fotos_digitales' => $linea->fotos_digitales, 'fotos_impresas' => $linea->fotos_impresas,
        ])->all();
    }

    /** @return list<array{paquete_id: int, revision_paquete: int}> */
    private function lineasPedidas(array $datos): array
    {
        if (! isset($datos['lineas'])) {
            return [['paquete_id' => (int) $datos['paquete_id'], 'revision_paquete' => (int) $datos['revision_paquete']]];
        }
        $lineas = [];
        foreach ($datos['lineas'] as $linea) {
            $id = (int) $linea['paquete_id'];
            if (isset($lineas[$id])) {
                throw ValidationException::withMessages(['lineas' => 'Cada paquete se incluye una sola vez.']);
            }
            $lineas[$id] = ['paquete_id' => $id, 'revision_paquete' => (int) $linea['revision_paquete']];
        }

        return array_values($lineas);
    }

    /** @param  list<array{paquete_id: int, revision_paquete: int}>  $lineas */
    private function registrarVenta(string $venta, User $vendedor, int $registro, array $lineas): int
    {
        $registros = CompraUnica::bloquear($registro);
        $ids = array_column($lineas, 'paquete_id');
        $ordenados = $ids;
        sort($ordenados);
        $paquetes = Paquete::query()->lockForUpdate()->whereIn('id', $ordenados)->orderBy('id')->get()->keyBy('id');
        abort_unless($paquetes->count() === count($ordenados), 404);
        $total = 0;
        $filas = [];
        foreach ($lineas as $indice => $pedida) {
            $paquete = $paquetes->get($pedida['paquete_id']);
            abort_unless($paquete && $paquete->activo && $paquete->retirado_en === null, 409, 'Paquete no disponible.');
            abort_unless($paquete->revision === $pedida['revision_paquete'], 409, 'Cambió la revisión del paquete.');
            $precio = (int) $paquete->precio;
            abort_if($total > 4294967295 - $precio, 422, 'El total supera el límite del catálogo.');
            $total += $precio;
            $filas[] = [
                'venta_id' => $venta, 'posicion' => $indice + 1, 'paquete_id' => $paquete->id,
                'revision_paquete' => $paquete->revision, 'referencia' => $paquete->referencia,
                'nombre_paquete' => $paquete->nombre, 'precio_cop' => $precio,
                'componentes' => json_encode($paquete->componentes ?? [], JSON_THROW_ON_ERROR),
                'fotos_digitales' => $paquete->fotos_digitales, 'fotos_impresas' => $paquete->fotos_impresas,
            ];
        }
        $revision = CompraUnica::antesDeVender($vendedor, $registros, array_column($filas, 'nombre_paquete', 'paquete_id'));
        $primera = $filas[0];
        DB::table('ventas')->insert([
            'id' => $venta, 'folio' => FolioVenta::reservar(), 'vendedor_id' => $vendedor->id, 'registro_id' => $registro,
            'paquete_id' => $primera['paquete_id'], 'revision_paquete' => $primera['revision_paquete'],
            'referencia' => $primera['referencia'], 'nombre_paquete' => $primera['nombre_paquete'],
            'precio_cop' => $total, 'componentes' => $primera['componentes'], 'created_at' => now(),
        ]);
        DB::table('lineas_venta')->insert($filas);
        foreach ($revision['copias'] as $copia) {
            CompraUnica::usarCopia($copia, $venta);
        }

        return $revision['cerrados'];
    }

    /** Las partes de un mismo recibo coinciden en quién lo recibió, el medio y cuántas son. Cualquier otra repetición es un error. */
    private function exigirReciboLibre(User $actor, array $datos): void
    {
        $partes = (int) ($datos['partes'] ?? 1);
        $registradas = DB::table('abonos')->where('serie', $datos['serie'])->where('referencia_fisica', $datos['referencia_fisica'])
            ->when($partes > 1, fn (Builder $filas) => $filas->lockForUpdate())->get(['registrado_por', 'medio', 'parte', 'partes', 'confirmado_en']);
        foreach ($registradas as $otra) {
            abort_if($partes === 1 || (int) $otra->partes !== $partes || (int) $otra->parte === (int) $datos['parte'] || (int) $otra->registrado_por !== $actor->id
                || $otra->medio !== $datos['medio'], 409, 'La referencia comercial ya está registrada.');
        }
    }

    private function exigirImporte(string $valor): void
    {
        if (strlen($valor) === 10 && strcmp($valor, '4294967295') > 0) {
            throw ValidationException::withMessages([
                'importe_cop' => 'Ingresa un importe entero positivo dentro del límite del catálogo.',
            ]);
        }
    }

    private function textoEntero(mixed $valor): string
    {
        $texto = trim((string) $valor);
        if (preg_match('/\A\d+\.0+\z/', $texto) === 1) {
            $texto = strstr($texto, '.', true);
        }
        abort_unless(preg_match('/\A\d+\z/', $texto) === 1, 500);
        $texto = ltrim($texto, '0');

        return $texto === '' ? '0' : $texto;
    }

    private function respuesta(mixed $resultado, int $estado = 200): JsonResponse
    {
        return response()->json($resultado, $estado, ['Cache-Control' => 'no-store, private']);
    }
}
