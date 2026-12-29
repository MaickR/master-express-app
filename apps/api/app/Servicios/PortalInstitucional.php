<?php

namespace App\Servicios;

use App\Actions\GestionarListado;
use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\MovimientoGraduacion;
use App\Models\Peticion;
use App\Models\PeticionMensaje;
use App\Models\Registro;
use App\Models\RevisionListado;
use App\Models\Sede;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Models\VinculoInstitucional;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Lo que lee una institución. Cada respuesta se arma campo por campo: lo interno, el contacto de las personas,
 * las ventas, los pagos y las prendas no tienen por dónde salir.
 */
class PortalInstitucional
{
    /** Una descarga cabe en una sola consulta. */
    private const int MAXIMO_INFORME = 5000;

    public function __construct(private readonly AmbitoInstitucional $ambito) {}

    /** @return Collection<int, array<string, mixed>> */
    public function contextos(User $actor): Collection
    {
        abort_unless($actor->accesoInstitucionalVerificado(), 403, 'Tu cuenta no tiene acceso a una institución.');
        $vinculos = $actor->vinculosInstitucionales()->where('estado', VinculoInstitucional::ACTIVO)
            ->with(['institucion.sedes', 'sedesAsignadas'])->orderBy('id')->get();
        abort_if($vinculos->isEmpty(), 403, 'Tu cuenta no tiene acceso a una institución.');

        return $vinculos->map(fn (VinculoInstitucional $vinculo): array => $vinculo->institucion->ficha() + [
            'nivel' => $vinculo->nivel,
            'sedes' => $vinculo->sedesPermitidas()->map(fn (Sede $sede): array => $sede->only(['id', 'nombre']))->values(),
            'whatsapp' => $this->whatsapp(),
        ]);
    }

    /** @return array<string, mixed> */
    public function inicio(VinculoInstitucional $vinculo): array
    {
        $eventos = $this->conCifras($this->ambito->eventos($vinculo)->whereNull('cancelado_en')->where('fecha', '>=', Evento::fechaOperativa()))
            ->orderBy('fecha')->orderBy('id')->get();
        $peticiones = $this->ambito->peticiones($vinculo);
        $pendientes = $this->porAtender($vinculo, $eventos);

        return [
            'proxima' => $eventos->isEmpty() ? null : $this->resumen($eventos->first()),
            'cifras' => [
                'ceremonias' => $eventos->sum(fn (Evento $evento) => $evento->ceremonias->count()),
                'graduandos' => $eventos->sum(fn (Evento $evento) => $this->inscritos($evento)),
                'en_revision' => (clone $peticiones)->where('estado', Peticion::EN_REVISION)->count(),
                'por_atender' => count($pendientes),
            ],
            'por_atender' => $pendientes,
            'primera_vez' => $eventos->isEmpty() && $this->ambito->eventos($vinculo)->doesntExist() && $peticiones->doesntExist(),
        ];
    }

    /** @param array<string, mixed> $filtros */
    public function graduaciones(VinculoInstitucional $vinculo, array $filtros): array
    {
        $hoy = Evento::fechaOperativa();
        $vista = $filtros['vista'] ?? 'proximas';
        $porVista = fn (Builder $eventos, string $cual): Builder => match ($cual) {
            'canceladas' => $eventos->whereNotNull('cancelado_en'),
            'realizadas' => $eventos->whereNull('cancelado_en')->where('fecha', '<', $hoy),
            default => $eventos->whereNull('cancelado_en')->where('fecha', '>=', $hoy),
        };
        $buscar = trim($filtros['buscar'] ?? '');
        $patron = '%'.addcslashes($buscar, '\\%_').'%';
        $base = $this->ambito->eventos($vinculo)
            ->when($filtros['sede_id'] ?? null, fn (Builder $eventos, $sede) => $eventos->where('sede_id', $sede))
            ->when($filtros['anio'] ?? null, fn (Builder $eventos, $anio) => $eventos->whereYear('fecha', $anio))
            ->when($buscar !== '', fn (Builder $eventos) => $eventos->where(fn (Builder $filtro) => $filtro->whereLike('lugar', $patron)
                ->orWhereHas('ceremonias', fn (Builder $ceremonias) => $ceremonias->whereLike('nombre', $patron)->orWhereLike('programas_previstos', $patron))));
        $conteos = [];
        foreach (['proximas', 'realizadas', 'canceladas'] as $cual) {
            $conteos[$cual] = $porVista(clone $base, $cual)->count();
        }
        $orden = $vista === 'proximas' ? 'asc' : 'desc';
        $pagina = $this->conCifras($porVista($base, $vista))->orderBy('fecha', $orden)->orderBy('id', $orden)->paginate(12)->appends($filtros)
            ->through(fn (Evento $evento): array => $this->resumen($evento));

        return $pagina->toArray() + [
            'conteos' => $conteos,
            'anios' => $this->ambito->eventos($vinculo)->selectRaw('DISTINCT YEAR(fecha) as anio')->orderByDesc('anio')->pluck('anio')->map(intval(...))->all(),
        ];
    }

