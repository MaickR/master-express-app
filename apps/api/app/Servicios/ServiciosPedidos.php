<?php

namespace App\Servicios;

/** Una ceremonia guarda servicios propios solo si son distintos de los del día. */
final class ServiciosPedidos
{
    /** @param array<string, mixed> $datos @return array<string, mixed> */
    public static function soloDistintos(array $datos): array
    {
        foreach ($datos['ceremonias'] ?? [] as $indice => $ceremonia) {
            if (is_array($ceremonia) && isset($ceremonia['servicios']) && self::clave($ceremonia) === self::clave($datos)) {
                unset($datos['ceremonias'][$indice]['servicios'], $datos['ceremonias'][$indice]['servicio_otro']);
            }
        }

        return $datos;
    }

    /** El orden no cambia lo pedido, y «otro» solo cuenta si está elegido. @param array<string, mixed> $pedido */
    private static function clave(array $pedido): string
    {
        $servicios = array_values(array_unique($pedido['servicios'] ?? []));
        sort($servicios);

        return implode(',', $servicios).'|'.(in_array('otro', $servicios, true) ? mb_strtolower(trim((string) ($pedido['servicio_otro'] ?? ''))) : '');
    }
}
