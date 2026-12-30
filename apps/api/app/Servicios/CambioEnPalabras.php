<?php

namespace App\Servicios;

use App\Models\Evento;
use App\Models\MovimientoGraduacion;
use Carbon\CarbonImmutable;

/** Un cambio de fecha, hora o lugar, como se escribe en un correo: cómo estaba y cómo queda. */
final class CambioEnPalabras
{
    private const array AVISADOS = ['fecha' => 'Fecha', 'hora' => 'Hora', 'lugar' => 'Lugar'];

    /** Los que se avisan. Con una ceremonia, solo los que la tocan a ella. @return list<array<string, mixed>> */
    public static function cambios(MovimientoGraduacion $movimiento, ?int $ceremonia = null): array
    {
        return array_values(array_filter($movimiento->detalle ?? [], fn ($cambio): bool => isset(self::AVISADOS[$cambio['campo'] ?? ''])
            && ($ceremonia === null || ($cambio['ceremonia_id'] ?? null) === null || (int) $cambio['ceremonia_id'] === $ceremonia)));
    }

    /** @param list<array<string, mixed>> $cambios @return array<string, string> */
    public static function datos(MovimientoGraduacion $movimiento, array $cambios, bool $conCeremonia = true): array
    {
        $datos = [];
        if (! in_array('fecha', array_column($cambios, 'campo'), true)) {
            $datos['Graduación del'] = Evento::fechaLarga($movimiento->evento->fecha->toDateString());
        }
        foreach ($cambios as $cambio) {
            $nombre = self::AVISADOS[$cambio['campo']].($cambio['ceremonia'] === null || ! $conCeremonia ? '' : ' de «'.$cambio['ceremonia'].'»');
            $datos[$nombre.', antes'] = self::valor($cambio, $cambio['antes']);
            $datos[$nombre.', ahora'] = self::valor($cambio, $cambio['despues']);
        }

        return $datos;
    }

    public static function hora(string $hora): string
    {
        $momento = CarbonImmutable::parse($hora);

        return $momento->format('g:i').($momento->hour < 12 ? ' a. m.' : ' p. m.');
    }

    /** @param array<string, mixed> $cambio */
    private static function valor(array $cambio, ?string $valor): string
    {
        return match (true) {
            blank($valor) => $cambio['campo'] === 'lugar' && $cambio['ceremonia'] !== null ? 'El mismo del día' : 'Por definir',
            $cambio['campo'] === 'fecha' => Evento::fechaLarga($valor),
            $cambio['campo'] === 'hora' => self::hora($valor),
            default => $valor,
        };
    }
}
