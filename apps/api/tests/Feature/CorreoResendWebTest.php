<?php

namespace Tests\Feature;

use App\Actions\Autenticacion\ConexionResend;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use GuzzleHttp\Client;
use GuzzleHttp\Exception\ConnectException;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Request;
use GuzzleHttp\Psr7\Response;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use Psr\Http\Client\ClientInterface;
use Tests\TestCase;
use Throwable;

/** Ninguna prueba sale a internet: el cliente HTTP responde con respuestas simuladas. */
class CorreoResendWebTest extends TestCase
{
    private const string PERMITIDO = 'permitido@bandeja.test';

    private array $peticiones = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->instance('env', 'local');
        config([
            'mail.default' => 'resend',
            'mail.mailers.resend' => ['transport' => 'resend'],
            'services.resend.key' => 'credencial-de-pruebas-sin-valor',
            'mail.from.address' => 'control@envios.example.com',
            'mail.transaccional.dominio_verificado' => 'envios.example.com',
            'mail.transaccional.destinatarios_locales' => [self::PERMITIDO],
            'mail.transaccional.prueba_real_local' => true,
        ]);
    }

    private function simular(mixed ...$respuestas): void
    {
        $pila = HandlerStack::create(new MockHandler($respuestas));
        $pila->push(Middleware::history($this->peticiones));
        $cliente = new Client(['handler' => $pila, 'http_errors' => false]);
        $this->app->instance(ConexionResend::class, new class($cliente) extends ConexionResend
        {
            public function __construct(private readonly ClientInterface $simulado) {}

            protected function cliente(): ClientInterface
            {
                return $this->simulado;
            }
        });
    }

    private function enviar(): mixed
    {
        return Mail::send(['html' => 'correo.verificacion', 'text' => 'correo.verificacion-texto'], ['codigo' => '012345', 'vigencia' => 10],
            fn (Message $mensaje) => $mensaje->to(self::PERMITIDO)->subject('Código'));
    }

    public function test_mantiene_las_mismas_garantias_que_por_smtp(): void
    {
        $guardia = app(TransporteDeCorreoSeguro::class);
        $this->assertTrue($guardia->habilitar(self::PERMITIDO));
        $this->assertFalse($guardia->habilitar('ajeno@bandeja.test'));
        $this->assertFalse($guardia->habilitar('persona@example.invalid'), 'Un destinatario ficticio nunca sale al servicio real.');

        foreach ([
            'services.resend.key' => '',
            'mail.from.address' => 'control@otro.example.com',
            'mail.transaccional.dominio_verificado' => '',
            'mail.mailers.resend' => ['transport' => 'resend', 'key' => 'otra'],
        ] as $opcion => $invalido) {
            $original = config($opcion);
            config([$opcion => $invalido]);
            $this->assertFalse($guardia->habilitar(self::PERMITIDO), $opcion);
            config([$opcion => $original]);
        }

        $this->app->instance('env', 'production');
        $this->assertTrue($guardia->habilitar('otro@bandeja.test'));
        $this->assertFalse($guardia->habilitar('persona@example.invalid'));
    }

    public function test_envia_por_https_al_servidor_fijo_aunque_el_entorno_diga_otro(): void
    {
        putenv('RESEND_BASE_URL=otro.example.invalid');
        try {
            $this->simular(new Response(200, ['Content-Type' => 'application/json'], '{"id":"correo-simulado"}'));
            $this->assertNotNull($this->enviar());
        } finally {
            putenv('RESEND_BASE_URL');
        }
        $peticion = $this->peticiones[0]['request'];
        $this->assertSame('https://api.resend.com/emails', (string) $peticion->getUri());
        $cuerpo = json_decode((string) $peticion->getBody(), true);
        $this->assertSame([self::PERMITIDO], $cuerpo['to']);
        $this->assertStringContainsString('012345', $cuerpo['text']);
        $this->assertSame('inline', isset($cuerpo['attachments'][0]['content_id']) ? 'inline' : 'suelto');
    }

    public function test_distingue_un_rechazo_de_un_resultado_desconocido(): void
    {
        $this->simular(
            new Response(422, ['Content-Type' => 'application/json'], '{"statusCode":422,"name":"validation_error","message":"no"}'),
            new ConnectException('sin red', new Request('POST', 'https://api.resend.com/emails')),
        );
        foreach ([422, null] as $esperado) {
            try {
                $this->enviar();
                $this->fail('El envío debía fallar.');
            } catch (Throwable $error) {
                $this->assertSame($esperado, ConexionResend::rechazo($error));
            }
        }
    }
}