    /** @return array<string, mixed> */
    public function graduacion(VinculoInstitucional $vinculo, int $id): array
    {
        $evento = $this->conCifras($this->ambito->eventos($vinculo))->find($id);
        abort_unless($evento, 404, AmbitoInstitucional::NO_DISPONIBLE);
        $programas = Registro::query()->whereIn('ceremonia_id', $evento->ceremonias->pluck('id'))->whereNotNull('programa_academico')
            ->distinct()->orderBy('programa_academico')->get(['ceremonia_id', 'programa_academico'])->groupBy('ceremonia_id');
        $abierta = Peticion::query()->where('cambio_abierto', $evento->id)->first();

        return $this->resumen($evento) + [
            'revision' => $evento->revision,
            'servicios' => $evento->servicios,
            'servicio_otro' => $evento->servicio_otro,
            'ceremonias' => $evento->ceremonias->map(fn (Ceremonia $fila): array => [
                'id' => $fila->id, 'nombre' => $fila->nombre, 'hora' => self::hora($fila), 'lugar' => $fila->lugar,
                'inscritos' => (int) $fila->registros_count, 'esperados' => $fila->graduandos_previstos,
                'programas_previstos' => $fila->programas_previstos,
                // * Nulo: usa los servicios del día.
                'servicios' => $fila->servicios, 'servicio_otro' => $fila->servicio_otro,
                'programas' => ($programas[$fila->id] ?? collect())->pluck('programa_academico')->values(),
            ])->values(),
            'listado' => EstadoListado::de($evento) + ['abierto' => GestionarListado::abierto($evento)],
            'revisiones' => $this->revisiones($evento),
            'cambio_abierto' => $abierta ? ['id' => $abierta->id, 'numero' => $abierta->numero(), 'tipo' => $abierta->tipo] : null,
            'movimientos' => $evento->movimientos()->with(['actor:id,name', 'peticion:id'])->orderByDesc('id')->limit(200)->get()
                ->map(fn (MovimientoGraduacion $fila): array => [
                    'id' => $fila->id, 'accion' => $fila->accion, 'detalle' => array_is_list($fila->detalle ?? []) ? $fila->detalle ?? [] : [],
                    'cantidad' => $fila->detalle['cantidad'] ?? null, 'ceremonia' => $fila->detalle['ceremonia'] ?? null, 'fecha' => $fila->created_at->toISOString(),
                    'quien' => $fila->lado === PeticionMensaje::MASTER_EXPRESS ? 'Master Express' : ($fila->actor?->name ?? 'La institución'),
                    'peticion' => $fila->peticion ? ['id' => $fila->peticion_id, 'numero' => $fila->peticion->numero()] : null,
                ]),
        ];
    }

    /**
     * @param  array<string, mixed>  $filtros
     * @return Builder<Registro>
     */
    public function consultaGraduandos(VinculoInstitucional $vinculo, array $filtros): Builder
    {
        $hoy = Evento::fechaOperativa();
        $buscar = trim($filtros['buscar'] ?? '');

        return $this->ambito->registros($vinculo)
            ->when($filtros['evento_id'] ?? null, fn (Builder $filas, $id) => $filas->whereHas('ceremonia', fn (Builder $ceremonia) => $ceremonia->where('evento_id', $id)),
                fn (Builder $filas) => $filas->whereHas('ceremonia.evento', fn (Builder $eventos) => $eventos->whereNull('cancelado_en')
                    ->where('fecha', ($filtros['momento'] ?? 'proximas') === 'realizadas' ? '<' : '>=', $hoy)))
            ->when($filtros['ceremonia_id'] ?? null, fn (Builder $filas, $id) => $filas->where('ceremonia_id', $id))
            ->when($filtros['programa'] ?? null, fn (Builder $filas, $programa) => $filas->where('programa_academico', $programa))
            ->when($buscar !== '', fn (Builder $filas) => $filas->whereHas('graduando', fn (Builder $persona) => $persona
                ->whereLike('nombre_completo', '%'.addcslashes($buscar, '\\%_').'%')));
    }

