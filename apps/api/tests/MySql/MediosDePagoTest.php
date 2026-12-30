<?php

namespace Tests\MySql;

use App\Models\MedioDePago;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

class MediosDePagoTest extends CasoMySql
{
    use EscenarioGraduando;

    private const string RUTA = '/api/administracion/medios-de-pago';

    private User $admin;

    private User $otro;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'portal.disco' => 'prueba-medios']);
        Storage::fake('prueba-medios');
        $this->admin = $this->cuenta('administrador', 'admin-uno@example.invalid', ['password' => 'password']);
        $this->otro = $this->cuenta('administrador', 'admin-dos@example.invalid');
    }

    public function test_cambiar_exige_contrasena_guarda_historial_y_avisa_a_los_demas_administradores(): void
    {
        $this->como($this->admin)->getJson(self::RUTA)->assertOk()->assertJsonPath('data', ['cuenta' => null, 'enlace' => null, 'whatsapp' => null, 'historial' => []]);
        $this->guardar(['current_password' => 'otra-clave'])->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->assertDatabaseCount('medios_de_pago', 0);
        $this->assertSame([], Storage::disk('prueba-medios')->allFiles());

        $primero = $this->guardar()->assertCreated()->json('data.id');
        // Un correo por cada administrador distinto de quien cambió, con el contenido cifrado en la cola.
        $trabajos = DB::table('jobs')->where('queue', 'registro-institucion')->pluck('payload');
        $this->assertCount(1, $trabajos);
        $this->assertStringContainsString('AvisarMedioDePago', $trabajos[0]);
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        Artisan::call('queue:work', ['connection' => 'database', '--queue' => 'registro-institucion', '--once' => true]);
        $mensaje = $transporte->messages()->first()?->getOriginalMessage();
        $this->assertSame('admin-dos@example.invalid', $mensaje?->getTo()[0]->getAddress());
        $this->assertStringContainsString('terminada en 7890', (string) $mensaje->getTextBody());
        $this->assertStringNotContainsString('123-456', (string) $mensaje->getTextBody());

        $this->guardar(['anterior_id' => null])->assertConflict();
        $this->guardar(['anterior_id' => $primero, 'qr' => 'conservar', 'imagen' => null, 'numero' => '999-888-777'])->assertUnprocessable()->assertJsonValidationErrors('imagen');
        $segundo = $this->guardar(['anterior_id' => $primero, 'qr' => 'conservar', 'imagen' => null, 'titular' => 'Master Express SAS'])->assertCreated()->json('data.id');
        $this->guardar(['anterior_id' => $segundo, 'activo' => false], ['banco', 'tipo_cuenta', 'numero', 'titular', 'qr', 'imagen'])->assertCreated();
        $this->getJson(self::RUTA)->assertJsonPath('data.cuenta.activo', false)->assertJsonPath('data.cuenta.numero', '123-456-7890')->assertJsonPath('data.cuenta.con_qr', true)->assertJsonCount(3, 'data.historial');
        $this->assertFalse(MedioDePago::hayAlguno());
    }

    public function test_el_whatsapp_lo_guarda_administracion_y_no_cuenta_como_medio_de_pago(): void
    {
        ['cuenta' => $cuenta] = $this->unida($this->admin, $this->graduacion($this->admin));
        $datos = ['tipo' => 'whatsapp', 'activo' => true, 'anterior_id' => null, 'current_password' => 'password', 'numero' => '300 123 4567'];
        foreach (['vendedor', 'finanzas', 'graduando'] as $rol) {
            $this->como($this->cuenta($rol))->postJson(self::RUTA, $datos)->assertForbidden();
        }
        $this->como($this->admin);
        foreach (['', '601123456', '6011234567', 'https://wa.me/573001234567'] as $malo) {
            $this->postJson(self::RUTA, ['numero' => $malo] + $datos)->assertUnprocessable()->assertJsonValidationErrors('numero');
        }
        $id = $this->postJson(self::RUTA, $datos)->assertCreated()->json('data.id');
        $this->getJson(self::RUTA)->assertJsonPath('data.whatsapp.numero', '3001234567');
        // Sirve para escribir, no para pagar.
        $this->assertFalse(MedioDePago::hayAlguno());
        $this->como($cuenta)->getJson('/api/mi-graduacion/medios-de-pago')->assertJsonPath('data.whatsapp', '3001234567');
        $this->como($this->admin)->postJson(self::RUTA, ['activo' => false, 'anterior_id' => $id] + $datos)->assertCreated();
        $this->como($cuenta)->getJson('/api/mi-graduacion/medios-de-pago')->assertJsonPath('data.whatsapp', null);
    }

    public function test_el_enlace_solo_acepta_https_y_el_portal_muestra_lo_vigente(): void
    {
        ['cuenta' => $cuenta] = $this->unida($this->admin, $this->graduacion($this->admin));
        $this->como($cuenta)->getJson('/api/mi-graduacion/medios-de-pago')->assertOk()->assertJsonPath('data', ['cuenta' => null, 'enlace' => null, 'whatsapp' => null]);
        $this->getJson('/api/mi-graduacion/compras')->assertJsonPath('data.se_puede_pagar', false);
        $this->getJson('/api/mi-graduacion/medios-de-pago/qr')->assertNotFound();

        $this->como($this->admin);
        foreach (['http://pagos.example.com/x', 'javascript:alert(1)', 'https://usuario:clave@example.com', 'https://localhost', 'pagos.example.com'] as $malo) {
            $this->postJson(self::RUTA, ['tipo' => 'enlace', 'activo' => true, 'anterior_id' => null, 'current_password' => 'password', 'enlace' => $malo])->assertUnprocessable()->assertJsonValidationErrors('enlace');
        }
        $this->postJson(self::RUTA, ['tipo' => 'enlace', 'activo' => true, 'anterior_id' => null, 'current_password' => 'password', 'enlace' => 'https://pagos.example.com/master'])->assertCreated();
        $id = $this->guardar()->assertCreated()->json('data.id');
        $this->getJson(self::RUTA."/{$id}/qr")->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');

        $datos = $this->como($cuenta)->getJson('/api/mi-graduacion/medios-de-pago')->assertJsonPath('data.enlace', 'https://pagos.example.com/master')
            ->assertJsonPath('data.cuenta.titular', 'Master Express')->json('data.cuenta');
        $this->assertEqualsCanonicalizing(['banco', 'tipo_cuenta', 'numero', 'titular', 'qr'], array_keys($datos));
        $this->getJson('/api/mi-graduacion/medios-de-pago/qr')->assertOk();
    }

    public function test_solo_administracion_los_ve_y_los_cambia(): void
    {
        $id = $this->guardar()->json('data.id');
        foreach (['finanzas', 'vendedor', 'colaborador', 'graduando', 'institucion', 'inventario'] as $rol) {
            $this->como($this->cuenta($rol))->getJson(self::RUTA)->assertForbidden();
            $this->getJson(self::RUTA."/{$id}/qr")->assertForbidden();
            $this->postJson(self::RUTA, ['tipo' => 'cuenta', 'activo' => false, 'anterior_id' => $id, 'current_password' => 'password'])->assertForbidden();
        }
        $this->assertDatabaseCount('medios_de_pago', 1);
    }

    public function test_fotos_y_venta_en_portal_distinguen_sin_definir_de_cero(): void
    {
        config(['catalogo.habilitado' => true]);
        $base = ['referencia' => 'FOTOS', 'nombre' => 'Solo fotos', 'precio' => '90000', 'descripcion' => null];
        $sin = $this->como($this->admin)->postJson('/api/administracion/paquetes', $base)->assertCreated()
            ->assertJsonPath('data.fotos_digitales', null)->assertJsonPath('data.fotos_impresas', null)->assertJsonPath('data.vende_portal', false)->json('data.id');
        $editar = ['revision' => 1, 'nombre' => 'Solo fotos', 'precio' => '90000', 'descripcion' => null];
        $this->postJson("/api/administracion/paquetes/{$sin}", $editar + ['fotos_digitales' => 10, 'fotos_impresas' => 0, 'vende_portal' => true])->assertOk()
            ->assertJsonPath('data.fotos_digitales', 10)->assertJsonPath('data.fotos_impresas', 0)->assertJsonPath('data.vende_portal', true);
        // Un cliente anterior no los envía: se conservan.
        $this->postJson("/api/administracion/paquetes/{$sin}", ['revision' => 2] + $editar)->assertOk()->assertJsonPath('data.fotos_digitales', 10)->assertJsonPath('data.vende_portal', true);
        $this->postJson("/api/administracion/paquetes/{$sin}", ['revision' => 3, 'fotos_digitales' => -1] + $editar)->assertUnprocessable();
    }

    private function guardar(array $cambios = [], array $quitar = []): TestResponse
    {
        $imagen = imagecreatetruecolor(20, 20);
        ob_start();
        imagepng($imagen);
        $png = base64_encode((string) ob_get_clean());

        return $this->como($this->admin)->postJson(self::RUTA, array_filter(array_diff_key($cambios + [
            'tipo' => 'cuenta', 'activo' => true, 'anterior_id' => null, 'current_password' => 'password', 'banco' => 'Banco de Prueba', 'tipo_cuenta' => 'ahorros',
            'numero' => '123-456-7890', 'titular' => 'Master Express', 'qr' => 'nuevo', 'imagen' => $png,
        ], array_flip($quitar)), fn ($valor, $campo) => $campo !== 'imagen' || $valor !== null, ARRAY_FILTER_USE_BOTH));
    }
}
