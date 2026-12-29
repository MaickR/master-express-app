<?php

namespace App\Models;

use App\Servicios\Nit;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['nombre', 'tipo'])]
#[Hidden(['operation_id', 'huella_solicitud'])]
class Institucion extends Model
{
    protected $table = 'instituciones';

    protected $attributes = ['revision' => 1];

    protected function casts(): array
    {
        return ['revision' => 'integer'];
    }

    /**
     * Lo que identifica a una institución donde se elige o se compara. Dos con el mismo nombre se distinguen por NIT y ciudad.
     *
     * @return array<string, mixed>
     */
    public function ficha(): array
    {
        return ['id' => $this->id, 'nombre' => $this->nombre, 'tipo' => $this->tipo, 'nit' => Nit::mostrar($this->nit), 'ciudad' => $this->ciudad];
    }

    /** @return HasMany<Evento, $this> */
    public function eventos(): HasMany
    {
        return $this->hasMany(Evento::class);
    }

    /** @return HasMany<VinculoInstitucional, $this> */
    public function vinculos(): HasMany
    {
        return $this->hasMany(VinculoInstitucional::class);
    }

    /** @return HasMany<Sede, $this> */
    public function sedes(): HasMany
    {
        return $this->hasMany(Sede::class)->orderBy('nombre');
    }
}
