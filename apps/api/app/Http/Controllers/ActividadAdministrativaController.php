<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;

class ActividadAdministrativaController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        Gate::authorize('gestionarCuentas', User::class);
        abort_if($request->user()->cambio_clave_pendiente, 403);
        $filtros = $request->validate([
            'actor' => ['nullable', 'string', 'max:120'],
            'rol' => ['nullable', 'string', 'max:32'],
            'modulo' => ['nullable', 'in:cuentas,eventos,paquetes,vinculos,asignaciones,ventas,gastos,instituciones,comunicaciones'],
            'accion' => ['nullable', 'string', 'max:32'],
            'referencia' => ['nullable', 'string', 'max:120'],
            'cuenta' => ['nullable', 'integer', 'min:1'],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);

        $consulta = DB::query()->fromSub($this->fuentes($filtros['modulo'] ?? null), 'actividad')
            ->leftJoin('users as actores', 'actores.id', '=', 'actividad.actor_id');
        if (isset($filtros['cuenta'])) {
            $consulta->where(fn (Builder $filtro) => $filtro->where('actividad.actor_id', $filtros['cuenta'])
                ->orWhere('actividad.cuenta_afectada', $filtros['cuenta']));
        }
        if (isset($filtros['actor'])) {
            $consulta->whereRaw("actores.name LIKE ? ESCAPE '!'", [$this->patron($filtros['actor'])]);
        }
        if (isset($filtros['rol'])) {
            $consulta->where(fn (Builder $rol) => $rol->where('actividad.rol_historico', $filtros['rol'])
                ->orWhere(fn (Builder $actual) => $actual->whereNull('actividad.rol_historico')
                    ->whereExists(fn (Builder $roles) => $roles->selectRaw('1')->from('rol_user')
                        ->join('roles', 'roles.id', '=', 'rol_user.rol_id')->whereColumn('rol_user.user_id', 'actividad.actor_id')
                        ->where('roles.codigo', $filtros['rol']))));
        }
        if (isset($filtros['accion'])) {
            match ($filtros['accion']) {
                'crear-cuenta' => $consulta->where('actividad.modulo', 'cuentas')->where('actividad.accion', 'like', 'crear-%'),
                'cambiar-rol' => $consulta->where('actividad.modulo', 'cuentas')->where('actividad.accion', 'like', 'rol-%'),
                default => $consulta->where('actividad.accion', $filtros['accion']),
            };
        }
        if (isset($filtros['referencia'])) {
            $consulta->whereRaw("(actividad.referencia LIKE ? ESCAPE '!' OR actividad.entidad LIKE ? ESCAPE '!')",
                array_fill(0, 2, $this->patron($filtros['referencia'])));
        }
        foreach (['desde' => '>=', 'hasta' => '<'] as $campo => $operador) {
            if (isset($filtros[$campo])) {
                $fecha = Carbon::parse($filtros[$campo], 'America/Bogota')->startOfDay();
                $consulta->where('actividad.fecha', $operador, ($campo === 'hasta' ? $fecha->addDay() : $fecha)->utc());
            }
        }
        $pagina = $consulta->orderByDesc('actividad.fecha')->orderBy('actividad.fuente')->orderByDesc('actividad.id')
            ->paginate(25, ['actividad.*', 'actores.name as actor']);
        $cuentas = User::query()->whereIn('id', $pagina->getCollection()->pluck('actor_id')->filter()->unique())
            ->with('roles:id,codigo')->get(['id'])->keyBy('id');
        $pagina->through(function ($registro) use ($cuentas) {
            $registro->roles_actuales = $cuentas->get($registro->actor_id)?->roles->pluck('codigo') ?? [];
            unset($registro->actor_id, $registro->cuenta_afectada);

            return $registro;
        });

        return response()->json($pagina, headers: ['Cache-Control' => 'no-store, private']);
    }

    private function fuentes(?string $modulo): Builder
    {
        // Los roles históricos de estas operaciones proceden de contratos de escritura con un único rol.
        // En cuentas, el rol codificado en la acción corresponde al destinatario, nunca al actor.
        $origenes = [
            'cuentas' => [
                DB::table('eventos_de_cuenta as x')->join('users as cuenta', 'cuenta.id', '=', 'x.cuenta_id')
                    ->selectRaw("'cuentas' fuente, x.id id, x.actor_id, x.accion, CAST(x.cuenta_id AS CHAR) referencia, cuenta.name entidad, x.created_at fecha, x.motivo resultado,
                        CASE WHEN x.accion LIKE 'crear-%' OR x.accion LIKE 'rol-%'
                            OR x.accion IN ('editar-cuenta', 'restablecer-clave', 'iniciar-recuperacion', 'suspender', 'reactivar', 'revocar-sesiones', 'solicitar-cambio-correo', 'corregir-correo', 'renovar-activacion')
                            THEN 'administrador' END rol_historico"),
            ],
            'eventos' => [
                DB::table('eventos as x')->join('instituciones as i', 'i.id', '=', 'x.institucion_id')
                    ->selectRaw("'evento' fuente, x.id id, x.actor_id, 'crear-evento' accion, CAST(x.id AS CHAR) referencia, i.nombre entidad, x.created_at fecha, NULL resultado, 'administrador' rol_historico"),
                DB::table('eventos as x')->join('instituciones as i', 'i.id', '=', 'x.institucion_id')->whereNotNull('x.cancelado_en')
                    ->selectRaw("'cancelacion' fuente, x.id id, x.cancelado_por actor_id, 'cancelar-evento' accion, CAST(x.id AS CHAR) referencia, i.nombre entidad, x.cancelado_en fecha, NULL resultado, 'administrador' rol_historico"),
            ],
            'vinculos' => [
                DB::table('auditoria_vinculos_graduandos as x')->join('graduandos as g', 'g.id', '=', 'x.graduando_id')
                    ->selectRaw("'vinculos' fuente, x.id id, x.actor_id, x.accion, CAST(x.vinculo_id AS CHAR) referencia, g.nombre_completo entidad, x.created_at fecha, NULL resultado, CASE WHEN x.actor_id IS NOT NULL THEN 'administrador' END rol_historico"),
            ],
            'instituciones' => [
                DB::table('solicitudes_institucionales as x')->whereNotNull('x.decidida_en')
                    ->selectRaw("'instituciones' fuente, x.id id, x.decidida_por actor_id, x.estado accion, CAST(x.id AS CHAR) referencia, x.razon_social entidad, x.decidida_en fecha, x.estado resultado, CASE WHEN x.decidida_por IS NOT NULL THEN 'administrador' END rol_historico"),
                DB::table('peticiones as x')->join('instituciones as i', 'i.id', '=', 'x.institucion_id')->whereNotNull('x.decidida_por')
                    ->selectRaw("'peticiones' fuente, x.id id, x.decidida_por actor_id, CONCAT('peticion-', REPLACE(x.estado, '_', '-')) accion, LPAD(x.id, 4, '0') referencia, i.nombre entidad, x.decidida_en fecha, x.estado resultado, 'administrador' rol_historico"),
            ],
        ];
        if (Schema::hasTable('auditoria_paquetes')) {
            $origenes['paquetes'][] = DB::table('auditoria_paquetes as x')->join('paquetes as p', 'p.id', '=', 'x.paquete_id')
                ->selectRaw("'paquetes' fuente, x.id id, x.actor_id, x.accion, p.referencia referencia, p.nombre entidad, x.created_at fecha, NULL resultado, 'administrador' rol_historico");
        }
        if (Schema::hasTable('auditoria_gastos')) {
            $origenes['gastos'][] = DB::table('auditoria_gastos as x')->join('gastos as g', 'g.id', '=', 'x.gasto_id')
                ->when(Schema::hasTable('pagos_gastos'), fn (Builder $gastos) => $gastos->where('x.accion', '<>', 'pagar'))
                ->selectRaw("'gastos' fuente, x.id id, x.actor_id, x.accion, x.gasto_id referencia, g.concepto entidad, x.created_at fecha, NULL resultado, 'administrador' rol_historico");
        }
        if (Schema::hasTable('pagos_gastos')) {
            $origenes['gastos'][] = DB::table('pagos_gastos as x')->join('gastos as g', 'g.id', '=', 'x.gasto_id')
                ->selectRaw("'pagos' fuente, x.gasto_id id, x.confirmado_por actor_id, 'pagar' accion, x.gasto_id referencia, g.concepto entidad, x.confirmado_en fecha, 'confirmado' resultado, 'finanzas' rol_historico");
        }
        if (Schema::hasTable('auditoria_asignaciones_comerciales')) {
            $origenes['asignaciones'][] = DB::table('auditoria_asignaciones_comerciales as x')->join('users as v', 'v.id', '=', 'x.vendedor_id')
                ->selectRaw("'asignaciones' fuente, x.id id, x.actor_id, x.accion, CAST(x.registro_id AS CHAR) referencia, v.name entidad, x.created_at fecha, NULL resultado, 'administrador' rol_historico");
        }
        if (Schema::hasTable('auditoria_autorizaciones_ceremonia')) {
            $origenes['asignaciones'][] = DB::table('auditoria_autorizaciones_ceremonia as x')
                ->join('users as v', 'v.id', '=', 'x.vendedor_id')
                ->join('ceremonias as c', 'c.id', '=', 'x.ceremonia_id')
                ->selectRaw("'autorizaciones' fuente, x.id id, x.actor_id, x.accion, CAST(x.ceremonia_id AS CHAR) referencia, CONCAT(v.name, ' · ', c.nombre) entidad, x.created_at fecha, NULL resultado, 'administrador' rol_historico");
        }
        if (Schema::hasTable('revisiones_identidad')) {
            $origenes['asignaciones'][] = DB::table('revisiones_identidad as x')
                ->selectRaw("'revisiones' fuente, x.id id, COALESCE(x.resuelta_por, x.vendedor_id) actor_id, x.motivo accion, CAST(x.ceremonia_id AS CHAR) referencia, CONCAT(x.nombres, ' ', x.apellidos) entidad, COALESCE(x.resuelta_en, x.created_at) fecha, x.estado resultado, CASE WHEN x.resuelta_por IS NULL THEN 'vendedor' ELSE 'administrador' END rol_historico");
        }
        if (Schema::hasTable('operaciones_comerciales')) {
            $origenes['ventas'][] = DB::table('operaciones_comerciales as x')->join('ventas as v', 'v.id', '=', 'x.venta_id')
                ->leftJoin('abonos as a', 'a.id', '=', 'x.abono_id')
                ->selectRaw("'ventas' fuente, x.id id, x.actor_id, x.accion, COALESCE(a.referencia_fisica, v.referencia) referencia, v.nombre_paquete entidad, x.created_at fecha, NULL resultado,
                    CASE WHEN x.accion IN ('confirmar', 'novedad') THEN 'finanzas' WHEN x.accion IN ('vender', 'abonar', 'corregir') THEN 'vendedor' WHEN x.accion = 'vender-portal' THEN 'graduando' END rol_historico");
        }
        if (Schema::hasTable('autorizaciones_de_copia')) {
            $origenes['ventas'][] = DB::table('autorizaciones_de_copia as x')->join('paquetes as p', 'p.id', '=', 'x.paquete_id')->leftJoin('ventas as v', 'v.id', '=', 'x.venta_id')
                ->selectRaw("'copias' fuente, x.id id, x.actor_id, 'autorizar-copia' accion, p.referencia referencia, p.nombre entidad, x.created_at fecha, x.motivo resultado, 'administrador' rol_historico");
        }
        if (Schema::hasTable('historial_comunicaciones')) {
            $origenes['comunicaciones'][] = DB::table('historial_comunicaciones as x')
                ->selectRaw("'comunicaciones' fuente, x.id id, NULL actor_id, x.tipo accion, NULL referencia, NULL entidad, x.created_at fecha, x.estado resultado, NULL rol_historico");
        }

        $union = null;
        foreach ($origenes as $clave => $fuentes) {
            if ($modulo !== null && $modulo !== $clave) {
                continue;
            }
            foreach ($fuentes as $fuente) {
                $destino = match ($clave) {
                    'cuentas' => 'x.cuenta_id',
                    'asignaciones' => 'x.vendedor_id',
                    'ventas' => 'v.vendedor_id',
                    default => null,
                };
                $fuente->selectRaw('? modulo', [$clave])
                    ->selectRaw(($destino ?? 'NULL').' cuenta_afectada');
                $union = $union ? $union->unionAll($fuente) : $fuente;
            }
        }

        return $union ?? DB::query()->selectRaw('NULL fuente, NULL id, NULL actor_id, NULL accion, NULL referencia, NULL entidad, NULL fecha, NULL resultado, NULL rol_historico, NULL modulo, NULL cuenta_afectada')->whereRaw('1 = 0');
    }

    private function patron(string $texto): string
    {
        return '%'.strtr(trim($texto), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }
}
