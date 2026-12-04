<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token', 'version_sesion', 'nombres', 'apellidos', 'telefono', 'tipo_documento', 'numero_documento'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public const array ROLES_INTERNOS = ['administrador', 'colaborador', 'vendedor', 'finanzas', 'inventario'];

    public function esInterna(): bool
    {
        return $this->roles()->whereIn('codigo', self::ROLES_INTERNOS)->exists();
    }

    public const array ROLES_DE_ACCESO = ['administrador', 'colaborador'];

    /**
     * @return BelongsToMany<Rol, $this>
     */
    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Rol::class, 'rol_user')->withTimestamps();
    }

    /**
     * Roles que pueden abrir sesión operativa.
     * El indicador comercial habilita únicamente el acceso al flujo mínimo de cada rol.
     *
     * @return list<string>
     */
    public static function rolesHabilitados(): array
    {
        return config('comercial.habilitado') ? [...self::ROLES_DE_ACCESO, 'vendedor', 'finanzas'] : self::ROLES_DE_ACCESO;
    }

    /** @return HasMany<EventoDeCuenta, $this> */
    public function eventosDeCuenta(): HasMany
    {
        return $this->hasMany(EventoDeCuenta::class, 'cuenta_id');
    }

    public function codigosDeAcceso(): array
    {
        return $this->roles()->whereIn('codigo', self::rolesHabilitados())
            ->orderBy('codigo')->pluck('codigo')->all();
    }

    /** @return list<string> */
    public function codigosDeSesion(): array
    {
        $internos = $this->codigosDeAcceso();
        if ($internos !== []) {
            return $internos;
        }
        $roles = $this->puedeAccederComoGraduando() ? ['graduando'] : [];
        if ($this->puedeAccederComoInstitucion()) {
            $roles[] = 'institucion';
        }

        return $roles;
    }

    /** @param Builder<User> $consulta */
    #[Scope]
    protected function conAccesoEfectivoDeGraduando(Builder $consulta): void
    {
        // * codigosDeSesion() da prioridad a los roles internos sobre los portales externos.
        $consulta->where('activa', true)
            ->whereNotNull('email_verified_at')
            ->whereHas('roles', fn (Builder $roles) => $roles->where('codigo', 'graduando'))
            ->whereDoesntHave('roles', fn (Builder $roles) => $roles->whereIn('codigo', self::rolesHabilitados()));
    }

    public function puedeRecuperarContrasena(): bool
    {
        return $this->esInterna() || $this->puedeAccederComoGraduando()
            || $this->puedeAccederComoInstitucion();
    }

    /**
     * @return HasMany<VinculoInstitucional, $this>
     */
    public function vinculosInstitucionales(): HasMany
    {
        return $this->hasMany(VinculoInstitucional::class);
    }

    /**
     * @return HasMany<VinculoGraduando, $this>
     */
    public function vinculosDeGraduando(): HasMany
    {
        return $this->hasMany(VinculoGraduando::class);
    }

    public function operaEnInstitucion(int $institucionId): bool
    {
        return $this->accesoInstitucionalVerificado()
            && $this->vinculosInstitucionales()->where('estado', VinculoInstitucional::ACTIVO)
                ->where('institucion_id', $institucionId)->exists();
    }

    private function puedeAccederComoGraduando(): bool
    {
        return $this->activa && $this->email_verified_at !== null
            && $this->roles()->where('codigo', 'graduando')->exists();
    }

    private function puedeAccederComoInstitucion(): bool
    {
        return $this->accesoInstitucionalVerificado()
            && $this->vinculosInstitucionales()->where('estado', VinculoInstitucional::ACTIVO)->exists();
    }

    public function accesoInstitucionalVerificado(): bool
    {
        return $this->activa && $this->email_verified_at !== null
            && $this->roles()->where('codigo', 'institucion')->exists();
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'activa' => 'boolean',
            'cambio_clave_pendiente' => 'boolean',
            'version_sesion' => 'integer',
        ];
    }
}
