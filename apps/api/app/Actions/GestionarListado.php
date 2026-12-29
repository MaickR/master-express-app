<?php

namespace App\Actions;

use App\Models\CargaListado;
use App\Models\Ceremonia;
use App\Models\ConfirmacionListado;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\MovimientoGraduacion;
use App\Models\Peticion;
use App\Models\PeticionMensaje;
use App\Models\Registro;
use App\Models\RevisionListado;
use App\Models\User;
use App\Models\VinculoGraduando;
use App\Models\VinculoInstitucional;
use App\Servicios\AmbitoInstitucional;
use App\Servicios\EstadoListado;
use App\Servicios\PorConfirmar;
use App\Servicios\RevisarListado;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** El listado de graduandos que lleva la institución. Cada escritura bloquea primero la graduación. */
class GestionarListado
{
    public function __construct(private readonly AmbitoInstitucional $ambito, private readonly RevisarListado $revisar) {}

    /** Mira el listado sin guardar nada. @param list<mixed> $filas @return list<array<string, mixed>> */
    public function revisar(VinculoInstitucional $vinculo, int $ceremonia, array $filas): array
    {
        $fila = $this->ambito->ceremonia($vinculo, $ceremonia);
        $this->exigirAbierto($fila->evento);

        return $this->revisar->analizar($fila, $filas, $vinculo);
    }

