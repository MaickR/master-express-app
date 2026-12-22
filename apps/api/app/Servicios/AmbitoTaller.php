<?php

namespace App\Servicios;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\QueryException;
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
        return DB::table('concesiones_taller as concesion')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'concesion.ceremonia_id')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->leftJoin('sedes as sede', 'sede.id', '=', 'evento.sede_id')
            ->where('concesion.cuenta_id', $cuenta->id)
            ->where('concesion.marca_vigente', 1)
            ->where('concesion.vigente_desde', '<=', now())
            ->where(fn (Builder $vigencia) => $vigencia->whereNull('concesion.vigente_hasta')
                ->orWhere('concesion.vigente_hasta', '>', now()));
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
