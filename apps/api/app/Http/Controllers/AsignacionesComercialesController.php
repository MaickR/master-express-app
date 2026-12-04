<?php

namespace App\Http\Controllers;

use App\Models\Evento;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;

class AsignacionesComercialesController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        $filtros = $request->validate([
            'buscar' => ['nullable', 'string', 'max:150'],
            'institucion_id' => ['nullable', 'integer', 'min:1'],
            'evento_id' => ['nullable', 'integer', 'min:1'],
            'ceremonia_id' => ['nullable', 'integer', 'min:1'],
            'vendedor_id' => ['nullable', 'integer', 'min:1'],
            'programacion' => ['nullable', 'in:activa,historica'],
            'asignacion' => ['nullable', 'in:vigente'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $vendedor = $filtros['vendedor_id'] ?? 0;
        $consulta = DB::table('registros as r')->join('graduandos as g', 'g.id', '=', 'r.graduando_id')
            ->join('ceremonias as c', 'c.id', '=', 'r.ceremonia_id')->join('eventos as e', 'e.id', '=', 'c.evento_id')
            ->join('instituciones as i', 'i.id', '=', 'e.institucion_id')
            ->leftJoin('sedes as s', 's.id', '=', 'e.sede_id')
            ->leftJoin('asignaciones_comerciales as a', fn ($join) => $join->on('a.registro_id', '=', 'r.id')->where('a.vendedor_id', $vendedor));
        foreach (['institucion_id' => 'i.id', 'evento_id' => 'e.id', 'ceremonia_id' => 'c.id'] as $campo => $columna) {
            if (isset($filtros[$campo])) {
                $consulta->where($columna, $filtros[$campo]);
            }
        }
        $this->filtrarProgramacion($consulta, $filtros['programacion'] ?? null);
        if ($filtros['buscar'] ?? false) {
            $patron = '%'.strtr($filtros['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(fn ($q) => $q->whereRaw("g.nombre_completo LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("i.nombre LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("c.nombre LIKE ? ESCAPE '!'", [$patron]));
        }

        $editable = Schema::hasTable('auditoria_asignaciones_comerciales');
        if ($editable) {
            $consulta->selectSub(DB::table('auditoria_asignaciones_comerciales as h')
                ->whereColumn('h.registro_id', 'a.registro_id')->whereColumn('h.vendedor_id', 'a.vendedor_id')
                ->where('h.accion', 'asignar')->latest('id')->limit(1)->select('h.created_at'), 'asignada_en');
        }
        if (($filtros['asignacion'] ?? null) === 'vigente') {
            $consulta->whereNotNull('a.vendedor_id');
        }
        $eventos = DB::table('eventos as e')->leftJoin('sedes as s', 's.id', '=', 'e.sede_id')
            ->where('e.institucion_id', $filtros['institucion_id'] ?? 0);
        $this->filtrarProgramacion($eventos, $filtros['programacion'] ?? null);
        $eventos = $eventos->orderByDesc('e.fecha')->orderByDesc('e.id')
            ->get(['e.id', 'e.fecha', 'e.lugar', 'e.cancelado_en', 's.nombre as sede']);
        $ceremonias = DB::table('ceremonias')->where('evento_id', $filtros['evento_id'] ?? 0)
            ->whereIn('evento_id', $eventos->pluck('id'))->orderBy('orden')->get(['id', 'nombre', 'hora', 'orden']);

        $totales = (clone $consulta)->select([])
            ->selectRaw('COUNT(*) AS inscritos, COUNT(CASE WHEN EXISTS (
               SELECT 1 FROM asignaciones_comerciales AS todas WHERE todas.registro_id = r.id
            ) THEN 1 END) AS con_asignacion')->first();
        $pagina = $consulta->addSelect([
            'r.id', 'g.nombre_completo as graduando', 'i.nombre as institucion', 'e.fecha', 'e.lugar', 's.nombre as sede',
            'e.id as evento_id', 'c.nombre as ceremonia', 'c.hora as hora_ceremonia', 'c.orden as orden_ceremonia',
            'e.cancelado_en', 'a.vendedor_id',
        ])->orderByDesc('r.id')->paginate(25);
        $asignados = DB::table('asignaciones_comerciales as asignacion')
            ->join('users as cuenta', 'cuenta.id', '=', 'asignacion.vendedor_id')
            ->whereIn('asignacion.registro_id', $pagina->getCollection()->pluck('id'))
            ->orderBy('cuenta.name')->orderBy('cuenta.id')
            ->get(['asignacion.registro_id', 'cuenta.id', 'cuenta.name'])->groupBy('registro_id');
        $pagina->through(function ($inscripcion) use ($asignados) {
            $inscripcion->vendedores = $asignados->get($inscripcion->id, collect())->map(fn ($cuenta) => [
                'id' => $cuenta->id, 'nombre' => $cuenta->name,
            ])->values();

            return $inscripcion;
        });

        return response()->json(['editable' => $editable, 'opciones' => ['eventos' => $eventos, 'ceremonias' => $ceremonias],
            'totales' => ['inscritos' => (int) $totales->inscritos, 'con_asignacion' => (int) $totales->con_asignacion,
                'sin_asignacion' => (int) $totales->inscritos - (int) $totales->con_asignacion],
            'inscripciones' => $pagina, 'vendedores' => User::query()->where(fn ($q) => $q->whereHas('roles', fn ($rol) => $rol->where('codigo', 'vendedor'))
                ->orWhereIn('id', DB::table('asignaciones_comerciales')->select('vendedor_id')))
                ->with('roles:id,codigo')->orderByDesc('activa')->orderBy('name')->orderBy('id')->get(['id', 'name', 'activa'])
                ->map(fn (User $cuenta) => ['id' => $cuenta->id, 'name' => $cuenta->name,
                    'disponible' => $cuenta->activa && $cuenta->roles->contains('codigo', 'vendedor')])], headers: ['Cache-Control' => 'no-store, private']);
    }

    private function filtrarProgramacion(Builder $consulta, ?string $programacion): void
    {
        if ($programacion === 'activa') {
            $consulta->whereNull('e.cancelado_en')->where('e.fecha', '>=', Evento::fechaOperativa());
        } elseif ($programacion === 'historica') {
            $consulta->where(fn ($eventos) => $eventos->whereNotNull('e.cancelado_en')->orWhere('e.fecha', '<', Evento::fechaOperativa()));
        }
    }

    public function actualizar(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        abort_unless(Schema::hasTable('auditoria_asignaciones_comerciales'), 503);
        $datos = $request->validate([
            'registro_id' => ['required', 'integer', 'min:1'],
            'vendedor_id' => ['required', 'integer', 'min:1'],
            'asignar' => ['required', 'boolean'],
        ]);
        $actor = $request->user();
        $asignar = (bool) $datos['asignar'];
        DB::transaction(function () use ($actor, $datos, $asignar): void {
            $usuarios = User::query()->whereIn('id', [$actor->id, $datos['vendedor_id']])->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $vigente = $usuarios->get($actor->id);
            abort_unless($vigente && $vigente->version_sesion === $actor->version_sesion, 401);
            $this->autorizar($vigente);
            $vendedor = $usuarios->get($datos['vendedor_id']);
            abort_unless($vendedor, 404);
            $evento = DB::table('registros as r')->join('ceremonias as c', 'r.ceremonia_id', '=', 'c.id')
                ->join('eventos as e', 'c.evento_id', '=', 'e.id')->where('r.id', $datos['registro_id'])
                ->select('e.cancelado_en')->lockForUpdate()->firstOrFail();
            if ($asignar) {
                abort_unless($vendedor->activa && in_array('vendedor', $vendedor->codigosDeAcceso(), true) && ! $evento->cancelado_en,
                    409, 'La cuenta o la inscripción ya no está disponible para asignar.');
            }
            $par = ['registro_id' => $datos['registro_id'], 'vendedor_id' => $datos['vendedor_id']];
            $consulta = DB::table('asignaciones_comerciales')->where($par);
            $existe = $consulta->lockForUpdate()->first() !== null;
            if ($existe === $asignar) {
                return;
            }
            if ($asignar) {
                DB::table('asignaciones_comerciales')->insert($par);
            } else {
                $consulta->delete();
            }
            DB::table('auditoria_asignaciones_comerciales')->insert($par + [
                'actor_id' => $vigente->id, 'accion' => $asignar ? 'asignar' : 'retirar', 'created_at' => now(),
            ]);
        }, 3);

        return response()->json(['asignada' => $asignar], headers: ['Cache-Control' => 'no-store, private']);
    }

    private function autorizar(User $actor): void
    {
        Gate::forUser($actor)->authorize('gestionarCuentas', User::class);
        abort_if($actor->cambio_clave_pendiente, 403);
        abort_unless(config('comercial.habilitado'), 503,
            'La gestión de asignaciones todavía no está disponible.');
    }
}
