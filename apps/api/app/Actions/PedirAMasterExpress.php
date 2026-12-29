<?php

namespace App\Actions;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Jobs\AvisarAdministracion;
use App\Jobs\AvisarPeticionRecibida;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\MovimientoGraduacion;
use App\Models\Peticion;
use App\Models\PeticionMensaje;
use App\Models\Registro;
use App\Models\Sede;
use App\Models\User;
use App\Models\VinculoInstitucional;
use App\Servicios\AmbitoInstitucional;
use Closure;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/** El lado de la institución: guardar, enviar, responder y retirar. Ninguna de estas acciones cambia una graduación. */
class PedirAMasterExpress
{
    public function __construct(private readonly AmbitoInstitucional $ambito, private readonly AdministrarInstitucion $instituciones) {}

    /** @param array<string, mixed> $datos */
    public function crear(User $actor, int $institucion, string $tipo, array $datos, bool $borrador, string $operacion): Peticion
    {
        $operacion = strtolower($operacion);
        $huella = $this->huella([$institucion, $tipo, $datos, $borrador]);

        return $this->conVinculo($actor, $institucion, function (VinculoInstitucional $vinculo, User $autor) use ($tipo, $datos, $borrador, $operacion, $huella): Peticion {
            $previa = Peticion::query()->where('autor_id', $autor->id)->where('operation_id', $operacion)->first();
            if ($previa) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'Esa solicitud ya se envió con otros datos.');

                return $previa;
            }
            $peticion = (new Peticion)->forceFill([
                'institucion_id' => $vinculo->institucion_id, 'autor_id' => $autor->id, 'tipo' => $tipo,
                'operation_id' => $operacion, 'huella' => $huella, 'datos' => $datos, 'estado' => Peticion::BORRADOR,
            ]);
            if ($borrador) {
                $peticion->saveOrFail();

                return $peticion;
            }

            return $this->enviarPeticion($peticion, $vinculo, $autor, $datos);
        });
    }

    /** @param array<string, mixed> $datos */
    public function guardarBorrador(User $actor, int $institucion, int $id, int $revision, array $datos): Peticion
    {
        return $this->conPeticion($actor, $institucion, $id, function (Peticion $peticion) use ($revision, $datos): void {
            abort_unless($peticion->estado === Peticion::BORRADOR, 409, 'Esta solicitud ya se envió.');
            $huella = $this->huella($datos);
            if (hash_equals($peticion->huella, $huella)) {
                return;
            }
            abort_unless($peticion->revision === $revision, 409, 'Guardaste este borrador en otra pantalla. Ábrelo de nuevo.');
            $peticion->forceFill(['datos' => $datos, 'huella' => $huella, 'revision' => $revision + 1])->saveOrFail();
        });
    }

    /** @param array<string, mixed> $datos */
    public function enviarBorrador(User $actor, int $institucion, int $id, array $datos): Peticion
    {
        return $this->conPeticion($actor, $institucion, $id, function (Peticion $peticion, VinculoInstitucional $vinculo, User $autor) use ($datos): void {
            $huella = $this->huella(['envio', $datos]);
            if ($peticion->estado !== Peticion::BORRADOR) {
                // * Repetir el mismo envío después de un corte devuelve la solicitud que ya entró.
                abort_unless(hash_equals($peticion->huella, $huella), 409, 'Esta solicitud ya se envió.');

                return;
            }
            $peticion->forceFill(['datos' => $datos, 'huella' => $huella]);
            $this->enviarPeticion($peticion, $vinculo, $autor, $datos);
        });
    }

    public function responder(User $actor, int $institucion, int $id, string $texto, string $operacion): Peticion
    {
        $operacion = strtolower($operacion);

        return $this->conPeticion($actor, $institucion, $id, function (Peticion $peticion, VinculoInstitucional $vinculo, User $autor) use ($texto, $operacion): void {
            $previo = PeticionMensaje::query()->where('actor_id', $autor->id)->where('operation_id', $operacion)->first();
            if ($previo) {
                abort_unless($previo->peticion_id === $peticion->id && $previo->texto === $texto, 409, 'Esa respuesta ya se envió con otro texto.');

                return;
            }
            abort_unless(in_array($peticion->estado, Peticion::ABIERTAS, true), 409, 'Esta solicitud ya tiene respuesta. Si necesitas algo más, envía otra.');
            $peticion->mensajes()->forceCreate([
                'actor_id' => $autor->id, 'lado' => PeticionMensaje::INSTITUCION, 'texto' => $texto, 'operation_id' => $operacion,
            ]);
            $peticion->forceFill(['estado' => Peticion::EN_REVISION, 'revision' => $peticion->revision + 1])->saveOrFail();
        });
    }

    /** Un borrador se borra: nunca salió de la institución. Una enviada queda como «Retirada». */
    public function retirar(User $actor, int $institucion, int $id): ?Peticion
    {
        $retirada = null;
        $this->conPeticion($actor, $institucion, $id, function (Peticion $peticion, VinculoInstitucional $vinculo, User $autor) use (&$retirada): void {
            if ($peticion->estado === Peticion::BORRADOR) {
                $peticion->delete();

                return;
            }
            $retirada = $peticion;
            if ($peticion->estado === Peticion::RETIRADA) {
                return;
            }
            abort_unless(in_array($peticion->estado, Peticion::ABIERTAS, true), 409, 'Master Express ya respondió esta solicitud.');
            $peticion->forceFill([
                'estado' => Peticion::RETIRADA, 'cambio_abierto' => null, 'decidida_en' => now(), 'revision' => $peticion->revision + 1,
            ])->saveOrFail();
            if ($peticion->evento) {
                MovimientoGraduacion::anotar($peticion->evento, $autor, PeticionMensaje::INSTITUCION, 'solicitud_retirada', null, $peticion);
            }
        });

        return $retirada;
    }

    public function agregarSede(User $actor, int $institucion, string $nombre): Sede
    {
        return $this->conVinculo($actor, $institucion, function (VinculoInstitucional $vinculo) use ($nombre): Sede {
            abort_unless($vinculo->esPrincipal(), 403, 'Solo el representante principal agrega sedes.');

            return $this->instituciones->sedeNueva(Institucion::query()->lockForUpdate()->findOrFail($vinculo->institucion_id), $nombre);
        });
    }

    public function renombrarSede(User $actor, int $institucion, int $sede, string $nombre): Sede
    {
        return $this->conVinculo($actor, $institucion, function (VinculoInstitucional $vinculo) use ($sede, $nombre): Sede {
            abort_unless($vinculo->esPrincipal(), 403, 'Solo el representante principal cambia el nombre de una sede.');

            return $this->instituciones->sedeConOtroNombre(Institucion::query()->lockForUpdate()->findOrFail($vinculo->institucion_id), $sede, $nombre);
        });
    }

    /** La persona avisó un dato mal al activar su cuenta. Corre dentro de esa transacción. */
    public function avisarDatoMal(VinculoInstitucional $vinculo, string $mensaje, string $operacion): void
    {
        (new Peticion)->forceFill([
            'institucion_id' => $vinculo->institucion_id, 'autor_id' => $vinculo->user_id, 'tipo' => 'correccion', 'estado' => Peticion::EN_REVISION,
            'datos' => ['mensaje' => $mensaje], 'antes' => $vinculo->institucion->only(['nombre', 'nit', 'ciudad']),
            'operation_id' => $operacion, 'huella' => $this->huella([$mensaje]), 'enviada_en' => now(),
        ])->saveOrFail();
    }

    /** @param array<string, mixed> $datos */
    private function enviarPeticion(Peticion $peticion, VinculoInstitucional $vinculo, User $autor, array $datos): Peticion
    {
        abort_if(in_array($peticion->tipo, Peticion::DEL_PRINCIPAL, true) && ! $vinculo->esPrincipal(), 403,
            'Eso solo lo pide el representante principal de tu institución.');
        $evento = isset($datos['evento_id'])
            ? $this->ambito->evento($vinculo, (int) $datos['evento_id'], bloquear: true) : null;

        match ($peticion->tipo) {
            'graduacion' => $this->revisarGraduacion($peticion, $vinculo, $datos),
            'cambio' => $this->revisarCambio($peticion, $evento, $datos),
            'cancelacion' => $this->revisarCancelacion($peticion, $evento),
            'correccion' => $this->revisarCorreccion($peticion, $vinculo->institucion, $datos),
            'representante' => $this->revisarRepresentante($vinculo, $datos),
            'consulta' => null,
            'retiro' => $evento = $this->revisarRetiro($peticion, $vinculo, $datos),
            'traslado' => $evento = $this->revisarTraslado($peticion, $vinculo, $datos),
        };
        if ($evento) {
            $peticion->forceFill(['evento_id' => $evento->id, 'sede_id' => $evento->sede_id]);
        }
        $peticion->forceFill(['estado' => Peticion::EN_REVISION, 'enviada_en' => now(), 'revision' => $peticion->revision + 1])->saveOrFail();
        DB::afterCommit(fn () => $this->avisar($peticion));
        if (in_array($peticion->tipo, ['cambio', 'cancelacion'], true)) {
            MovimientoGraduacion::anotar($evento, $autor, PeticionMensaje::INSTITUCION, $peticion->tipo.'_pedida', null, $peticion);
        }

        return $peticion;
    }

    /** La solicitud ya quedó guardada y se ve en los dos portales: un aviso que no se encola no la deshace. */
    private function avisar(Peticion $peticion): void
    {
        AvisarAdministracion::peticion($peticion);
        if (! $peticion->respondePorCorreo()) {
            return;
        }
        try {
            Bus::dispatch((new AvisarPeticionRecibida($peticion->id))->onConnection('database')
                ->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('registro-institucion')));
        } catch (Throwable) {
            HistorialCorreo::registrar('peticion_recibida', 'fallido', $peticion->numero());
        }
    }

    /** @param array<string, mixed> $datos */
    private function revisarGraduacion(Peticion $peticion, VinculoInstitucional $vinculo, array $datos): void
    {
        if (! $this->ambito->permiteSede($vinculo, (int) $datos['sede_id'])) {
            throw ValidationException::withMessages(['datos.sede_id' => 'Elige una de tus sedes.']);
        }
        $this->exigirFechaFutura($datos['fecha'] ?? null, 'fecha');
        $peticion->sede_id = (int) $datos['sede_id'];
    }

    /** @param array<string, mixed> $datos */
    private function revisarCambio(Peticion $peticion, Evento $evento, array $datos): void
    {
        $this->exigirSinCambioAbierto($evento);
        abort_unless(in_array($evento->estado(Evento::fechaOperativa()), ['proximo', 'en_ejecucion'], true), 409, 'Esta graduación ya no se puede cambiar.');
        abort_unless($evento->revision === (int) $datos['evento_revision'], 409, 'La graduación cambió. Ábrela de nuevo para ver cómo está hoy.');
        $this->exigirFechaFutura($datos['fecha'] ?? null, 'fecha');

        $antes = $evento->programacion();
        $propuesta = $antes;
        foreach (['fecha', 'lugar'] as $campo) {
            $propuesta[$campo] = $datos[$campo] ?? $antes[$campo];
        }
        $porId = array_column($datos['ceremonias'] ?? [], null, 'id');
        abort_if(array_diff(array_keys($porId), array_column($antes['ceremonias'], 'id')) !== [], 404, AmbitoInstitucional::NO_DISPONIBLE);
        foreach ($propuesta['ceremonias'] as $indice => $fila) {
            foreach (['hora', 'graduandos_previstos', 'programas_previstos'] as $campo) {
                $propuesta['ceremonias'][$indice][$campo] = $porId[$fila['id']][$campo] ?? $fila[$campo];
            }
        }
        $cambios = Evento::cambios($antes, $propuesta);
        if ($cambios === [] && trim($datos['mensaje'] ?? '') === '') {
            throw ValidationException::withMessages(['datos.mensaje' => 'Cambia algún dato o cuéntanos qué necesitas.']);
        }
        $peticion->forceFill([
            'antes' => $antes, 'evento_revision' => $evento->revision, 'cambio_abierto' => $evento->id,
            'datos' => ['propuesta' => $propuesta, 'cambios' => $cambios, 'mensaje' => $datos['mensaje'] ?? null],
        ]);
    }

    private function revisarCancelacion(Peticion $peticion, Evento $evento): void
    {
        $this->exigirSinCambioAbierto($evento);
        abort_unless($evento->estado(Evento::fechaOperativa()) === 'proximo', 409, 'Esta graduación ya no se puede cancelar.');
        $peticion->forceFill(['antes' => $evento->programacion(), 'evento_revision' => $evento->revision, 'cambio_abierto' => $evento->id]);
    }

    /** @param array<string, mixed> $datos */
    private function revisarCorreccion(Peticion $peticion, Institucion $institucion, array $datos): void
    {
        $antes = $institucion->only(['nombre', 'nit', 'ciudad']);
        $cambia = array_filter(array_intersect_key($datos, $antes), fn ($valor, $campo) => $valor !== $antes[$campo], ARRAY_FILTER_USE_BOTH);
        if ($cambia === [] && trim($datos['mensaje'] ?? '') === '') {
            throw ValidationException::withMessages(['datos.mensaje' => 'Escribe el dato correcto o cuéntanos qué está mal.']);
        }
        $peticion->forceFill(['antes' => $antes, 'datos' => $cambia + ['mensaje' => $datos['mensaje'] ?? null]]);
    }

    /** @param array<string, mixed> $datos */
    private function revisarRepresentante(VinculoInstitucional $vinculo, array $datos): void
    {
        $sedes = $datos['sedes'] ?? [];
        if ($vinculo->institucion->sedes()->whereIn('id', $sedes)->count() !== count($sedes)) {
            throw ValidationException::withMessages(['datos.sedes' => 'Elige las sedes de tu institución.']);
        }
        $repetido = $vinculo->institucion->vinculos()->whereHas('usuario', fn ($usuario) => $usuario->where('email', $datos['email']))->exists()
            || Peticion::query()->where('institucion_id', $vinculo->institucion_id)->where('tipo', 'representante')
                ->whereIn('estado', Peticion::ABIERTAS)->where('datos->email', $datos['email'])->exists();
        if ($repetido) {
            throw ValidationException::withMessages(['datos.email' => 'Esa persona ya está en tu institución o ya la propusieron.']);
        }
    }

    /** @param array<string, mixed> $datos */
    private function revisarRetiro(Peticion $peticion, VinculoInstitucional $vinculo, array $datos): Evento
    {
        $registro = $this->sinPedidoAbierto($vinculo, (int) $datos['registro_id']);
        $peticion->datos = [
            'registro_id' => $registro->id, 'graduando' => $registro->graduando->nombre_completo, 'ceremonia' => $registro->ceremonia->nombre, 'mensaje' => $datos['mensaje'],
        ];

        return $this->ambito->evento($vinculo, $registro->ceremonia->evento_id, bloquear: true);
    }

    /** @param array<string, mixed> $datos */
    private function revisarTraslado(Peticion $peticion, VinculoInstitucional $vinculo, array $datos): Evento
    {
        $registro = $this->sinPedidoAbierto($vinculo, (int) $datos['registro_id']);
        $destino = $this->ambito->ceremonia($vinculo, (int) $datos['ceremonia_id'], bloquear: true);
        GestionarListado::exigirDestino($registro, $destino);
        $peticion->datos = [
            'registro_id' => $registro->id, 'graduando' => $registro->graduando->nombre_completo, 'ceremonia' => $registro->ceremonia->nombre,
            'ceremonia_id' => $destino->id, 'destino' => $destino->nombre, 'destino_fecha' => $destino->evento->fecha->toDateString(), 'mensaje' => $datos['mensaje'] ?? null,
        ];

        return $this->ambito->evento($vinculo, $registro->ceremonia->evento_id, bloquear: true);
    }

    /** Una persona tiene a lo sumo un pedido en revisión: quitarla o moverla. */
    private function sinPedidoAbierto(VinculoInstitucional $vinculo, int $id): Registro
    {
        $registro = $this->ambito->registros($vinculo)->with(['graduando', 'ceremonia'])->find($id);
        abort_unless($registro, 404, AmbitoInstitucional::NO_DISPONIBLE);
        $previa = Peticion::query()->where('institucion_id', $vinculo->institucion_id)->whereIn('tipo', ['retiro', 'traslado'])->whereIn('estado', Peticion::ABIERTAS)
            ->where('datos->registro_id', $registro->id)->first();
        abort_if($previa !== null, 409, 'Ya pediste '.($previa?->tipo === 'traslado' ? 'mover' : 'quitar').' a esta persona. La respuesta llega a Solicitudes.');

        return $registro;
    }

    private function exigirSinCambioAbierto(Evento $evento): void
    {
        abort_if(Peticion::query()->where('cambio_abierto', $evento->id)->exists(), 409,
            'Ya hay un cambio en revisión para esta graduación. Espera la respuesta o retíralo.');
    }

    private function exigirFechaFutura(?string $fecha, string $campo): void
    {
        if ($fecha !== null && $fecha < Evento::fechaOperativa()) {
            throw ValidationException::withMessages(['datos.'.$campo => 'Elige hoy o una fecha futura.']);
        }
    }

    private function conPeticion(User $actor, int $institucion, int $id, Closure $cambio): Peticion
    {
        return $this->conVinculo($actor, $institucion, function (VinculoInstitucional $vinculo, User $autor) use ($id, $cambio): Peticion {
            $peticion = $this->ambito->peticiones($vinculo)->lockForUpdate()->find($id);
            abort_unless($peticion, 404, AmbitoInstitucional::NO_DISPONIBLE);
            $cambio($peticion, $vinculo, $autor);

            return $peticion;
        });
    }

    private function conVinculo(User $actor, int $institucion, Closure $cambio): mixed
    {
        return DB::transaction(function () use ($actor, $institucion, $cambio): mixed {
            $vinculo = $this->ambito->vinculoVigente($actor, $institucion);

            return $cambio($vinculo, $vinculo->usuario);
        }, 3);
    }

    private function huella(array $datos): string
    {
        return hash('sha256', json_encode($datos, JSON_THROW_ON_ERROR));
    }
}
