<?php

namespace App\Servicios;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AmbitoTaller
{
    public function agenda(User $cuenta): Builder
    {
        return $this->ceremonias($cuenta)
            ->select([
                'ceremonia.id', 'ceremonia.nombre', 'ceremonia.hora', 'ceremonia.orden', 'ceremonia.lugar',
                'ceremonia.graduandos_previstos', 'evento.fecha', 'evento.cancelado_en', 'evento.lugar as lugar_evento',
                'institucion.nombre as institucion', 'sede.nombre as sede',
            ])
            ->selectSub($this->conteoEfectivos(), 'inscritos_efectivos')
            ->selectSub($this->conteoProvisionales(), 'inscripciones_provisionales')
            ->selectSub(DB::table('necesidades_preparacion as necesidad')
                ->join('renglones_preparacion as renglon', 'renglon.necesidad_id', '=', 'necesidad.id')
                ->whereColumn('necesidad.ceremonia_id', 'ceremonia.id')->selectRaw('count(*)'), 'necesidades');
    }

    public function ceremonias(User $cuenta): Builder
    {
        return $this->visibles(DB::table('ceremonias as ceremonia')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->leftJoin('sedes as sede', 'sede.id', '=', 'evento.sede_id'), $cuenta->id);
    }

    /**
     * * Única regla de qué ceremonias ve una cuenta de Taller. La usan lecturas, escrituras y reintentos.
     * Sin límite ve toda ceremonia con pedido. Limitada, solo las que Administración eligió.
     */
    public function visibles(Builder $consulta, int $cuenta, string $columna = 'ceremonia.id'): Builder
    {
        $limitada = $this->limitada($cuenta);

        return $consulta->where(function (Builder $ambito) use ($cuenta, $columna, $limitada): void {
            $ambito->whereExists(fn (Builder $concesion) => $this->vigentes($concesion->selectRaw('1')->from('concesiones_taller as concesion'), $cuenta)
                ->whereColumn('concesion.ceremonia_id', $columna));
            if (! $limitada) {
                $ambito->orWhereExists(fn (Builder $pedido) => $pedido->selectRaw('1')->from('necesidades_preparacion as pedida')->whereColumn('pedida.ceremonia_id', $columna));
            }
        });
    }

    public function limitada(int $cuenta): bool
    {
        return DB::table('alcances_taller')->where('cuenta_id', $cuenta)->exists();
    }

    /** Al escribir se bloquea la concesión: si se retira a la vez, una de las dos operaciones espera a la otra. */
    public function veCeremonia(int $cuenta, int $ceremonia, bool $bloquear = false): bool
    {
        $concesion = $this->vigentes(DB::table('concesiones_taller as concesion'), $cuenta)->where('concesion.ceremonia_id', $ceremonia)->orderBy('concesion.id');
        if ($bloquear) {
            $concesion->lockForUpdate();
        }

        return $concesion->first(['concesion.id']) !== null
            || (! $this->limitada($cuenta) && DB::table('necesidades_preparacion')->where('ceremonia_id', $ceremonia)->exists());
    }

    /** Para lo que no es de una ceremonia, como la lista de prendas. */
    public function veAlguna(int $cuenta, bool $bloquear = false): bool
    {
        if (! $this->limitada($cuenta)) {
            return true;
        }
        $concesion = $this->vigentes(DB::table('concesiones_taller as concesion'), $cuenta)->orderBy('concesion.id');
        if ($bloquear) {
            $concesion->lockForUpdate();
        }

        return $concesion->first(['concesion.id']) !== null;
    }

    public function usaUbicacion(int $cuenta, int $ubicacion, bool $bloquear = false): bool
    {
        $concesion = DB::table('concesiones_ubicacion_taller')->where('cuenta_id', $cuenta)->where('ubicacion_id', $ubicacion)
            ->where('marca_vigente', 1)->where('vigente_desde', '<=', now())->orderBy('id');
        if ($bloquear) {
            $concesion->lockForUpdate();
        }

        return $concesion->first(['id']) !== null
            || (! $this->limitada($cuenta) && DB::table('ubicaciones_taller')->where('id', $ubicacion)->exists());
    }

