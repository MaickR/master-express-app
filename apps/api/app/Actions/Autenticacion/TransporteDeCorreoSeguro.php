<?php

namespace App\Actions\Autenticacion;

use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Mail\Transport\ResendTransport;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport;
use Symfony\Component\Mailer\Transport\Smtp\Stream\SocketStream;

class TransporteDeCorreoSeguro
{
    public const string FUERA_DE_LA_PRUEBA = 'Este correo no está autorizado para las pruebas en este equipo. Agrégalo con «Cambiar correo de pruebas» y vuelve a abrir MasterExpress.';

    private const string HOST_RESEND = 'smtp.resend.com';

    public function sandboxLocalActivo(): bool
    {
        return ($this->aceptacionSandbox() || app()->environment('local'))
            && config('mail.transaccional.prueba_real_local') === true
            && config('mail.transaccional.resend_sandbox') === true
            && config('mail.from.address') === 'onboarding@resend.dev';
    }

    public function aceptacionSandbox(): bool
    {
        return config('mail.transaccional.aceptacion_sandbox') === true
            && config('mail.transaccional.aceptacion_verificada') !== true
            && $this->instanciaDeAceptacion();
    }

    public function aceptacionVerificada(): bool
    {
        return config('mail.transaccional.aceptacion_verificada') === true
            && config('mail.transaccional.aceptacion_sandbox') !== true
            && config('mail.transaccional.resend_sandbox') !== true
            && $this->instanciaDeAceptacion();
    }

    private function instanciaDeAceptacion(): bool
    {
        return app()->environment('testing') && config('database.default') === 'mysql_pruebas'
            && config('database.connections.mysql_pruebas.host') === '127.0.0.1'
            && config('database.connections.mysql_pruebas.database') === 'masterexpress_control_test'
            && (int) config('database.connections.mysql_pruebas.port') === 3328
            && config('auth.url_spa') === 'http://127.0.0.1:5188';
    }

    /** El lanzador del propietario: correo real solo hacia las direcciones autorizadas de su equipo. */
    public function pruebaPorDestinatario(): bool
    {
        return app()->environment('local') && config('mail.default') === CorreoPorDestinatario::MAILER && config('mail.transaccional.prueba_real_local') === true;
    }

    public function colaPara(string $cola): string
    {
        return $this->aceptacionSandbox() || $this->aceptacionVerificada() ? 'aceptacion-correo-'.$cola : $cola;
    }

    public function permiteDestinatario(string $correo): bool
    {
        if (! filter_var($correo, FILTER_VALIDATE_EMAIL)) {
            return false;
        }

        $correo = strtolower($correo);
        if ($this->demostracionInterna($correo)) {
            return true;
        }

        if (str_ends_with($correo, '@example.invalid')) {
            return ! app()->isProduction();
        }

        return ! str_ends_with($correo, '.invalid') && (app()->isProduction()
            || ((app()->environment('local') || $this->sandboxLocalActivo() || $this->aceptacionVerificada())
                && config('mail.transaccional.prueba_real_local') === true
                && in_array($correo, config('mail.transaccional.destinatarios_locales', []), true)));
    }

    /** En local dice que el correo no está en la lista de pruebas. En producción esa lista no existe. */
    public function exigirPermitido(string $correo): void
    {
        abort_if(app()->environment('local') && ! $this->permiteDestinatario($correo), 422, self::FUERA_DE_LA_PRUEBA);
    }

    public function exigir(string $correo, string $aviso = ''): void
    {
        $this->exigirPermitido($correo);
        abort_unless($this->habilitar($correo), 503, $aviso);
    }

    public function habilitar(string $correo): bool
    {
        if (! $this->permiteDestinatario($correo)) {
            return false;
        }

        $mailer = config('mail.default');
        if ($mailer === CorreoPorDestinatario::MAILER) {
            if (! app()->environment('local')) {
                return false;
            }
            $mailer = CorreoPorDestinatario::mailerPara($correo);
        }
        $real = ! str_ends_with(strtolower($correo), '@example.invalid') && ! $this->demostracionInterna($correo);
        if ($real && $mailer === 'resend') {
            return $this->configuracionResendWeb() && Mail::mailer($mailer)->getSymfonyTransport() instanceof ResendTransport;
        }
        if ($real ? $mailer !== 'smtp' || ! $this->configuracionResend() : ! in_array($mailer, ['array', 'smtp'], true)) {
            return false;
        }

        $transporte = Mail::mailer($mailer)->getSymfonyTransport();
        if (! $real && $transporte instanceof ArrayTransport) {
            return true;
        }
        if (! $transporte instanceof EsmtpTransport || ! ($flujo = $transporte->getStream()) instanceof SocketStream) {
            return false;
        }
        if (! $real) {
            return in_array($flujo->getHost(), ['localhost', '127.0.0.1', '::1'], true);
        }

        $ssl = $flujo->getStreamOptions()['ssl'] ?? [];

        return $flujo->getHost() === self::HOST_RESEND && $flujo->getPort() === 465
            && $flujo->isTLS() && $transporte->getUsername() === 'resend'
            && ($ssl['verify_peer'] ?? true) === true && ($ssl['verify_peer_name'] ?? true) === true
            && ($ssl['allow_self_signed'] ?? false) === false;
    }

    public function demostracionInterna(string $correo): bool
    {
        // * En QA, los correos internos solo pueden llegar a array o SMTP de bucle local.
        return app()->environment('testing') && config('database.default') === 'mysql_pruebas'
            && str_ends_with(strtolower($correo), '@masterexpress.app');
    }

    private function configuracionResend(): bool
    {
        $smtp = config('mail.mailers.smtp');
        $secreto = config('services.resend.key');
        $remitente = (string) config('mail.from.address');

        return empty($smtp['url']) && ($smtp['transport'] ?? null) === 'smtp'
            && ($smtp['host'] ?? null) === self::HOST_RESEND && (int) ($smtp['port'] ?? 0) === 465
            && ($smtp['scheme'] ?? null) === 'smtps' && ($smtp['username'] ?? null) === 'resend'
            && is_string($secreto) && trim($secreto) !== '' && hash_equals($secreto, (string) ($smtp['password'] ?? ''))
            && $this->remitenteAutorizado($remitente);
    }

    /** Mismas exigencias que por SMTP: credencial, remitente de dominio verificado y ninguna opción que desvíe el envío. */
    private function configuracionResendWeb(): bool
    {
        $secreto = config('services.resend.key');

        return config('mail.mailers.resend') === ['transport' => 'resend']
            && is_string($secreto) && trim($secreto) !== ''
            && $this->remitenteAutorizado((string) config('mail.from.address'));
    }

    private function remitenteAutorizado(string $remitente): bool
    {
        return config('mail.transaccional.resend_sandbox') === true
            ? $this->sandboxLocalActivo()
            : $this->remitenteDeDominioVerificado($remitente);
    }

    private function remitenteDeDominioVerificado(string $remitente): bool
    {
        $dominio = strtolower(trim((string) config('mail.transaccional.dominio_verificado')));

        return filter_var($remitente, FILTER_VALIDATE_EMAIL) !== false
            && str_contains($dominio, '.') && str_ends_with(strtolower($remitente), '@'.$dominio)
            && ! preg_match('/\.(invalid|test|example|localhost)\z/', $dominio)
            && ! in_array($dominio, ['example.com', 'example.net', 'example.org', 'resend.dev'], true);
    }
}
