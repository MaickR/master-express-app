<?php

namespace Tests\Feature;

use App\Servicios\TableroTaller;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/** Un color forma parte del nombre de la prenda. Una talla va aparte. */
class NombreDePrendaTest extends TestCase
{
    #[TestWith(['Toga', 'Negra', 'Toga negra', null])]
    #[TestWith(['Toga', 'Vino tinto', 'Toga vino tinto', null])]
    #[TestWith(['Toga negra', 'Talla M', 'Toga negra', 'Talla M'])]
    #[TestWith(['Toga negra', 'XL', 'Toga negra', 'XL'])]
    #[TestWith(['Toga', 'Negra, talla XL', 'Toga negra', 'talla XL'])]
    #[TestWith(['Birrete', '58', 'Birrete', '58'])]
    #[TestWith(['Birrete', 'Única', 'Birrete', 'Única'])]
    #[TestWith(['Estola', 'Azul', 'Estola azul', null])]
    #[TestWith(['Estola', 'Gris M', 'Estola gris', 'M'])]
    #[TestWith(['Estola', 'UNAL', 'Estola UNAL', null])]
    #[TestWith(['Estola azul', null, 'Estola azul', null])]
    public function test_el_color_va_en_el_nombre_y_la_talla_aparte(string $nombre, ?string $variante, string $visible, ?string $talla): void
    {
        $this->assertSame(['nombre' => $visible, 'talla' => $talla], app(TableroTaller::class)->nombreYTalla((object) ['nombre' => $nombre, 'variante' => $variante]));
    }

    public function test_dos_colores_son_dos_prendas_y_dos_tallas_son_una(): void
    {
        $familia = fn (string $nombre, ?string $variante): string => app(TableroTaller::class)->familia((object) ['nombre' => $nombre, 'variante' => $variante, 'modalidad' => 'reutilizable', 'reutilizable' => true]);
        $this->assertNotSame($familia('Toga', 'Negra'), $familia('Toga', 'Vino tinto'));
        $this->assertSame($familia('Toga negra', 'Talla S'), $familia('Toga negra', 'Talla M'));
        $this->assertSame($familia('Toga', 'Negra'), $familia('Toga negra', 'Talla M'));
    }
}