    /** Lugares activos donde la cuenta puede trabajar. */
    public function ubicaciones(int $cuenta): Collection
    {
        $consulta = DB::table('ubicaciones_taller as ubicacion')->where('ubicacion.activa', true);
        if ($this->limitada($cuenta)) {
            $consulta->whereExists(fn (Builder $concesion) => $concesion->selectRaw('1')->from('concesiones_ubicacion_taller as concesion')
                ->whereColumn('concesion.ubicacion_id', 'ubicacion.id')->where('concesion.cuenta_id', $cuenta)
                ->where('concesion.marca_vigente', 1)->where('concesion.vigente_desde', '<=', now()));
        }

        return $consulta->orderBy('ubicacion.nombre')->get(['ubicacion.id', 'ubicacion.nombre', 'ubicacion.descripcion']);
    }

    /** Un lugar nuevo, o que vuelve a usarse, queda autorizado para las cuentas limitadas. */
    public function autorizarLugar(int $ubicacion, int $actor): void
    {
        $ahora = now();
        $faltan = DB::table('alcances_taller')->whereNotExists(fn (Builder $concesion) => $concesion->selectRaw('1')->from('concesiones_ubicacion_taller as concesion')
            ->whereColumn('concesion.cuenta_id', 'alcances_taller.cuenta_id')->where('concesion.ubicacion_id', $ubicacion)->where('concesion.marca_vigente', 1))->pluck('cuenta_id');
        DB::table('concesiones_ubicacion_taller')->insertOrIgnore($faltan->map(fn ($cuenta) => [
            'cuenta_id' => $cuenta, 'ubicacion_id' => $ubicacion, 'vigente_desde' => $ahora, 'marca_vigente' => 1,
            'concedida_por' => $actor, 'created_at' => $ahora, 'updated_at' => $ahora,
        ])->all());
    }

    /** Fecha, hora, lugar y cancelación como están ahora. */
    public function programacion(int $ceremonia): array
    {
        $fila = DB::table('ceremonias as ceremonia')->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')->where('ceremonia.id', $ceremonia)
            ->first(['evento.fecha', 'evento.cancelado_en', 'evento.lugar as lugar_evento', 'ceremonia.hora', 'ceremonia.lugar']);

        return self::programacionDe($fila);
    }

    /** @return array{fecha: string, hora: ?string, lugar: ?string, cancelada: bool} */
    public static function programacionDe(object $fila): array
    {
        return [
            'fecha' => substr((string) $fila->fecha, 0, 10), 'hora' => $fila->hora === null ? null : substr((string) $fila->hora, 0, 5),
            'lugar' => $fila->lugar ?? $fila->lugar_evento, 'cancelada' => $fila->cancelado_en !== null,
        ];
    }

    /** Taller cambió el pedido desde sus pantallas: sube la revisión para que Administración no guarde encima, y no se avisa a sí mismo. */
    public function cambiarPedido(int $necesidad): void
    {
        DB::update('UPDATE necesidades_preparacion SET revision_vista = IF(revision_vista = revision, revision + 1, revision_vista), revision = revision + 1, cambiado_en = ?, updated_at = ? WHERE id = ?', [now(), now(), $necesidad]);
    }

