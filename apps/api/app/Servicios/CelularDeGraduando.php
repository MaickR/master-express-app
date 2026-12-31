<?php

namespace App\Servicios;

use App\Models\VinculoGraduando;

/** El celular para escribirle a un graduando: el de su ficha o, si no hay, el de su cuenta unida. */
final class CelularDeGraduando
{
    public static function sql(string $graduando = 'graduandos'): string
    {
        return "COALESCE(NULLIF({$graduando}.telefono, ''), (SELECT users.telefono FROM vinculos_de_graduandos
            JOIN users ON users.id = vinculos_de_graduandos.user_id WHERE vinculos_de_graduandos.graduando_id = {$graduando}.id
            AND vinculos_de_graduandos.estado = '".VinculoGraduando::ACTIVO."' LIMIT 1))";
    }
}
