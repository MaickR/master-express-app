<?php

namespace Tests\Feature;

use App\Console\Commands\Concerns\FechasDeCeremonia;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\TestCase;

class FechasDeCeremoniaTest extends TestCase
{
    public function test_conoce_los_festivos_de_colombia(): void
    {
        $festivos = FechasDeCeremonia::festivos(2026);
        sort($festivos);
        $this->assertSame(['01-01', '01-12', '03-23', '04-02', '04-03', '05-01', '05-18', '06-08', '06-15', '06-29', '07-20', '08-07', '08-17', '10-12', '11-02', '11-16', '12-08', '12-25'], $festivos);
        $this->assertContains('01-11', FechasDeCeremonia::festivos(2027));
        $this->assertContains('03-26', FechasDeCeremonia::festivos(2027));
    }

    public function test_cualquier_dia_que_se_cargue_da_fechas_de_trabajo_y_un_cambio_distinto(): void
    {
        for ($hoy = CarbonImmutable::parse('2026-12-30'); $hoy->year < 2029; $hoy = $hoy->addDay()) {
            foreach ([-20, -15, -12, -8, 11, 18, 21, 28, 32, 35, 40, 45, 52, 60, 75, 90] as $dias) {
                $fecha = FechasDeCeremonia::cerca($hoy, $dias);
                $cambio = FechasDeCeremonia::siguiente($fecha);
                $this->assertTrue(FechasDeCeremonia::sirve($fecha) && FechasDeCeremonia::sirve($cambio) && $cambio > $fecha);
                $this->assertSame($dias < 0, $fecha < $hoy);
                $this->assertLessThanOrEqual(4, abs($hoy->addDays($dias)->diffInDays($fecha)));
            }
        }
    }
}
