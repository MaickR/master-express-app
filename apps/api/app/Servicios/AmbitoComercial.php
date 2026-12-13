<?php

namespace App\Servicios;

use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * El ámbito del vendedor es la unión de sus asignaciones individuales y sus autorizaciones de ceremonia.
 * Una asignación individual no autoriza el resto de la ceremonia.
 */
class AmbitoComercial
{
    public static function porCeremoniaDisponible(): bool
    {
        return Schema::hasTable('autorizaciones_ceremonia');
    }

    public static function restringir(Builder $consulta, User $actor, string $registro = 'registro.id', string $ceremonia = 'registro.ceremonia_id'): void
    {
        $consulta->where(function (Builder $ambito) use ($actor, $registro, $ceremonia): void {
            $ambito->whereExists(function (Builder $individual) use ($actor, $registro): void {
                $individual->selectRaw('1')->from('asignaciones_comerciales')
                    ->whereColumn('asignaciones_comerciales.registro_id', $registro)
                    ->where('asignaciones_comerciales.vendedor_id', $actor->id);
            });
            if (self::porCeremoniaDisponible()) {
                $ambito->orWhereExists(function (Builder $autorizacion) use ($actor, $ceremonia): void {
                    $autorizacion->selectRaw('1')->from('autorizaciones_ceremonia')
                        ->whereColumn('autorizaciones_ceremonia.ceremonia_id', $ceremonia)
                        ->where('autorizaciones_ceremonia.vendedor_id', $actor->id);
                });
            }
        });
    }

    public static function autorizaCeremonia(int $vendedorId, int $ceremoniaId, bool $bloquear = false): bool
    {
        if (! self::porCeremoniaDisponible()) {
            return false;
        }
        $consulta = DB::table('autorizaciones_ceremonia')
            ->where('vendedor_id', $vendedorId)
            ->where('ceremonia_id', $ceremoniaId);
        if ($bloquear) {
            $consulta->lockForUpdate();
        }

        return $consulta->exists();
    }

    public static function bloquearVendible(User $actor, int $registroId): object
    {
        $fila = DB::table('registros')
            ->join('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')
            ->join('eventos', 'eventos.id', '=', 'ceremonias.evento_id')
            ->where('registros.id', $registroId)
            ->lockForUpdate()
            ->select('registros.id', 'registros.ceremonia_id', 'eventos.id as evento_id', 'eventos.cancelado_en')
            ->when(Schema::hasColumn('registros', 'comercializable'), fn (Builder $consulta) => $consulta->addSelect('registros.comercializable'))
            ->first();
        abort_unless($fila, 404);
        DB::table('eventos')->where('id', $fila->evento_id)->lockForUpdate()->first();
        $individual = DB::table('asignaciones_comerciales')
            ->where('registro_id', $fila->id)->where('vendedor_id', $actor->id)->lockForUpdate()->exists();
        $porCeremonia = self::autorizaCeremonia($actor->id, (int) $fila->ceremonia_id, true);
        abort_unless($individual || $porCeremonia, 404);
        abort_if($fila->cancelado_en !== null, 409, 'El evento de la inscripción fue cancelado.');
        if (property_exists($fila, 'comercializable')) {
            abort_unless((int) $fila->comercializable === 1, 409, 'La inscripción está pendiente de revisión administrativa.');
        }

        return $fila;
    }
}
