<?php

namespace App\Actions\Autenticacion;

use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mailer\Envelope;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\TransportInterface;
use Symfony\Component\Mime\RawMessage;

/** Solo en local: las direcciones ficticias quedan en el buzón del equipo y las autorizadas salen por Resend. */
class CorreoPorDestinatario implements TransportInterface
{
    public const string MAILER = 'pruebas';

    public static function mailerPara(string $correo): string
    {
        return str_ends_with(strtolower($correo), '@example.invalid') ? 'smtp' : 'resend';
    }

    /** Vuelve a comprobar cada destinatario: un envío que olvide pedir permiso tampoco sale. */
    public function send(RawMessage $message, ?Envelope $envelope = null): ?SentMessage
    {
        $envelope ??= Envelope::create($message);
        $destinatarios = $envelope->getRecipients();
        if (count($destinatarios) !== 1 || ! app(TransporteDeCorreoSeguro::class)->habilitar($destinatarios[0]->getAddress())) {
            throw new TransportException('Destinatario no autorizado para las pruebas.');
        }

        return Mail::mailer(self::mailerPara($destinatarios[0]->getAddress()))->getSymfonyTransport()->send($message, $envelope);
    }

    public function __toString(): string
    {
        return self::MAILER;
    }
}
