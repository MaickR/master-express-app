<?php

namespace App\Actions;

use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Jobs\AvisarPeticion;
use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\MovimientoGraduacion;
use App\Models\Peticion;
use App\Models\PeticionMensaje;
use App\Models\Registro;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Servicios\PorConfirmar;
use App\Servicios\ServiciosPedidos;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Throwable;

/** El lado de Master Express. Aprobar usa las mismas acciones con las que Administración programa y corrige. */
class DecidirPeticion
{
    public function __construct(
        private readonly ProgramarEvento $programar,
        private readonly ModificarEvento $modificar,
        private readonly AdministrarInstitucion $instituciones,
        private readonly DecidirSolicitudInstitucional $representantes,
    ) {}

    /** @param array<string, mixed> $datos */
    public function aprobar(User $actor, int $id, array $datos): Peticion
    {
        return $this->decidir($actor, $id, Peticion::APROBADA, $datos, function (Peticion $peticion, User $responsable) use ($datos): void {
            match ($peticion->tipo) {
                'graduacion' => $this->crearGraduacion($peticion, $responsable, $datos),
                'cambio' => $this->aplicarCambio($peticion, $responsable, $datos),
                'cancelacion' => $this->cancelar($peticion, $responsable, $datos),
                'correccion' => $this->corregir($peticion, $responsable),
                'representante' => $this->representantes->invitar($responsable, $peticion->institucion_id, [
                    'representante' => $peticion->datos['nombre'], 'comprobacion' => $datos['comprobacion'],
                ] + Arr::only($peticion->datos, ['cargo', 'email', 'telefono', 'nivel', 'sedes'])),
                'retiro' => $this->quitarGraduando($peticion, $responsable),
                'traslado' => $this->moverGraduando($peticion, $responsable),
                'consulta' => null,
            };
        });
    }

    /** @param array{motivo: string, operation_id: string} $datos */
    public function rechazar(User $actor, int $id, array $datos): Peticion
    {
        return $this->decidir($actor, $id, Peticion::NO_APROBADA, ['mensaje' => $datos['motivo']] + $datos, function (Peticion $peticion, User $responsable): void {
            if ($peticion->evento && $peticion->tipo !== 'consulta') {
                MovimientoGraduacion::anotar($peticion->evento, $responsable, PeticionMensaje::MASTER_EXPRESS, 'no_aprobada', null, $peticion);
            }
        });
    }

    public function preguntar(User $actor, int $id, string $texto, string $operacion): Peticion
    {
        $operacion = strtolower($operacion);
        $peticion = $this->conPeticion($actor, $id, function (Peticion $peticion, User $responsable) use ($texto, $operacion): void {
            $previo = PeticionMensaje::query()->where('actor_id', $responsable->id)->where('operation_id', $operacion)->first();
            if ($previo) {
                abort_unless($previo->peticion_id === $peticion->id && $previo->texto === $texto, 409, 'Esa pregunta ya se envió con otro texto.');

                return;
            }
            $this->exigirAbierta($peticion);
            $peticion->mensajes()->forceCreate([
                'actor_id' => $responsable->id, 'lado' => PeticionMensaje::MASTER_EXPRESS, 'texto' => $texto, 'operation_id' => $operacion,
            ]);
            $peticion->forceFill(['estado' => Peticion::FALTA_DATO, 'aviso' => $peticion->respondePorCorreo() ? 'pendiente' : null, 'revision' => $peticion->revision + 1])->saveOrFail();
        });
        $this->avisar($peticion);

        return $peticion;
    }

