<?php

namespace App\Actions;

use App\Jobs\AvisarCambioDirecto;
use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\MovimientoGraduacion;
use App\Models\PeticionMensaje;
use App\Models\User;
use App\Servicios\AvisosAGraduandos;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ModificarEvento
{
    /** Con «avisar», la institución recibe un correo si cambia la fecha, la hora o el lugar. Lo que viene de una solicitud ya tiene su respuesta. El graduando recibe el suyo siempre. */
    public function actualizar(User $actor, string $id, array $datos, bool $avisar = false): Evento
    {
        $movimiento = null;
        $evento = $this->conBloqueo($actor, $id, 'update', function (Evento $evento, User $actorVigente) use ($datos, &$movimiento): void {
            $movimiento = null;
            $hoy = Evento::fechaOperativa();
            abort_unless(in_array($evento->estado($hoy), ['proximo', 'en_ejecucion'], true), 409, 'Solo se puede editar la programación activa.');
            abort_if($evento->revision !== (int) $datos['revision'], 409, 'Alguien actualizó el evento. Abre el formulario de nuevo para ver los cambios.');

            if (isset($datos['fecha']) && $datos['fecha'] < $hoy) {
                throw ValidationException::withMessages(['evento.fecha' => 'Selecciona hoy o una fecha futura en Colombia.']);
            }

            $antes = $evento->programacion();
            $particularesHabilitados = Ceremonia::disponeDeDatosParticulares();
            foreach ($datos['ceremonias'] ?? [] as $indice => $cambio) {
                $particulares = Arr::only($cambio, Ceremonia::CAMPOS_PARTICULARES);
                abort_if($particulares !== [] && ! $particularesHabilitados, 503, 'Los datos particulares de ceremonia aún no están habilitados.');
                $ceremonia = $evento->ceremonias()->find($cambio['id']);
                if (! $ceremonia) {
                    throw ValidationException::withMessages(["evento.ceremonias.{$indice}.id" => 'La ceremonia no pertenece al evento.']);
                }
                $ceremonia->fill(Arr::only($cambio, ['nombre', 'hora']) + $particulares)->saveOrFail();
            }

            $evento->fill(Arr::only($datos, ['fecha', 'lugar', 'graduandos_previstos', 'responsable', 'observaciones']));
            $evento->revision++;
            $evento->saveOrFail();
            // * Un cambio solo de notas internas no aparece en el historial de la institución.
            if ($cambios = Evento::cambios($antes, $evento->programacion())) {
                $movimiento = MovimientoGraduacion::anotar($evento, $actorVigente, PeticionMensaje::MASTER_EXPRESS, 'cambiada', $cambios);
                AvisosAGraduandos::cambio($movimiento);
            }
        });
        if ($avisar) {
            AvisarCambioDirecto::encolar($movimiento);
        }

        return $evento;
    }

    public function cancelar(User $actor, string $id, bool $avisar = false): Evento
    {
        $movimiento = null;
        $evento = $this->conBloqueo($actor, $id, 'cancel', function (Evento $evento, User $actorVigente) use (&$movimiento): void {
            $movimiento = null;
            if ($evento->cancelado_en !== null) {
                return;
            }
            abort_unless($evento->estado(Evento::fechaOperativa()) === 'proximo', 409, 'Solo se pueden cancelar eventos futuros.');
            $evento->forceFill(['cancelado_en' => now(), 'cancelado_por' => $actorVigente->id])->saveOrFail();
            $movimiento = MovimientoGraduacion::anotar($evento, $actorVigente, PeticionMensaje::MASTER_EXPRESS, 'cancelada');
            AvisosAGraduandos::cambio($movimiento);
        });
        if ($avisar) {
            AvisarCambioDirecto::encolar($movimiento);
        }

        return $evento;
    }

    private function conBloqueo(User $actor, string $id, string $permiso, Closure $operacion): Evento
    {
        return DB::transaction(function () use ($actor, $id, $permiso, $operacion): Evento {
            $actorVigente = User::query()->lockForUpdate()->find($actor->id);
            abort_if(! $actorVigente || $actorVigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
            $permisos = Gate::forUser($actorVigente);
            $permisos->authorize('viewAny', Evento::class);
            $evento = Evento::query()->lockForUpdate()->find($id);
            abort_unless($evento, 404, 'El evento no existe.');
            $permisos->authorize($permiso, $evento);
            $operacion($evento, $actorVigente);

            return $evento;
        }, 3);
    }
}
