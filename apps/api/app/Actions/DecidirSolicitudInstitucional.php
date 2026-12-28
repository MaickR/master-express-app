<?php

namespace App\Actions;

use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Jobs\NotificarDecisionInstitucional;
use App\Models\EventoDeCuenta;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\Sede;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Models\VinculoInstitucional;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Throwable;

class DecidirSolicitudInstitucional
{
    public function __construct(private readonly DesafioDeCorreo $desafios) {}

    /**
     * @param  array{comprobacion: string, union?: array{institucion_id: int, campos?: array<string, string>, sede_id?: ?int, nivel?: string, sedes?: list<int>}}  $datos
     */
    public function aprobar(User $actor, int $id, array $datos): SolicitudInstitucional
    {
        $solicitud = $this->decidir($actor, $id, function (User $responsable, SolicitudInstitucional $solicitud) use ($datos): void {
            abort_unless($solicitud->estado === SolicitudInstitucional::PENDIENTE, 409, 'La solicitud ya tiene una decisión.');

            $union = $datos['union'] ?? null;
            [$institucion, $sede] = $union === null
                ? $this->crearInstitucion($responsable, $solicitud) : $this->unir($solicitud, $union);
            $titular = $this->titular($solicitud);

            if (! $solicitud->requiere_activacion) {
                $titular->roles()->syncWithoutDetaching([
                    Rol::query()->where('codigo', 'institucion')->sole(['id'])->id,
                ]);
            }
            $this->vincular($solicitud, $titular, $institucion, $sede, $union['nivel'] ?? null, $union['sedes'] ?? []);

            $solicitud->forceFill([
                'estado' => SolicitudInstitucional::APROBADA,
                'user_id' => $titular->id,
                'decidida_por' => $responsable->id,
                'decidida_en' => now(),
                'comprobacion' => $datos['comprobacion'],
                'institucion_id' => $institucion->id,
                'sede_id' => $sede->id,
                'activada_en' => $solicitud->requiere_activacion ? null : now(),
                'motivo_rechazo' => null,
                'notificacion_estado' => SolicitudInstitucional::AVISO_PENDIENTE,
                'notificacion_detalle' => null,
            ])->save();
        });
        $this->encolar($solicitud->id);

        return $solicitud->refresh();
    }

    /** @return array{Institucion, Sede} */
    private function crearInstitucion(User $responsable, SolicitudInstitucional $solicitud): array
    {
        try {
            $institucion = new Institucion;
            $institucion->forceFill([
                'nombre' => $solicitud->razon_social,
                'tipo' => $solicitud->tipo,
                'nit' => $solicitud->nit,
                'ciudad' => $solicitud->ciudad,
                'creada_por' => $responsable->id,
            ])->save();
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Ya existe una institución con ese NIT. Compárala y une la solicitud a ella.');
        }
        $sede = $institucion->sedes()->create([
            'nombre' => $solicitud->sede_nombre !== '' ? $solicitud->sede_nombre : Sede::AMBITO_INSTITUCIONAL,
        ]);

        return [$institucion, $sede];
    }

    /**
     * Une la solicitud con una institución guardada. Lo guardado queda salvo en los campos que se eligen «recibido».
     *
     * @param  array<string, mixed>  $union
     * @return array{Institucion, Sede}
     */
    private function unir(SolicitudInstitucional $solicitud, array $union): array
    {
        $institucion = Institucion::query()->lockForUpdate()->find($union['institucion_id']);
        abort_unless($institucion && ($institucion->nit === null || $institucion->nit === $solicitud->nit), 409,
            'Esa institución no corresponde al NIT de la solicitud.');
        abort_if($institucion->nit === null && Institucion::query()->where('nit', $solicitud->nit)->exists(), 409,
            'Ya existe otra institución con ese NIT. Une la solicitud a esa.');

        $recibidos = ['nombre' => $solicitud->razon_social, 'tipo' => $solicitud->tipo, 'ciudad' => $solicitud->ciudad];
        foreach ($recibidos as $campo => $valor) {
            if ($valor !== null && (($union['campos'][$campo] ?? 'guardado') === 'recibido' || $institucion->{$campo} === null)) {
                $institucion->{$campo} = $valor;
            }
        }
        $institucion->nit ??= $solicitud->nit;
        if ($institucion->isDirty()) {
            $institucion->revision++;
            $institucion->saveOrFail();
        }

        if (isset($union['sede_id'])) {
            $sede = $institucion->sedes()->find($union['sede_id']);
            abort_unless($sede, 409, 'La sede elegida no es de esta institución.');

            return [$institucion, $sede];
        }
        if ($solicitud->sede_nombre === '') {
            // * Sin sede en el registro se usa una guardada. Solo una institución sin sedes recibe el ámbito general.
            $propuesta = ($union['sedes'] ?? []) !== [] ? $institucion->sedes()->find($union['sedes'][0]) : null;

            return [$institucion, $propuesta ?? $institucion->sedes()->orderBy('id')->first()
                ?? $institucion->sedes()->create(['nombre' => Sede::AMBITO_INSTITUCIONAL])];
        }
        $nombre = $solicitud->sede_nombre;

        return [$institucion, $institucion->sedes()->where('nombre', $nombre)->first()
            ?? $institucion->sedes()->create(['nombre' => $nombre])];
    }

