<?php

namespace Tests\Feature;

use App\Actions\Autenticacion\ConexionResend;
use App\Actions\Autenticacion\CorreoPorDestinatario;
use App\Actions\Autenticacion\OrigenPublico;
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
use Symfony\Component\HttpKernel\Exception\HttpException;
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

    /** El lanzador del propietario: un mismo envío va a su buzón real o al del equipo según la dirección. */
    public function test_en_pruebas_locales_cada_correo_sale_segun_su_destinatario(): void
    {
        config(['mail.default' => CorreoPorDestinatario::MAILER, 'mail.mailers.smtp' => ['transport' => 'smtp', 'host' => '127.0.0.1', 'port' => 9],
            'mail.transaccional.origen_recuperacion_local' => 'http://127.0.0.1:5173']);
        // El transporte se arma una sola vez: la respuesta simulada va antes de la primera consulta.
        $this->simular(new Response(200, ['Content-Type' => 'application/json'], '{"id":"correo-simulado"}'));
        $guardia = app(TransporteDeCorreoSeguro::class);
        $this->assertTrue($guardia->habilitar(self::PERMITIDO));
        $this->assertTrue($guardia->habilitar('persona@example.invalid'));
        $this->assertFalse($guardia->habilitar('ajeno@bandeja.test'));
        $this->assertSame('http://127.0.0.1:5173', app(OrigenPublico::class)->paraCorreo(self::PERMITIDO));

        $this->assertNotNull($this->enviar());
        $this->assertCount(1, $this->peticiones);
        foreach (['persona@example.invalid', 'ajeno@bandeja.test'] as $correo) {
            try {
                Mail::raw('Hola', fn (Message $mensaje) => $mensaje->to($correo));
                $this->fail('Sin buzón local o sin permiso no sale.');
            } catch (Throwable) {
                $this->assertCount(1, $this->peticiones, 'Nada más llegó al servicio real: '.$correo);
            }
        }

        config(['mail.mailers.smtp.host' => 'correo.example.com']);
        Mail::purge('smtp');
        $this->assertFalse($guardia->habilitar('persona@example.invalid'), 'Lo ficticio solo va al buzón del equipo.');
        config(['mail.transaccional.prueba_real_local' => false]);
        $this->assertFalse($guardia->habilitar(self::PERMITIDO));
        foreach (['production', 'testing'] as $entorno) {
            $this->app->instance('env', $entorno);
            $this->assertFalse($guardia->habilitar(self::PERMITIDO), $entorno);
        }
    }

    public function test_los_correos_ficticios_se_quedan_en_el_equipo_y_uno_parecido_no_es_ficticio(): void
    {
        config(['mail.default' => CorreoPorDestinatario::MAILER, 'mail.mailers.smtp' => ['transport' => 'smtp', 'host' => '127.0.0.1', 'port' => 9], 'auth.url_spa' => 'http://127.0.0.1:5173']);
        $guardia = app(TransporteDeCorreoSeguro::class);
        $ficticios = ['persona@example.invalid', 'adriana.restrepo@equipo.masterexpress.com.co', 'Marta.Gomez@Personas.MasterExpress.com.co'];
        $parecidos = ['persona@equipo.masterexpress.com.co.otro.com', 'persona@otro-equipo.masterexpress.com.co', 'persona@sub.personas.masterexpress.com.co', 'persona@masterexpress.com.co'];
        foreach ($ficticios as $correo) {
            $this->assertTrue($guardia->habilitar($correo), $correo);
            $this->assertSame('smtp', CorreoPorDestinatario::mailerPara($correo), $correo);
            $this->assertSame('http://127.0.0.1:5173', app(OrigenPublico::class)->paraCorreo($correo));
        }
        foreach ($parecidos as $correo) {
            $this->assertFalse($guardia->habilitar($correo), $correo);
            $this->assertSame('resend', CorreoPorDestinatario::mailerPara($correo), $correo);
        }

        // Aunque alguien lo agregue a la lista de autorizados, no sale por Resend.
        config(['mail.default' => 'resend', 'mail.transaccional.destinatarios_locales' => $ficticios]);
        foreach ($ficticios as $correo) {
            $this->assertFalse($guardia->habilitar($correo), $correo);
        }
        $this->app->instance('env', 'production');
        foreach ($ficticios as $correo) {
            $this->assertFalse($guardia->permiteDestinatario($correo), $correo);
        }
        foreach ($parecidos as $correo) {
            $this->assertTrue($guardia->permiteDestinatario($correo), $correo);
        }
    }

    public function test_distingue_un_rechazo_de_un_resultado_desconocido(): void
    {
        $this->simular(
            new Response(422, ['Content-Type' => 'application/json'], '{"statusCode":422,"name":"validation_error","message":"no"}'),
            new ConnectException('cURL error 6: Could not resolve host', new Request('POST', 'https://api.resend.com/emails')),
            new ConnectException('cURL error 28: Operation timed out', new Request('POST', 'https://api.resend.com/emails')),
        );
        foreach ([[422, false], [null, true], [null, false]] as [$esperado, $repetible]) {
            try {
                $this->enviar();
                $this->fail('El envío debía fallar.');
            } catch (Throwable $error) {
                $this->assertSame($esperado, ConexionResend::rechazo($error));
                $this->assertSame($repetible, ConexionResend::nuncaConecto($error), 'Solo se repite lo que con certeza no salió.');
            }
        }
    }

    public function test_en_local_avisa_que_el_correo_no_esta_en_la_lista_y_en_produccion_no_cambia(): void
    {
        $guardia = app(TransporteDeCorreoSeguro::class);
        $guardia->exigir(self::PERMITIDO);
        $guardia->exigirPermitido('persona@example.invalid');
        try {
            $guardia->exigir('ajeno@bandeja.test');
            $this->fail('Fuera de la lista no se promete un envío.');
        } catch (HttpException $error) {
            $this->assertSame(422, $error->getStatusCode());
            $this->assertStringContainsString('Cambiar correo de pruebas', $error->getMessage());
        }

        $this->app->instance('env', 'production');
        $guardia->exigir('ajeno@bandeja.test');
        config(['services.resend.key' => null]);
        try {
            $guardia->exigir('ajeno@bandeja.test');
            $this->fail('Sin clave no hay envío.');
        } catch (HttpException $error) {
            $this->assertSame(503, $error->getStatusCode());
            $this->assertStringNotContainsString('pruebas', $error->getMessage());
        }
    }
}
