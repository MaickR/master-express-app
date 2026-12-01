<?php

namespace App\Http\Controllers;

use App\Models\Paquete;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Consulta y contrato técnico del núcleo comercial.
 * Permanece apagado hasta una habilitación explícita.
 * Vendedor registra dentro de su ámbito. Finanzas confirma los abonos según las reglas provisionales autorizadas.
 */
class ComercialController extends Controller
{
    private function autorizar(User $actor, array $roles): void
    {
        abort_unless($actor->activa && ! $actor->cambio_clave_pendiente && $actor->roles()->whereIn('codigo', $roles)->exists(), 403);
        abort_unless(config('comercial.habilitado'), 503, 'La operación comercial aún no está disponible.');
    }

    private function ventasVisibles(User $actor): Builder
    {
        $this->autorizar($actor, ['administrador', 'finanzas', 'vendedor']);
        $consulta = DB::table('ventas');
        if (! $actor->roles()->whereIn('codigo', ['administrador', 'finanzas'])->exists()) {
            $this->limitarAlVendedor($consulta, $actor);
        }

        return $consulta;
    }

    private function limitarAlVendedor(Builder $consulta, User $actor): Builder
    {
        return $consulta->where('ventas.vendedor_id', $actor->id)->whereExists(fn (Builder $asignacion) => $asignacion
            ->selectRaw('1')->from('asignaciones_comerciales')
            ->whereColumn('asignaciones_comerciales.registro_id', 'ventas.registro_id')
            ->where('asignaciones_comerciales.vendedor_id', $actor->id));
    }

