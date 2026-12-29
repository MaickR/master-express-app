<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Lo que una cuenta escribió para encontrar su graduación. Una por cuenta: volver a buscar la corrige. */
class BusquedaGraduacion extends Model
{
    public const string ABIERTA = 'abierta';

    /** Administración no encontró a la persona con esos datos. */
    public const string POR_CORREGIR = 'por_corregir';

    public const string UNIDA = 'unida';

    protected $table = 'busquedas_de_graduacion';

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['enviada_en' => 'datetime'];
    }
}
