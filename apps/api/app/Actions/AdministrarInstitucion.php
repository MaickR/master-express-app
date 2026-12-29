<?php

namespace App\Actions;

use App\Models\EventoDeCuenta;
use App\Models\Institucion;
use App\Models\Sede;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Models\VinculoInstitucional;
use App\Servicios\ClaveDeInscripcion;
use App\Servicios\PorConfirmar;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Lo que Administración hace sobre una institución sin que nadie se haya registrado. */
class AdministrarInstitucion
{
    public function __construct(private readonly ClaveDeInscripcion $clave) {}

    /** @param array<string, mixed> $datos */
    public function crear(User $actor, array $datos): Institucion
    {
        $operacion = strtolower($datos['operation_id']);
        $campos = Arr::only($datos, ['nombre', 'tipo', 'nit', 'ciudad', 'contacto_nombre', 'contacto_dato']);
        $huella = hash('sha256', json_encode([$campos, $datos['sede']], JSON_THROW_ON_ERROR));

        return DB::transaction(function () use ($actor, $datos, $campos, $operacion, $huella): Institucion {
            $responsable = $this->responsable($actor);
            $previa = Institucion::query()->where('creada_por', $responsable->id)->where('operation_id', $operacion)->first();
            if ($previa) {
                abort_unless(hash_equals($previa->huella_solicitud, $huella), 409, 'La operación ya corresponde a otros datos.');

                return $previa;
            }
            $this->exigirNitLibre($campos['nit'] ?? null);
            if (! ($datos['confirmar_parecida'] ?? false)) {
                $parecidas = $this->parecidas($campos['nombre'], $campos['nit'] ?? null);
                if ($parecidas->isNotEmpty()) {
                    $this->conflicto('nombre_parecido', 'Ya hay una institución con un nombre parecido. Revisa si es la misma.', $parecidas);
                }
            }
            $institucion = (new Institucion)->forceFill($campos + [
                'creada_por' => $responsable->id, 'operation_id' => $operacion, 'huella_solicitud' => $huella,
            ]);
            $this->guardar($institucion);
            $institucion->sedes()->create(['nombre' => $datos['sede']]);

            return $institucion;
        }, 3);
    }

    /** @param array<string, mixed> $datos */
    public function editar(User $actor, int $id, array $datos): Institucion
    {
        return $this->conInstitucion($actor, $id, function (Institucion $institucion) use ($datos): void {
            abort_unless($institucion->revision === (int) $datos['revision'], 409, 'Alguien cambió estos datos. Ábrelos de nuevo para ver lo nuevo.');
            $campos = Arr::only($datos, ['nombre', 'tipo', 'nit', 'ciudad', 'contacto_nombre', 'contacto_dato']);
            if (($campos['nit'] ?? null) !== null && $campos['nit'] !== $institucion->nit) {
                $this->exigirNitLibre($campos['nit'], $institucion->id);
            }
            $institucion->forceFill($campos + ['revision' => $institucion->revision + 1]);
            $this->guardar($institucion);
        });
    }

    public function agregarSede(User $actor, int $id, string $nombre): Sede
    {
        $sede = null;
        $this->conInstitucion($actor, $id, function (Institucion $institucion) use ($nombre, &$sede): void {
            $sede = $this->sedeNueva($institucion, $nombre);
        });

        return $sede;
    }

    /** La institución ya debe estar bloqueada. */
    public function sedeNueva(Institucion $institucion, string $nombre): Sede
    {
        $this->exigirNombreLibre($institucion, $nombre);

        return $institucion->sedes()->create(['nombre' => $nombre]);
    }

    public function renombrarSede(User $actor, int $id, int $sede, string $nombre): Sede
    {
        $renombrada = null;
        $this->conInstitucion($actor, $id, function (Institucion $institucion) use ($sede, $nombre, &$renombrada): void {
            $renombrada = $this->sedeConOtroNombre($institucion, $sede, $nombre);
        });

        return $renombrada;
    }

    /** La institución ya debe estar bloqueada. */
    public function sedeConOtroNombre(Institucion $institucion, int $id, string $nombre): Sede
    {
        $sede = $institucion->sedes()->find($id);
        abort_unless($sede, 404, 'Esa sede no es de esta institución.');
        $this->exigirNombreLibre($institucion, $nombre, $sede->id);
        $sede->nombre = $nombre;
        $sede->saveOrFail();

        return $sede;
    }

    private function exigirNombreLibre(Institucion $institucion, string $nombre, ?int $excepto = null): void
    {
        $clave = $this->clave->plegar($nombre);
        abort_if($institucion->sedes()->get()->contains(fn (Sede $sede) => $sede->id !== $excepto && $this->clave->plegar($sede->nombre) === $clave),
            409, 'Esa sede ya está en la lista.');
    }

    public function suspender(User $actor, int $vinculo, string $motivo): VinculoInstitucional
    {
        return $this->conVinculo($actor, $vinculo, 'suspender-acceso', function (VinculoInstitucional $fila, User $responsable) use ($motivo): void {
            abort_if($fila->estado === VinculoInstitucional::SUSPENDIDO, 409, 'Ese acceso ya está suspendido.');
            $fila->forceFill([
                'estado' => VinculoInstitucional::SUSPENDIDO, 'suspendido_en' => now(),
                'suspendido_por' => $responsable->id, 'motivo_suspension' => $motivo,
            ]);
        });
    }