    private function importesPorVenta(): Builder
    {
        return DB::table('abonos')->groupBy('venta_id')->selectRaw('venta_id, SUM(importe_cop) abonado,
            SUM(CASE WHEN confirmado_en IS NOT NULL THEN importe_cop ELSE 0 END) confirmado');
    }

    private function consultar(User $actor, array $filtros): Builder
    {
        $consulta = $this->ventasVisibles($actor)->leftJoinSub($this->importesPorVenta(), 'pagos', 'pagos.venta_id', '=', 'ventas.id');
        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $signo) {
            if (isset($filtros[$campo])) {
                $fecha = Carbon::parse($filtros[$campo], 'America/Bogota')->startOfDay();
                $consulta->where('ventas.created_at', $signo, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }

        return $consulta;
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

    public function inscripciones(Request $request): JsonResponse
    {
        $actor = $request->user();
        $this->autorizar($actor, ['vendedor']);
        $datos = $request->validate([
            'buscar' => ['sometimes', 'string', 'max:150'],
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
        ]);
        $consulta = DB::table('asignaciones_comerciales as asignacion')
            ->join('registros as registro', 'asignacion.registro_id', '=', 'registro.id')
            ->join('graduandos as graduando', 'registro.graduando_id', '=', 'graduando.id')
            ->join('ceremonias as ceremonia', 'registro.ceremonia_id', '=', 'ceremonia.id')
            ->join('eventos as evento', 'ceremonia.evento_id', '=', 'evento.id')
            ->where('asignacion.vendedor_id', $actor->id)->whereNull('evento.cancelado_en');
        if (isset($datos['buscar'])) {
            $patron = '%'.strtr($datos['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->whereRaw("graduando.nombre_completo LIKE ? ESCAPE '!'", [$patron]);
        }

        return $this->respuesta($consulta->orderByDesc('registro.id')->paginate(25, [
            'registro.id', 'graduando.nombre_completo as nombre', 'ceremonia.nombre as ceremonia',
        ]));
    }

    public function index(Request $request): JsonResponse
    {
        $entrada = $request->validate([
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'atencion' => ['sometimes', 'in:saldo-pendiente,abonos-por-confirmar'],
        ]);
        $consulta = $this->consultar($request->user(), $this->filtros($request));
        match ($entrada['atencion'] ?? null) {
            'saldo-pendiente' => $consulta->whereRaw('ventas.precio_cop > COALESCE(pagos.confirmado, 0)'),
            'abonos-por-confirmar' => $consulta->whereExists(fn (Builder $abonos) => $abonos->selectRaw('1')->from('abonos')
                ->whereColumn('abonos.venta_id', 'ventas.id')->whereNull('abonos.confirmado_en')),
            default => null,
        };
        $pagina = $consulta->select('ventas.id', 'ventas.registro_id', 'ventas.nombre_paquete', 'ventas.created_at')
            ->selectRaw('CAST(precio_cop AS CHAR) precio_cop, CAST(COALESCE(confirmado,0) AS CHAR) recaudado_cop,
                CAST(precio_cop - COALESCE(confirmado,0) AS CHAR) saldo_cop')
            ->orderByDesc('ventas.created_at')->orderByDesc('ventas.id')->paginate(25);
        $pagina->setCollection($pagina->getCollection()->map(function (object $fila): object {
            $fila->precio_cop = $this->textoEntero($fila->precio_cop);
            $fila->recaudado_cop = $this->textoEntero($fila->recaudado_cop);
            $fila->saldo_cop = $this->textoEntero($fila->saldo_cop);

            return $fila;
        }));

        return $this->respuesta($pagina);
    }

    public function informe(Request $request): JsonResponse
    {
        $this->autorizar($request->user(), ['administrador', 'finanzas']);
        $filtros = $this->filtros($request);

        return DB::transaction(function () use ($request, $filtros): JsonResponse {
            $filas = $this->consultar($request->user(), $filtros)->select('ventas.id', 'ventas.nombre_paquete', 'ventas.created_at')
                ->selectRaw('CAST(precio_cop AS CHAR) precio_cop, CAST(COALESCE(confirmado,0) AS CHAR) recaudado_cop,
                CAST(COALESCE(abonado,0) AS CHAR) abonado_cop, CAST(precio_cop - COALESCE(confirmado,0) AS CHAR) saldo_cop')
                ->orderBy('ventas.created_at')->orderBy('ventas.id')->limit(1001)->get();
            abort_if($filas->count() > 1000, 422, 'Acota la consulta a un máximo de 1000 ventas por archivo.');

            return $this->respuesta([
                'generado_en' => now('America/Bogota')->toIso8601String(),
                'filtros' => (object) $filtros,
                'totales' => $this->agregado($request->user(), $filtros),
                'filas' => $filas->map(fn (object $fila): array => [
                    'id' => $fila->id,
                    'paquete' => $fila->nombre_paquete,
                    'precio_cop' => $this->textoEntero($fila->precio_cop),
                    'abonado_cop' => $this->textoEntero($fila->abonado_cop),
                    'recaudado_cop' => $this->textoEntero($fila->recaudado_cop),
                    'saldo_cop' => $this->textoEntero($fila->saldo_cop),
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
        ]);
        $fila = $this->ventasVisibles($request->user())->where('id', $venta)->firstOrFail();
        $fila->componentes = json_decode($fila->componentes, true, flags: JSON_THROW_ON_ERROR);
        $fila->precio_cop = $this->textoEntero($fila->precio_cop);
        $fila->recibos = DB::table('abonos')->where('venta_id', $venta)
            ->when(isset($entrada['atencion']), fn (Builder $recibos) => $recibos->whereNull('confirmado_en'))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->select('id', 'serie', 'referencia_fisica', 'medio', 'created_at', 'confirmado_en', 'confirmado_por', 'registrado_por')
            ->selectRaw('CAST(importe_cop AS CHAR) importe_cop')->paginate(25);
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
            foreach (['registro_id', 'paquete_id', 'revision_paquete'] as $campo) {
                $reglas[$campo] = ['required', 'integer', 'min:1'];
            }
        } elseif ($accion === 'abonar') {
            $reglas += [
                'importe_cop' => ['required', 'string', 'regex:/\A[1-9][0-9]{0,9}\z/'],
                'serie' => ['required', 'string', 'max:40'],
                'referencia_fisica' => ['required', 'string', 'max:64'],
                'medio' => ['required', 'string', 'max:50'],
            ];
        }
        $datos = $request->validate($reglas);
        abort_if(array_diff_key($request->all(), $reglas) !== [], 422);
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
                    abort_unless(DB::table('asignaciones_comerciales')->where('registro_id', $datos['registro_id'])
                        ->where('vendedor_id', $actor->id)->lockForUpdate()->first(), 404);
                } else {
                    $fila = DB::table('ventas')->where('id', $venta)
                        ->when($accion === 'abonar', fn (Builder $consulta) => $this->limitarAlVendedor($consulta, $actor))->lockForUpdate()->firstOrFail();
                }
                $previa = DB::table('operaciones_comerciales')->where('actor_id', $actor->id)->where('operation_id', $datos['operation_id'])->first();
                if ($previa) {
                    abort_unless(hash_equals($previa->huella, $huella), 409);

                    return $this->respuesta(json_decode($previa->resultado), $abono ? 200 : 201);
                }

                if ($accion === 'vender') {
                    abort_unless(config('catalogo.habilitado'), 503);
                    $evento = DB::table('eventos')->join('ceremonias', 'eventos.id', '=', 'ceremonias.evento_id')
                        ->join('registros', 'ceremonias.id', '=', 'registros.ceremonia_id')
                        ->where('registros.id', $datos['registro_id'])->select('eventos.cancelado_en')->lockForUpdate()->firstOrFail();
                    abort_if($evento->cancelado_en !== null, 409, 'El evento de la inscripción fue cancelado.');
                    $paquete = Paquete::lockForUpdate()->findOrFail($datos['paquete_id']);
                    abort_unless($paquete->activo && $paquete->revision === (int) $datos['revision_paquete'], 409);
                    $venta = (string) Str::uuid();
                    DB::table('ventas')->insert(['id' => $venta, 'vendedor_id' => $actor->id, 'registro_id' => $datos['registro_id'],
                        'paquete_id' => $paquete->id, 'revision_paquete' => $paquete->revision, 'referencia' => $paquete->referencia,
                        'nombre_paquete' => $paquete->nombre, 'precio_cop' => $paquete->precio,
                        'componentes' => json_encode($paquete->componentes ?? [], JSON_THROW_ON_ERROR), 'created_at' => now()]);
                } elseif ($accion === 'abonar') {
                    $disponible = (int) $fila->precio_cop - (int) DB::table('abonos')->where('venta_id', $venta)->sum('importe_cop');
                    if ((int) $datos['importe_cop'] > $disponible) {
                        throw ValidationException::withMessages(['importe_cop' => 'El importe excede el valor pendiente de registrar.']);
                    }
                    $abono = (string) Str::uuid();
                    DB::table('abonos')->insert(['id' => $abono, 'venta_id' => $venta, 'registrado_por' => $actor->id,
                        'serie' => $datos['serie'], 'referencia_fisica' => $datos['referencia_fisica'], 'medio' => $datos['medio'],
                        'importe_cop' => $datos['importe_cop'], 'created_at' => now()]);
                } else {
                    $recibo = DB::table('abonos')->where('venta_id', $venta)->where('id', $abono)->lockForUpdate()->firstOrFail();
                    abort_if((int) $recibo->registrado_por === $actor->id, 403, 'Otra persona debe confirmar este recaudo.');
                    abort_if($recibo->confirmado_en !== null, 409);
                    DB::table('abonos')->where('id', $abono)->update(['confirmado_por' => $actor->id, 'confirmado_en' => now()]);
                }
                $resultado = ['venta_id' => $venta, 'abono_id' => $abono, 'accion' => $accion];
                DB::table('operaciones_comerciales')->insert($resultado + ['actor_id' => $actor->id, 'operation_id' => $datos['operation_id'],
                    'huella' => $huella, 'resultado' => json_encode($resultado, JSON_THROW_ON_ERROR), 'created_at' => now()]);

                return $this->respuesta($resultado, $accion === 'confirmar' ? 200 : 201);
            }, 3);
        } catch (UniqueConstraintViolationException) {
            $previa = DB::table('operaciones_comerciales')->where('actor_id', $request->user()->id)
                ->where('operation_id', $datos['operation_id'])->first();
            if ($previa && hash_equals($previa->huella, $huella)) {
                $resultado = json_decode($previa->resultado, flags: JSON_THROW_ON_ERROR);

                return $this->respuesta($resultado, ($resultado->accion ?? '') === 'confirmar' ? 200 : 201);
            }
            abort(409, 'La referencia comercial ya está registrada.');
        }
    }

    /** @return array<string, int|string> */
    private function agregado(User $actor, array $filtros): array
    {
        $fila = $this->consultar($actor, $filtros)->selectRaw('COUNT(*) operaciones,
            COUNT(CASE WHEN precio_cop = COALESCE(confirmado,0) THEN 1 END) completas,
            COUNT(CASE WHEN precio_cop > COALESCE(confirmado,0) THEN 1 END) pendientes,
            CAST(COALESCE(SUM(precio_cop),0) AS CHAR) vendido_cop,
            CAST(COALESCE(SUM(abonado),0) AS CHAR) abonado_cop,
            CAST(COALESCE(SUM(confirmado),0) AS CHAR) recaudado_cop,
            CAST(COALESCE(SUM(precio_cop - COALESCE(confirmado,0)),0) AS CHAR) saldo_cop')->first();

        return [
            'operaciones' => (int) $fila->operaciones,
            'completas' => (int) $fila->completas,
            'pendientes' => (int) $fila->pendientes,
            'vendido_cop' => $this->textoEntero($fila->vendido_cop),
            'abonado_cop' => $this->textoEntero($fila->abonado_cop),
            'recaudado_cop' => $this->textoEntero($fila->recaudado_cop),
            'saldo_cop' => $this->textoEntero($fila->saldo_cop),
        ];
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
