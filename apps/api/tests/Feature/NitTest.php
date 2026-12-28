<?php

namespace Tests\Feature;

use App\Servicios\Nit;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class NitTest extends TestCase
{
    #[TestWith(['900.123.456-8'])]
    #[TestWith(['900123456-8'])]
    #[TestWith(['9001234568'])]
    #[TestWith(['900123456'])]
    #[TestWith(['900.123.456'])]
    #[TestWith([' 900 123 456 - 8 '])]
    #[TestWith(['0900123456-8'])]
    public function test_cualquier_forma_se_guarda_igual(string $entrada): void
    {
        $this->assertSame('900123456', Nit::normalizar($entrada));
        $this->assertSame('900.123.456-8', Nit::mostrar(Nit::normalizar($entrada)));
    }

    #[TestWith(['900123456-7', 'El último número no corresponde. Debería ser 8.'])]
    #[TestWith(['9001234567', 'El último número no corresponde. Debería ser 8.'])]
    #[TestWith(['9001A3456', Nit::LETRAS])]
    #[TestWith(['9001', Nit::CORTO])]
    #[TestWith(['900123456789', Nit::LARGO])]
    #[TestWith(['900123456-88', Nit::LARGO])]
    #[TestWith(['', Nit::LETRAS])]
    public function test_dice_que_esta_mal(string $entrada, string $mensaje): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage($mensaje);
        Nit::normalizar($entrada);
    }

    public function test_digito_de_nit_publicos(): void
    {
        // DIAN y Bancolombia: NIT publicados por las propias entidades.
        $this->assertSame(4, Nit::digito('800197268'));
        $this->assertSame(8, Nit::digito('890903938'));
        $this->assertNull(Nit::mostrar(null));
    }
}
