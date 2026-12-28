<?php

namespace App\Servicios;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Peticion;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoInstitucional;
use Illuminate\Database\Eloquent\Builder;

/**
 * Lo que una cuenta institucional puede leer y tocar. Principal: toda la institución. Apoyo: las sedes asignadas.
 * Toda consulta y escritura del portal pasa por aquí; lo ajeno y lo inexistente responden igual.
 */
class AmbitoInstitucional
{
    public const string NO_DISPONIBLE = 'No encontramos eso en tu institución.';

    public function vinculo(User $actor, int $institucion, bool $bloquear = false): VinculoInstitucional
    {
        abort_unless($actor->accesoInstitucionalVerificado(), 403, 'Tu cuenta no tiene acceso a una institución.');
        $vinculo = $actor->vinculosInstitucionales()->where('estado', VinculoInstitucional::ACTIVO)
            ->where('institucion_id', $institucion)->when($bloquear, fn ($consulta) => $consulta->lockForUpdate())->first();
        abort_unless($vinculo, 403, 'Tu cuenta no tiene acceso a esa institución.');

        return $vinculo;
    }

    /** Relee la cuenta y su acceso con bloqueo: una suspensión simultánea gana. */
    public function vinculoVigente(User $actor, int $institucion): VinculoInstitucional
    {
        $vigente = User::query()->lockForUpdate()->find($actor->id);
        abort_if(! $vigente || $vigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');

        return $this->vinculo($vigente, $institucion, true)->setRelation('usuario', $vigente);
    }

    public function permiteSede(VinculoInstitucional $vinculo, ?int $sede): bool
    {
        return $sede !== null && $vinculo->sedesPermitidas()->contains('id', $sede);
    }

    /** @return Builder<Evento> */
    public function eventos(VinculoInstitucional $vinculo): Builder
    {
        return Evento::query()->where('eventos.institucion_id', $vinculo->institucion_id)
            // * Una graduación antigua sin sede solo la ve quien ve toda la institución.
            ->when(! $vinculo->esPrincipal(), fn (Builder $eventos) => $eventos
                ->whereIn('eventos.sede_id', $vinculo->sedesPermitidas()->pluck('id')));
    }

    /** @return Builder<Registro> */
    public function registros(VinculoInstitucional $vinculo): Builder
    {
        return Registro::query()->whereIn('registros.ceremonia_id', Ceremonia::query()->select('id')
            ->whereIn('evento_id', $this->eventos($vinculo)->select('eventos.id')));
    }

    /**
     * Las de su ámbito. Sin sede las ve quien maneja toda la institución o quien la escribió; un borrador, solo su autor.
     *
     * @return Builder<Peticion>
     */
    public function peticiones(VinculoInstitucional $vinculo): Builder
    {
        return Peticion::query()->where('peticiones.institucion_id', $vinculo->institucion_id)
            ->where(fn (Builder $visible) => $visible->where('peticiones.autor_id', $vinculo->user_id)
                ->orWhere('peticiones.estado', '<>', Peticion::BORRADOR))
            ->when(! $vinculo->esPrincipal(), fn (Builder $propias) => $propias->where(fn (Builder $visible) => $visible
                ->whereIn('peticiones.sede_id', $vinculo->sedesPermitidas()->pluck('id'))
                ->orWhere(fn (Builder $sinSede) => $sinSede->whereNull('peticiones.sede_id')->where('peticiones.autor_id', $vinculo->user_id))));
    }

    public function evento(VinculoInstitucional $vinculo, int $evento, bool $bloquear = false): Evento
    {
        $fila = $this->eventos($vinculo)->when($bloquear, fn (Builder $consulta) => $consulta->lockForUpdate())->find($evento);
        abort_unless($fila, 404, self::NO_DISPONIBLE);

        return $fila;
    }

    /** Bloquea la graduación completa, que ordena las escrituras del listado y los cambios de fecha. */
    public function ceremonia(VinculoInstitucional $vinculo, int $ceremonia, bool $bloquear = false): Ceremonia
    {
        $fila = Ceremonia::query()->find($ceremonia);
        abort_unless($fila, 404, self::NO_DISPONIBLE);

        return $fila->setRelation('evento', $this->evento($vinculo, (int) $fila->evento_id, $bloquear));
    }
}
