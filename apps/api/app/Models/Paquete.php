<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Schema;

#[Fillable(['referencia', 'nombre', 'descripcion', 'precio', 'activo', 'componentes', 'fotos_digitales', 'fotos_impresas', 'vende_portal'])]
class Paquete extends Model
{
    public const int MAXIMO_ENTERO = 4294967295;

    protected $table = 'paquetes';

    protected $attributes = ['activo' => true, 'revision' => 1];

    public static function papeleraDisponible(): bool
    {
        return Schema::hasColumn('paquetes', 'retirado_en') && Schema::hasTable('auditoria_paquetes');
    }

    protected function casts(): array
    {
        return ['componentes' => 'array', 'precio' => 'integer', 'activo' => 'boolean', 'vende_portal' => 'boolean', 'fotos_digitales' => 'integer', 'fotos_impresas' => 'integer', 'revision' => 'integer', 'retirado_en' => 'immutable_datetime'];
    }
}
