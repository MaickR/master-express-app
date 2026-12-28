<?php

namespace App\Servicios;

use App\Models\ConfirmacionListado;
use App\Models\Evento;
use App\Models\Registro;

/** Si el listado de una graduación está confirmado y si sigue igual desde entonces. */
final class EstadoListado
{
    public static function huella(Evento $evento): string
    {
        $filas = Registro::query()->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')
            ->whereIn('registros.ceremonia_id', $evento->ceremonias()->select('ceremonias.id'))->orderBy('registros.id')
            ->toBase()->get(['registros.id', 'registros.ceremonia_id', 'registros.programa_academico', 'graduandos.nombre_completo', 'graduandos.tipo_documento', 'graduandos.numero_documento']);

        return hash('sha256', $filas->toJson());
    }

    /** @return array{estado: string, huella: string, cantidad: int|null, quien: string|null, fecha: string|null} */
    public static function de(Evento $evento): array
    {
        $ultima = ConfirmacionListado::query()->with('actor:id,name')->where('evento_id', $evento->id)->orderByDesc('id')->first();
        $huella = self::huella($evento);

        return [
            'estado' => $ultima === null ? 'sin_confirmar' : (hash_equals($ultima->huella, $huella) ? 'confirmado' : 'cambio'),
            'huella' => $huella,
            'cantidad' => $ultima?->cantidad,
            'quien' => $ultima?->actor?->name,
            'fecha' => $ultima?->created_at->toISOString(),
        ];
    }
}