    /** @param array<string, mixed> $datos */
    private function decidir(User $actor, int $id, string $estado, array $datos, Closure $aplicar): Peticion
    {
        $operacion = strtolower($datos['operation_id']);
        // Confirmar una graduación repetida no cambia lo que se decide.
        $huella = hash('sha256', json_encode([$estado, Arr::except($datos, ['operation_id', 'confirmar_repetida'])], JSON_THROW_ON_ERROR));
        $peticion = $this->conPeticion($actor, $id, function (Peticion $peticion, User $responsable) use ($estado, $datos, $operacion, $huella, $aplicar): void {
            if ($peticion->decision_operacion === $operacion && $peticion->decidida_por === $responsable->id) {
                abort_unless(hash_equals((string) $peticion->decision_huella, $huella), 409, 'Esa decisión ya se guardó con otros datos.');

                return;
            }
            $this->exigirAbierta($peticion);
            $aplicar($peticion, $responsable);
            $peticion->forceFill([
                'estado' => $estado, 'respuesta' => $datos['mensaje'] ?? null, 'cambio_abierto' => null, 'aviso' => $peticion->respondePorCorreo() ? 'pendiente' : null,
                'decidida_en' => now(), 'decidida_por' => $responsable->id, 'decision_operacion' => $operacion, 'decision_huella' => $huella,
                'revision' => $peticion->revision + 1,
            ])->saveOrFail();
        });
        $this->avisar($peticion);

        return $peticion;
    }

    /** @param array<string, mixed> $datos */
    private function crearGraduacion(Peticion $peticion, User $responsable, array $datos): void
    {
        if (isset($datos['unir_a'])) {
            $evento = Evento::query()->where('institucion_id', $peticion->institucion_id)->lockForUpdate()->find($datos['unir_a']);
            abort_unless($evento, 404, 'Esa graduación no es de esta institución.');
            abort_unless(in_array($evento->estado(Evento::fechaOperativa()), ['proximo', 'en_ejecucion'], true), 409, 'Esa graduación ya no está activa.');
            MovimientoGraduacion::anotar($evento, $responsable, PeticionMensaje::MASTER_EXPRESS, 'unida', null, $peticion);
            $peticion->evento_id = $evento->id;
            if ($evento->servicios === null) {
                $evento->forceFill(['servicios' => $peticion->datos['servicios'] ?? null, 'servicio_otro' => $peticion->datos['servicio_otro'] ?? null])->saveOrFail();
            }

            return;
        }
        $evento = $this->programar->ejecutar($responsable, $datos['evento'] + ['confirmar_repetida' => $datos['confirmar_repetida'] ?? false]);
        $evento->forceFill(['peticion_id' => $peticion->id])->saveOrFail();
        MovimientoGraduacion::anotar($evento, $peticion->autor, PeticionMensaje::INSTITUCION, 'pedida', null, $peticion);
        $peticion->evento_id = $evento->id;
        $this->conservarServicios($peticion, $evento);
    }

    /** Lo que pidió para el día y lo que una ceremonia necesita distinto siguen a la vista después de aprobar. */
    private function conservarServicios(Peticion $peticion, Evento $evento): void
    {
        $pedidos = fn (array $datos): array => ['servicios' => $datos['servicios'] ?? null, 'servicio_otro' => $datos['servicio_otro'] ?? null];
        $datos = ServiciosPedidos::soloDistintos($peticion->datos);
        $evento->forceFill($pedidos($datos))->saveOrFail();
        foreach ($evento->ceremonias()->get() as $ceremonia) {
            $ceremonia->forceFill($pedidos($datos['ceremonias'][$ceremonia->orden - 1] ?? []))->saveOrFail();
        }
    }

    /** @param array<string, mixed> $datos */
    private function aplicarCambio(Peticion $peticion, User $responsable, array $datos): void
    {
        $this->exigirVigente($peticion, (int) $datos['evento']['revision']);
        $this->modificar->actualizar($responsable, (string) $peticion->evento_id, $datos['evento']);
        MovimientoGraduacion::anotar($peticion->evento, $responsable, PeticionMensaje::MASTER_EXPRESS, 'aprobada', null, $peticion);
    }

    /** @param array<string, mixed> $datos */
    private function cancelar(Peticion $peticion, User $responsable, array $datos): void
    {
        $this->exigirVigente($peticion, (int) $datos['revision']);
        $this->modificar->cancelar($responsable, (string) $peticion->evento_id);
        MovimientoGraduacion::anotar($peticion->evento, $responsable, PeticionMensaje::MASTER_EXPRESS, 'aprobada', null, $peticion);
    }