    /** @param array<string, mixed> $filtros */
    public function graduandos(VinculoInstitucional $vinculo, array $filtros): array
    {
        $sinDocumento = fn (Builder $persona) => $persona->whereNull('numero_documento');
        $base = $this->consultaGraduandos($vinculo, $filtros);
        $conteos = ['todos' => (clone $base)->count(), 'sin_documento' => (clone $base)->whereHas('graduando', $sinDocumento)->count()];
        /** @var LengthAwarePaginator $pagina */
        $pagina = $base->when(($filtros['pendiente'] ?? null) === 'documento', fn (Builder $filas) => $filas->whereHas('graduando', $sinDocumento))
            ->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->select('registros.*')
            ->with(['graduando', 'ceremonia.evento'])->orderBy('graduandos.nombre_completo')->orderBy('registros.id')->paginate(25)->appends($filtros);
        $propios = $this->autoresDeLaInstitucion($vinculo);
        $reservados = RevisarListado::identidadReservada($vinculo->institucion_id, $pagina->getCollection()->pluck('graduando_id'));

        return $pagina->through(fn (Registro $fila): array => $this->graduando($fila, $propios, $reservados))->toArray() + [
            'conteos' => $conteos,
            'graduaciones' => $this->conCifras($this->ambito->eventos($vinculo)->whereNull('cancelado_en')
                ->where('fecha', ($filtros['momento'] ?? 'proximas') === 'realizadas' ? '<' : '>=', Evento::fechaOperativa()))
                ->orderBy('fecha')->orderBy('id')->limit(200)->get()->map(fn (Evento $evento): array => [
                    'id' => $evento->id, 'fecha' => $evento->fecha->toDateString(), 'sede' => $evento->sede?->nombre,
                    'ceremonias' => $evento->ceremonias->map(fn (Ceremonia $fila): array => ['id' => $fila->id, 'nombre' => $fila->nombre, 'hora' => self::hora($fila)]),
                ]),
            'programas' => $this->consultaGraduandos($vinculo, array_diff_key($filtros, ['programa' => 1, 'buscar' => 1]))
                ->whereNotNull('programa_academico')->distinct()->orderBy('programa_academico')->limit(200)->pluck('programa_academico'),
        ];
    }

    /** @return array<string, mixed> */
    public function unGraduando(VinculoInstitucional $vinculo, int $registro): array
    {
        $fila = $this->ambito->registros($vinculo)->with(['graduando', 'ceremonia.evento'])->find($registro);
        abort_unless($fila, 404, AmbitoInstitucional::NO_DISPONIBLE);

        return $this->graduando($fila, $this->autoresDeLaInstitucion($vinculo), RevisarListado::identidadReservada($vinculo->institucion_id, collect([$fila->graduando_id])));
    }

    /**
     * El listado completo para descargar, con el mismo filtro de la pantalla.
     *
     * @param  array<string, mixed>  $filtros
     * @return array<string, mixed>
     */
    public function informe(VinculoInstitucional $vinculo, array $filtros): array
    {
        $consulta = $this->consultaGraduandos($vinculo, $filtros)
            ->when(($filtros['pendiente'] ?? null) === 'documento', fn (Builder $filas) => $filas->whereHas('graduando', fn (Builder $persona) => $persona->whereNull('numero_documento')));
        abort_if((clone $consulta)->count() > self::MAXIMO_INFORME, 422, 'Son demasiados para un solo archivo. Elige una graduación.');
        $propios = $this->autoresDeLaInstitucion($vinculo);

        return ['institucion' => $vinculo->institucion->nombre, 'data' => $consulta->with(['graduando', 'ceremonia.evento'])->orderBy('ceremonia_id')->get()
            ->sortBy(fn (Registro $fila): array => [$fila->ceremonia->evento->fecha->toDateString(), $fila->ceremonia_id, (string) $fila->programa_academico, $fila->graduando->nombre_completo])
            ->map(fn (Registro $fila): array => $this->graduando($fila, $propios, collect()))->values()];
    }