    /** @param  list<int>  $sedes */
    private function vincular(SolicitudInstitucional $solicitud, User $titular, Institucion $institucion, Sede $sede, ?string $nivel, array $sedes): void
    {
        $previo = VinculoInstitucional::query()->where('user_id', $titular->id)->where('institucion_id', $institucion->id)->exists();
        abort_if($previo, 409, 'Esa persona ya tiene un acceso en esta institución. Revísalo en Instituciones.');
        // * El primero que se aprueba maneja toda la institución. Los siguientes entran como Apoyo salvo decisión expresa.
        $nivel ??= $institucion->vinculos()->where('nivel', VinculoInstitucional::PRINCIPAL)
            ->where('estado', '<>', VinculoInstitucional::SUSPENDIDO)->exists()
            ? VinculoInstitucional::APOYO : VinculoInstitucional::PRINCIPAL;
        $asignadas = $nivel === VinculoInstitucional::APOYO && $sedes !== [] ? array_values(array_unique($sedes)) : [$sede->id];
        abort_unless($institucion->sedes()->whereIn('id', $asignadas)->count() === count($asignadas), 409, 'Una de las sedes no es de esta institución.');

        $vinculo = new VinculoInstitucional;
        $vinculo->forceFill([
            'user_id' => $titular->id,
            'institucion_id' => $institucion->id,
            'sede_id' => $asignadas[0],
            'solicitud_id' => $solicitud->id,
            'nivel' => $nivel,
            'cargo' => $solicitud->cargo,
            'estado' => $solicitud->requiere_activacion ? VinculoInstitucional::PENDIENTE : VinculoInstitucional::ACTIVO,
        ])->save();
        $vinculo->sedesAsignadas()->sync($asignadas);
    }

