<?php

namespace App\Actions;

use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\RevocarSesiones;
use App\Models\Rol;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Models\VinculoInstitucional;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class ActivarRepresentanteInstitucional
{
    public function __construct(private readonly RevocarSesiones $revocar, private readonly PedirAMasterExpress $pedir) {}

    public function ejecutar(#[\SensitiveParameter] array $datos): bool
    {
        $activada = DB::transaction(function () use ($datos): bool {
            $usuario = User::query()->where('email', $datos['email'])->lockForUpdate()->first();
            $solicitud = SolicitudInstitucional::query()->where('email', $datos['email'])
                ->where('requiere_activacion', true)->where('estado', SolicitudInstitucional::APROBADA)->whereNull('activada_en')
                ->lockForUpdate()->first();
            $vinculo = $solicitud === null ? null : VinculoInstitucional::query()
                ->where('solicitud_id', $solicitud->id)->lockForUpdate()->first();
            if ($usuario === null || $solicitud === null || $vinculo === null
                || $solicitud->user_id !== $usuario->id || $solicitud->activada_en !== null
                || $vinculo->estado !== VinculoInstitucional::PENDIENTE || $vinculo->user_id !== $usuario->id) {
                return false;
            }

            $credenciales = Arr::only($datos, ['email', 'token', 'password', 'password_confirmation']);
            $resultado = Password::broker('representantes')->reset($credenciales, function (User $cuenta, #[\SensitiveParameter] string $clave) use ($usuario, $solicitud, $vinculo, $datos): void {
                // * Abrir el enlace que llegó al buzón demuestra que el correo es de la persona.
                $cuenta->forceFill(['password' => Hash::make($clave), 'email_verified_at' => $cuenta->email_verified_at ?? now()]);
                if (isset($datos['nombre'])) {
                    $cuenta->forceFill(['name' => $datos['nombre'], 'nombres' => $datos['nombre']]);
                    $solicitud->representante_nombre = $datos['nombre'];
                }
                if (isset($datos['cargo'])) {
                    $solicitud->cargo = $vinculo->cargo = $datos['cargo'];
                }
                $this->revocar->ejecutar($cuenta);
                $usuario->roles()->syncWithoutDetaching([
                    Rol::query()->where('codigo', 'institucion')->sole(['id'])->id,
                ]);
                $vinculo->forceFill(['estado' => VinculoInstitucional::ACTIVO])->save();
                if (trim($datos['dato_por_corregir'] ?? '') !== '') {
                    $this->pedir->avisarDatoMal($vinculo, $datos['dato_por_corregir'], (string) Str::uuid());
                }
                $solicitud->forceFill(['activada_en' => now()])->save();
                HistorialCorreo::registrar('activacion', 'completada', (string) $solicitud->id);
            });

            return $resultado === Password::PASSWORD_RESET;
        }, 3);

        return $activada;
    }

    /** Lo que la persona invitada revisa antes de crear su contraseña. Null si el enlace no sirve. */
    public function datosDeInvitacion(string $correo, #[\SensitiveParameter] string $token): ?SolicitudInstitucional
    {
        $usuario = User::query()->where('email', $correo)->first();
        if ($usuario === null || ! Password::broker('representantes')->tokenExists($usuario, $token)) {
            return null;
        }

        return SolicitudInstitucional::query()->with(['institucion', 'sede'])->where('user_id', $usuario->id)
            ->where('requiere_activacion', true)->where('estado', SolicitudInstitucional::APROBADA)->whereNull('activada_en')
            ->whereIn('id', VinculoInstitucional::query()->select('solicitud_id')->where('estado', VinculoInstitucional::PENDIENTE))->first();
    }
}
