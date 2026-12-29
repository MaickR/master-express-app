<?php

namespace App\Actions;

use App\Models\AuditoriaVinculoGraduando;
use App\Models\BusquedaGraduacion;
use App\Models\Graduando;
use App\Models\User;
use App\Models\VinculoGraduando;
use App\Servicios\CoincidenciasDeGraduando;
use App\Servicios\DocumentoDeIdentidad;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Throwable;

class VincularGraduando
{
    /**
     * Administración confirma por identificadores la relación entre una cuenta y un graduando.
     * Puede volver a unir un par retirado: cada unión es una fila y la anterior se conserva.
     */
    public function ejecutar(User $actor, int $graduandoId, int $cuentaId): VinculoGraduando
    {
        return DB::transaction(function () use ($actor, $graduandoId, $cuentaId): VinculoGraduando {
            $cuentas = $this->bloquearCuentas($actor->id, $cuentaId);
            $actorVigente = $this->actorVigente($actor, $cuentas->get($actor->id));
            Gate::forUser($actorVigente)->authorize('create', VinculoGraduando::class);

            $graduando = Graduando::query()->lockForUpdate()->find($graduandoId);
            abort_unless($graduando, 404, 'El graduando no existe.');
            $cuenta = $cuentas->get($cuentaId);
            abort_unless($cuenta instanceof User, 404, 'La cuenta no existe.');

            return $this->confirmar($actorVigente, $graduando, $cuenta);
        }, 3);
    }

    /**
     * Conserva la fila y retira el acceso. No mueve inscripciones, ceremonias ni pagos.
     */
    public function anular(User $actor, int $vinculoId, string $motivo): VinculoGraduando
    {
        return DB::transaction(function () use ($actor, $vinculoId, $motivo): VinculoGraduando {
            $cuentas = $this->bloquearCuentas($actor->id, $actor->id);
            $actorVigente = $this->actorVigente($actor, $cuentas->get($actor->id));
            Gate::forUser($actorVigente)->authorize('corregir', VinculoGraduando::class);
            $vinculo = $this->vinculoActivo($vinculoId);

            return $this->retirar($actorVigente, $vinculo, $motivo);
        }, 3);
    }

    /**
     * Anula el acceso anterior y confirma otra cuenta, en una sola transacción.
     * Las inscripciones permanecen en su ceremonia.
     */
    public function corregir(User $actor, int $vinculoId, int $nuevaCuentaId, string $motivo): VinculoGraduando
    {
        return DB::transaction(function () use ($actor, $vinculoId, $nuevaCuentaId, $motivo): VinculoGraduando {
            $pista = VinculoGraduando::query()->find($vinculoId);
            abort_unless($pista, 404, 'La vinculación no existe.');
            $cuentas = $this->bloquearUsuarios([$actor->id, $nuevaCuentaId, $pista->user_id]);
            $actorVigente = $this->actorVigente($actor, $cuentas->get($actor->id));
            Gate::forUser($actorVigente)->authorize('corregir', VinculoGraduando::class);
            $previo = $this->vinculoActivo($vinculoId);
            abort_if($previo->user_id === $nuevaCuentaId, 409, 'La cuenta nueva es la misma. La vinculación no cambió.');
            $cuenta = $cuentas->get($nuevaCuentaId);
            abort_unless($cuenta instanceof User, 404, 'La cuenta no existe.');
            $graduando = Graduando::query()->lockForUpdate()->find($previo->graduando_id);
            abort_unless($graduando, 404, 'El graduando no existe.');
            $this->retirar($actorVigente, $previo, $motivo);

            return $this->confirmar($actorVigente, $graduando, $cuenta);
        }, 3);
    }

