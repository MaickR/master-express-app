<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Lo que el graduando dice que pagó. No es un abono: solo Finanzas lo convierte en uno. */
class ReporteDePago extends Model
{
    public const string EN_VERIFICACION = 'en_verificacion';

    public const string FALTA_DATO = 'falta_dato';

    public const string CONFIRMADO = 'confirmado';

    public const string NO_LLEGO = 'no_llego';

    public const array SIN_RESOLVER = [self::EN_VERIFICACION, self::FALTA_DATO];

    protected $table = 'reportes_de_pago';

    protected $attributes = ['estado' => self::EN_VERIFICACION, 'vigente' => 1, 'revision' => 1, 'excedente_cop' => 0];

    /** @return BelongsTo<Pedido, $this> */
    public function pedido(): BelongsTo
    {
        return $this->belongsTo(Pedido::class);
    }

    /** @return BelongsTo<Registro, $this> */
    public function registro(): BelongsTo
    {
        return $this->belongsTo(Registro::class);
    }

    /** @return BelongsTo<User, $this> */
    public function cuenta(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    protected function casts(): array
    {
        return ['importe_cop' => 'integer', 'excedente_cop' => 'integer', 'importe_visto_cop' => 'integer', 'revision' => 'integer',
            'fecha_pago' => 'immutable_date:Y-m-d', 'resuelto_en' => 'immutable_datetime', 'visto_en' => 'immutable_datetime'];
    }
}
