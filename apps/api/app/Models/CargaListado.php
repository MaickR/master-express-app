<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Una subida o un alta. Repetir la misma operación devuelve este resultado. */
class CargaListado extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'cargas_listado';

    protected function casts(): array
    {
        return ['resultado' => 'array', 'declaro_autorizacion' => 'boolean'];
    }
}