    /**
     * Invita a un representante. Los datos ya van llenos: la persona los revisa y crea su contraseña.
     *
     * @param  array{representante: string, cargo?: ?string, email: string, telefono?: ?string, nivel?: ?string, sedes?: list<int>, comprobacion?: string}  $datos
     */
    public function invitar(User $actor, int $institucionId, array $datos): SolicitudInstitucional
    {
        $this->desafios->exigirColaDeIdentidad();
        $solicitud = DB::transaction(function () use ($actor, $institucionId, $datos): SolicitudInstitucional {
            $responsable = $this->responsable($actor);
            $institucion = Institucion::query()->lockForUpdate()->find($institucionId);
            abort_unless($institucion, 404, 'La institución no existe.');
            $sede = ($datos['sedes'] ?? []) !== [] ? $institucion->sedes()->find($datos['sedes'][0]) : $institucion->sedes()->first();
            abort_unless($sede, 409, 'Agrega una sede antes de invitar.');
            abort_if(SolicitudInstitucional::query()->where('email', $datos['email'])->where('estado', SolicitudInstitucional::PENDIENTE)->exists(),
                409, 'Ese correo ya envió una solicitud. Decídela en Solicitudes de registro.');
            $cuenta = User::query()->where('email', $datos['email'])->lockForUpdate()->first();
            abort_if($cuenta?->esInterna(), 409, 'Ese correo es de una cuenta interna de Master Express. Usa otro.');
            abort_if($cuenta && VinculoInstitucional::query()->where('user_id', $cuenta->id)->where('institucion_id', $institucion->id)->exists(),
                409, 'Esa persona ya tiene acceso o una invitación en esta institución.');
            abort_if($cuenta && ! $cuenta->activa, 409, 'La cuenta de ese correo está suspendida.');
            abort_unless(app(TransporteDeCorreoSeguro::class)->habilitar($datos['email']), 503, 'El envío de correos no está disponible.');

            // Una invitación previa sin abrir deja la cuenta sin correo verificado: vuelve a necesitar contraseña.
            $activacion = $cuenta === null || $cuenta->email_verified_at === null;
            $solicitud = new SolicitudInstitucional;
            $solicitud->forceFill([
                'estado' => SolicitudInstitucional::APROBADA,
                'origen' => SolicitudInstitucional::INVITACION,
                'tipo' => $institucion->tipo,
                'razon_social' => $institucion->nombre,
                'nit' => $institucion->nit ?? '',
                'ciudad' => $institucion->ciudad,
                'sede_nombre' => $sede->nombre,
                'representante_nombre' => $datos['representante'],
                'cargo' => $datos['cargo'] ?? null,
                'email' => $datos['email'],
                'telefono' => $datos['telefono'] ?? '',
                'huella_solicitud' => hash('sha256', json_encode([$institucion->id, $datos], JSON_THROW_ON_ERROR)),
                'user_id' => $cuenta?->id,
                'correo_verificado_en' => $cuenta?->email_verified_at,
                'requiere_activacion' => $activacion,
                'decidida_por' => $responsable->id,
                'decidida_en' => now(),
                'comprobacion' => $datos['comprobacion'] ?? 'Invitación de Administración.',
                'institucion_id' => $institucion->id,
                'sede_id' => $sede->id,
                'activada_en' => $activacion ? null : now(),
                'notificacion_estado' => SolicitudInstitucional::AVISO_PENDIENTE,
            ])->save();
            $titular = $cuenta ?? $this->titular($solicitud);
            $solicitud->forceFill(['user_id' => $titular->id])->save();
            if (! $activacion) {
                $titular->roles()->syncWithoutDetaching([Rol::query()->where('codigo', 'institucion')->sole(['id'])->id]);
            }
            $this->vincular($solicitud, $titular, $institucion, $sede, $datos['nivel'] ?? null, $datos['sedes'] ?? []);
            EventoDeCuenta::create(['actor_id' => $responsable->id, 'cuenta_id' => $titular->id, 'accion' => 'invitar-institucion']);

            return $solicitud;
        }, 3);
        $this->encolar($solicitud->id);

        return $solicitud->refresh();
    }

    public function rechazar(User $actor, int $id, string $motivo): SolicitudInstitucional
    {
        $solicitud = $this->decidir($actor, $id, function (User $responsable, SolicitudInstitucional $solicitud) use ($motivo): void {
            abort_unless(
                $solicitud->estado === SolicitudInstitucional::PENDIENTE && $solicitud->activada_en === null,
                409,
                'La solicitud ya tiene una decisión y no puede rechazarse.',
            );
            $solicitud->forceFill([
                'estado' => SolicitudInstitucional::RECHAZADA,
                'reserva_correo' => null,
                'decidida_por' => $responsable->id,
                'decidida_en' => now(),
                'motivo_rechazo' => $motivo,
                'notificacion_estado' => SolicitudInstitucional::AVISO_PENDIENTE,
                'notificacion_detalle' => null,
            ])->save();
        });
        $this->encolar($solicitud->id);

        return $solicitud->refresh();
    }

    public function reintentar(User $actor, int $id): void
    {
        $this->desafios->exigirColaDeIdentidad();
        DB::transaction(function () use ($actor, $id): void {
            $this->responsable($actor);
            $solicitud = SolicitudInstitucional::query()->lockForUpdate()->find($id);
            abort_unless($solicitud, 404, 'La solicitud no existe.');
            abort_unless(
                in_array($solicitud->estado, [SolicitudInstitucional::APROBADA, SolicitudInstitucional::RECHAZADA], true),
                409,
                'La solicitud todavía no tiene una decisión.',
            );
            abort_if($solicitud->notificacion_estado === SolicitudInstitucional::AVISO_ENVIADA, 409, 'El servicio de correo ya aceptó la notificación.');
            abort_if($solicitud->notificacion_estado === SolicitudInstitucional::AVISO_ENVIANDO, 409, 'La notificación está en curso.');
            abort_unless(
                $solicitud->avisoReintentable(),
                409,
                'Verifica el resultado con el proveedor antes de solicitar otro aviso.',
            );
            if ($solicitud->notificacion_estado === SolicitudInstitucional::AVISO_FALLIDA) {
                $solicitud->forceFill([
                    'notificacion_estado' => SolicitudInstitucional::AVISO_PENDIENTE,
                    'notificacion_detalle' => null,
                ])->save();
            }
        }, 3);
        $this->encolar($id);
    }

