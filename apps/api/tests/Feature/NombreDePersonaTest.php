<?php

namespace Tests\Feature;

use App\Http\Requests\ReglasDeContacto;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

final class NombreDePersonaTest extends TestCase
{
    #[DataProvider('nombres')]
    public function test_acepta_nombres_reales_y_rechaza_codigo_o_formulas(string $nombre, bool $valido): void
    {
        $this->assertSame($valido, preg_match(ReglasDeContacto::NOMBRE_DE_PERSONA, $nombre) === 1);
    }

    public static function nombres(): array
    {
        return [
            ["Lucía O'Brien Ñáñez", true], ['María-José de los Ángeles (Majo)', true], ['Ana M. Ruiz', true],
            ['<script>alert(1)</script>', false], ['=HYPERLINK("http://x")', false], ['{{ config }}', false], ['123', false],
        ];
    }
}
