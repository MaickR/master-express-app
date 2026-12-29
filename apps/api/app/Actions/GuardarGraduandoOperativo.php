<?php

namespace App\Actions;

use App\Models\Graduando;
use App\Models\User;
use App\Servicios\PorConfirmar;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class GuardarGraduandoOperativo
{
    public function ejecutar(User $actor, array $datos, ?int $id = null): Graduando
    {
        try {
            return DB::transaction(function () use ($actor, $datos, $id): Graduando {
                $vigente = User::query()->lockForUpdate()->find($actor->id);
                abort_unless($vigente && $vigente->activa && $vigente->version_sesion === $actor->version_sesion, 401);
                Gate::forUser($vigente)->authorize('create', Graduando::class);
                $campos = [];
                foreach (['nombre_completo', 'correo', 'telefono', 'tipo_documento', 'numero_documento'] as $campo) {
                    $campos[$campo] = $datos[$campo] ?? null;
                }
                $huella = hash('sha256', json_encode($campos, JSON_THROW_ON_ERROR));
                if ($id === null) {
                    $operacion = strtolower($datos['operation_id']);
                    $previo = Graduando::query()->where('creado_por', $vigente->id)->where('operation_id', $operacion)->first();
                    if ($previo) {
                        abort_unless(hash_equals($previo->huella_solicitud, $huella), 409, 'La operación ya corresponde a otros datos.');

                        return $previo;
                    }
                    $graduando = new Graduando;
                    $graduando->forceFill(['creado_por' => $vigente->id, 'operation_id' => $operacion, 'huella_solicitud' => $huella]);
                } else {
                    $graduando = Graduando::query()->lockForUpdate()->findOrFail($id);
                    abort_unless(Gate::forUser($vigente)->allows('update', $graduando), 404);
                    abort_unless($graduando->revision === (int) $datos['revision'], 409, 'Este perfil cambió. Actualiza antes de guardar.');
                    $graduando->revision++;
                }
                if (! ($datos['confirmar_documento'] ?? false)) {
                    $this->avisarOtroTipo($vigente, $campos, $graduando->id);
                }
                $graduando->forceFill($campos)->saveOrFail();

                return $graduando->refresh();
            }, 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'El documento ya está registrado. Revisa la identidad antes de continuar.');
        }
    }

    /** Quien cumple 18 años conserva el número y cambia de tarjeta a cédula: suele ser la misma persona. */
    private function avisarOtroTipo(User $actor, array $campos, ?int $propio): void
    {
        if ($campos['numero_documento'] === null) {
            return;
        }
        // * Por el índice del número, dos altas a la vez apartan el mismo espacio vacío y se bloquean entre sí. Sin él, la segunda espera.
        $otro = Graduando::query()->ignoreIndex('graduandos_numero_documento_index')->where('numero_documento', $campos['numero_documento'])
            ->where('tipo_documento', '<>', $campos['tipo_documento'])->when($propio, fn ($consulta) => $consulta->whereKeyNot($propio))
            ->lockForUpdate()->first();
        if ($otro) {
            $visible = Gate::forUser($actor)->allows('update', $otro);
            PorConfirmar::pedir('documento_con_otro_tipo', 'Ese número ya existe con otro tipo de documento. Revisa si es la misma persona.', [
                'coincidencia' => $visible ? ['id' => $otro->id, 'nombre' => $otro->nombre_completo, 'tipo_documento' => $otro->tipo_documento] : null,
            ]);
        }
    }
}