    /**
     * Guarda todas las filas o ninguna. Las que necesitan revisión pasan a Administración.
     *
     * @param  list<mixed>  $filas
     * @return array<string, int>
     */
    public function guardar(User $actor, int $institucion, int $ceremonia, array $filas, string $operacion): array
    {
        $operacion = strtolower($operacion);
        $huella = hash('sha256', json_encode([$ceremonia, $filas], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE));

        return $this->intentar(fn (): array => $this->conVinculo($actor, $institucion, function (VinculoInstitucional $vinculo) use ($ceremonia, $filas, $operacion, $huella): array {
            $fila = $this->ambito->ceremonia($vinculo, $ceremonia, true);
            $previa = CargaListado::query()->where('actor_id', $vinculo->user_id)->where('operation_id', $operacion)->first();
            if ($previa) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'Ese listado ya se guardó con otros datos.');

                return $previa->resultado;
            }
            $this->exigirAbierto($fila->evento);
            $analisis = $this->revisar->analizar($fila, $filas, $vinculo);
            $resultado = ['agregados' => 0, 'corregidos' => 0, 'movidos' => 0, 'en_revision' => 0, 'ya_estaban' => 0];
            foreach ($analisis as $una) {
                if (in_array($una['estado'], [RevisarListado::ERROR, RevisarListado::CORRECCION, RevisarListado::CONFIRMAR], true)) {
                    PorConfirmar::pedir('listado_por_resolver', 'El listado cambió o tiene filas por resolver. No se guardó nada.', ['filas' => RevisarListado::paraInstitucion($analisis)]);
                }
            }
            foreach ($analisis as $una) {
                match ($una['estado']) {
                    RevisarListado::INSCRITA => $resultado['ya_estaban']++,
                    RevisarListado::REVISION => $resultado['en_revision'] += $this->pedirRevision($fila, $vinculo, $una),
                    default => match ($una['accion']) {
                        'agregar' => $resultado['agregados'] += $this->agregar($fila, $vinculo->user_id, $una['fila'], $una['graduando'], $vinculo),
                        'mover' => $resultado['movidos'] += $this->traer($fila, $vinculo, $una['registro'], $una['fila']),
                        default => $resultado['corregidos'] += $this->completar($vinculo, $una['registro'], $una['fila']),
                    },
                };
            }
            foreach (['agregados' => 'listado_agregado', 'corregidos' => 'listado_corregido'] as $clave => $accion) {
                if ($resultado[$clave] > 0) {
                    $this->anotar($fila->evento, $vinculo->usuario, $accion, ['cantidad' => $resultado[$clave], 'ceremonia' => $fila->nombre]);
                }
            }
            (new CargaListado)->forceFill([
                'ceremonia_id' => $fila->id, 'actor_id' => $vinculo->user_id, 'operation_id' => $operacion, 'huella' => $huella,
                'declaro_autorizacion' => true, 'resultado' => $resultado,
            ])->saveOrFail();

            return $resultado;
        }));
    }

    /** @param array<string, mixed> $datos */
    public function corregir(User $actor, int $institucion, int $registro, array $datos): Registro
    {
        return $this->intentar(fn (): Registro => $this->conRegistro($actor, $institucion, $registro, function (Registro $fila, Evento $evento, VinculoInstitucional $vinculo) use ($datos): Registro {
            $persona = Graduando::query()->lockForUpdate()->findOrFail($fila->graduando_id);
            $fila->setRelation('graduando', $persona);
            $limpia = $this->revisar->limpiar($datos + ['nombre' => $persona->nombre_completo]);
            $cambiaNombre = $limpia['nombre'] !== $persona->nombre_completo;
            $cambiaDocumento = $limpia['numero_documento'] !== null
                && [$limpia['tipo_documento'], $limpia['numero_documento']] !== [$persona->tipo_documento, $persona->numero_documento];
            if (! $cambiaNombre && ! $cambiaDocumento && $limpia['programa'] === $fila->programa_academico) {
                return $fila;
            }
            if ($datos['revision'] !== self::revision($fila)) {
                PorConfirmar::pedir('graduando_cambio', 'Otra persona cambió estos datos. Míralos de nuevo antes de guardar.');
            }
            $errores = $this->revisar->errores($limpia);
            if ($errores !== []) {
                throw ValidationException::withMessages(array_combine(array_map(fn ($campo) => $campo === 'nombre' ? 'nombres' : $campo, array_keys($errores)), array_values($errores)));
            }
            if ($cambiaNombre || $cambiaDocumento) {
                $this->exigirIdentidadPropia($vinculo, $persona->id);
                if ($cambiaDocumento && Graduando::query()->where('numero_documento', $limpia['numero_documento'])->whereKeyNot($persona->id)->exists()) {
                    throw ValidationException::withMessages(['numero_documento' => 'Ese documento necesita revisión de Master Express. Escríbenos desde Solicitudes.']);
                }
                $persona->forceFill([
                    ...($cambiaNombre ? ['nombre_completo' => $limpia['nombre'], 'nombres' => $limpia['nombres'], 'apellidos' => $limpia['apellidos']] : []),
                    ...($cambiaDocumento ? ['tipo_documento' => $limpia['tipo_documento'], 'numero_documento' => $limpia['numero_documento']] : []),
                    'revision' => $persona->revision + 1,
                ])->saveOrFail();
            }
            $fila->programa_academico = $limpia['programa'];
            $fila->saveOrFail();
            $this->anotar($evento, $vinculo->usuario, 'listado_corregido', ['cantidad' => 1, 'ceremonia' => $fila->ceremonia->nombre]);

            return $fila;
        }));
    }

    /** Quien ya tiene algo en marcha o una cuenta no se borra: se le pide a Master Express. */
    public function quitar(User $actor, int $institucion, int $registro): void
    {
        $this->conRegistro($actor, $institucion, $registro, function (Registro $fila, Evento $evento, VinculoInstitucional $vinculo): void {
            $ceremonia = $fila->ceremonia->nombre;
            if (! self::borrar($fila)) {
                PorConfirmar::pedir('retiro_por_solicitud', 'No se puede quitar directamente. Pídeselo a Master Express y te respondemos.');
            }
            $this->anotar($evento, $vinculo->usuario, 'listado_quitado', ['cantidad' => 1, 'ceremonia' => $ceremonia]);
        });
    }

    /** Pasa a la persona a otra ceremonia de la institución. Repetirlo no hace nada. */
    public function mover(User $actor, int $institucion, int $registro, int $destino): void
    {
        $this->conRegistro($actor, $institucion, $registro, function (Registro $fila, Evento $evento, VinculoInstitucional $vinculo) use ($destino): void {
            if ($fila->ceremonia_id === $destino) {
                return;
            }
            $nueva = $this->ambito->ceremonia($vinculo, $destino, true);
            self::exigirDestino($fila, $nueva);
            $this->exigirSinCompromisos($fila);
            self::trasladar($fila, $nueva, $vinculo->usuario, PeticionMensaje::INSTITUCION);
        });
    }

    public static function exigirDestino(Registro $fila, Ceremonia $destino): void
    {
        abort_unless(self::abierto($destino->evento), 409, 'Esa graduación ya pasó o se canceló. Elige otra ceremonia.');
        abort_if(Registro::query()->where('graduando_id', $fila->graduando_id)->where('ceremonia_id', $destino->id)->exists(), 409, 'Esta persona ya está en esa ceremonia.');
    }

    /** Cambia la inscripción de ceremonia y lo deja escrito en las dos graduaciones. Lo que cuelga de ella la acompaña. */
    public static function trasladar(Registro $fila, Ceremonia $destino, User $autor, string $lado, ?Peticion $peticion = null): void
    {
        $origen = $fila->ceremonia;
        $fila->ceremonia_id = $destino->id;
        $fila->saveOrFail();
        $fila->setRelation('ceremonia', $destino);
        MovimientoGraduacion::anotar($origen->evento, $autor, $lado, 'listado_movido', ['cantidad' => 1, 'ceremonia' => $destino->nombre], $peticion);
        if ($origen->evento_id !== $destino->evento_id) {
            MovimientoGraduacion::anotar($destino->evento, $autor, $lado, 'listado_agregado', ['cantidad' => 1, 'ceremonia' => $destino->nombre], $peticion);
        }
    }

    private function exigirSinCompromisos(Registro $fila): void
    {
        if (Registro::query()->whereKey($fila->id)->comprometidos()->exists()) {
            PorConfirmar::pedir('traslado_por_solicitud', 'No se puede mover directamente. Pídeselo a Master Express y te respondemos.');
        }
    }

    /** Las claves foráneas deciden: cualquier módulo que ya use la inscripción la conserva. */
    public static function borrar(Registro $fila): bool
    {
        $persona = $fila->graduando_id;
        if (VinculoGraduando::query()->where('graduando_id', $persona)->where('estado', VinculoGraduando::ACTIVO)->exists()) {
            return false;
        }
        try {
            DB::transaction(fn () => $fila->delete());
        } catch (QueryException $fallo) {
            return $fallo->getCode() === '23000' ? false : throw $fallo;
        }
        try {
            // * Sin ninguna inscripción no hay razón para conservar los datos de la persona.
            DB::transaction(fn () => Graduando::query()->whereKey($persona)->whereDoesntHave('registros')->delete());
        } catch (QueryException $fallo) {
            throw_unless($fallo->getCode() === '23000', $fallo);
        }

        return true;
    }

    public function confirmar(User $actor, int $institucion, int $evento, string $huella, string $operacion): Evento
    {
        $operacion = strtolower($operacion);

        return $this->conVinculo($actor, $institucion, function (VinculoInstitucional $vinculo) use ($evento, $huella, $operacion): Evento {
            $fila = $this->ambito->evento($vinculo, $evento, true);
            $previa = ConfirmacionListado::query()->where('actor_id', $vinculo->user_id)->where('operation_id', $operacion)->first();
            if ($previa) {
                abort_unless($previa->evento_id === $fila->id && $previa->huella === $huella, 409, 'Esa confirmación ya se guardó con otros datos.');

                return $fila;
            }
            $this->exigirAbierto($fila);
            $actual = EstadoListado::de($fila);
            abort_unless(hash_equals($actual['huella'], $huella), 409, 'El listado cambió mientras lo revisabas. Míralo de nuevo antes de confirmar.');
            $cantidad = Registro::query()->whereIn('ceremonia_id', $fila->ceremonias()->select('ceremonias.id'))->count();
            abort_if($cantidad === 0, 409, 'Todavía no hay graduandos para confirmar.');
            if ($actual['estado'] === 'confirmado') {
                return $fila;
            }
            (new ConfirmacionListado)->forceFill([
                'evento_id' => $fila->id, 'actor_id' => $vinculo->user_id, 'operation_id' => $operacion, 'cantidad' => $cantidad, 'huella' => $huella,
            ])->saveOrFail();
            $this->anotar($fila, $vinculo->usuario, 'listado_confirmado', ['cantidad' => $cantidad]);

            return $fila;
        });
    }

    public static function revision(Registro $fila): string
    {
        return hash('crc32b', $fila->graduando->revision.'|'.$fila->ceremonia_id.'|'.$fila->programa_academico);
    }

    /** @param array<string, mixed> $datos */
    public function agregar(Ceremonia $ceremonia, int $autor, array $datos, ?int $graduando, ?VinculoInstitucional $vinculo = null): int
    {
        if ($graduando !== null && $vinculo !== null) {
            $this->completarDocumento($vinculo, $graduando, $datos);
        }
        if ($graduando === null) {
            $persona = new Graduando;
            $persona->forceFill([
                'nombre_completo' => $datos['nombre'], 'nombres' => $datos['nombres'], 'apellidos' => $datos['apellidos'],
                'tipo_documento' => $datos['tipo_documento'], 'numero_documento' => $datos['numero_documento'],
                'correo' => $datos['correo'], 'telefono' => $datos['telefono'], 'creado_por' => $autor,
            ])->saveOrFail();
            $graduando = $persona->id;
        }
        (new Registro)->forceFill([
            'graduando_id' => $graduando, 'ceremonia_id' => $ceremonia->id, 'actor_id' => $autor, 'programa_academico' => $datos['programa'],
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $ceremonia->id.':'.$graduando),
        ])->saveOrFail();

        return 1;
    }

    /** Pasa a la persona al programa nuevo y le completa el documento que faltaba. @param array<string, mixed> $datos */
    private function completar(VinculoInstitucional $vinculo, int $registro, array $datos): int
    {
        $fila = Registro::query()->lockForUpdate()->findOrFail($registro);
        $fila->programa_academico = $datos['programa'];
        $fila->saveOrFail();
        $this->completarDocumento($vinculo, $fila->graduando_id, $datos);

        return 1;
    }

    /** Trae a esta ceremonia a quien estaba en otra de la institución, con el grado que dice el archivo. @param array<string, mixed> $datos */
    private function traer(Ceremonia $destino, VinculoInstitucional $vinculo, int $registro, array $datos): int
    {
        $origen = Registro::query()->findOrFail($registro)->ceremonia_id;
        $origen = $this->ambito->ceremonia($vinculo, $origen, true);
        $fila = Registro::query()->lockForUpdate()->findOrFail($registro)->setRelation('ceremonia', $origen);
        $this->exigirSinCompromisos($fila);
        self::trasladar($fila, $destino, $vinculo->usuario, PeticionMensaje::INSTITUCION);

        return $this->completar($vinculo, $registro, $datos);
    }

    /** @param array<string, mixed> $datos */
    private function completarDocumento(VinculoInstitucional $vinculo, int $graduando, array $datos): void
    {
        $persona = Graduando::query()->lockForUpdate()->findOrFail($graduando);
        if ($persona->numero_documento === null && $datos['numero_documento'] !== null) {
            $this->exigirIdentidadPropia($vinculo, $persona->id);
            $persona->forceFill([
                'tipo_documento' => $datos['tipo_documento'], 'numero_documento' => $datos['numero_documento'], 'revision' => $persona->revision + 1,
            ])->saveOrFail();
        }
    }

    /** @param array<string, mixed> $una */
    private function pedirRevision(Ceremonia $ceremonia, VinculoInstitucional $vinculo, array $una): int
    {
        $datos = $una['fila'];
        if (! RevisarListado::pendiente($ceremonia->id, $datos)) {
            (new RevisionListado)->forceFill([
                'ceremonia_id' => $ceremonia->id, 'autor_id' => $vinculo->user_id, 'graduando_id' => $una['graduando'], 'motivo' => $una['motivo'],
                'nombre' => $datos['nombre'], 'tipo_documento' => $datos['tipo_documento'], 'numero_documento' => $datos['numero_documento'],
                'datos' => array_intersect_key($datos, array_flip(['nombres', 'apellidos', 'programa', 'correo', 'telefono'])),
                'pendiente' => RevisionListado::clave($ceremonia->id, $datos['tipo_documento'], $datos['numero_documento']),
            ])->saveOrFail();
        }

        return 1;
    }

    private function exigirIdentidadPropia(VinculoInstitucional $vinculo, int $graduando): void
    {
        abort_if(RevisarListado::identidadReservada($vinculo->institucion_id, collect([$graduando]))->isNotEmpty(), 409,
            'El nombre y el documento de esta persona los corrige Master Express. Escríbenos desde Solicitudes.');
    }

    private function exigirAbierto(Evento $evento): void
    {
        abort_unless(self::abierto($evento), 409, 'Este listado ya se cerró. Si falta algo, escríbenos desde Solicitudes.');
    }

    /** Hasta el día de la ceremonia, incluido. */
    public static function abierto(Evento $evento): bool
    {
        return in_array($evento->estado(Evento::fechaOperativa()), ['proximo', 'en_ejecucion'], true);
    }

    /** @param array<string, mixed> $detalle */
    private function anotar(Evento $evento, User $autor, string $accion, array $detalle): void
    {
        MovimientoGraduacion::anotar($evento, $autor, PeticionMensaje::INSTITUCION, $accion, $detalle);
    }

    private function conRegistro(User $actor, int $institucion, int $registro, Closure $cambio): mixed
    {
        return $this->conVinculo($actor, $institucion, function (VinculoInstitucional $vinculo) use ($registro, $cambio): mixed {
            $pista = $this->ambito->registros($vinculo)->find($registro);
            abort_unless($pista, 404, AmbitoInstitucional::NO_DISPONIBLE);
            $ceremonia = $this->ambito->ceremonia($vinculo, $pista->ceremonia_id, true);
            $fila = Registro::query()->lockForUpdate()->find($registro);
            abort_unless($fila, 404, AmbitoInstitucional::NO_DISPONIBLE);
            $this->exigirAbierto($ceremonia->evento);

            return $cambio($fila->setRelation('ceremonia', $ceremonia), $ceremonia->evento, $vinculo);
        });
    }

    private function conVinculo(User $actor, int $institucion, Closure $cambio): mixed
    {
        return DB::transaction(fn (): mixed => $cambio($this->ambito->vinculoVigente($actor, $institucion)), 3);
    }

    /** Otra institución pudo guardar el mismo documento a la vez: se vuelve a mirar una vez con lo nuevo. */
    private function intentar(Closure $escritura): mixed
    {
        try {
            return $escritura();
        } catch (UniqueConstraintViolationException) {
            return $escritura();
        }
    }
}
