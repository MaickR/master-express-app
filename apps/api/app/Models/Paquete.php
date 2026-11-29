<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['referencia', 'nombre', 'descripcion', 'precio', 'activo', 'componentes'])]
class Paquete extends Model
{
    public const int MAXIMO_ENTERO = 4294967295;

    protected $table = 'paquetes';

    protected $attributes = ['activo' => true, 'revision' => 1];

    protected function casts(): array
    {
        return ['componentes' => 'array', 'precio' => 'integer', 'activo' => 'boolean', 'revision' => 'integer'];
    }
}
