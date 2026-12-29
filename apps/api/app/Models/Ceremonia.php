<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Schema;

#[Fillable(['nombre', 'hora', 'orden', 'lugar', 'graduandos_previstos', 'programas_previstos', 'responsable', 'observaciones'])]
class Ceremonia extends Model
{
    public const array CAMPOS_PARTICULARES = ['lugar', 'graduandos_previstos', 'programas_previstos', 'responsable', 'observaciones'];

    public static function disponeDeDatosParticulares(): bool
    {
        return Schema::hasColumns('ceremonias', self::CAMPOS_PARTICULARES);
    }

    protected $table = 'ceremonias';

    protected function casts(): array
    {
        return ['servicios' => 'array'];
    }

    /** @return BelongsTo<Evento, $this> */
    public function evento(): BelongsTo
    {
        return $this->belongsTo(Evento::class);
    }

    /** @return HasMany<Registro, $this> */
    public function registros(): HasMany
    {
        return $this->hasMany(Registro::class);
    }
}
