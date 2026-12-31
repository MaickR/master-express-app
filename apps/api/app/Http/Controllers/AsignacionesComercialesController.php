<?php

namespace App\Http\Controllers;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\User;
use App\Servicios\AmbitoComercial;
use App\Servicios\DocumentoDeIdentidad;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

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

        // Atendido es quien tiene un vendedor propio o uno autorizado para toda su ceremonia.
        $porCeremonia = AmbitoComercial::porCeremoniaDisponible()
            ? ' OR EXISTS (SELECT 1 FROM autorizaciones_ceremonia AS cobertura WHERE cobertura.ceremonia_id = r.ceremonia_id)' : '';
        $totales = (clone $consulta)->select([])
            ->selectRaw('COUNT(*) AS inscritos, COUNT(CASE WHEN EXISTS (
               SELECT 1 FROM asignaciones_comerciales AS todas WHERE todas.registro_id = r.id
            )'.$porCeremonia.' THEN 1 END) AS con_asignacion')->first();
        $pagina = $consulta->addSelect([
            'r.id', 'g.nombre_completo as graduando', 'i.nombre as institucion', 'e.fecha', 'e.lugar', 's.nombre as sede',
            'e.id as evento_id', 'c.nombre as ceremonia', 'c.hora as hora_ceremonia', 'c.orden as orden_ceremonia',
            'e.cancelado_en', 'a.vendedor_id', 'c.id as ceremonia_id',
        ])->orderByDesc('r.id')->paginate(25);
        $asignados = DB::table('asignaciones_comerciales as asignacion')
            ->join('users as cuenta', 'cuenta.id', '=', 'asignacion.vendedor_id')
            ->whereIn('asignacion.registro_id', $pagina->getCollection()->pluck('id'))
            ->orderBy('cuenta.name')->orderBy('cuenta.id')
            ->get(['asignacion.registro_id', 'cuenta.id', 'cuenta.name'])->groupBy('registro_id');
        $coberturas = AmbitoComercial::porCeremoniaDisponible()
            ? DB::table('autorizaciones_ceremonia')->whereIn('ceremonia_id', $pagina->getCollection()->pluck('ceremonia_id'))
                ->selectRaw('ceremonia_id, COUNT(*) as total')->groupBy('ceremonia_id')->pluck('total', 'ceremonia_id')
            : collect();
        $pagina->through(function ($inscripcion) use ($asignados, $coberturas) {
            $inscripcion->vendedores = $asignados->get($inscripcion->id, collect())->map(fn ($cuenta) => [
                'id' => $cuenta->id, 'nombre' => $cuenta->name,
            ])->values();
            $inscripcion->vendedores_de_ceremonia = (int) ($coberturas[$inscripcion->ceremonia_id] ?? 0);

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

    public function ceremonias(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        abort_unless(AmbitoComercial::porCeremoniaDisponible(), 503);
        $filtros = $request->validate([
            'buscar' => ['nullable', 'string', 'max:150'],
            'institucion_id' => ['nullable', 'integer', 'min:1'],
            'evento_id' => ['nullable', 'integer', 'min:1'],
            'ceremonia_id' => ['nullable', 'integer', 'min:1'],
            'programacion' => ['nullable', 'in:activa,historica'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $particular = Ceremonia::disponeDeDatosParticulares() ? "NULLIF(c.lugar, '')" : 'NULL';
        $consulta = DB::table('ceremonias as c')->join('eventos as e', 'e.id', '=', 'c.evento_id')
            ->join('instituciones as i', 'i.id', '=', 'e.institucion_id')->leftJoin('sedes as s', 's.id', '=', 'e.sede_id');
        foreach (['institucion_id' => 'i.id', 'evento_id' => 'e.id', 'ceremonia_id' => 'c.id'] as $campo => $columna) {
            if (isset($filtros[$campo])) {
                $consulta->where($columna, $filtros[$campo]);
            }
        }
        $this->filtrarProgramacion($consulta, $filtros['programacion'] ?? null);
        if ($filtros['buscar'] ?? false) {
            $patron = '%'.strtr($filtros['buscar'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(fn (Builder $fila) => $fila->whereRaw("c.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("i.nombre LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("COALESCE(s.nombre, '') LIKE ? ESCAPE '!'", [$patron]));
        }
        $pagina = $consulta->select('c.id', 'c.nombre', 'c.hora', 'c.orden', 'e.id as evento_id', 'e.fecha', 'e.cancelado_en',
            'i.nombre as institucion', 's.nombre as sede')
            ->selectRaw("COALESCE($particular, e.lugar) as lugar, ($particular IS NOT NULL) as lugar_particular")
            ->selectSub(DB::table('registros')->whereColumn('registros.ceremonia_id', 'c.id')->selectRaw('count(*)'), 'inscripciones')
            ->orderByDesc('e.fecha')->orderBy('c.orden')->orderBy('c.id')->paginate(25);
        $ids = $pagina->getCollection()->pluck('id');
        $autorizados = DB::table('autorizaciones_ceremonia as autorizacion')
            ->join('users as cuenta', 'cuenta.id', '=', 'autorizacion.vendedor_id')
            ->whereIn('autorizacion.ceremonia_id', $ids)->orderBy('cuenta.name')->orderBy('cuenta.id')
            ->get(['autorizacion.ceremonia_id', 'cuenta.id', 'cuenta.name']);
        $individuales = DB::table('asignaciones_comerciales as asignacion')
            ->join('registros as registro', 'registro.id', '=', 'asignacion.registro_id')
            ->whereIn('registro.ceremonia_id', $ids)
            ->groupBy('registro.ceremonia_id', 'asignacion.vendedor_id')
            ->selectRaw('registro.ceremonia_id, asignacion.vendedor_id, COUNT(*) as individuales')->get()
            ->groupBy(fn (object $fila): string => $fila->ceremonia_id.'-'.$fila->vendedor_id);
        $hoy = Evento::fechaOperativa();
        $pagina->through(function (object $ceremonia) use ($autorizados, $individuales, $hoy): object {
            $ceremonia->inscripciones = (int) $ceremonia->inscripciones;
            $ceremonia->lugar_particular = (bool) $ceremonia->lugar_particular;
            $ceremonia->estado = (new Evento)->forceFill([
                'fecha' => $ceremonia->fecha, 'cancelado_en' => $ceremonia->cancelado_en,
            ])->estado($hoy);
            unset($ceremonia->cancelado_en);
            $ceremonia->vendedores = $autorizados->where('ceremonia_id', $ceremonia->id)->map(function (object $cuenta) use ($individuales, $ceremonia): array {
                $individual = $individuales->get($ceremonia->id.'-'.$cuenta->id)?->first();

                return ['id' => $cuenta->id, 'nombre' => $cuenta->name, 'individuales' => (int) ($individual->individuales ?? 0)];
            })->values();

            return $ceremonia;
        });

        return response()->json([
            'ceremonias' => $pagina,
            'elegibles' => User::query()->whereHas('roles', fn ($rol) => $rol->where('codigo', 'vendedor'))
                ->with('roles:id,codigo')->orderByDesc('activa')->orderBy('name')->orderBy('id')->get(['id', 'name', 'activa'])
                ->map(fn (User $cuenta) => ['id' => $cuenta->id, 'name' => $cuenta->name,
                    'disponible' => $cuenta->activa && $cuenta->roles->contains('codigo', 'vendedor')]),
        ], headers: ['Cache-Control' => 'no-store, private']);
    }

    public function actualizarCeremonia(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        abort_unless(AmbitoComercial::porCeremoniaDisponible() && Schema::hasTable('auditoria_autorizaciones_ceremonia'), 503);
        $datos = $request->validate([
            'ceremonia_id' => ['required', 'integer', 'min:1'],
            'cambios' => ['required', 'array', 'min:1', 'max:20'],
            'cambios.*.vendedor_id' => ['required', 'integer', 'distinct', 'min:1'],
            'cambios.*.asignar' => ['required', 'boolean'],
        ]);
        $actor = $request->user();
        $vendedores = DB::transaction(function () use ($actor, $datos): array {
            $ids = collect([$actor->id])->merge(collect($datos['cambios'])->pluck('vendedor_id'))->unique()->sort()->values();
            $usuarios = User::query()->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $vigente = $usuarios->get($actor->id);
            abort_unless($vigente && $vigente->version_sesion === $actor->version_sesion, 401);
            $this->autorizar($vigente);
            $ceremonia = DB::table('ceremonias as c')->join('eventos as e', 'e.id', '=', 'c.evento_id')
                ->where('c.id', $datos['ceremonia_id'])->lockForUpdate()->select('c.id', 'e.cancelado_en')->first();
            abort_unless($ceremonia, 404);
            foreach ($datos['cambios'] as $cambio) {
                $vendedor = $usuarios->get($cambio['vendedor_id']);
                abort_unless($vendedor, 404);
                $asignar = (bool) $cambio['asignar'];
                if ($asignar) {
                    abort_unless($vendedor->activa && in_array('vendedor', $vendedor->codigosDeAcceso(), true) && ! $ceremonia->cancelado_en,
                        409, 'La cuenta o la ceremonia ya no está disponible para asignar.');
                }
                $par = ['ceremonia_id' => $datos['ceremonia_id'], 'vendedor_id' => $vendedor->id];
                $consulta = DB::table('autorizaciones_ceremonia')->where($par);
                $existe = $consulta->lockForUpdate()->first() !== null;
                if ($existe === $asignar) {
                    continue;
                }
                try {
                    if ($asignar) {
                        DB::table('autorizaciones_ceremonia')->insert($par);
                    } else {
                        $consulta->delete();
                    }
                } catch (UniqueConstraintViolationException) {
                    continue;
                }
                DB::table('auditoria_autorizaciones_ceremonia')->insert($par + [
                    'actor_id' => $vigente->id, 'accion' => $asignar ? 'asignar' : 'retirar', 'created_at' => now(),
                ]);
            }

            return DB::table('autorizaciones_ceremonia as autorizacion')
                ->join('users as cuenta', 'cuenta.id', '=', 'autorizacion.vendedor_id')
                ->where('autorizacion.ceremonia_id', $datos['ceremonia_id'])->orderBy('cuenta.name')->orderBy('cuenta.id')
                ->get(['cuenta.id', 'cuenta.name'])->map(fn (object $cuenta) => ['id' => $cuenta->id, 'nombre' => $cuenta->name])->all();
        }, 3);

        return response()->json(['ceremonia_id' => (int) $datos['ceremonia_id'], 'vendedores' => $vendedores],
            headers: ['Cache-Control' => 'no-store, private']);
    }

    public function revisiones(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        abort_unless(Schema::hasTable('revisiones_identidad'), 503);
        $filtros = $request->validate([
            'estado' => ['nullable', 'in:pendiente,resuelta'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $pagina = DB::table('revisiones_identidad as revision')
            ->join('ceremonias as c', 'c.id', '=', 'revision.ceremonia_id')
            ->join('eventos as e', 'e.id', '=', 'c.evento_id')
            ->join('instituciones as i', 'i.id', '=', 'e.institucion_id')
            ->join('users as vendedor', 'vendedor.id', '=', 'revision.vendedor_id')
            ->leftJoin('graduandos as coincidente', 'coincidente.id', '=', 'revision.graduando_coincidente_id')
            ->where('revision.estado', $filtros['estado'] ?? 'pendiente')
            ->orderByDesc('revision.id')->paginate(25, [
                'revision.id', 'revision.motivo', 'revision.estado', 'revision.nombres', 'revision.apellidos',
                'revision.tipo_documento', 'revision.numero_documento', 'revision.correo', 'revision.registro_id',
                'revision.created_at', 'c.nombre as ceremonia', 'i.nombre as institucion', 'vendedor.name as vendedor',
                'coincidente.id as coincidente_id', 'coincidente.nombre_completo as coincidente_nombre',
                'coincidente.tipo_documento as coincidente_tipo', 'coincidente.numero_documento as coincidente_documento',
            ]);

        return response()->json($pagina, headers: ['Cache-Control' => 'no-store, private']);
    }

    public function resolverRevision(Request $request, string $revision): JsonResponse
    {
        $this->autorizar($request->user());
        abort_unless(Schema::hasTable('revisiones_identidad'), 503);
        $datos = $request->validate([
            'accion' => ['required', 'in:confirmar,corresponder'],
            'graduando_id' => ['nullable', 'integer', 'min:1', 'required_if:accion,corresponder'],
            'tipo_documento' => ['nullable', 'required_with:numero_documento', 'in:'.implode(',', DocumentoDeIdentidad::TIPOS)],
            'numero_documento' => ['nullable', 'required_with:tipo_documento', 'bail', 'string', DocumentoDeIdentidad::reglaNumero($request->input('tipo_documento'))],
        ]);
        $actor = $request->user();
        DB::transaction(function () use ($actor, $datos, $revision): void {
            $vigente = User::query()->lockForUpdate()->find($actor->id);
            abort_unless($vigente && $vigente->version_sesion === $actor->version_sesion, 401);
            $this->autorizar($vigente);
            $fila = DB::table('revisiones_identidad')->where('id', $revision)->lockForUpdate()->first();
            abort_unless($fila, 404);
            abort_if($fila->estado !== 'pendiente', 409, 'La revisión ya fue resuelta.');
            if ($datos['accion'] === 'corresponder') {
                $destino = DB::table('graduandos')->where('id', $datos['graduando_id'])->lockForUpdate()->first();
                abort_unless($destino, 404);
                $this->pasarInscripcion($fila, (int) $destino->id);
                DB::table('revisiones_identidad')->where('id', $fila->id)->update([
                    'graduando_correspondiente_id' => $destino->id,
                    'estado' => 'resuelta',
                    'resolucion' => 'corresponder',
                    'resuelta_por' => $vigente->id,
                    'resuelta_en' => now(),
                    'updated_at' => now(),
                ]);

                return;
            }
            abort_unless($fila->registro_id, 422, 'Esta revisión no tiene una inscripción para habilitar.');
            $registro = DB::table('registros')->where('id', $fila->registro_id)->lockForUpdate()->first();
            abort_unless($registro, 404);
            $graduando = DB::table('graduandos')->where('id', $registro->graduando_id)->lockForUpdate()->first();
            abort_unless($graduando, 404);
            if (($datos['numero_documento'] ?? null) !== null) {
                abort_if($graduando->numero_documento !== null, 409, 'La identificación ya tiene documento. No se reescribe desde la revisión.');
                try {
                    DB::table('graduandos')->where('id', $graduando->id)->update([
                        'tipo_documento' => $datos['tipo_documento'],
                        'numero_documento' => $datos['numero_documento'],
                        'updated_at' => now(),
                    ]);
                } catch (UniqueConstraintViolationException) {
                    abort(409, 'El documento ya está registrado. Resuelve la correspondencia sin crear otra persona.');
                }
                $graduando = DB::table('graduandos')->where('id', $graduando->id)->first();
            }
            if ($graduando->tipo_documento === null || $graduando->numero_documento === null) {
                throw ValidationException::withMessages([
                    'numero_documento' => 'Agrega un documento válido antes de habilitar la venta.',
                ]);
            }
            DB::table('registros')->where('id', $registro->id)->update([
                'comercializable' => true,
                'revision_operativa' => 'resuelta',
                'updated_at' => now(),
            ]);
            DB::table('revisiones_identidad')->where('id', $fila->id)->update([
                'estado' => 'resuelta',
                'resolucion' => 'confirmar',
                'resuelta_por' => $vigente->id,
                'resuelta_en' => now(),
                'updated_at' => now(),
            ]);
        }, 3);

        return response()->json(['estado' => 'resuelta', 'resolucion' => $datos['accion']], headers: ['Cache-Control' => 'no-store, private']);
    }

    /** La inscripción que registró el vendedor, con sus ventas, pasa a la ficha correcta. */
    private function pasarInscripcion(object $revision, int $destino): void
    {
        $registro = $revision->registro_id === null ? null : DB::table('registros')->where('id', $revision->registro_id)->lockForUpdate()->first();
        if ($registro === null || (int) $registro->graduando_id === $destino) {
            return;
        }
        abort_if(DB::table('registros')->where('graduando_id', $destino)->where('ceremonia_id', $registro->ceremonia_id)->exists(),
            409, 'Esa persona ya está en la ceremonia con otra inscripción. Revisa sus ventas antes de unirlas.');
        DB::table('registros')->where('id', $registro->id)->update([
            'graduando_id' => $destino, 'revision_operativa' => 'resuelta', 'comercializable' => true, 'updated_at' => now(),
        ]);
    }

    private function autorizar(User $actor): void
    {
        Gate::forUser($actor)->authorize('gestionarCuentas', User::class);
        abort_if($actor->cambio_clave_pendiente, 403);
        abort_unless(config('comercial.habilitado'), 503,
            'La gestión de asignaciones todavía no está disponible.');
    }
}
