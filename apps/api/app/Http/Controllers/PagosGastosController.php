<?php

namespace App\Http\Controllers;

use App\Actions\ConsultarGastos;
use App\Models\AuditoriaGasto;
use App\Models\Gasto;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class PagosGastosController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        if (! config('gastos.habilitados') || ! Schema::hasTable('pagos_gastos')) {
            return response()->json(['disponible' => false], headers: ['Cache-Control' => 'no-store, private']);
        }
        $datos = $request->validate(['page' => ['nullable', 'integer', 'between:1,100000']]);
        $filas = ConsultarGastos::filtrar(['estado' => 'registrado'])
            ->whereNotExists(fn ($pago) => $pago->selectRaw('1')->from('pagos_gastos')->whereColumn('gasto_id', 'gastos.id'))
            ->orderByDesc('fecha')->orderBy('id')->paginate(25, ['id', 'concepto', 'categoria', 'fecha', 'importe_cop', 'revision'],
                page: (int) ($datos['page'] ?? 1));

        return response()->json($filas, headers: ['Cache-Control' => 'no-store, private']);
    }

    public function confirmar(Request $request, string $gasto): JsonResponse
    {
        $this->autorizar($request->user());
        abort_unless(config('gastos.habilitados') && Schema::hasTable('pagos_gastos'), 503,
            'La confirmación de gastos todavía no está disponible.');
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
                abort_unless(hash_equals($previa->huella, $huella), 409);

                return $previa->resultado;
            }
            abort_if($registro->anulado_en || DB::table('pagos_gastos')->where('gasto_id', $gasto)->exists(), 409,
                'El gasto ya fue pagado o anulado.');
            abort_unless($registro->revision === (int) $datos['revision'], 409, 'El gasto cambió. Revisa el importe vigente.');
            $pago = ['gasto_id' => $gasto, 'fecha_pago' => $datos['fecha_pago'], 'confirmado_por' => $actor->id,
                'confirmado_en' => now(), 'medio' => $datos['medio'] ?? null, 'referencia' => $datos['referencia'] ?? null];
            DB::table('pagos_gastos')->insert($pago);
            $registro->increment('revision');
            $resultado = $pago + ['importe_cop' => $registro->importe_cop, 'revision' => $registro->revision];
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
