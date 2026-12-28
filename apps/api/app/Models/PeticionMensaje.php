<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PeticionMensaje extends Model
{
    public const string INSTITUCION = 'institucion';

    public const string MASTER_EXPRESS = 'master_express';

    public const UPDATED_AT = null;

    protected $table = 'peticion_mensajes';

    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
