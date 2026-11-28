<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditoriaGasto extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'auditoria_gastos';

    protected function casts(): array
    {
        return ['resultado' => 'array'];
    }
}