    /** Las filas que esperan a Master Express o que no se agregaron. Solo repite lo que la institución escribió. @return Collection<int, array<string, mixed>> */
    private function revisiones(Evento $evento): Collection
    {
        return RevisionListado::query()->with('ceremonia:id,nombre')->whereIn('ceremonia_id', $evento->ceremonias->pluck('id'))
            ->whereIn('estado', [RevisionListado::PENDIENTE, RevisionListado::DESCARTADA])->orderBy('id')->limit(200)->get()
            ->map(fn (RevisionListado $fila): array => ['id' => $fila->id, 'nombre' => $fila->nombre, 'ceremonia' => $fila->ceremonia->nombre, 'estado' => $fila->estado, 'respuesta' => $fila->respuesta]);
    }

    /**
     * @param  Collection<int, int>  $propios
     * @param  Collection<int, int>  $reservados
     * @return array<string, mixed>
     */
    public function graduando(Registro $fila, Collection $propios, Collection $reservados): array
    {
        $persona = $fila->graduando;

        return [
            'id' => $fila->id,
            'nombre' => $persona->nombre_completo,
            'nombres' => $persona->nombres,
            'apellidos' => $persona->apellidos,
            'documento' => $persona->numero_documento === null ? null
                : ['tipo' => $persona->tipo_documento, 'terminacion' => DocumentoDeIdentidad::terminacion($persona->numero_documento)],
            'programa' => $fila->programa_academico,
            'ceremonia' => ['id' => $fila->ceremonia_id, 'nombre' => $fila->ceremonia->nombre],
            'evento' => ['id' => $fila->ceremonia->evento_id, 'fecha' => $fila->ceremonia->evento->fecha->toDateString()],
            'revision' => GestionarListado::revision($fila),
            'editable' => GestionarListado::abierto($fila->ceremonia->evento),
            // * Con cuenta propia o en otra institución, el nombre y el documento los corrige Master Express.
            'identidad_editable' => ! $reservados->contains($persona->id),
            // * Quien lo inscribió se dice por su lado, nunca por su nombre.
            'agregado_por' => $propios->contains($fila->actor_id) ? 'institucion' : 'master_express',
        ];
    }

    /** @return Collection<int, int> */
    public function autoresDeLaInstitucion(VinculoInstitucional $vinculo): Collection
    {
        return VinculoInstitucional::query()->where('institucion_id', $vinculo->institucion_id)->pluck('user_id');
    }

    /** @return array<string, mixed> */
    public function institucion(VinculoInstitucional $vinculo): array
    {
        $institucion = $vinculo->institucion;
        $companeros = $institucion->vinculos()->with(['usuario:id,name', 'sedesAsignadas'])->orderBy('id')->get()
            // * El Apoyo solo ve su propio acceso y a quien representa a toda la institución.
            ->filter(fn (VinculoInstitucional $fila) => $vinculo->esPrincipal() || $fila->id === $vinculo->id || $fila->esPrincipal())
            ->reject(fn (VinculoInstitucional $fila) => $fila->estado === VinculoInstitucional::SUSPENDIDO);

        return $institucion->ficha() + [
            'nivel' => $vinculo->nivel,
            'sedes' => $this->sedes($vinculo, $companeros),
            'representantes' => $companeros->map(fn (VinculoInstitucional $fila): array => [
                'id' => $fila->id, 'nombre' => $fila->usuario->name, 'cargo' => $fila->cargo, 'nivel' => $fila->nivel, 'soy_yo' => $fila->id === $vinculo->id,
                'activo' => $fila->estado === VinculoInstitucional::ACTIVO,
                'sedes' => $fila->esPrincipal() ? [] : $fila->sedesAsignadas->pluck('nombre')->values(),
            ])->values(),
        ];
    }

    /** Cada sede con lo que viene y quién la lleva. @param Collection<int, VinculoInstitucional> $companeros @return Collection<int, array<string, mixed>> */
    private function sedes(VinculoInstitucional $vinculo, Collection $companeros): Collection
    {
        $eventos = $this->conCifras($this->ambito->eventos($vinculo)->whereNull('cancelado_en')->where('fecha', '>=', Evento::fechaOperativa()))
            ->orderBy('fecha')->get()->groupBy('sede_id');
        $activos = $companeros->where('estado', VinculoInstitucional::ACTIVO);

        return $vinculo->sedesPermitidas()->map(function (Sede $sede) use ($eventos, $activos): array {
            $propios = $eventos->get($sede->id, collect());
            $apoyos = $activos->filter(fn (VinculoInstitucional $fila) => ! $fila->esPrincipal() && $fila->sedesAsignadas->contains('id', $sede->id));
            // * Sin alguien propio, la lleva quien maneja toda la institución.
            $encargados = $apoyos->isNotEmpty() ? $apoyos : $activos->filter(fn (VinculoInstitucional $fila) => $fila->esPrincipal());

            return $sede->only(['id', 'nombre']) + [
                'graduaciones' => $propios->count(),
                'graduandos' => $propios->sum(fn (Evento $evento) => $this->inscritos($evento)),
                'proxima' => $propios->first()?->fecha->toDateString(),
                'encargados' => $encargados->map(fn (VinculoInstitucional $fila) => $fila->usuario->name)->values(),
            ];
        })->values();
    }