    /** Lo que se aprueba es lo que Administración tenía a la vista. */
    private function exigirVigente(Peticion $peticion, int $revision): void
    {
        $evento = Evento::query()->lockForUpdate()->findOrFail($peticion->evento_id);
        if ($evento->cancelado_en !== null || $evento->revision !== $revision) {
            PorConfirmar::pedir('graduacion_cambio', 'La graduación cambió mientras la revisabas. Mira cómo está hoy antes de aprobar.');
        }
    }

    private function corregir(Peticion $peticion, User $responsable): void
    {
        $campos = Arr::only($peticion->datos, ['nombre', 'nit', 'ciudad']);
        if ($campos !== []) {
            $revision = Institucion::query()->lockForUpdate()->findOrFail($peticion->institucion_id)->revision;
            $this->instituciones->editar($responsable, $peticion->institucion_id, $campos + ['revision' => $revision]);
        }
    }

    /** Con ventas, prendas, cuenta o historial la inscripción se conserva: Administración ve por qué y decide qué responder. */
    private function quitarGraduando(Peticion $peticion, User $responsable): void
    {
        $registro = Registro::query()->with('ceremonia')->lockForUpdate()->find($peticion->datos['registro_id']);
        if ($registro === null) {
            return;
        }
        $motivos = $registro->compromisos();
        abort_unless($motivos === [] && GestionarListado::borrar($registro), 409,
            'No se puede quitar porque tiene '.($motivos === [] ? 'historial de vendedor o de revisión' : implode(' y ', $motivos)).'. Resuélvelo primero o responde «No aprobar» con el motivo.');
        MovimientoGraduacion::anotar($peticion->evento, $responsable, PeticionMensaje::MASTER_EXPRESS, 'listado_quitado', ['cantidad' => 1, 'ceremonia' => $registro->ceremonia->nombre], $peticion);
    }

    /** La venta y la cuenta acompañan a la persona. Las prendas ya preparadas para una ceremonia se resuelven antes en Taller. */
    private function moverGraduando(Peticion $peticion, User $responsable): void
    {
        $destino = Ceremonia::query()->with('evento')->findOrFail($peticion->datos['ceremonia_id']);
        Evento::query()->whereKey([$peticion->evento_id, $destino->evento_id])->orderBy('id')->lockForUpdate()->get();
        $registro = Registro::query()->with(['ceremonia.evento', 'graduando'])->lockForUpdate()->find($peticion->datos['registro_id']);
        abort_unless($registro, 409, 'Esta persona ya no está en el listado. Responde «No aprobar» con el motivo.');
        GestionarListado::exigirDestino($registro, $destino);
        abort_if($registro->conPrendas(), 409, 'No se puede mover porque tiene prendas en Taller. Resuélvelo primero o responde «No aprobar» con el motivo.');
        GestionarListado::trasladar($registro, $destino, $responsable, PeticionMensaje::MASTER_EXPRESS, $peticion);
    }

    private function exigirAbierta(Peticion $peticion): void
    {
        abort_unless(in_array($peticion->estado, Peticion::ABIERTAS, true), 409, match ($peticion->estado) {
            Peticion::RETIRADA => 'La institución retiró esta solicitud.',
            default => 'Esta solicitud ya tiene una decisión.',
        });
    }

    private function conPeticion(User $actor, int $id, Closure $cambio): Peticion
    {
        return DB::transaction(function () use ($actor, $id, $cambio): Peticion {
            $responsable = User::query()->lockForUpdate()->find($actor->id);
            abort_if(! $responsable || $responsable->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
            abort_if($responsable->cambio_clave_pendiente, 403);
            Gate::forUser($responsable)->authorize('decidir', SolicitudInstitucional::class);
            $peticion = Peticion::query()->where('estado', '<>', Peticion::BORRADOR)->lockForUpdate()->find($id);
            abort_unless($peticion, 404, 'La solicitud no existe.');
            $cambio($peticion, $responsable);

            return $peticion;
        }, 3);
    }

    private function avisar(Peticion $peticion): void
    {
        if ($peticion->aviso !== 'pendiente') {
            return;
        }
        try {
            Bus::dispatch((new AvisarPeticion($peticion->id))->onConnection('database')
                ->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('registro-institucion')));
        } catch (Throwable) {
            // La decisión ya quedó en el portal. Administración ve que el correo sigue pendiente.
        }
    }
}
