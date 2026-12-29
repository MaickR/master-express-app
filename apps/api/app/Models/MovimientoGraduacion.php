<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Historial de una graduación que la institución puede leer. Se escribe en la misma transacción que el cambio. */
class MovimientoGraduacion extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'movimientos_graduacion';

    protected function casts(): array
    {
        return ['detalle' => 'array'];
    }

    /** @param array<string, mixed>|list<array<string, mixed>>|null $detalle */
    public static function anotar(Evento $evento, User $actor, string $lado, string $accion, ?array $detalle = null, ?Peticion $peticion = null): self
    {
        $movimiento = (new self)->forceFill([
            'evento_id' => $evento->id, 'actor_id' => $actor->id, 'lado' => $lado, 'accion' => $accion,
            'detalle' => $detalle, 'peticion_id' => $peticion?->id,
        ]);
        $movimiento->saveOrFail();

        return $movimiento;
    }

    /** @return BelongsTo<Evento, $this> */
    public function evento(): BelongsTo
    {
        return $this->belongsTo(Evento::class);
    }

    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    /** @return BelongsTo<Peticion, $this> */
    public function peticion(): BelongsTo
    {
        return $this->belongsTo(Peticion::class);
    }
}
