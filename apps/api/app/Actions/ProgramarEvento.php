<?php

namespace App\Actions;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\MovimientoGraduacion;
use App\Models\PeticionMensaje;
use App\Models\User;
use App\Servicios\PorConfirmar;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class ProgramarEvento
{
    public function ejecutar(User $actor, array $entrada): Evento
    {
        $institucionId = (int) $entrada['institucion_id'];
        $sedeId = (int) $entrada['sede_id'];
        $cantidad = (int) $entrada['numero_ceremonias'];
        $operationId = strtolower($entrada['operation_id']);
        $programacion = ['fecha' => $entrada['fecha'], 'lugar' => $entrada['lugar'] ?? null];
        $ceremonias = [];
        foreach (range(1, $cantidad) as $orden) {
            $dato = $entrada['ceremonias'][$orden - 1] ?? [];
            $particulares = array_filter(Arr::only($dato, Ceremonia::CAMPOS_PARTICULARES), fn ($valor) => $valor !== null);
            if (isset($particulares['graduandos_previstos'])) {
                $particulares['graduandos_previstos'] = (int) $particulares['graduandos_previstos'];
            }
            $ceremonias[] = ['nombre' => $dato['nombre'] ?? "Ceremonia {$orden}", 'hora' => $dato['hora'] ?? null, 'orden' => $orden] + $particulares;
        }
        $huellaEntrada = [$institucionId, $sedeId, $programacion, $cantidad];
        $conDatosParticulares = (bool) array_filter($ceremonias, fn ($fila) => count($fila) > 3);
        abort_if($conDatosParticulares && ! Ceremonia::disponeDeDatosParticulares(), 503, 'Los datos particulares de ceremonia aún no están habilitados.');
        if ($conDatosParticulares || array_filter($ceremonias, fn ($fila) => $fila['hora'] !== null || $fila['nombre'] !== "Ceremonia {$fila['orden']}")) {
            $huellaEntrada[] = $ceremonias;
        }
        $huella = hash('sha256', json_encode($huellaEntrada, JSON_THROW_ON_ERROR));

        return DB::transaction(function () use ($actor, $entrada, $institucionId, $sedeId, $ceremonias, $operationId, $programacion, $huella): Evento {
            // * Serializa los reintentos del actor y coordina el alta con la revocación de su sesión.
            $actorVigente = User::query()->lockForUpdate()->find($actor->id);
            abort_if(! $actorVigente || $actorVigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
            Gate::forUser($actorVigente)->authorize('create', Evento::class);

            $previo = Evento::query()->where('actor_id', $actorVigente->id)
                ->where('operation_id', $operationId)->first();

            if ($previo) {
                Gate::forUser($actorVigente)->authorize('view', $previo);
                abort_unless(hash_equals($previo->huella_solicitud, $huella), 409, 'El identificador ya corresponde a otra solicitud.');

                return $previo;
            }

            if ($programacion['fecha'] < Evento::fechaOperativa()) {
                throw ValidationException::withMessages(['evento.fecha' => 'Selecciona hoy o una fecha futura en Colombia.']);
            }

            $institucion = Institucion::query()->lockForUpdate()->find($institucionId);
            if (! $institucion) {
                throw ValidationException::withMessages(['evento.institucion_id' => 'La institución seleccionada no existe.']);
            }

            $sede = $institucion->sedes()->sharedLock()->find($sedeId);
            if (! $sede) {
                throw ValidationException::withMessages(['evento.sede_id' => 'Selecciona una sede de la institución elegida.']);
            }

            if (! ($entrada['confirmar_repetida'] ?? false)) {
                $repetida = Evento::query()->where('institucion_id', $institucion->id)->where('sede_id', $sede->id)
                    ->whereNull('cancelado_en')->where('fecha', $programacion['fecha'])->first();
                if ($repetida) {
                    PorConfirmar::pedir('graduacion_repetida', 'Ya hay una ese día. ¿Es otra?', [
                        'evento' => ['id' => $repetida->id, 'lugar' => $repetida->lugar, 'ceremonias' => $repetida->ceremonias()->pluck('nombre')],
                    ]);
                }
            }

            $evento = new Evento($programacion);
            $evento->forceFill([
                'actor_id' => $actorVigente->id,
                'operation_id' => $operationId,
                'huella_solicitud' => $huella,
            ]);
            $evento->institucion()->associate($institucion);
            $evento->sede()->associate($sede);
            throw_unless($evento->save(), RuntimeException::class, 'No se pudo guardar el evento.');

            foreach ($ceremonias as $datos) {
                $ceremonia = $evento->ceremonias()->make($datos);
                throw_unless($ceremonia->save(), RuntimeException::class, 'No se pudo guardar la ceremonia.');
            }

            MovimientoGraduacion::anotar($evento, $actorVigente, PeticionMensaje::MASTER_EXPRESS, 'creada');

            return $evento;
        }, 3);
    }
}
