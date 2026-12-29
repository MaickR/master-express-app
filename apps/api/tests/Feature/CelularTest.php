<?php

namespace Tests\Feature;

use App\Servicios\Celular;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CelularTest extends TestCase
{
    #[DataProvider('admitidos')]
    public function test_quita_espacios_signos_y_el_indicativo(string $escrito): void
    {
        self::assertSame('3001234567', Celular::normalizar($escrito));
        self::assertTrue(Celular::valido(Celular::normalizar($escrito)));
    }

    public static function admitidos(): array
    {
        return [['3001234567'], ['300 123 4567'], ['+57 300 123 4567'], ['0057-300-123-4567'], ['(300) 123.4567']];
    }

    #[DataProvider('rechazados')]
    public function test_lo_que_no_son_diez_digitos_se_rechaza(string $escrito): void
    {
        self::assertFalse(Celular::valido(Celular::normalizar($escrito)));
    }

    public static function rechazados(): array
    {
        return [[''], ['300123456'], ['30012345678'], ['30012a4567'], ['+1 300 123 45678'], ["3001234567\nx"]];
    }
}
