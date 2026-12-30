<?php

namespace App\Console\Commands\Concerns;

use Carbon\CarbonImmutable;

/** Ninguna ceremonia de los datos de ejemplo cae en domingo ni en festivo de Colombia. */
final class FechasDeCeremonia
{
    /** @var array<int, list<string>> */
    private static array $porAno = [];

    /** El día pedido o el hábil más cercano: hacia atrás si ya pasó y hacia adelante si viene. */
    public static function cerca(CarbonImmutable $hoy, int $dias): CarbonImmutable
    {
        $fecha = $hoy->addDays($dias);
        while (! self::sirve($fecha)) {
            $fecha = $fecha->addDays($dias < 0 ? -1 : 1);
        }

        return $fecha;
    }

    /** Siempre después de la fecha dada: un cambio pedido no puede caer en el mismo día. */
    public static function siguiente(CarbonImmutable $fecha): CarbonImmutable
    {
        do {
            $fecha = $fecha->addDay();
        } while (! self::sirve($fecha));

        return $fecha;
    }

    public static function sirve(CarbonImmutable $fecha): bool
    {
        return ! $fecha->isSunday() && ! in_array($fecha->format('m-d'), self::festivos($fecha->year), true);
    }

    /** @return list<string> Mes y día de cada festivo del año. */
    public static function festivos(int $ano): array
    {
        return self::$porAno[$ano] ??= self::calcular($ano);
    }

    /** @return list<string> */
    private static function calcular(int $ano): array
    {
        $festivos = ['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'];
        // Los que la Ley 51 de 1983 pasa al lunes siguiente.
        foreach (['01-06', '03-19', '06-29', '08-15', '10-12', '11-01', '11-11'] as $dia) {
            $fecha = CarbonImmutable::parse("{$ano}-{$dia}");
            $festivos[] = $fecha->addDays((8 - $fecha->dayOfWeekIso) % 7)->format('m-d');
        }
        // Jueves y Viernes Santo, Ascensión, Corpus Christi y Sagrado Corazón.
        foreach ([-3, -2, 43, 64, 71] as $dias) {
            $festivos[] = self::pascua($ano)->addDays($dias)->format('m-d');
        }

        return $festivos;
    }

    /** Domingo de Pascua por el método gregoriano anónimo. */
    private static function pascua(int $ano): CarbonImmutable
    {
        [$a, $b, $c] = [$ano % 19, intdiv($ano, 100), $ano % 100];
        $h = (19 * $a + $b - intdiv($b, 4) - intdiv($b - intdiv($b + 8, 25) + 1, 3) + 15) % 30;
        $l = (32 + 2 * ($b % 4) + 2 * intdiv($c, 4) - $h - $c % 4) % 7;
        $suma = $h + $l - 7 * intdiv($a + 11 * $h + 22 * $l, 451) + 114;

        return CarbonImmutable::create($ano, intdiv($suma, 31), $suma % 31 + 1);
    }
}
