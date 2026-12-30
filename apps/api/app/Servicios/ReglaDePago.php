<?php

namespace App\Servicios;

/**
 * Cuánto se puede pagar de una compra. Vale igual para el pedido, la venta del portal y la del vendedor.
 * Primero entre la mitad y todo; después solo el saldo completo. Si llegó menos de la mitad, el mínimo es lo que falta para completarla.
 */
final readonly class ReglaDePago
{
    public int $minimo;

    public int $maximo;

    /** Lo que falta para la mitad cuando ya llegó algo y no alcanzó. */
    public int $falta;

    public function __construct(int $total, int $registrado)
    {
        $mitad = intdiv($total + 1, 2);
        $this->maximo = max(0, $total - $registrado);
        $this->minimo = $registrado >= $mitad ? $this->maximo : $mitad - $registrado;
        $this->falta = $registrado > 0 && $registrado < $mitad ? $this->minimo : 0;
    }

    /** Por qué no se recibe ese valor, o nulo si se puede. */
    public function rechazo(int $valor): ?string
    {
        return match (true) {
            $this->maximo === 0 => 'Esta compra ya tiene todo su valor registrado.',
            $valor >= $this->minimo && $valor <= $this->maximo => null,
            $this->minimo === $this->maximo => 'Falta el saldo completo: '.self::pesos($this->maximo).'.',
            $this->falta > 0 => 'Faltan '.self::pesos($this->falta).' para completar la mitad. Puedes pagar desde ese valor hasta '.self::pesos($this->maximo).'.',
            default => 'El primer pago va de '.self::pesos($this->minimo).' a '.self::pesos($this->maximo).'.',
        };
    }

    public static function pesos(int $valor): string
    {
        return '$'.number_format($valor, 0, ',', '.');
    }
}
