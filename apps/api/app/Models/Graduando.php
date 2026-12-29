<?php

namespace App\Models;

use App\Actions\VincularGraduando;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['nombre_completo'])]
class Graduando extends Model
{
    protected $table = 'graduandos';

    protected static function booted(): void
    {
        // * Un listado guardado o una corrección pueden completar una coincidencia que esperaba.
        static::saved(function (Graduando $graduando): void {
            if ($graduando->wasRecentlyCreated || $graduando->wasChanged(['correo', 'tipo_documento', 'numero_documento'])) {
                VincularGraduando::intentarConCorreo($graduando->correo);
            }
        });
    }

    protected function casts(): array
    {
        return ['creado_por' => 'integer', 'revision' => 'integer'];
    }

    /** @return HasMany<Registro, $this> */
    public function registros(): HasMany
    {
        return $this->hasMany(Registro::class);
    }

    /** @return HasMany<VinculoGraduando, $this> */
    public function vinculos(): HasMany
    {
        return $this->hasMany(VinculoGraduando::class);
    }
}
