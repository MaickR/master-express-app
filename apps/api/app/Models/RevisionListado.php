<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Una fila del listado cuyo documento ya es de otra ficha. Administración decide; la institución no ve esa ficha. */
class RevisionListado extends Model
{
    public const string PENDIENTE = 'pendiente';

    public const string AGREGADA = 'agregada';

    public const string DESCARTADA = 'descartada';

    protected $table = 'revisiones_listado';

    protected function casts(): array
    {
        return ['datos' => 'array', 'decidida_en' => 'datetime'];
    }

    public static function clave(int $ceremonia, string $tipo, string $numero): string
    {
        return $ceremonia.':'.$tipo.':'.$numero;
    }

    /** @return BelongsTo<Ceremonia, $this> */
    public function ceremonia(): BelongsTo
    {
        return $this->belongsTo(Ceremonia::class);
    }

    /** @return BelongsTo<Graduando, $this> */
    public function graduando(): BelongsTo
    {
        return $this->belongsTo(Graduando::class);
    }

    /** @return BelongsTo<User, $this> */
    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'autor_id');
    }

    /** @return BelongsTo<User, $this> */
    public function responsable(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decidida_por');
    }
}
