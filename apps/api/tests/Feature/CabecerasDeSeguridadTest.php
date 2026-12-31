<?php

namespace Tests\Feature;

use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Tests\TestCase;

class CabecerasDeSeguridadTest extends TestCase
{
    public function test_toda_respuesta_las_lleva_tambien_los_errores(): void
    {
        foreach (['/api/salud', '/api/no-existe'] as $ruta) {
            $this->getJson($ruta)->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Frame-Options', 'DENY')
                ->assertHeader('Content-Security-Policy')->assertHeaderMissing('Strict-Transport-Security');
        }
        $this->getJson('https://localhost/api/salud')->assertHeader('Strict-Transport-Security');
    }

    public function test_solo_un_proxy_de_confianza_dice_de_donde_viene_la_visita(): void
    {
        $visita = function (array|string $proxies): string {
            TrustProxies::at($proxies);
            $peticion = Request::create('/', server: ['REMOTE_ADDR' => '10.0.0.5', 'HTTP_X_FORWARDED_FOR' => '1.1.1.1, 200.21.3.4', 'HTTP_X_FORWARDED_HOST' => 'malo.example']);
            (new TrustProxies)->handle($peticion, fn () => response(''));
            $this->assertNotSame('malo.example', $peticion->getHost());

            return $peticion->ip();
        };

        $this->assertSame('10.0.0.5', $visita([]));
        // Lo que escribió el visitante (1.1.1.1) nunca cuenta: vale la dirección que vio el proxy.
        $this->assertSame('200.21.3.4', $visita(['REMOTE_ADDR']));
    }
}
