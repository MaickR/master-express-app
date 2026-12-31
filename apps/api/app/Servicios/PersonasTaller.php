<?php

namespace App\Servicios;

use App\Models\Evento;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Quién trabaja en Taller y qué pedidos ve. Sin límite, una cuenta ve todos. */
class PersonasTaller
{
    public function __construct(private readonly LibroTaller $libro) {}

    public function listar(): array
    {
        $cuentas = DB::table('users as cuenta')->whereExists(fn (Builder $rol) => $rol->selectRaw('1')->from('rol_user')->join('roles', 'roles.id', '=', 'rol_user.rol_id')
            ->whereColumn('rol_user.user_id', 'cuenta.id')->where('roles.codigo', 'inventario'))
            ->leftJoin('alcances_taller as alcance', 'alcance.cuenta_id', '=', 'cuenta.id')->orderByDesc('cuenta.activa')->orderBy('cuenta.name')->orderBy('cuenta.id')
            ->get(['cuenta.id', 'cuenta.name', 'cuenta.activa', 'alcance.id as alcance']);
        $elegidas = $this->elegidas($cuentas->pluck('id')->all());

        return ['generado_en' => now()->toIso8601String(), 'data' => $cuentas->map(function (object $cuenta) use ($elegidas): array {
            $propias = $elegidas->get($cuenta->id, collect());

            return ['id' => (int) $cuenta->id, 'nombre' => $cuenta->name, 'activa' => (bool) $cuenta->activa, 'limitada' => $cuenta->alcance !== null,
                'ceremonias' => $propias->map(fn (object $fila) => $this->ceremonia($fila))->values()->all(),
                'huella' => $this->huella($cuenta->alcance !== null, $propias->pluck('id')->all())];
        })->all()];
    }

