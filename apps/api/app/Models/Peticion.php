<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Lo que una institución le pide a Master Express. No reserva fechas ni crea nada hasta que se aprueba. */
#[Hidden(['operation_id', 'huella', 'decision_operacion', 'decision_huella'])]
class Peticion extends Model
{
    public const string BORRADOR = 'borrador';

    public const string EN_REVISION = 'en_revision';

    public const string FALTA_DATO = 'falta_dato';

    public const string APROBADA = 'aprobada';

    public const string NO_APROBADA = 'no_aprobada';

    public const string RETIRADA = 'retirada';

    public const array ABIERTAS = [self::EN_REVISION, self::FALTA_DATO];

    public const array RESUELTAS = [self::APROBADA, self::NO_APROBADA, self::RETIRADA];

    /** Las que solo pide el representante Principal. */
    public const array DEL_PRINCIPAL = ['cancelacion', 'representante'];

    /** Lo del listado y las consultas se responde solo en el portal. */
    private const array SIN_CORREO = ['consulta', 'retiro', 'traslado'];

    protected $table = 'peticiones';

    protected $attributes = ['revision' => 1];

    protected function casts(): array
    {
        return ['datos' => 'array', 'antes' => 'array', 'enviada_en' => 'immutable_datetime', 'decidida_en' => 'immutable_datetime'];
    }

    public function numero(): string
    {
        return str_pad((string) $this->id, 4, '0', STR_PAD_LEFT);
    }

    public function respondePorCorreo(): bool
    {
        return ! in_array($this->tipo, self::SIN_CORREO, true);
    }

    /** Un correo a Master Express solo por una graduación nueva, un cambio de fecha o una cancelación. */
    public function interesaAdministracion(): bool
    {
        return in_array($this->tipo, ['graduacion', 'cancelacion'], true) || ($this->tipo === 'cambio' && $this->fechaPedida() !== null);
    }

    /** La fecha que pide, como se lee. Nulo si no pide ninguna. */
    public function fechaPedida(): ?string
    {
        $fecha = $this->tipo === 'cambio' ? (array_column($this->datos['cambios'] ?? [], 'despues', 'campo')['fecha'] ?? null) : ($this->datos['fecha'] ?? null);

        return $fecha === null ? null : Evento::fechaLarga($fecha);
    }

    public function enPalabras(): string
    {
        return match ($this->tipo) {
            'graduacion' => 'tu solicitud de graduación del '.$this->fechaPedida(),
            'cambio' => 'tu solicitud para cambiar la graduación del '.Evento::fechaLarga($this->antes['fecha']),
            'cancelacion' => 'tu solicitud para cancelar la graduación del '.Evento::fechaLarga($this->antes['fecha']),
            'correccion' => 'tu solicitud para corregir los datos de la institución',
            'representante' => 'tu solicitud para sumar un representante',
            default => 'tu solicitud',
        };
    }

    /** @return BelongsTo<Institucion, $this> */
    public function institucion(): BelongsTo
    {
        return $this->belongsTo(Institucion::class);
    }

    /** @return BelongsTo<Sede, $this> */
    public function sede(): BelongsTo
    {
        return $this->belongsTo(Sede::class);
    }

    /** @return BelongsTo<Evento, $this> */
    public function evento(): BelongsTo
    {
        return $this->belongsTo(Evento::class);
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

    /** @return HasMany<PeticionMensaje, $this> */
    public function mensajes(): HasMany
    {
        return $this->hasMany(PeticionMensaje::class)->orderBy('id');
    }
}
