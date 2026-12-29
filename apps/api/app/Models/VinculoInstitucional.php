<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class VinculoInstitucional extends Model
{
    public const string PENDIENTE = 'pendiente_activacion';

    public const string ACTIVO = 'activo';

    public const string SUSPENDIDO = 'suspendido';

    public const string PRINCIPAL = 'principal';

    public const string APOYO = 'apoyo';

    protected $table = 'vinculos_institucionales';

    protected $attributes = ['nivel' => self::PRINCIPAL];

    protected function casts(): array
    {
        return ['suspendido_en' => 'datetime'];
    }

    public function esPrincipal(): bool
    {
        return $this->nivel === self::PRINCIPAL;
    }

    /** @return Collection<int, Sede> */
    public function sedesPermitidas(): Collection
    {
        return $this->esPrincipal() ? $this->institucion->sedes : $this->sedesAsignadas;
    }

    /** @return BelongsToMany<Sede, $this> */
    public function sedesAsignadas(): BelongsToMany
    {
        return $this->belongsToMany(Sede::class, 'vinculo_institucional_sede', 'vinculo_id', 'sede_id')->orderBy('nombre');
    }

    /** @return BelongsTo<User, $this> */
    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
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

    /** @return BelongsTo<SolicitudInstitucional, $this> */
    public function solicitud(): BelongsTo
    {
        return $this->belongsTo(SolicitudInstitucional::class, 'solicitud_id');
    }
}
