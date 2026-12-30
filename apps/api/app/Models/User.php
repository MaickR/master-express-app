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
use Illuminate\Http\Request;
use Illuminate\Notifications\Notifiable;
use Illuminate\Validation\ValidationException;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token', 'version_sesion', 'nombres', 'apellidos', 'telefono', 'tipo_documento', 'numero_documento', 'mayor_de_edad', 'acudiente_nombre', 'acudiente_celular'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public const array ROLES_INTERNOS = ['administrador', 'colaborador', 'vendedor', 'finanzas', 'inventario'];

    public function esInterna(): bool
    {
        return $this->roles()->whereIn('codigo', self::ROLES_INTERNOS)->exists();
    }

    /** @param array{nombre?: string, nombres?: string, apellidos?: string} $datos */
    public function asignarNombreInterno(array $datos, string $grupo): void
    {
        if (isset($datos['nombres'], $datos['apellidos'])) {
            // name sigue disponible para búsquedas, informes y clientes anteriores.
            $this->nombres = trim(preg_replace('/\p{Zs}+/u', ' ', $datos['nombres']));
            $this->apellidos = trim(preg_replace('/\p{Zs}+/u', ' ', $datos['apellidos']));
            $this->name = $this->nombres.' '.$this->apellidos;

            return;
        }

        if ($this->nombres !== null || $this->apellidos !== null) {
            if (trim($datos['nombre']) !== $this->name) {
                throw ValidationException::withMessages([$grupo.'.nombre' => 'Actualiza los nombres y los apellidos por separado.']);
            }

            return;
        }

        $this->name = trim($datos['nombre']);
    }

    public const array ROLES_DE_ACCESO = ['administrador', 'colaborador'];

    public const string CONTRATO_TALLER = 'taller';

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
        $roles = config('comercial.habilitado') ? [...self::ROLES_DE_ACCESO, 'vendedor', 'finanzas'] : self::ROLES_DE_ACCESO;
        if (config('taller.habilitado')) {
            $roles[] = 'inventario';
        }

        return $roles;
    }

    /**
     * El cliente vigente anuncia que entiende el rol inventario.
     * El anuncio no concede el rol: la cuenta y el servidor deciden el acceso.
     */
    public static function clienteAdmiteTaller(?Request $solicitud = null): bool
    {
        $solicitud ??= request();

        return $solicitud->headers->get('X-ME-Contrato') === self::CONTRATO_TALLER;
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
            if (! self::clienteAdmiteTaller()) {
                return array_values(array_diff($internos, ['inventario']));
            }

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

    public function puedeOperarTaller(): bool
    {
        return $this->activa && ! $this->cambio_clave_pendiente
            && in_array('inventario', $this->codigosDeAcceso(), true);
    }

    public function identificadorSinBuzon(): bool
    {
        $valor = $this->getAttributes()['identificador_sin_buzon'] ?? null;

        return $valor === true || $valor === 1 || $valor === '1';
    }

    public function puedeRecuperarContrasena(): bool
    {
        if ($this->identificadorSinBuzon()) {
            return false;
        }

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
            'mayor_de_edad' => 'boolean',
            'version_sesion' => 'integer',
        ];
    }
}