    public function reactivar(User $actor, int $vinculo): VinculoInstitucional
    {
        return $this->conVinculo($actor, $vinculo, 'reactivar-acceso', function (VinculoInstitucional $fila): void {
            abort_unless($fila->estado === VinculoInstitucional::SUSPENDIDO, 409, 'Ese acceso no está suspendido.');
            $sinActivar = $fila->solicitud->requiere_activacion && $fila->solicitud->activada_en === null;
            $fila->forceFill([
                'estado' => $sinActivar ? VinculoInstitucional::PENDIENTE : VinculoInstitucional::ACTIVO,
                'suspendido_en' => null, 'suspendido_por' => null, 'motivo_suspension' => null,
            ]);
        });
    }

    /** @param list<int> $sedes */
    public function cambiarAlcance(User $actor, int $vinculo, string $nivel, array $sedes): VinculoInstitucional
    {
        return $this->conVinculo($actor, $vinculo, 'alcance-acceso', function (VinculoInstitucional $fila) use ($nivel, $sedes): void {
            if ($nivel === VinculoInstitucional::APOYO) {
                abort_if($sedes === [], 422, 'Elige al menos una sede para el Apoyo.');
                abort_unless($fila->institucion->sedes()->whereIn('id', $sedes)->count() === count($sedes), 409, 'Una de las sedes no es de esta institución.');
                $fila->sedesAsignadas()->sync($sedes);
                $fila->sede_id = $sedes[0];
            }
            $fila->nivel = $nivel;
        });
    }

    /** @return Collection<int, Institucion> */
    public function parecidas(string $nombre, ?string $nit = null, ?int $excepto = null): Collection
    {
        $buscado = $this->nucleo($nombre);

        return Institucion::query()->when($excepto, fn ($consulta) => $consulta->whereKeyNot($excepto))
            ->orderBy('nombre')->get(['id', 'nombre', 'tipo', 'nit', 'ciudad'])
            // * Dos NIT conocidos y distintos son dos instituciones, aunque se llamen igual.
            ->reject(fn (Institucion $fila) => $nit !== null && $fila->nit !== null && $fila->nit !== $nit)
            ->filter(function (Institucion $fila) use ($buscado): bool {
                $guardado = $this->nucleo($fila->nombre);
                similar_text($buscado, $guardado, $porcentaje);

                return $buscado !== '' && $guardado !== '' && ($buscado === $guardado || $porcentaje >= 85);
            })->values();
    }

    private function nucleo(string $nombre): string
    {
        $palabras = preg_split('/[^\p{L}\p{N}]+/u', $this->clave->plegar($nombre), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return implode(' ', array_diff($palabras, ['colegio', 'universidad', 'institucion', 'educativa', 'instituto', 'el', 'la', 'de', 'del', 'los', 'las']));
    }

    private function exigirNitLibre(?string $nit, ?int $excepto = null): void
    {
        $existente = $nit === null ? null : Institucion::query()->where('nit', $nit)
            ->when($excepto, fn ($consulta) => $consulta->whereKeyNot($excepto))->first(['id', 'nombre', 'tipo', 'nit', 'ciudad']);
        if ($existente) {
            $this->conflicto('nit_repetido', 'Ya existe una institución con este NIT.', collect([$existente]));
        }
    }

    /** @param Collection<int, Institucion> $instituciones */
    private function conflicto(string $codigo, string $mensaje, Collection $instituciones): never
    {
        PorConfirmar::pedir($codigo, $mensaje, ['instituciones' => $instituciones->take(5)->map(fn (Institucion $fila) => $fila->ficha())->values()]);
    }

    private function guardar(Institucion $institucion): void
    {
        try {
            $institucion->saveOrFail();
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Ya existe una institución con este NIT.');
        }
    }

    private function conInstitucion(User $actor, int $id, \Closure $cambio): Institucion
    {
        return DB::transaction(function () use ($actor, $id, $cambio): Institucion {
            $this->responsable($actor);
            $institucion = Institucion::query()->lockForUpdate()->find($id);
            abort_unless($institucion, 404, 'La institución no existe.');
            $cambio($institucion);

            return $institucion;
        }, 3);
    }

    private function conVinculo(User $actor, int $id, string $accion, \Closure $cambio): VinculoInstitucional
    {
        return DB::transaction(function () use ($actor, $id, $accion, $cambio): VinculoInstitucional {
            $responsable = $this->responsable($actor);
            $fila = VinculoInstitucional::query()->with(['institucion', 'solicitud'])->lockForUpdate()->find($id);
            abort_unless($fila, 404, 'Ese representante no existe.');
            $cambio($fila, $responsable);
            $fila->saveOrFail();
            EventoDeCuenta::create(['actor_id' => $responsable->id, 'cuenta_id' => $fila->user_id, 'accion' => $accion]);

            return $fila;
        }, 3);
    }

    private function responsable(User $actor): User
    {
        $vigente = User::query()->lockForUpdate()->find($actor->id);
        abort_if(! $vigente || $vigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
        abort_if($vigente->cambio_clave_pendiente, 403);
        Gate::forUser($vigente)->authorize('decidir', SolicitudInstitucional::class);

        return $vigente;
    }
}
