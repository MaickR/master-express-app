<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Un correo por enviar. La fila existe desde antes de salir: si el envío se atrasa, no se pierde. */
class AvisoAGraduando extends Model
{
    public const string FOTOS = 'fotos';

    public const string CAMBIO = 'cambio';

    public const string CANCELACION = 'cancelacion';

    public const string PENDIENTE = 'pendiente';

    public const string ENVIANDO = 'enviando';

    public const string ENVIADO = 'enviado';

    public const string FALLIDO = 'fallido';

    /** Ya no hacía falta: vio las fotos antes, o la ceremonia volvió a cambiar. */
    public const string OMITIDO = 'omitido';

    protected $table = 'avisos_a_graduandos';

    protected function casts(): array
    {
        return ['sale_en' => 'immutable_datetime', 'enviado_en' => 'immutable_datetime'];
    }

    /** @return BelongsTo<Registro, $this> */
    public function registro(): BelongsTo
    {
        return $this->belongsTo(Registro::class);
    }

    /** @return BelongsTo<Graduando, $this> */
    public function graduando(): BelongsTo
    {
        return $this->belongsTo(Graduando::class);
    }

    /** @return BelongsTo<MovimientoGraduacion, $this> */
    public function movimiento(): BelongsTo
    {
        return $this->belongsTo(MovimientoGraduacion::class);
    }
}