    /** La cuenta y el graduando no son la misma persona. No vuelven a proponerse ni a unirse solos. */
    public function descartar(User $actor, int $graduandoId, int $cuentaId): void
    {
        DB::transaction(function () use ($actor, $graduandoId, $cuentaId): void {
            $cuentas = $this->bloquearCuentas($actor->id, $cuentaId);
            $actorVigente = $this->actorVigente($actor, $cuentas->get($actor->id));
            Gate::forUser($actorVigente)->authorize('create', VinculoGraduando::class);
            $cuenta = $cuentas->get($cuentaId);
            abort_unless($cuenta instanceof User, 404, 'La cuenta no existe.');
            abort_unless(Graduando::query()->lockForUpdate()->find($graduandoId), 404, 'El graduando no existe.');
            abort_if(VinculoGraduando::query()->where('user_id', $cuentaId)->where('graduando_id', $graduandoId)->where('estado', VinculoGraduando::ACTIVO)->exists(),
                409, 'Esta cuenta ya está unida con ese graduando. Retira el acceso si no es la misma persona.');
            DB::table('descartes_de_union')->insertOrIgnore([
                'user_id' => $cuentaId, 'graduando_id' => $graduandoId, 'decidido_por' => $actorVigente->id, 'created_at' => now(),
            ]);
            // * Sin nadie más por comparar, la persona revisa lo que escribió. No se le dice que hubo un parecido.
            if (app(CoincidenciasDeGraduando::class)->de($cuenta) === []) {
                BusquedaGraduacion::query()->where('user_id', $cuentaId)->where('estado', BusquedaGraduacion::ABIERTA)
                    ->update(['estado' => BusquedaGraduacion::POR_CORREGIR]);
            }
        }, 3);
    }

    private function confirmar(User $actor, Graduando $graduando, User $cuenta): VinculoGraduando
    {
        $this->exigirCuentaElegible($cuenta);
        $activos = VinculoGraduando::query()
            ->where('estado', VinculoGraduando::ACTIVO)
            ->where(fn ($consulta) => $consulta->where('user_id', $cuenta->id)->orWhere('graduando_id', $graduando->id))
            ->with('graduando:id,numero_documento')
            ->lockForUpdate()
            ->get();
        abort_if(
            $activos->contains(fn (VinculoGraduando $fila): bool => $fila->user_id === $cuenta->id && $fila->graduando_id === $graduando->id),
            409,
            'Esta cuenta ya está vinculada con este graduando.',
        );
        // * Una cuenta tiene un graduando. Solo se suma otra ficha si es la misma persona repetida, con el mismo número de documento.
        abort_unless(
            $activos->every(fn (VinculoGraduando $fila): bool => $fila->graduando_id !== $graduando->id
                && $graduando->numero_documento !== null && $fila->graduando->numero_documento === $graduando->numero_documento),
            409,
            'La cuenta o el graduando ya tiene otra vinculación. No se concedió acceso y la relación queda pendiente de revisión.',
        );

        return $this->guardar($graduando, $cuenta, $actor);
    }

    /**
     * Une sola una cuenta si coinciden correo verificado, tipo y número, y un solo graduando los tiene.
     * Lo que coincide a medias queda para Administración, sin decírselo a la persona.
     */
    public function automatica(int $cuentaId): ?VinculoGraduando
    {
        return DB::transaction(function () use ($cuentaId): ?VinculoGraduando {
            $cuenta = User::query()->lockForUpdate()->find($cuentaId);
            $tipo = DocumentoDeIdentidad::codigoDeCuenta($cuenta?->tipo_documento);
            if (! $cuenta || $tipo === null || $cuenta->numero_documento === null
                || User::query()->conAccesoEfectivoDeGraduando()->whereKey($cuenta->id)->doesntExist()) {
                return null;
            }
            // * El mismo número con otro tipo cuenta como segunda coincidencia: lo decide Administración.
            $posibles = Graduando::query()->where('numero_documento', $cuenta->numero_documento)->lockForUpdate()->get();
            $graduando = $posibles->count() === 1 ? $posibles->first() : null;
            if ($graduando === null || $graduando->tipo_documento !== $tipo || mb_strtolower((string) $graduando->correo) !== mb_strtolower($cuenta->email)) {
                return null;
            }
            $ocupado = VinculoGraduando::query()->where('estado', VinculoGraduando::ACTIVO)
                ->where(fn ($consulta) => $consulta->where('user_id', $cuenta->id)->orWhere('graduando_id', $graduando->id))->lockForUpdate()->exists();
            if ($ocupado || VinculoGraduando::query()->where('user_id', $cuenta->id)->where('graduando_id', $graduando->id)->exists()
                || DB::table('descartes_de_union')->where('user_id', $cuenta->id)->where('graduando_id', $graduando->id)->exists()) {
                return null;
            }

            return $this->guardar($graduando, $cuenta, null);
        }, 3);
    }

    /** Se intenta cuando el cambio ya quedó guardado: una unión que falla no deshace el listado ni la cuenta. */
    public static function intentar(int $cuentaId): void
    {
        DB::afterCommit(function () use ($cuentaId): void {
            try {
                app(self::class)->automatica($cuentaId);
            } catch (Throwable $error) {
                Log::warning('No se pudo intentar una unión automática.', ['tipo' => $error::class]);
            }
        });
    }

