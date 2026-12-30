<?php

namespace App\Models;

use App\Servicios\AlmacenDeFotos;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Un archivo. De quién es lo dice FotoDePersona: la misma foto puede salir en varias. */
class Foto extends Model
{
    public const string PROCESANDO = 'procesando';

    public const string LISTA = 'lista';

    public const string FALLO = 'fallo';

    public const array VERSIONES = ['liviana', 'muestra', 'original'];

    protected $table = 'fotos';

    protected function casts(): array
    {
        return ['bytes' => 'integer', 'ancho' => 'integer', 'alto' => 'integer', 'tomada_el' => 'immutable_date:Y-m-d'];
    }

    public function ruta(string $version): string
    {
        return $this->carpeta === null ? '' : AlmacenDeFotos::CARPETA."/{$this->carpeta}/{$version}.".($version === 'original' ? $this->tipo : 'jpg');
    }

    /** @return HasMany<FotoDePersona, $this> */
    public function personas(): HasMany
    {
        return $this->hasMany(FotoDePersona::class);
    }
}
