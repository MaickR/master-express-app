<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['nombre'])]
class Sede extends Model
{
    /** La que recibe una institución que no declaró ninguna. */
    public const string PRINCIPAL = 'Principal';

    protected $table = 'sedes';

    /** @return BelongsTo<Institucion, $this> */
    public function institucion(): BelongsTo
    {
        return $this->belongsTo(Institucion::class);
    }
}