    public function renovarActivacion(User $actor, int $id): void
    {
        $this->desafios->exigirColaDeIdentidad();
        DB::transaction(function () use ($actor, $id): void {
            $responsable = $this->responsable($actor);
            $titularId = SolicitudInstitucional::query()->findOrFail($id)->user_id;
            abort_unless($titularId, 409, 'La solicitud todavía no tiene una cuenta pendiente.');
            $titular = User::query()->lockForUpdate()->findOrFail($titularId);
            $solicitud = SolicitudInstitucional::query()->lockForUpdate()->findOrFail($id);
            abort_unless($solicitud->puedeRenovarActivacion() && $titular->activa
                && ($titular->email_verified_at !== null || $solicitud->origen === SolicitudInstitucional::INVITACION)
                && $solicitud->user_id === $titular->id && $solicitud->email === $titular->email
                && VinculoInstitucional::query()->where('solicitud_id', $id)->where('user_id', $titular->id)
                    ->where('estado', VinculoInstitucional::PENDIENTE)->exists(),
                409, 'Solo se puede renovar un enlace vencido para una solicitud aprobada y pendiente de activación.');
            abort_unless(app(TransporteDeCorreoSeguro::class)->habilitar($titular->email),
                503, 'El correo de activación no está disponible.');
            $solicitud->forceFill(['notificacion_estado' => SolicitudInstitucional::AVISO_PENDIENTE,
                'notificacion_detalle' => null])->saveOrFail();
            EventoDeCuenta::create(['actor_id' => $responsable->id, 'cuenta_id' => $titular->id, 'accion' => 'renovar-activacion']);
        }, 3);
        $this->encolar($id);
    }

    private function decidir(User $actor, int $id, \Closure $cambio): SolicitudInstitucional
    {
        $this->desafios->exigirColaDeIdentidad();

        return DB::transaction(function () use ($actor, $id, $cambio): SolicitudInstitucional {
            $responsable = $this->responsable($actor);
            $solicitud = SolicitudInstitucional::query()->lockForUpdate()->find($id);
            abort_unless($solicitud, 404, 'La solicitud no existe.');
            $cambio($responsable, $solicitud);

            return $solicitud;
        }, 3);
    }

    private function responsable(User $actor): User
    {
        $vigente = User::query()->lockForUpdate()->find($actor->id);
        abort_unless($vigente, 401, 'Tu sesión terminó.');
        abort_if($vigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
        Gate::forUser($vigente)->authorize('decidir', SolicitudInstitucional::class);

        return $vigente;
    }

    private function titular(SolicitudInstitucional $solicitud): User
    {
        if ($solicitud->user_id !== null) {
            $titular = User::query()->lockForUpdate()->find($solicitud->user_id);
            abort_unless(
                $titular && $titular->email === $solicitud->email && $titular->activa && $titular->email_verified_at !== null,
                409,
                'La cuenta de la solicitud ya no puede recibir la representación. La solicitud sigue pendiente.',
            );

            return $titular;
        }

        $ocupada = User::query()->where('email', $solicitud->email)->lockForUpdate()->first();
        abort_if($ocupada, 409, 'El correo ya tiene una cuenta. La solicitud sigue pendiente y no se vinculó.');

        try {
            $titular = new User;
            $titular->forceFill([
                'name' => $solicitud->representante_nombre,
                'nombres' => $solicitud->representante_nombre,
                'email' => $solicitud->email,
                'email_verified_at' => $solicitud->correo_verificado_en,
                'telefono' => $solicitud->telefono,
                'password' => Str::password(40),
                'activa' => true,
            ])->save();
        } catch (UniqueConstraintViolationException) {
            abort(409, 'El correo ya tiene una cuenta. La solicitud sigue pendiente y no se vinculó.');
        }

        return $titular;
    }

    private function encolar(int $id): void
    {
        try {
            Bus::dispatch((new NotificarDecisionInstitucional($id))
                ->onConnection('database')->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('registro-institucion')));
        } catch (Throwable) {
            // La decisión ya quedó confirmada. El estado pendiente admite un reintento.
        }
    }
}
