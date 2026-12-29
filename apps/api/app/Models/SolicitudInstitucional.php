<?php

namespace App\Models;

use App\Servicios\Nit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class SolicitudInstitucional extends Model
{
    public const string PENDIENTE = 'pendiente';

    public const string APROBADA = 'aprobada';

    public const string RECHAZADA = 'rechazada';

    public const string REGISTRO = 'registro';

    public const string INVITACION = 'invitacion';

    public const string AVISO_PENDIENTE = 'pendiente';

    public const string AVISO_ENVIANDO = 'enviando';

    public const string AVISO_ENVIADA = 'enviada';

    public const string AVISO_FALLIDA = 'fallida';

    public const string FALLO_ENTREGA = 'El servicio de correo no confirmó la aceptación de la notificación institucional.';

    public const string FALLO_ENTORNO = 'El correo de la solicitud no admite entrega en este entorno.';

    public const string FALLO_PREPARACION = 'El aviso no se envió. Corrige la configuración antes de reintentar.';

    public const string SIN_CONEXION = 'No hubo conexión con el servicio de correo y el aviso no salió. Puedes enviarlo otra vez.';

    public const string RECHAZO_SMTP = 'El servicio de correo rechazó el aviso.';

    public function avisoReintentable(): bool
    {
        return $this->notificacion_estado === self::AVISO_PENDIENTE
            || ($this->notificacion_estado === self::AVISO_FALLIDA
                && in_array($this->notificacion_detalle, [self::FALLO_ENTORNO, self::FALLO_PREPARACION, self::SIN_CONEXION, self::RECHAZO_SMTP], true));
    }

    public function puedeRenovarActivacion(): bool
    {
        if ($this->estado !== self::APROBADA || ! $this->requiere_activacion || $this->activada_en !== null
            || $this->notificacion_estado !== self::AVISO_ENVIADA) {
            return false;
        }

        $configuracion = config('auth.passwords.representantes');
        $emitido = DB::connection($configuracion['connection'] ?? null)->table($configuracion['table'])
            ->where('email', $this->email)->value('created_at');

        return $emitido !== null && Carbon::parse($emitido)->addMinutes($configuracion['expire'])->isPast();
    }

    protected $table = 'solicitudes_institucionales';

    protected $attributes = ['origen' => self::REGISTRO];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'correo_verificado_en' => 'datetime',
            'decidida_en' => 'datetime',
            'activada_en' => 'datetime',
            'requiere_activacion' => 'boolean',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function titular(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** @return BelongsTo<User, $this> */
    public function responsable(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decidida_por');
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

    /** @return BelongsTo<Institucion, $this> */
    public function institucionDelNit(): BelongsTo
    {
        return $this->belongsTo(Institucion::class, 'nit', 'nit');
    }

    /** Permite consultar el estado desde el enlace del correo, sin cuenta. No se puede deducir desde el número. */
    public function claveDeSeguimiento(): string
    {
        return hash_hmac('sha256', 'seguimiento-institucional|'.$this->id.'|'.$this->email, app('encrypter')->getKey());
    }

    /**
     * Lo único que ve quien se registra: nunca si la institución ya existía.
     *
     * @return array<string, mixed>
     */
    public function seguimiento(): array
    {
        return [
            'id' => $this->id,
            'estado' => $this->estado,
            'razon_social' => $this->razon_social,
            'creada_en' => $this->created_at?->toIso8601String(),
            'decidida_en' => $this->decidida_en?->toIso8601String(),
            'motivo' => $this->estado === self::RECHAZADA ? $this->motivo_rechazo : null,
            'falta_activar' => $this->estado === self::APROBADA && $this->requiere_activacion && $this->activada_en === null,
        ];
    }

    /** @return array<string, mixed> */
    public function resumen(): array
    {
        return [
            'id' => $this->id,
            'estado' => $this->estado,
            'tipo' => $this->tipo,
            'razon_social' => $this->razon_social,
            'nit' => $this->nit !== '' ? Nit::mostrar($this->nit) : null,
            'ciudad' => $this->ciudad,
            'cargo' => $this->cargo,
            'origen' => $this->origen,
            // * Hay una institución guardada con este NIT: se compara y se une, no se crea otra.
            'institucion_existente' => $this->estado === self::PENDIENTE && $this->institucionDelNit !== null,
            'sede' => $this->sede_nombre !== '' ? $this->sede_nombre : 'No especificada',
            'representante' => $this->representante_nombre,
            'email' => $this->email,
            'telefono' => $this->telefono,
            'cuenta_existente' => $this->user_id !== null && ! $this->requiere_activacion,
            'creada_en' => $this->created_at?->toIso8601String(),
            'notificacion_estado' => $this->notificacion_estado,
        ];
    }

    /** @return array<string, mixed> */
    public function detalle(): array
    {
        return $this->resumen() + [
            'sede_declarada' => $this->sede_nombre !== '',
            'correo_verificado_en' => $this->correo_verificado_en?->toIso8601String(),
            'requiere_activacion' => $this->requiere_activacion,
            'activada_en' => $this->activada_en?->toIso8601String(),
            'puede_renovar_activacion' => $this->puedeRenovarActivacion(),
            'comprobacion' => $this->comprobacion,
            'institucion_id' => $this->institucion_id,
            'sede_id' => $this->sede_id,
            'acceso_habilitado' => $this->estado === self::APROBADA
                && VinculoInstitucional::query()->where('solicitud_id', $this->id)
                    ->where('estado', VinculoInstitucional::ACTIVO)
                    ->whereHas('usuario', fn ($cuenta) => $cuenta->where('activa', true)->whereNotNull('email_verified_at')
                        ->whereHas('roles', fn ($rol) => $rol->where('codigo', 'institucion')))->exists(),
            'decision' => $this->decidida_en === null ? null : [
                'estado' => $this->estado,
                'en' => $this->decidida_en->toIso8601String(),
                'administrador_id' => $this->decidida_por,
                'responsable' => $this->responsable?->name,
                'motivo' => $this->motivo_rechazo,
            ],
            'notificacion' => $this->notificacion_estado === null ? null : [
                'estado' => $this->notificacion_estado,
                'detalle' => $this->notificacion_detalle,
                'reintentable' => $this->avisoReintentable(),
            ],
        ];
    }
}
