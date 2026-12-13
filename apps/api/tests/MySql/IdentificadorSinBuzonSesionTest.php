<?php

namespace Tests\MySql;

use App\Http\Middleware\VerificarSolicitudComercial;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

class IdentificadorSinBuzonSesionTest extends CasoMySql
{
    private const string ORIGEN_WEB = 'http://127.0.0.1:5173';

    private const string ORIGEN_API = 'http://127.0.0.1:8000';

    protected array $tablas = ['users', 'roles', 'rol_user', 'sessions', 'password_reset_tokens', 'eventos_de_cuenta'];

    private string $clave;

    protected function setUp(): void
    {
        parent::setUp();
        $this->clave = bin2hex(random_bytes(16));
        config([
            'app.key' => 'base64:'.base64_encode(random_bytes(32)),
            'session.driver' => 'database',
            'session.connection' => 'mysql_pruebas',
            'session.secure' => false,
            'session.domain' => null,
            'cors.allowed_origins' => [self::ORIGEN_WEB],
            'sanctum.stateful' => ['127.0.0.1:5173', '127.0.0.1:8000'],
            'comercial.habilitado' => true,
        ]);
        $this->app->bind(PreventRequestForgery::class, function ($app) {
            return new class($app, $app['encrypter']) extends VerificarSolicitudComercial
            {
                protected function runningUnitTests(): bool
                {
                    return false;
                }
            };
        });
    }

    public function test_la_sesion_actual_continua_y_las_demas_se_revocan(): void
    {
        $cuenta = $this->cuenta();
        $otra = $this->ingresar($cuenta);
        $actual = $this->ingresar($cuenta);
        $ruta = '/api/mi-perfil/identificador';
        $nuevo = 'sesion.nueva@example.invalid';
        $this->solicitar('POST', $ruta, ['email' => $nuevo, 'current_password' => $this->clave], $actual, enviarCsrf: false, mismoOrigen: true)->assertStatus(419);
        $renovada = $this->solicitar('POST', $ruta, ['email' => $nuevo], $actual)->assertNoContent();
        $this->solicitar('GET', '/api/mi-sesion', [], $renovada)->assertOk()
            ->assertJsonPath('data.id', $cuenta->id)
            ->assertJsonPath('data.correo', $nuevo);
        $this->solicitar('GET', '/api/mi-sesion', [], $otra)->assertUnauthorized();
        $this->solicitar('GET', '/api/mi-sesion', [], $actual)->assertUnauthorized();
        $this->assertNull($cuenta->fresh()->email_verified_at);
        $this->assertSame($cuenta->id, $cuenta->fresh()->id);
    }

    public function test_la_prueba_de_identidad_vence_y_la_sesion_revocada_no_cambia_el_identificador(): void
    {
        $cuenta = $this->cuenta();
        $sesion = $this->ingresar($cuenta);
        $this->travel(11)->minutes();
        $this->solicitar('POST', '/api/mi-perfil/identificador', ['email' => 'vencida@example.invalid'], $sesion)->assertConflict();
        $this->assertSame($cuenta->email, $cuenta->fresh()->email);
        $cuenta->forceFill(['version_sesion' => $cuenta->version_sesion + 2])->save();
        $this->solicitar('POST', '/api/mi-perfil/identificador', ['email' => 'forzada@example.invalid', 'current_password' => $this->clave], $sesion)->assertUnauthorized();
        $this->assertSame($cuenta->email, $cuenta->fresh()->email);
    }

    private function cuenta(): User
    {
        $cuenta = User::create(['name' => 'Sesión sintética', 'email' => Str::uuid().'@example.invalid', 'password' => $this->clave]);
        $cuenta->forceFill(['identificador_sin_buzon' => true])->save();
        $cuenta->roles()->attach(Rol::firstOrCreate(['codigo' => 'vendedor'])->id);

        return $cuenta->fresh();
    }

    private function ingresar(User $usuario): TestResponse
    {
        $csrf = $this->solicitar('GET', '/sanctum/csrf-cookie')->assertNoContent();

        return $this->solicitar('POST', '/login', ['email' => $usuario->email, 'password' => $this->clave], $csrf)->assertNoContent();
    }

    private function solicitar(string $metodo, string $ruta, array $datos = [], ?TestResponse $anterior = null, bool $enviarCsrf = true, bool $mismoOrigen = false): TestResponse
    {
        Auth::forgetGuards();
        $this->app->forgetInstance('auth.driver');
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');
        $this->app['cookie']->flushQueuedCookies();
        foreach ($this->app['router']->getRoutes() as $registrada) {
            $registrada->flushController();
        }
        $cookies = [];
        $cabeceras = ['HTTP_ORIGIN' => self::ORIGEN_WEB, 'HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json'];
        if ($mismoOrigen) {
            $cabeceras['HTTP_SEC_FETCH_SITE'] = 'same-origin';
        }
        if ($anterior !== null) {
            $nombre = config('session.cookie');
            $cookies[$nombre] = $anterior->getCookie($nombre, false)->getValue();
            if ($enviarCsrf) {
                $cabeceras['HTTP_X_XSRF_TOKEN'] = $anterior->getCookie('XSRF-TOKEN', false)->getValue();
            }
        }

        return $this->call($metodo, self::ORIGEN_API.$ruta, [], $cookies, [], $cabeceras, $metodo === 'GET' ? null : json_encode($datos));
    }
}
