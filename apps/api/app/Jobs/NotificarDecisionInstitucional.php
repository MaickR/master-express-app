<?php

namespace App\Jobs;

use App\Actions\Autenticacion\ConexionResend;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use RuntimeException;
use Throwable;

class NotificarDecisionInstitucional implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly int $solicitudId) {}

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        $solicitud = $this->reclamar();
        if ($solicitud === null) {
            return;
        }

        $envioIniciado = false;
        try {
            if (! $transporte->permiteDestinatario($solicitud->email)) {
                $this->cerrar(SolicitudInstitucional::AVISO_FALLIDA, SolicitudInstitucional::FALLO_ENTORNO);

                return;
            }
            if (! $transporte->habilitar($solicitud->email)) {
                throw new RuntimeException;
            }

            $url = null;
            $vigencia = null;
            if ($solicitud->estado === SolicitudInstitucional::APROBADA && $solicitud->requiere_activacion && $solicitud->activada_en === null) {
                $usuario = User::query()->where('email', $solicitud->email)->first();
                if ($usuario === null) {
                    throw new RuntimeException;
                }
                $token = Password::broker('representantes')->createToken($usuario);
                $url = $origen->enlace('/activar-institucion', $solicitud->email, [
                    'token' => $token, 'email' => $solicitud->email,
                ]);
                $vigencia = (int) config('auth.passwords.representantes.expire') / 1440;
            }

            $aprobada = $solicitud->estado === SolicitudInstitucional::APROBADA;
            $invitacion = $solicitud->origen === SolicitudInstitucional::INVITACION;
            $vista = $invitacion ? 'correo.institucion-invitacion' : ($aprobada ? 'correo.institucion-aprobada' : 'correo.institucion-rechazada');
            $envioIniciado = true;
            $enviado = Mail::send(
                [
                    'html' => $vista,
                    'text' => $vista.'-texto',
                ],
                [
                    'razonSocial' => $solicitud->razon_social,
                    'tipo' => $solicitud->tipo === 'colegio' ? 'Colegio' : 'Universidad',
                    'sede' => $solicitud->sede_nombre !== '' ? $solicitud->sede_nombre : 'No especificada',
                    'url' => $url,
                    'vigencia' => $vigencia,
                    'motivo' => $solicitud->motivo_rechazo,
                ],
                fn (Message $mensaje) => $mensaje->to($solicitud->email)->subject(
                    match (true) {
                        $invitacion => 'Master Express te invitó',
                        $aprobada => 'Tu solicitud institucional fue aprobada',
                        default => 'Tu solicitud institucional no fue aprobada',
                    },
                ),
            );
            if ($enviado === null) {
                $envioIniciado = false;
                throw new RuntimeException;
            }
        } catch (Throwable $error) {
            $codigo = ConexionResend::rechazo($error);
            $rechazado = $codigo !== null;
            $detalle = match (true) {
                $rechazado => SolicitudInstitucional::RECHAZO_SMTP,
                ConexionResend::nuncaConecto($error) => SolicitudInstitucional::SIN_CONEXION,
                ! $envioIniciado => SolicitudInstitucional::FALLO_PREPARACION,
                default => SolicitudInstitucional::FALLO_ENTREGA,
            };
            Log::warning('Aviso institucional sin aceptación confirmada.', [
                'solicitud' => $this->solicitudId,
                'motivo' => $detalle,
                'respuesta_smtp' => $codigo,
            ]);
            $this->cerrar(SolicitudInstitucional::AVISO_FALLIDA, $detalle);
            throw new RuntimeException($detalle);
        }

        $this->cerrar(SolicitudInstitucional::AVISO_ENVIADA, null);
    }

    private function reclamar(): ?SolicitudInstitucional
    {
        return DB::transaction(function (): ?SolicitudInstitucional {
            $solicitud = SolicitudInstitucional::query()->lockForUpdate()->find($this->solicitudId);
            if ($solicitud === null || $solicitud->notificacion_estado !== SolicitudInstitucional::AVISO_PENDIENTE) {
                return null;
            }
            $solicitud->forceFill([
                'notificacion_estado' => SolicitudInstitucional::AVISO_ENVIANDO,
                'notificacion_detalle' => null,
            ])->save();

            return $solicitud;
        }, 3);
    }

    private function cerrar(string $estado, ?string $detalle): void
    {
        SolicitudInstitucional::query()->whereKey($this->solicitudId)->update([
            'notificacion_estado' => $estado,
            'notificacion_detalle' => $detalle,
            'updated_at' => now(),
        ]);
    }
}
