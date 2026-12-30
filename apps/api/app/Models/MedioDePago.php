<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Cómo se le paga a Master Express. Cada cambio es una fila nueva. */
class MedioDePago extends Model
{
    public const UPDATED_AT = null;

    public const string CUENTA = 'cuenta';

    public const string ENLACE = 'enlace';

    /** Un número para escribir. No recibe pagos: por sí solo no abre el pago en el portal. */
    public const string WHATSAPP = 'whatsapp';

    protected $table = 'medios_de_pago';

    public static function ultimo(string $tipo): ?self
    {
        return self::query()->where('tipo', $tipo)->latest('id')->first();
    }

    /** El que ve el graduando. */
    public static function vigente(string $tipo): ?self
    {
        $ultimo = self::ultimo($tipo);

        return $ultimo?->activo ? $ultimo : null;
    }

    public static function hayAlguno(): bool
    {
        return self::vigente(self::CUENTA) !== null || self::vigente(self::ENLACE) !== null;
    }

    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    protected function casts(): array
    {
        return ['activo' => 'boolean', 'created_at' => 'immutable_datetime'];
    }
}