    /** Ceremonias próximas que se pueden elegir para una cuenta limitada. */
    public function ceremonias(string $q, int $pagina): array
    {
        $consulta = $this->proximas(DB::table('ceremonias as ceremonia'));
        if ($q !== '') {
            $patron = '%'.strtr($q, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $consulta->where(fn (Builder $busca) => $busca->whereRaw("institucion.nombre LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("ceremonia.nombre LIKE ? ESCAPE '!'", [$patron]));
        }
        $hojas = $consulta->orderBy('evento.fecha')->orderBy('ceremonia.hora')->orderBy('ceremonia.id')
            ->paginate(TableroTaller::POR_PAGINA, ['ceremonia.id', 'ceremonia.nombre', 'evento.fecha', 'institucion.nombre as institucion'], 'page', $pagina);

        return ['generado_en' => now()->toIso8601String(), 'data' => collect($hojas->items())->map(fn (object $fila) => $this->ceremonia($fila))->all(),
            'meta' => ['current_page' => $hojas->currentPage(), 'last_page' => $hojas->lastPage(), 'total' => $hojas->total()]];
    }

    /** @param array{intencion: string, limitada: bool, ceremonias?: list<int>, huella: string} $datos */
    public function guardar(User $actor, int $cuentaId, array $datos): array
    {
        $limitada = (bool) $datos['limitada'];
        $ceremonias = $limitada ? collect($datos['ceremonias'] ?? [])->map(fn ($id) => (int) $id)->unique()->sort()->values()->all() : [];

        return $this->libro->administrar($actor, $datos['intencion'], 'alcance-taller', ['cuenta' => $cuentaId, 'limitada' => $limitada, 'ceremonias' => $ceremonias, 'huella' => $datos['huella']], null,
            function (User $administrador) use ($cuentaId, $limitada, $ceremonias, $datos): array {
                $cuenta = User::query()->whereKey($cuentaId)->lockForUpdate()->first();
                abort_if($cuenta === null || ! $cuenta->roles()->where('codigo', 'inventario')->exists(), 404);
                $actuales = $this->elegidas([$cuentaId])->get($cuentaId, collect())->pluck('id')->map(fn ($id) => (int) $id)->all();
                $estaba = DB::table('alcances_taller')->where('cuenta_id', $cuentaId)->exists();
                abort_unless(hash_equals($this->huella($estaba, $actuales), $datos['huella']), 409, 'Otra persona cambió lo que ve '.$cuenta->name.'. Míralo como quedó y vuelve a hacer tu cambio.');
                $ahora = now();
                if (! $limitada) {
                    DB::table('alcances_taller')->where('cuenta_id', $cuentaId)->delete();

                    return ['resumen' => $cuenta->name.' ya ve todos los pedidos.'];
                }
                abort_if($ceremonias === [], 422, 'Elige al menos una ceremonia. Sin ninguna, '.$cuenta->name.' no vería nada.');
                $validas = $this->proximas(DB::table('ceremonias as ceremonia'))->whereIn('ceremonia.id', $ceremonias)->count();
                abort_if($validas !== count($ceremonias), 422, 'Una de las ceremonias ya pasó o se canceló. Vuelve a elegirlas.');
                DB::table('alcances_taller')->upsert([['cuenta_id' => $cuentaId, 'limitada_por' => $administrador->id, 'created_at' => $ahora, 'updated_at' => $ahora]], ['cuenta_id'], ['limitada_por', 'updated_at']);
                DB::table('concesiones_taller')->where('cuenta_id', $cuentaId)->where('marca_vigente', 1)->whereIn('ceremonia_id', array_diff($actuales, $ceremonias) ?: [0])
                    ->update(['marca_vigente' => null, 'revocada_en' => $ahora, 'revocada_por' => $administrador->id, 'updated_at' => $ahora]);
                DB::table('concesiones_taller')->insert(array_map(fn (int $ceremonia) => ['cuenta_id' => $cuentaId, 'ceremonia_id' => $ceremonia, 'vigente_desde' => $ahora, 'marca_vigente' => 1,
                    'concedida_por' => $administrador->id, 'created_at' => $ahora, 'updated_at' => $ahora], array_values(array_diff($ceremonias, $actuales))));
                // * Al limitar conserva los lugares que se usan: solo cambia qué pedidos ve.
                if (! $estaba) {
                    $faltan = DB::table('ubicaciones_taller as sitio')->where('sitio.activa', true)->whereNotExists(fn (Builder $concesion) => $concesion->selectRaw('1')->from('concesiones_ubicacion_taller')
                        ->whereColumn('ubicacion_id', 'sitio.id')->where('cuenta_id', $cuentaId)->where('marca_vigente', 1))->pluck('sitio.id');
                    DB::table('concesiones_ubicacion_taller')->insert($faltan->map(fn ($sitio) => ['cuenta_id' => $cuentaId, 'ubicacion_id' => $sitio, 'vigente_desde' => $ahora, 'marca_vigente' => 1,
                        'concedida_por' => $administrador->id, 'created_at' => $ahora, 'updated_at' => $ahora])->all());
                }

                return ['resumen' => $cuenta->name.' ahora solo ve '.(count($ceremonias) === 1 ? '1 ceremonia.' : count($ceremonias).' ceremonias.')];
            });
    }

    /** @param list<int> $cuentas */
    private function elegidas(array $cuentas): Collection
    {
        return $this->proximas(DB::table('concesiones_taller as concesion')->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'concesion.ceremonia_id'))
            ->whereIn('concesion.cuenta_id', $cuentas ?: [0])->where('concesion.marca_vigente', 1)->orderBy('evento.fecha')->orderBy('ceremonia.id')
            ->get(['concesion.cuenta_id', 'ceremonia.id', 'ceremonia.nombre', 'evento.fecha', 'institucion.nombre as institucion'])->groupBy('cuenta_id');
    }

    private function proximas(Builder $consulta): Builder
    {
        return $consulta->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', Evento::fechaOperativa());
    }

    private function ceremonia(object $fila): array
    {
        return ['id' => (int) $fila->id, 'nombre' => $fila->nombre, 'institucion' => $fila->institucion, 'fecha' => substr((string) $fila->fecha, 0, 10)];
    }

    /** @param list<int> $ceremonias */
    private function huella(bool $limitada, array $ceremonias): string
    {
        $ids = array_map('intval', $ceremonias);
        sort($ids);

        return hash('sha256', json_encode([$limitada, $ids], JSON_THROW_ON_ERROR));
    }
}