    /** Cuentas activas de Taller que ven una ceremonia. */
    public function cuentasDe(int $ceremonia): Builder
    {
        return DB::table('users as cuenta')->where('cuenta.activa', true)
            ->whereExists(fn (Builder $rol) => $rol->selectRaw('1')->from('rol_user')->join('roles', 'roles.id', '=', 'rol_user.rol_id')
                ->whereColumn('rol_user.user_id', 'cuenta.id')->where('roles.codigo', 'inventario'))
            ->where(function (Builder $ambito) use ($ceremonia): void {
                $ambito->whereExists(fn (Builder $concesion) => $concesion->selectRaw('1')->from('concesiones_taller as concesion')
                    ->whereColumn('concesion.cuenta_id', 'cuenta.id')->where('concesion.ceremonia_id', $ceremonia)->where('concesion.marca_vigente', 1));
                if (DB::table('necesidades_preparacion')->where('ceremonia_id', $ceremonia)->exists()) {
                    $ambito->orWhereNotExists(fn (Builder $alcance) => $alcance->selectRaw('1')->from('alcances_taller')->whereColumn('alcances_taller.cuenta_id', 'cuenta.id'));
                }
            });
    }

    private function vigentes(Builder $concesiones, int $cuenta): Builder
    {
        return $concesiones->where('concesion.cuenta_id', $cuenta)->where('concesion.marca_vigente', 1)
            ->where('concesion.vigente_desde', '<=', now())
            ->where(fn (Builder $vigencia) => $vigencia->whereNull('concesion.vigente_hasta')->orWhere('concesion.vigente_hasta', '>', now()));
    }

    public function proyectarCeremonia(object $fila, string $hoy): array
    {
        return [
            'id' => (int) $fila->id,
            'nombre' => $fila->nombre,
            'fecha' => $fila->fecha,
            'hora' => $fila->hora,
            'lugar' => $fila->lugar,
            'lugar_evento' => $fila->lugar_evento,
            'sede' => $fila->sede,
            'institucion' => $fila->institucion,
            'estado' => $this->estado($fila->cancelado_en, (string) $fila->fecha, $hoy),
            'inscritos_efectivos' => (int) $fila->inscritos_efectivos,
            'inscripciones_provisionales' => (int) $fila->inscripciones_provisionales,
            'estimacion_asistentes' => $fila->graduandos_previstos === null ? null : (int) $fila->graduandos_previstos,
            'necesidades' => (int) $fila->necesidades,
        ];
    }

    public function estado(?string $cancelado, string $fecha, string $hoy): string
    {
        if ($cancelado !== null) {
            return 'cancelado';
        }

        return match ($fecha <=> $hoy) {
            -1 => 'finalizado',
            0 => 'en_ejecucion',
            default => 'proximo',
        };
    }

    /** @param list<int> $ceremonias */
    public function conceder(User $actor, User $cuenta, array $ceremonias): array
    {
        if (! $cuenta->activa || ! in_array('inventario', $cuenta->codigosDeAcceso(), true)) {
            throw ValidationException::withMessages([
                'cuenta_id' => 'Elige una cuenta Taller activa.',
            ]);
        }

        return $this->reintentarCierre(fn (): array => DB::transaction(function () use ($actor, $cuenta, $ceremonias): array {
            $bloqueada = User::query()->whereKey($cuenta->id)->lockForUpdate()->first();
            if ($bloqueada === null || ! $bloqueada->activa || ! $bloqueada->roles()->where('codigo', 'inventario')->exists()) {
                throw ValidationException::withMessages(['cuenta_id' => 'Elige una cuenta Taller activa.']);
            }

            $existentes = Ceremonia::query()->whereIn('id', $ceremonias)->orderBy('id')->lockForUpdate()->pluck('id')->all();
            if (count($existentes) !== count(array_unique($ceremonias))) {
                throw ValidationException::withMessages(['ceremonias' => 'Revisa la selección: una ceremonia ya no está disponible.']);
            }

            $vigentes = DB::table('concesiones_taller')
                ->where('cuenta_id', $bloqueada->id)
                ->where('marca_vigente', 1)
                ->whereIn('ceremonia_id', $ceremonias)
                ->lockForUpdate()
                ->get(['id', 'ceremonia_id']);
            $ya = $vigentes->pluck('ceremonia_id')->map(fn ($id) => (int) $id)->all();
            $nuevas = array_values(array_diff($ceremonias, $ya));
            $ahora = now();
            $concedidas = [];
            foreach ($nuevas as $ceremonia) {
                $concedidas[] = DB::table('concesiones_taller')->insertGetId([
                    'cuenta_id' => $bloqueada->id,
                    'ceremonia_id' => $ceremonia,
                    'vigente_desde' => $ahora,
                    'vigente_hasta' => null,
                    'marca_vigente' => 1,
                    'concedida_por' => $actor->id,
                    'created_at' => $ahora,
                    'updated_at' => $ahora,
                ]);
            }

            return [
                'concedidas' => $this->resumen($concedidas),
                'ya_autorizadas' => $this->resumen($vigentes->pluck('id')->map(fn ($id) => (int) $id)->all()),
            ];
        }));
    }

