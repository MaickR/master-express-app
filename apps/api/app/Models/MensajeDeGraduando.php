<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MensajeDeGraduando extends Model
{
    public const string ENVIADA = 'enviada';

    public const string RESPONDIDA = 'respondida';

    public const string RESUELTA = 'resuelta';

    public const array MOTIVOS = ['datos', 'pago', 'fotos', 'otra'];

    protected $table = 'mensajes_de_graduandos';

    /** El número que se dice por teléfono: 0012. */
    public function numero(): string
    {
        return str_pad((string) $this->id, 4, '0', STR_PAD_LEFT);
    }

    /** @return BelongsTo<User, $this> */
    public function cuenta(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** @return BelongsTo<FotoDePersona, $this> */
    public function foto(): BelongsTo
    {
        return $this->belongsTo(FotoDePersona::class, 'foto_de_persona_id');
    }
}
