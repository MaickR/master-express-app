<?php

namespace App\Http\Controllers;

use App\Actions\ConsultarGastos;
use App\Http\Requests\GuardarGasto;
use App\Http\Requests\ListarGastos;
use App\Http\Resources\GastoResource;
use App\Models\AuditoriaGasto;
use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Gasto;
use App\Models\Institucion;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class GastosController extends Controller
{
    private const RELACIONES = ['evento.institucion', 'ceremonia.evento.institucion', 'responsable:id,name'];

    public function index(ListarGastos $request): JsonResponse
    {
        return DB::transaction(function () use ($request): JsonResponse {
            $filtros = $request->validated();
            $consulta = ConsultarGastos::filtrar($filtros);
            $pagina = $this->conFechaDePago(clone $consulta)->with(self::RELACIONES)->orderByDesc('fecha')->orderByDesc('id')
                ->paginate(25, page: (int) ($filtros['page'] ?? 1));

            return $this->respuesta([
                'data' => GastoResource::collection($pagina->items())->resolve($request),
                'pagina' => $pagina->currentPage(),
                'ultima_pagina' => $pagina->lastPage(),
                'total_registros' => $pagina->total(),
                'desde' => $pagina->firstItem(),
                'hasta' => $pagina->lastItem(),
                'general' => $this->sumar(Gasto::query()),
                'filtrado' => $this->sumar($consulta),
            ]);
        });
    }

    public function total(ListarGastos $request): JsonResponse
    {
        return $this->respuesta(['data' => $this->sumar(ConsultarGastos::filtrar($request->validated()))]);
    }

    public function informe(ListarGastos $request): JsonResponse
    {
        return DB::transaction(function () use ($request): JsonResponse {
            $filtros = $request->safe()->except('page');
            $consulta = ConsultarGastos::filtrar($filtros);
            $filas = (clone $consulta)->orderBy('fecha')->orderBy('id')->limit(1001)->get();
            abort_if($filas->count() > 1000, 422, 'Acota los filtros a un máximo de 1000 gastos por archivo.');

            return $this->respuesta([
                'generado_en' => now('America/Bogota')->toIso8601String(),
                'filtros' => (object) $filtros,
                'totales' => $this->sumar($consulta),
                'filas' => $filas->map(fn ($g) => [
                    'id' => $g->id, 'fecha' => $g->fecha->toDateString(), 'concepto' => $g->concepto,
                    'categoria' => $g->categoria, 'importe_cop' => (string) $g->importe_cop,
                    'estado' => $g->anulado_en ? 'Anulado' : 'Registrado',
                ]),
            ]);
        });
    }

    public function opciones(): JsonResponse
    {
        Gate::authorize('viewAny', Gasto::class);

        return $this->respuesta([
            'instituciones' => Institucion::query()->orderBy('nombre')->get(['id', 'nombre']),
            'eventos' => Evento::query()->with(['institucion:id,nombre', 'sede:id,nombre', 'ceremonias:id,evento_id,nombre'])
                ->orderByDesc('fecha')->orderByDesc('id')->get()->map(fn (Evento $evento) => [
                    'id' => $evento->id,
                    'institucion_id' => $evento->institucion_id,
                    'nombre' => implode(' · ', array_filter([$evento->institucion->nombre,
                        Evento::fechaLarga($evento->fecha->toDateString()), $evento->sede?->nombre, $evento->lugar])),
                    'ceremonias' => $evento->ceremonias->map->only(['id', 'nombre'])->values(),
                ]),
            'categorias' => Gasto::query()->select('categoria')->distinct()->orderBy('categoria')->pluck('categoria'),
        ]);
    }

    public function show(Request $request, string $gasto): JsonResponse
    {
        Gate::authorize('viewAny', Gasto::class);
        $registro = $this->conFechaDePago(Gasto::query())->with(self::RELACIONES)->findOrFail($gasto);
        Gate::authorize('view', $registro);

        return $this->respuesta(['data' => GastoResource::make($registro)->resolve($request)]);
    }

    public function store(GuardarGasto $request): JsonResponse
    {
        return $this->escribir($request, 'crear', null);
    }

    public function update(GuardarGasto $request, string $gasto): JsonResponse
    {
        return $this->escribir($request, 'editar', $gasto);
    }

    public function anular(GuardarGasto $request, string $gasto): JsonResponse
    {
        return $this->escribir($request, 'anular', $gasto);
    }

    private function escribir(GuardarGasto $request, string $accion, ?string $id): JsonResponse
    {
        $datos = Arr::except($request->validated(), ['operation_id']);
        foreach (['importe_cop', 'revision', 'evento_id', 'ceremonia_id'] as $campo) {
            if (isset($datos[$campo])) {
                $datos[$campo] = (string) $datos[$campo];
            }
        }
        $id = $id === null ? null : strtolower($id);
        $operacion = strtolower($request->validated('operation_id'));
        ksort($datos);
        $huella = hash('sha256', json_encode([$accion, $id, $datos], JSON_THROW_ON_ERROR));

        return DB::transaction(function () use ($request, $accion, $id, $operacion, $datos, $huella): JsonResponse {
            $actor = User::query()->lockForUpdate()->find($request->user()->id);
            abort_if(! $actor || $actor->version_sesion !== $request->user()->version_sesion, 401, 'Tu sesión terminó.');

            $puerta = Gate::forUser($actor);
            $puerta->authorize($id ? 'viewAny' : 'create', Gasto::class);
            $registro = $id ? Gasto::query()->lockForUpdate()->findOrFail($id) : new Gasto;
            if ($id) {
                $puerta->authorize($accion === 'anular' ? 'anular' : 'update', $registro);
            }

            $auditoria = AuditoriaGasto::query()->where('actor_id', $actor->id)
                ->where('operation_id', $operacion)->first();
            if ($auditoria) {
                abort_unless(hash_equals($auditoria->huella, $huella), 409, 'Esta operación ya se usó con otros datos.');

                return $this->respuesta(['data' => $auditoria->resultado], $id ? 200 : 201);
            }

            if ($id) {
                abort_if(Schema::hasTable('pagos_gastos')
                    && DB::table('pagos_gastos')->where('gasto_id', $id)->exists(), 409, 'El gasto pagado requiere una reversión autorizada.');
                abort_if($registro->anulado_en, 409, 'El gasto ya está anulado.');
                abort_unless($registro->revision === (int) $datos['revision'],
                    409, 'El gasto cambió. Vuelve a abrirlo para revisar la versión vigente.');
                $registro->revision++;
            } else {
                $registro->responsable_id = $actor->id;
            }

            if ($accion === 'anular') {
                $registro->anulado_en = now();
            } else {
                $registro->fill(Arr::except($datos, ['revision', 'evento_id', 'ceremonia_id']));
                $this->vincular($registro, $datos);
            }
            $registro->saveOrFail();
            $resultado = GastoResource::make($registro->load(self::RELACIONES))->resolve($request);
            $evento = new AuditoriaGasto;
            $evento->forceFill([
                'gasto_id' => $registro->id,
                'actor_id' => $actor->id,
                'accion' => $accion,
                'operation_id' => $operacion,
                'huella' => $huella,
                'motivo' => $datos['motivo'] ?? null,
                'resultado' => $resultado,
            ])->saveOrFail();

            return $this->respuesta(['data' => $resultado], $id ? 200 : 201);
        }, 3);
    }

    private function vincular(Gasto $gasto, array $datos): void
    {
        $evento = $datos['evento_id'] ?? null;
        $ceremonia = $datos['ceremonia_id'] ?? null;
        if ($ceremonia) {
            $fila = Ceremonia::query()->lockForUpdate()->find($ceremonia);
            if (! $fila || ($evento && (string) $fila->evento_id !== $evento)) {
                throw ValidationException::withMessages(['ceremonia_id' => 'Selecciona una ceremonia del evento indicado.']);
            }
        } elseif ($evento && ! Evento::query()->lockForUpdate()->find($evento)) {
            throw ValidationException::withMessages(['evento_id' => 'Selecciona un evento disponible.']);
        }

        $gasto->ceremonia_id = $ceremonia;
        $gasto->evento_id = $ceremonia ? null : $evento;
    }

    private function conFechaDePago(Builder $consulta): Builder
    {
        if (Schema::hasTable('pagos_gastos')) {
            $consulta->addSelect(['fecha_pago' => DB::table('pagos_gastos')->select('fecha_pago')->whereColumn('gasto_id', 'gastos.id')]);
            foreach (['pago_medio' => 'pagos_gastos.medio', 'pago_referencia' => 'pagos_gastos.referencia', 'pago_registro' => 'users.name'] as $campo => $columna) {
                $consulta->addSelect([$campo => DB::table('pagos_gastos')->join('users', 'users.id', '=', 'pagos_gastos.confirmado_por')->select($columna)->whereColumn('gasto_id', 'gastos.id')]);
            }
        }
        $consulta->addSelect(['motivo_anulacion' => DB::table('auditoria_gastos')->select('motivo')->whereColumn('gasto_id', 'gastos.id')->where('accion', 'anular')->limit(1)]);

        return $consulta;
    }

    private function sumar(Builder $consulta): array
    {
        $totales = $consulta->toBase()->selectRaw('
            CAST(COALESCE(SUM(CASE WHEN anulado_en IS NULL THEN importe_cop ELSE 0 END), 0) AS CHAR) AS registrados,
            CAST(COALESCE(SUM(CASE WHEN anulado_en IS NOT NULL THEN importe_cop ELSE 0 END), 0) AS CHAR) AS anulados
        ')->first();

        return ['registrados_cop' => $totales->registrados, 'anulados_cop' => $totales->anulados];
    }

    private function respuesta(array $datos, int $estado = 200): JsonResponse
    {
        return response()->json($datos, $estado, ['Cache-Control' => 'no-store, private']);
    }
}