    /** @return array{estado: string, fila: ?object} */
    public function revocar(User $actor, int $concesion): array
    {
        return $this->reintentarCierre(fn (): array => DB::transaction(function () use ($actor, $concesion): array {
            $fila = DB::table('concesiones_taller')->where('id', $concesion)->lockForUpdate()->first();
            if ($fila === null) {
                return ['estado' => 'ausente', 'fila' => null];
            }
            if ($fila->marca_vigente === null) {
                return ['estado' => 'ya_revocada', 'fila' => $fila];
            }
            $ahora = now();
            DB::table('concesiones_taller')->where('id', $concesion)->update([
                'marca_vigente' => null,
                'revocada_en' => $ahora,
                'revocada_por' => $actor->id,
                'updated_at' => $ahora,
            ]);

            return ['estado' => 'revocada', 'fila' => DB::table('concesiones_taller')->where('id', $concesion)->first()];
        }));
    }

    private function reintentarCierre(callable $operacion): mixed
    {
        try {
            return $operacion();
        } catch (QueryException $error) {
            if (! str_contains($error->getMessage(), '1213') && ! str_contains($error->getMessage(), 'Deadlock')) {
                throw $error;
            }

            return $operacion();
        }
    }

    /** @param list<int> $ids */
    private function resumen(array $ids): array
    {
        if ($ids === []) {
            return [];
        }

        return DB::table('concesiones_taller as concesion')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'concesion.ceremonia_id')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->whereIn('concesion.id', $ids)
            ->orderBy('institucion.nombre')->orderBy('evento.fecha')->orderBy('ceremonia.orden')->orderBy('concesion.id')
            ->get(['concesion.id', 'ceremonia.id as ceremonia_id', 'ceremonia.nombre', 'evento.fecha', 'institucion.nombre as institucion'])
            ->map(fn ($fila) => [
                'id' => (int) $fila->id,
                'ceremonia_id' => (int) $fila->ceremonia_id,
                'nombre' => $fila->nombre,
                'fecha' => $fila->fecha,
                'institucion' => $fila->institucion,
            ])->all();
    }

    private function conteoEfectivos(): Builder
    {
        return DB::table('registros')
            ->whereColumn('registros.ceremonia_id', 'ceremonia.id')
            ->where(fn (Builder $efectivos) => $efectivos
                ->where('registros.origen_operativo', '!=', 'provisional')
                ->orWhere('registros.revision_operativa', 'resuelta'))
            ->selectRaw('count(*)');
    }

    private function conteoProvisionales(): Builder
    {
        return DB::table('registros')
            ->whereColumn('registros.ceremonia_id', 'ceremonia.id')
            ->where('registros.origen_operativo', 'provisional')
            ->where(fn (Builder $pendientes) => $pendientes
                ->whereNull('registros.revision_operativa')
                ->orWhere('registros.revision_operativa', '!=', 'resuelta'))
            ->selectRaw('count(*)');
    }

    public function fechaOperativa(): string
    {
        return Evento::fechaOperativa();
    }
}