    public static function intentarConCorreo(?string $correo): void
    {
        $cuenta = $correo === null ? null : User::query()->where('email', $correo)->value('id');
        if ($cuenta !== null) {
            self::intentar((int) $cuenta);
        }
    }

    private function guardar(Graduando $graduando, User $cuenta, ?User $actor): VinculoGraduando
    {
        $vinculo = new VinculoGraduando;
        $vinculo->forceFill([
            'user_id' => $cuenta->id,
            'graduando_id' => $graduando->id,
            'decidido_por' => $actor?->id,
            'decidida_en' => now(),
            'estado' => VinculoGraduando::ACTIVO,
            'vigente' => true,
            'origen' => $actor === null ? VinculoGraduando::AUTOMATICA : VinculoGraduando::ADMINISTRACION,
        ]);

        try {
            $vinculo->save();
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Este graduando ya está vinculado con otra cuenta.');
        }
        $this->auditar($vinculo, $actor, $actor === null ? AuditoriaVinculoGraduando::AUTOMATICO : AuditoriaVinculoGraduando::CONFIRMADO, null);
        BusquedaGraduacion::query()->where('user_id', $cuenta->id)->update(['estado' => BusquedaGraduacion::UNIDA]);

        return $vinculo->setRelation('cuenta', $cuenta)->setRelation('graduando', $graduando)
            ->setRelation('administrador', $actor);
    }

    private function retirar(User $actor, VinculoGraduando $vinculo, string $motivo): VinculoGraduando
    {
        $vinculo->forceFill([
            'estado' => VinculoGraduando::ANULADO,
            'vigente' => null,
            'motivo_anulacion' => $motivo,
            'anulado_por' => $actor->id,
            'anulado_en' => now(),
        ])->save();
        $this->auditar($vinculo, $actor, AuditoriaVinculoGraduando::ANULADO, $motivo);

        return $vinculo;
    }

    private function vinculoActivo(int $vinculoId): VinculoGraduando
    {
        $vinculo = VinculoGraduando::query()->lockForUpdate()->find($vinculoId);
        abort_unless($vinculo, 404, 'La vinculación no existe.');
        abort_unless($vinculo->estado === VinculoGraduando::ACTIVO, 409, 'La vinculación ya está anulada.');

        return $vinculo;
    }

    private function auditar(VinculoGraduando $vinculo, ?User $actor, string $accion, ?string $motivo): void
    {
        $evento = new AuditoriaVinculoGraduando;
        $evento->forceFill([
            'vinculo_id' => $vinculo->id,
            'accion' => $accion,
            'actor_id' => $actor?->id,
            'user_id' => $vinculo->user_id,
            'graduando_id' => $vinculo->graduando_id,
            'motivo' => $motivo,
            'created_at' => now(),
        ])->save();
    }

    private function actorVigente(User $actor, mixed $bloqueado): User
    {
        abort_if(
            ! $bloqueado instanceof User || ! $bloqueado->activa || $bloqueado->version_sesion !== $actor->version_sesion,
            401,
            'Tu sesión terminó.',
        );

        return $bloqueado;
    }

    private function bloquearCuentas(int $actorId, int $cuentaId): Collection
    {
        return $this->bloquearUsuarios([$actorId, $cuentaId]);
    }

    /**
     * @param  list<int>  $ids
     * @return Collection<int, User|null>
     */
    private function bloquearUsuarios(array $ids): Collection
    {
        $ids = array_values(array_unique($ids));
        sort($ids);

        return collect($ids)->mapWithKeys(function (int $id): array {
            return [$id => User::query()->lockForUpdate()->find($id)];
        });
    }

    private function exigirCuentaElegible(User $cuenta): void
    {
        abort_unless($cuenta->activa, 422, 'La cuenta de Graduando no está activa.');
        abort_unless($cuenta->email_verified_at !== null, 422, 'La cuenta de Graduando no tiene el correo verificado.');
        if (User::query()->conAccesoEfectivoDeGraduando()->whereKey($cuenta->id)->exists()) {
            return;
        }

        $tieneRolGraduando = $cuenta->roles()->where('codigo', 'graduando')->exists();
        abort(422, $tieneRolGraduando
            ? 'La cuenta no puede acceder al portal de Graduandos.'
            : 'La cuenta no tiene el rol Graduando.');
    }
}