    /** @param Builder<Evento> $eventos @return Builder<Evento> */
    private function conCifras(Builder $eventos): Builder
    {
        return $eventos->with(['sede', 'ceremonias' => fn ($ceremonias) => $ceremonias->withCount(['registros',
            'registros as sin_documento_count' => fn ($registros) => $registros->whereHas('graduando', fn ($persona) => $persona->whereNull('numero_documento'))])]);
    }

    /** @return array<string, mixed> */
    private function resumen(Evento $evento): array
    {
        return [
            'id' => $evento->id,
            'fecha' => $evento->fecha->toDateString(),
            'estado' => $evento->estado(Evento::fechaOperativa()),
            'sede' => $evento->sede?->nombre,
            'lugar' => $evento->lugar,
            'horas' => $evento->ceremonias->map(self::hora(...))->values(),
            'inscritos' => $this->inscritos($evento),
            'esperados' => $evento->esperados(),
            'sin_documento' => (int) $evento->ceremonias->sum('sin_documento_count'),
            'origen' => $evento->peticion_id === null ? 'master_express' : 'institucion',
        ];
    }

    /** Lo que falta, en el orden en que conviene hacerlo: responder, y luego lo de la graduación más cercana. @param Collection<int, Evento> $eventos */
    private function porAtender(VinculoInstitucional $vinculo, Collection $eventos): array
    {
        $tareas = $this->ambito->peticiones($vinculo)->where('estado', Peticion::FALTA_DATO)->orderBy('updated_at')->get()
            ->map(fn (Peticion $fila): array => ['tipo' => 'responder', 'peticion_id' => $fila->id, 'numero' => $fila->numero(),
                'texto' => $fila->mensajes()->where('lado', PeticionMensaje::MASTER_EXPRESS)->get()->last()?->texto])->all();
        foreach ($eventos as $evento) {
            $base = ['evento_id' => $evento->id, 'fecha' => $evento->fecha->toDateString()];
            $estado = EstadoListado::de($evento)['estado'];
            $faltan = $evento->ceremonias->filter(fn (Ceremonia $fila): bool => (int) $fila->registros_count < max(1, (int) $fila->graduandos_previstos));
            // * Un listado confirmado está completo aunque se hayan esperado más personas.
            foreach ($estado === 'confirmado' ? [] : $faltan as $ceremonia) {
                $tareas[] = ['tipo' => 'subir', 'ceremonia_id' => $ceremonia->id, 'ceremonia' => $ceremonia->nombre,
                    'faltan' => $ceremonia->graduandos_previstos === null ? null : $ceremonia->graduandos_previstos - (int) $ceremonia->registros_count] + $base;
            }
            if ($estado === 'cambio' || ($estado === 'sin_confirmar' && $faltan->isEmpty() && $evento->ceremonias->isNotEmpty())) {
                $tareas[] = ['tipo' => $estado === 'cambio' ? 'reconfirmar' : 'confirmar', 'cantidad' => $this->inscritos($evento)] + $base;
            }
            if ($sin = (int) $evento->ceremonias->sum('sin_documento_count')) {
                $tareas[] = ['tipo' => 'documentos', 'cantidad' => $sin] + $base;
            }
        }
        if ($vinculo->esPrincipal() && $vinculo->institucion->nit !== null) {
            $registros = SolicitudInstitucional::query()->where('nit', $vinculo->institucion->nit)->where('estado', SolicitudInstitucional::PENDIENTE)->count();
            if ($registros > 0) {
                $tareas[] = ['tipo' => 'representante', 'cantidad' => $registros];
            }
        }

        return $tareas;
    }

    private function inscritos(Evento $evento): int
    {
        return (int) $evento->ceremonias->sum('registros_count');
    }

    public static function hora(Ceremonia $ceremonia): ?string
    {
        return $ceremonia->hora === null ? null : substr($ceremonia->hora, 0, 5);
    }

    private function whatsapp(): ?string
    {
        $numero = preg_replace('/\D/', '', (string) config('instituciones.whatsapp'));

        return strlen($numero) >= 10 ? $numero : null;
    }
}
