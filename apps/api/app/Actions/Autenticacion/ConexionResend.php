<?php

namespace App\Actions\Autenticacion;

use GuzzleHttp\Client as ClienteHttp;
use GuzzleHttp\Exception\ConnectException;
use Illuminate\Mail\Transport\ResendTransport;
use Psr\Http\Client\ClientInterface;
use Resend\Client;
use Resend\Exceptions\ErrorException;
use Resend\Transporters\HttpTransporter;
use Resend\ValueObjects\ApiKey;
use Resend\ValueObjects\Transporter\BaseUri;
use Resend\ValueObjects\Transporter\Headers;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\Mailer\Exception\UnexpectedResponseException;
use Throwable;

/** Resend por su conexión web (443). Sirve donde el servidor bloquea el puerto 465. */
class ConexionResend
{
    /** Fijo en el código: ninguna variable de entorno puede llevar la credencial a otro servidor. */
    private const string HOST = 'api.resend.com';

    public function transporte(): ResendTransport
    {
        return new ResendTransport(new Client(new HttpTransporter(
            $this->cliente(), BaseUri::from(self::HOST), Headers::withAuthorization(ApiKey::from((string) config('services.resend.key'))),
        )));
    }

    protected function cliente(): ClientInterface
    {
        return new ClienteHttp(['connect_timeout' => 10, 'timeout' => 20, 'allow_redirects' => false, 'verify' => true]);
    }

    /** El código con el que el servicio dijo que no. Null si no se sabe qué pasó con el envío. */
    public static function rechazo(Throwable $error): ?int
    {
        for ($causa = $error; $causa !== null; $causa = $causa->getPrevious()) {
            $codigo = match (true) {
                $causa instanceof UnexpectedResponseException => (int) $causa->getCode(),
                $causa instanceof ErrorException => $causa->getErrorCode(),
                default => 0,
            };
            if ($codigo >= 400 && $codigo <= 599) {
                return $codigo;
            }
        }

        return null;
    }

    /** Sin conexión el mensaje no salió y repetirlo no lo duplica. Un corte a mitad del envío no entra aquí: pudo llegar. */
    public static function nuncaConecto(Throwable $error): bool
    {
        for ($causa = $error; $causa !== null; $causa = $causa->getPrevious()) {
            if (($causa instanceof ConnectException && preg_match('/\AcURL error (?:5|6|7|35|60|77):/', $causa->getMessage())) // DNS, puerto cerrado o certificado.
                || ($causa instanceof TransportExceptionInterface && str_starts_with($causa->getMessage(), 'Connection could not be established'))) {
                return true;
            }
        }

        return false;
    }
}
