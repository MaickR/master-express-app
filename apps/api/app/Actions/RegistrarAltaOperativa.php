<?php

namespace App\Actions;

use App\Models\Evento;
use App\Models\User;
use App\Servicios\AmbitoComercial;
use App\Servicios\NombresParecidos;
use App\Servicios\PorConfirmar;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RegistrarAltaOperativa
{
    private const string LISTO = 'Quedó en la ceremonia y ya puedes venderle.';

    /** @param array<string, mixed> $datos
     * @return array<string, mixed>
     */
    public function ejecutar(User $actor, array $datos): array
    {
        $normalizados = $this->normalizar($datos);
        // Responder que sí es otra persona no cambia la solicitud: el mismo envío sigue siendo el mismo.
        $huella = hash('sha256', json_encode(array_diff_key($normalizados, ['es_otra_persona' => 1, 'ya_paso' => 1]), JSON_THROW_ON_ERROR));
        $error = null;
        for ($intento = 0; $intento < 2; $intento++) {
            try {
                return DB::transaction(fn (): array => $this->aplicar($actor, $normalizados, $huella), 3);
            } catch (UniqueConstraintViolationException $excepcion) {
                $error = $excepcion;
            }
        }
        throw $error;
    }

    /** @param array<string, mixed> $datos
     * @return array<string, mixed>
     */
    private function aplicar(User $actor, array $datos, string $huella): array
    {
        $vigente = $this->usuarioVigente($actor);
        $ceremonia = $this->ceremoniaAutorizada($vigente, (int) $datos['ceremonia_id']);
        $previa = DB::table('operaciones_altas_operativas')->where('actor_id', $vigente->id)
            ->where('operation_id', $datos['operation_id'])->lockForUpdate()->first();
        if ($previa) {
            abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');
            $this->exigirCeremoniaActiva($ceremonia);

            return json_decode($previa->resultado, true, flags: JSON_THROW_ON_ERROR);
        }
        $this->exigirCeremoniaActiva($ceremonia);
        if (! $datos['ya_paso'] && $ceremonia->fecha < Evento::fechaOperativa()) {
            PorConfirmar::pedir('ceremonia_pasada', 'Esta ceremonia ya pasó. Confirma que la elegiste bien.');
        }

        if ($datos['numero_documento'] !== null) {
            $graduando = DB::table('graduandos')->where('tipo_documento', $datos['tipo_documento'])
                ->where('numero_documento', $datos['numero_documento'])->lockForUpdate()->first();
            if ($graduando) {
                return $this->resolverExistente($vigente, $datos, $huella, $graduando, (int) $ceremonia->id);
            }

            // * El mismo número con otro tipo suele ser la misma persona que cumplió 18: lo decide Administración.
            $otroTipo = DB::table('graduandos')->ignoreIndex('graduandos_numero_documento_index')->where('numero_documento', $datos['numero_documento'])->lockForUpdate()->value('id');
            $this->preguntarPorParecidos($datos, (int) $ceremonia->id);
            if ($otroTipo !== null) {
                return $this->inscribirNuevo($vigente, $datos, $huella, (int) $ceremonia->id, 'otro_tipo', (int) $otroTipo);
            }

            return $this->inscribirNuevo($vigente, $datos, $huella, (int) $ceremonia->id, 'alta_provisional');
        }
        if ($datos['telefono'] === null) {
            throw ValidationException::withMessages(['telefono' => 'Sin documento, escribe un celular para poder encontrar a la persona.']);
        }
        $this->preguntarPorParecidos($datos, (int) $ceremonia->id);

        return $this->inscribirNuevo($vigente, $datos, $huella, (int) $ceremonia->id, 'sin_identificacion');
    }

    public function recuperar(User $actor, int $ceremoniaId, string $operacion): ?array
    {
        return DB::transaction(function () use ($actor, $ceremoniaId, $operacion): ?array {
            $vigente = $this->usuarioVigente($actor);
            $this->exigirCeremoniaActiva($this->ceremoniaAutorizada($vigente, $ceremoniaId));
            $guardada = DB::table('operaciones_altas_operativas as operacion')
                ->leftJoin('registros as registro', 'registro.id', '=', 'operacion.registro_id')
                ->leftJoin('revisiones_identidad as revision', 'revision.id', '=', 'operacion.revision_id')
                ->where('operacion.actor_id', $vigente->id)->where('operacion.operation_id', $operacion)
                ->first(['operacion.resultado', 'registro.comercializable',
                    DB::raw('COALESCE(registro.ceremonia_id, revision.ceremonia_id) as ceremonia_id')]);
            if (! $guardada) {
                return null;
            }
            abort_unless((int) $guardada->ceremonia_id === $ceremoniaId, 404);
            $resultado = json_decode($guardada->resultado, true, flags: JSON_THROW_ON_ERROR);
            if (isset($resultado['registro_id'])) {
                $resultado['comercializable'] = (bool) $guardada->comercializable;
            }

            return $resultado;
        }, 3);
    }

    private function usuarioVigente(User $actor): User
    {
        $vigente = User::query()->lockForUpdate()->find($actor->id);
        abort_unless($vigente && $vigente->activa && $vigente->version_sesion === $actor->version_sesion, 401);
        abort_if($vigente->cambio_clave_pendiente, 403);
        abort_unless($vigente->roles()->where('codigo', 'vendedor')->exists(), 403);
        abort_unless(config('comercial.habilitado') && AmbitoComercial::porCeremoniaDisponible(), 503);

        return $vigente;
    }

    private function ceremoniaAutorizada(User $vigente, int $ceremoniaId): object
    {
        $ceremonia = DB::table('ceremonias as c')->join('eventos as e', 'e.id', '=', 'c.evento_id')
            ->where('c.id', $ceremoniaId)->lockForUpdate()
            ->select('c.id', 'e.id as evento_id', 'e.cancelado_en', 'e.fecha')->first();
        abort_unless($ceremonia, 404);
        DB::table('eventos')->where('id', $ceremonia->evento_id)->lockForUpdate()->first();
        abort_unless(AmbitoComercial::autorizaCeremonia($vigente->id, (int) $ceremonia->id, true), 404);

        return $ceremonia;
    }

    private function exigirCeremoniaActiva(object $ceremonia): void
    {
        abort_if($ceremonia->cancelado_en !== null, 409, 'El evento está cancelado y no admite nuevas inscripciones.');
    }

    /** @param array<string, mixed> $datos
     * @return array<string, mixed>
     */
    private function resolverExistente(User $actor, array $datos, string $huella, object $graduando, int $ceremoniaId): array
    {
        $enCeremonia = DB::table('registros')->where('graduando_id', $graduando->id)
            ->where('ceremonia_id', $ceremoniaId)->lockForUpdate()->first();
        if ($enCeremonia) {
            return $this->cerrar($actor, $datos, $huella, [
                'resultado' => 'existente',
                'registro_id' => (int) $enCeremonia->id,
                'comercializable' => (int) $enCeremonia->comercializable === 1,
                'mensaje' => 'Esa identificación ya tiene una inscripción en la ceremonia.',
            ], (int) $enCeremonia->id, null);
        }
        $conocida = DB::table('registros')->join('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')
            ->join('eventos', 'eventos.id', '=', 'ceremonias.evento_id')
            ->where('registros.graduando_id', $graduando->id)->whereNull('eventos.cancelado_en')
            ->where(fn (Builder $ambito) => AmbitoComercial::restringir($ambito, $actor, 'registros.id', 'registros.ceremonia_id'))
            ->lockForUpdate()->exists();
        $this->preguntarPorParecidos($datos, $ceremoniaId);
        // * Quien está en una ceremonia ajena se vende con lo que escribió el vendedor. No se le muestra nada de esa ficha.
        if (! $conocida && ! NombresParecidos::coinciden($graduando->nombre_completo, $datos['nombres'].' '.$datos['apellidos'])) {
            return $this->inscribirNuevo($actor, $datos, $huella, $ceremoniaId, 'fuera_ambito', (int) $graduando->id);
        }
        $registro = $this->crearRegistro($actor, $datos, $huella, $ceremoniaId, (int) $graduando->id, true);
        $revision = $this->revision($actor, $datos, $huella, $ceremoniaId, 'alta_provisional', null, $registro);

        return $this->cerrar($actor, $datos, $huella, [
            'resultado' => 'inscrito',
            'registro_id' => $registro,
            'comercializable' => true,
            'mensaje' => self::LISTO,
        ], $registro, $revision);
    }

    /** Antes de crear a alguien, muestra a quien ya está en la ceremonia con un nombre parecido. @param array<string, mixed> $datos */
    private function preguntarPorParecidos(array $datos, int $ceremoniaId): void
    {
        if ($datos['es_otra_persona']) {
            return;
        }
        $nombre = $datos['nombres'].' '.$datos['apellidos'];
        $parecidas = DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('registros.ceremonia_id', $ceremoniaId)
            ->orderBy('registros.id')->get(['registros.id', 'graduandos.nombre_completo', 'graduandos.numero_documento', 'registros.programa_academico'])
            ->filter(fn (object $una): bool => NombresParecidos::coinciden($una->nombre_completo, $nombre))->take(5)->values();
        if ($parecidas->isNotEmpty()) {
            PorConfirmar::pedir('persona_parecida', 'En esta ceremonia ya hay alguien con un nombre parecido.', ['personas' => $parecidas->map(fn (object $una): array => [
                'registro_id' => (int) $una->id, 'nombre' => $una->nombre_completo, 'programa' => $una->programa_academico,
                'documento_final' => $una->numero_documento === null ? null : substr($una->numero_documento, -3),
            ])->all()]);
        }
    }

    /** Todos quedan listos para comprar. Lo que haya que comprobar lo revisa Administración después. @param array<string, mixed> $datos
     * @return array<string, mixed>
     */
    private function inscribirNuevo(User $actor, array $datos, string $huella, int $ceremoniaId, string $motivo, ?int $coincidente = null): array
    {
        $nombre = $datos['nombres'].' '.$datos['apellidos'];
        if (mb_strlen($nombre) > 255) {
            throw ValidationException::withMessages(['nombres' => 'El nombre completo supera 255 caracteres.']);
        }
        // El documento que ya es de otra ficha queda solo en la revisión: aquí se repetiría.
        $conDocumento = $coincidente === null;
        $graduando = DB::table('graduandos')->insertGetId([
            'nombre_completo' => $nombre,
            'nombres' => $datos['nombres'],
            'apellidos' => $datos['apellidos'],
            'tipo_documento' => $conDocumento ? $datos['tipo_documento'] : null,
            'numero_documento' => $conDocumento ? $datos['numero_documento'] : null,
            'correo' => $datos['correo'],
            'telefono' => $datos['telefono'],
            'creado_por' => $actor->id,
            'operation_id' => $datos['operation_id'],
            'huella_solicitud' => $huella,
            'revision' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        VincularGraduando::intentarConCorreo($datos['correo']);
        $registro = $this->crearRegistro($actor, $datos, $huella, $ceremoniaId, $graduando, true);
        $revision = $this->revision($actor, $datos, $huella, $ceremoniaId, $motivo, $coincidente, $registro);

        return $this->cerrar($actor, $datos, $huella, [
            'resultado' => 'inscrito',
            'registro_id' => $registro,
            'comercializable' => true,
            'mensaje' => match ($motivo) {
                'sin_identificacion' => 'Quedó en la ceremonia y ya puedes venderle. Falta su documento: Administración lo completa.',
                'fuera_ambito', 'otro_tipo' => 'Quedó en la ceremonia y ya puedes venderle. Administración comprueba el documento.',
                default => self::LISTO,
            },
        ], $registro, $revision);
    }

    /** @param array<string, mixed> $datos */
    private function crearRegistro(User $actor, array $datos, string $huella, int $ceremoniaId, int $graduandoId, bool $comercializable): int
    {
        return DB::table('registros')->insertGetId([
            'graduando_id' => $graduandoId,
            'ceremonia_id' => $ceremoniaId,
            'actor_id' => $actor->id,
            'operation_id' => $datos['operation_id'],
            'huella_solicitud' => $huella,
            'programa_academico' => null,
            'origen_operativo' => 'provisional',
            'revision_operativa' => 'pendiente',
            'comercializable' => $comercializable,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /** @param array<string, mixed> $datos */
    private function revision(User $actor, array $datos, string $huella, int $ceremoniaId, string $motivo, ?int $coincidente, ?int $registro): int
    {
        $pendiente = DB::table('revisiones_identidad')->where('vendedor_id', $actor->id)
            ->where('ceremonia_id', $ceremoniaId)->where('motivo', $motivo)->where('estado', 'pendiente')
            ->when($datos['numero_documento'] !== null, fn (Builder $consulta) => $consulta
                ->where('tipo_documento', $datos['tipo_documento'])->where('numero_documento', $datos['numero_documento']))
            ->when($datos['numero_documento'] === null, fn (Builder $consulta) => $consulta->where('operation_id', $datos['operation_id']))
            ->lockForUpdate()->first();
        if ($pendiente) {
            return (int) $pendiente->id;
        }

        return DB::table('revisiones_identidad')->insertGetId([
            'vendedor_id' => $actor->id,
            'ceremonia_id' => $ceremoniaId,
            'graduando_coincidente_id' => $coincidente,
            'registro_id' => $registro,
            'operation_id' => $datos['operation_id'],
            'huella' => $huella,
            'nombres' => $datos['nombres'],
            'apellidos' => $datos['apellidos'],
            'tipo_documento' => $datos['tipo_documento'],
            'numero_documento' => $datos['numero_documento'],
            'correo' => $datos['correo'],
            'motivo' => $motivo,
            'estado' => 'pendiente',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /** @param array<string, mixed> $datos
     * @param  array<string, mixed>  $resultado
     * @return array<string, mixed>
     */
    private function cerrar(User $actor, array $datos, string $huella, array $resultado, ?int $registro, ?int $revision): array
    {
        DB::table('operaciones_altas_operativas')->insert([
            'actor_id' => $actor->id,
            'operation_id' => $datos['operation_id'],
            'huella' => $huella,
            'registro_id' => $registro,
            'revision_id' => $revision,
            'resultado' => json_encode($resultado, JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);

        return $resultado;
    }

    /** @param array<string, mixed> $datos
     * @return array<string, mixed>
     */
    private function normalizar(array $datos): array
    {
        $nombres = $this->texto((string) $datos['nombres']);
        $apellidos = $this->texto((string) $datos['apellidos']);
        if ($nombres === '' || $apellidos === '') {
            throw ValidationException::withMessages(['nombres' => 'Ingresa los nombres y los apellidos.']);
        }

        return [
            'operation_id' => strtolower((string) $datos['operation_id']),
            'ceremonia_id' => (int) $datos['ceremonia_id'],
            'nombres' => $nombres,
            'apellidos' => $apellidos,
            'tipo_documento' => $datos['tipo_documento'] ?? null,
            'numero_documento' => $datos['numero_documento'] ?? null,
            'correo' => isset($datos['correo']) ? strtolower(trim((string) $datos['correo'])) : null,
            'telefono' => $datos['telefono'] ?? null,
            'es_otra_persona' => (bool) ($datos['es_otra_persona'] ?? false),
            'ya_paso' => (bool) ($datos['ya_paso'] ?? false),
        ];
    }

    private function texto(string $valor): string
    {
        return trim(preg_replace('/\s+/u', ' ', $valor) ?? '');
    }
}
