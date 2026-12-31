<?php

namespace App\Http\Controllers;

use App\Actions\ConsultarGastos;
use App\Models\AuditoriaGasto;
use App\Models\Gasto;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class PagosGastosController extends Controller
{
    private const CAMPOS_PAGO = ['operation_id', 'revision', 'fecha_pago', 'medio', 'referencia'];

    /**
     * Pendientes de pago en el ámbito global provisional de Finanzas.
     * `gasto` relee un único pendiente para revalidar la revisión cotejada. Una respuesta vacía
     * solo indica que ya no figura entre los pendientes, sin distinguir pago, anulación o inexistencia.
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();
        $this->autorizar($actor);
        if (! config('gastos.habilitados') || ! Schema::hasTable('pagos_gastos')) {
            return response()->json(['disponible' => false], headers: ['Cache-Control' => 'no-store, private']);
        }
        $datos = $request->validate([
            'page' => ['nullable', 'integer', 'between:1,100000'],
            'gasto' => ['sometimes', 'uuid', 'prohibits:page'],
        ]);
        $consulta = ConsultarGastos::pendientesDePago()
            ->with(['evento.institucion:id,nombre', 'ceremonia.evento.institucion:id,nombre', 'responsable:id,name'])
            ->select('id', 'concepto', 'categoria', 'descripcion', 'fecha', 'importe_cop', 'revision', 'evento_id', 'ceremonia_id', 'responsable_id')
            ->selectRaw('responsable_id = ? AS propio', [$actor->id]);
        if (isset($datos['gasto'])) {
            $consulta->whereKey(strtolower($datos['gasto']));
        }
        $filas = $consulta->orderByDesc('fecha')->orderBy('id')->paginate(25, page: (int) ($datos['page'] ?? 1));
        $filas->through(function (Gasto $gasto): array {
            $evento = $gasto->ceremonia?->evento ?? $gasto->evento;

            return $gasto->only(['id', 'concepto', 'categoria', 'descripcion', 'fecha', 'importe_cop', 'revision']) + [
                'propio' => (bool) $gasto->propio, 'registrado_por' => $gasto->responsable?->name, 'ceremonia' => $gasto->ceremonia?->nombre,
                'graduacion' => $evento ? $evento->institucion?->nombre : null, 'graduacion_fecha' => $evento ? substr((string) $evento->fecha, 0, 10) : null,
            ];
        });

        return response()->json($filas, headers: ['Cache-Control' => 'no-store, private']);
    }

    /**
     * Constancias de pagos registrados por la cuenta autenticada. Un gasto ajeno,
     * pendiente o inexistente devuelve una página vacía, sin revelar su estado.
     */
    public function propios(Request $request): JsonResponse
    {
        $actor = $request->user();
        $this->autorizar($actor);
        if (! config('gastos.habilitados') || ! Schema::hasTable('pagos_gastos')) {
            return response()->json(['disponible' => false], headers: ['Cache-Control' => 'no-store, private']);
        }
        $datos = $request->validate([
            'page' => ['nullable', 'integer', 'between:1,100000'],
            'buscar' => ['sometimes', 'string', 'max:150'],
            'desde' => ['sometimes', 'date_format:Y-m-d'],
            'hasta' => ['sometimes', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
            'gasto' => ['sometimes', 'uuid', 'prohibits:page,buscar,desde,hasta'],
        ]);
        $consulta = DB::table('pagos_gastos as p')
            ->join('gastos as g', 'g.id', '=', 'p.gasto_id')
            ->where('p.confirmado_por', $actor->id)
            ->select('g.id', 'g.concepto', 'g.categoria')
            ->selectRaw('CAST(g.importe_cop AS CHAR) as importe_cop')
            ->addSelect('p.fecha_pago', 'p.confirmado_en', 'p.medio', 'p.referencia');
        if (isset($datos['gasto'])) {
            $consulta->where('g.id', strtolower($datos['gasto']));
        }
        if (isset($datos['buscar'])) {
            $patron = '%'.strtr($datos['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->whereRaw("g.concepto LIKE ? ESCAPE '!'", [$patron]);
        }
        foreach (['desde' => '>=', 'hasta' => '<='] as $campo => $operador) {
            if (isset($datos[$campo])) {
                $consulta->where('p.fecha_pago', $operador, $datos[$campo]);
            }
        }
        $filas = $consulta->orderByDesc('p.fecha_pago')->orderByDesc('p.confirmado_en')->orderBy('g.id')
            ->paginate(25, page: (int) ($datos['page'] ?? 1));
        $filas->getCollection()->transform(function (object $fila) use ($actor): object {
            $fila->confirmador = $actor->name;
            $fila->confirmado_en = Carbon::parse($fila->confirmado_en)->utc()->toIso8601ZuluString();

            return $fila;
        });

        return response()->json($filas, headers: ['Cache-Control' => 'no-store, private']);
    }

    public function confirmar(Request $request, string $gasto): JsonResponse
    {
        $this->autorizar($request->user());
        abort_unless(config('gastos.habilitados') && Schema::hasTable('pagos_gastos'), 503,
            'La confirmación de gastos todavía no está disponible.');
        $ajenos = array_diff(array_keys($request->getPayload()->all()), self::CAMPOS_PAGO);
        if ($ajenos) {
            throw ValidationException::withMessages(['cuerpo' => 'La solicitud incluye datos que el servidor determina.']);
        }
        $datos = $request->validate([
            'operation_id' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'between:1,4294967294'],
            'fecha_pago' => ['required', 'date_format:Y-m-d', 'after_or_equal:1000-01-01', 'before_or_equal:'.now('America/Bogota')->toDateString()],
            'referencia' => ['nullable', 'string', 'max:120'],
            'medio' => ['nullable', 'string', 'max:50'],
        ]);
        $operacion = strtolower($datos['operation_id']);
        $gasto = strtolower($gasto);
        $huella = hash('sha256', json_encode(['pagar', $gasto, (int) $datos['revision'],
            $datos['fecha_pago'], $datos['referencia'] ?? null, $datos['medio'] ?? null], JSON_THROW_ON_ERROR));
        $resultado = DB::transaction(function () use ($request, $gasto, $datos, $operacion, $huella): array {
            $actor = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($actor->version_sesion === $request->user()->version_sesion, 401);
            $this->autorizar($actor);
            $registro = Gasto::query()->lockForUpdate()->findOrFail($gasto);
            abort_if((int) $registro->responsable_id === $actor->id, 403, 'Otra persona debe confirmar el pago.');
            $previa = AuditoriaGasto::query()->where('actor_id', $actor->id)->where('operation_id', $operacion)->first();
            if ($previa) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'Esta operación ya se usó con otros datos.');

                return $previa->resultado;
            }
            abort_if($registro->anulado_en || DB::table('pagos_gastos')->where('gasto_id', $gasto)->exists(), 409,
                'El gasto ya fue pagado o anulado.');
            abort_unless($registro->revision === (int) $datos['revision'], 409, 'El gasto cambió. Revisa el importe vigente.');
            $instante = now()->startOfSecond();
            $pago = ['gasto_id' => $gasto, 'fecha_pago' => $datos['fecha_pago'], 'confirmado_por' => $actor->id,
                'confirmado_en' => $instante, 'medio' => $datos['medio'] ?? null, 'referencia' => $datos['referencia'] ?? null];
            DB::table('pagos_gastos')->insert($pago);
            $registro->increment('revision');
            $resultado = ['confirmado_en' => $instante->toIso8601ZuluString()] + $pago + [
                'importe_cop' => $registro->importe_cop, 'revision' => $registro->revision,
                'concepto' => $registro->concepto, 'categoria' => $registro->categoria,
                'confirmador' => $actor->name, 'operation_id' => $operacion,
            ];
            $auditoria = new AuditoriaGasto;
            $auditoria->forceFill(['gasto_id' => $gasto, 'actor_id' => $actor->id, 'accion' => 'pagar',
                'operation_id' => $operacion, 'huella' => $huella, 'resultado' => $resultado])->saveOrFail();

            return $resultado;
        }, 3);

        return response()->json(['data' => $resultado], headers: ['Cache-Control' => 'no-store, private']);
    }

    private function autorizar(User $actor): void
    {
        abort_unless($actor->activa && ! $actor->cambio_clave_pendiente && in_array('finanzas', $actor->codigosDeAcceso(), true), 403);
    }
}
