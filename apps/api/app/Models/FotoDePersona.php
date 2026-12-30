<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Una foto puesta a una persona en su ceremonia. Solo la ve cuando está publicada en una compra que incluye fotos. */
class FotoDePersona extends Model
{
    public const string BORRADOR = 'borrador';

    public const string PUBLICADA = 'publicada';

    public const string RETIRADA = 'retirada';

    protected $table = 'fotos_de_personas';

    protected function casts(): array
    {
        return ['publicada_en' => 'immutable_datetime', 'vista_en' => 'immutable_datetime', 'descargada_en' => 'immutable_datetime', 'retirada_en' => 'immutable_datetime'];
    }

    /** @return BelongsTo<Foto, $this> */
    public function foto(): BelongsTo
    {
        return $this->belongsTo(Foto::class);
    }

    /** @return BelongsTo<Registro, $this> */
    public function registro(): BelongsTo
    {
        return $this->belongsTo(Registro::class);
    }
}
