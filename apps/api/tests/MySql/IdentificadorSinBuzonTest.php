<?php

namespace Tests\MySql;

use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\PruebaDeIdentidad;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class IdentificadorSinBuzonTest extends CasoMySql
{
    protected array $tablas = ['users', 'roles', 'rol_user', 'sessions', 'password_reset_tokens', 'eventos_de_cuenta', 'desafios_de_registro'];

    private User $admin;

    private string $clave;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        config(['app.key' => 'base64:'.base64_encode(random_bytes(32)), 'session.connection' => 'mysql_pruebas', 'auth.cola_recuperacion' => 'sync', 'comercial.habilitado' => true]);
        $this->clave = bin2hex(random_bytes(18));
        $this->admin = $this->cuenta('administrador');
        $this->actingAs($this->admin, 'web');
        $this->withHeaders(['Origin' => 'http://127.0.0.1:5188', 'Referer' => 'http://127.0.0.1:5188/']);
        config(['sanctum.stateful' => ['127.0.0.1:5188']]);
    }

    public function test_el_alta_explicita_no_infiere_la_clasificacion_ni_marca_el_correo(): void
    {
        $alta = $this->postJson('/api/administracion/cuentas', [
            'nombres' => 'Valentina', 'apellidos' => 'Ríos', 'correo' => 'valentina.rios@example.invalid',
            'rol' => 'vendedor', 'identificador_sin_buzon' => true,
        ])->assertCreated()->assertJsonPath('data.correo', 'valentina.rios@example.invalid');
        $cuenta = User::findOrFail($alta->json('data.id'));
        $this->assertTrue($cuenta->identificadorSinBuzon());
        $this->assertNull($cuenta->email_verified_at);
        $this->assertFalse($cuenta->puedeRecuperarContrasena());
        $this->assertSame(['vendedor'], $cuenta->codigosDeAcceso());
        $this->assertDatabaseHas('eventos_de_cuenta', ['cuenta_id' => $cuenta->id, 'accion' => 'clasificar-sin-buzon']);

        $implicita = $this->postJson('/api/administracion/cuentas', [
            'nombres' => 'Samuel', 'apellidos' => 'Quintero', 'correo' => 'samuel.quintero@masterexpress.app', 'rol' => 'vendedor',
        ])->assertCreated();
        $historica = User::findOrFail($implicita->json('data.id'));
        $this->assertNull(DB::table('users')->where('id', $historica->id)->value('identificador_sin_buzon'));
        $this->assertTrue($historica->puedeRecuperarContrasena());
        $this->postJson('/api/administracion/cuentas', [
            'nombres' => 'Ana', 'apellidos' => 'López', 'correo' => 'ana.lopez@example.invalid',
            'rol' => 'colaborador', 'identificador_sin_buzon' => 'quizas',
        ])->assertUnprocessable();
    }

    public function test_el_titular_actualiza_el_identificador_sin_marcarlo_verificado(): void
    {
        $cuenta = $this->interna();
        $this->autenticar($cuenta);
        $nuevo = 'valentina.nueva@example.invalid';
        $this->postJson('/api/mi-perfil/identificador', [
            'email' => '  VALENTINA.NUEVA@example.invalid  ',
        ])->assertNoContent();
        $actual = $cuenta->fresh();
        $this->assertSame($cuenta->id, $actual->id);
        $this->assertSame($nuevo, $actual->email);
        $this->assertNull($actual->email_verified_at);
        $this->assertTrue($actual->identificadorSinBuzon());
        $this->assertSame(['vendedor'], $actual->codigosDeAcceso());
        $this->assertTrue(Hash::check($this->clave, $actual->password));
        $this->assertDatabaseHas('eventos_de_cuenta', ['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'cambiar-identificador']);
    }

    public function test_rechaza_clasificacion_propia_ajena_formato_duplicado_y_mayusculas(): void
    {
        $cuenta = $this->interna();
        $this->autenticar($cuenta);
        $this->postJson('/api/mi-perfil/identificador', [
            'email' => 'otro@example.invalid', 'identificador_sin_buzon' => false,
        ])->assertUnprocessable();
        $this->postJson('/api/administracion/cuentas/'.$cuenta->id, [
            'accion' => 'clasificar-identificador', 'identificador_sin_buzon' => false,
        ])->assertForbidden();
        $this->postJson('/api/mi-perfil', ['nombres' => 'Otra', 'apellidos' => 'Persona', 'identificador_sin_buzon' => false])->assertUnprocessable();

        $this->autenticar($this->admin);
        $this->postJson('/api/administracion/cuentas/'.$this->admin->id, [
            'accion' => 'clasificar-identificador', 'identificador_sin_buzon' => true,
        ])->assertConflict();
        $this->assertNull(DB::table('users')->where('id', $this->admin->id)->value('identificador_sin_buzon'));

        $this->autenticar($cuenta);
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'sin-arroba'])->assertUnprocessable();
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'admin@example.invalid'])->assertUnprocessable();
        $this->postJson('/api/mi-perfil/identificador', ['email' => strtoupper($cuenta->email)])
            ->assertUnprocessable()->assertJsonValidationErrors('email');

        $ocupado = $this->interna('ocupado.caso@example.invalid');
        $this->autenticar($cuenta);
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'OCUPADO.CASO@example.invalid'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertSame(1, User::where('email', $ocupado->email)->count());
        $this->assertSame($cuenta->email, $cuenta->fresh()->email);
    }

    public function test_sin_ingreso_reciente_no_cambia_el_identificador_y_la_temporal_bloquea_el_paso(): void
    {
        $cuenta = $this->interna();
        $this->autenticar($cuenta, reciente: false);
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'sin-prueba@example.invalid'])->assertConflict();
        // Sin buzón no hay código: la contraseña también pide haber entrado hace poco.
        $nueva = ['password' => 'otra-clave-ficticia-2026', 'password_confirmation' => 'otra-clave-ficticia-2026'];
        $this->postJson('/api/mi-perfil/contrasena', $nueva)->assertConflict();
        $this->postJson('/api/mi-perfil/contrasena/codigo')->assertConflict();
        $this->postJson('/api/mi-perfil/correo/codigo-actual', ['email' => 'buzon@example.invalid'])->assertConflict();
        $this->assertSame($cuenta->email, $cuenta->fresh()->email);

        $cuenta->forceFill(['version_sesion' => 4])->save();
        $enMemoria = $cuenta->fresh();
        $enMemoria->version_sesion = 0;
        $this->autenticar($enMemoria, false);
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'vencida@example.invalid'])->assertUnauthorized();
        $this->assertNotSame('vencida@example.invalid', $cuenta->fresh()->email);

        $pendiente = $this->interna();
        $pendiente->forceFill(['cambio_clave_pendiente' => true])->save();
        $this->autenticar($pendiente);
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'pendiente@example.invalid'])->assertForbidden();
        $this->assertSame($pendiente->email, $pendiente->fresh()->email);
    }

    public function test_el_restablecimiento_administrativo_sigue_y_el_correo_no_recupera(): void
    {
        $cuenta = $this->interna();
        $this->autenticar($this->admin);
        $this->postJson('/api/administracion/cuentas/'.$cuenta->id, ['accion' => 'recuperar'])->assertConflict();
        $this->postJson('/forgot-password', ['email' => $cuenta->email])->assertAccepted();
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $cuenta->email]);
        Password::broker()->createToken($cuenta);
        $this->assertDatabaseHas('password_reset_tokens', ['email' => $cuenta->email]);

        $temporal = $this->postJson('/api/administracion/cuentas/'.$cuenta->id, ['accion' => 'restablecer-clave'])->assertOk();
        $this->assertNotEmpty($temporal->json('data.password_temporal'));
        $actual = $cuenta->fresh();
        $this->assertTrue($actual->cambio_clave_pendiente);
        $this->assertTrue($actual->identificadorSinBuzon());
        $this->assertNull($actual->email_verified_at);
        $this->assertSame($cuenta->id, $actual->id);
        $this->assertTrue(Hash::check($temporal->json('data.password_temporal'), $actual->password));
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $cuenta->email]);
        $this->assertTrue(DB::table('eventos_de_cuenta')->where('cuenta_id', $cuenta->id)->where('accion', 'restablecer-clave')->exists());
    }

    public function test_conserva_verificacion_externa_cuentas_historicas_y_la_cuenta_principal(): void
    {
        $graduando = User::factory()->create(['email' => 'graduando.verificado@example.invalid', 'password' => $this->clave]);
        $graduando->forceFill(['email_verified_at' => now()])->save();
        $graduando->roles()->attach(Rol::firstOrCreate(['codigo' => 'graduando'])->id);
        $verificado = $graduando->email_verified_at;
        $this->postJson('/api/administracion/cuentas/'.$graduando->id, [
            'accion' => 'clasificar-identificador', 'identificador_sin_buzon' => true,
        ])->assertNotFound();
        $this->assertTrue($graduando->fresh()->puedeRecuperarContrasena());
        $this->assertNotNull($graduando->fresh()->email_verified_at);
        $this->assertTrue($verificado->equalTo($graduando->fresh()->email_verified_at));
        $this->assertNull(DB::table('users')->where('id', $graduando->id)->value('identificador_sin_buzon'));

        $historica = $this->cuenta('vendedor');
        $historica->forceFill(['email_verified_at' => now()])->save();
        $this->assertNull(DB::table('users')->where('id', $historica->id)->value('identificador_sin_buzon'));
        $this->assertTrue($historica->fresh()->puedeRecuperarContrasena());
        $this->autenticar($historica);
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'historica@example.invalid'])->assertConflict();
        $this->assertNotNull($historica->fresh()->email_verified_at);

        $principal = $this->cuenta('administrador');
        $hash = $principal->password;
        $correo = $principal->email;
        $principal->forceFill(['principal' => true])->save();
        $this->autenticar($this->admin);
        $this->postJson('/api/administracion/cuentas/'.$principal->id, [
            'accion' => 'clasificar-identificador', 'identificador_sin_buzon' => true,
        ])->assertForbidden();
        $intacta = $principal->fresh();
        $this->assertSame($correo, $intacta->email);
        $this->assertSame($hash, $intacta->password);
        $this->assertNull(DB::table('users')->where('id', $principal->id)->value('identificador_sin_buzon'));
    }

    public function test_el_cambio_conserva_asignaciones_ventas_recibos_y_auditoria(): void
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true]);
        $prefijo = 'a07'.bin2hex(random_bytes(3));
        $qa = EscenarioConsultasVendedor::preparar($this->clave, false, $prefijo);
        $vendedor = $qa['cuentas']['a'];
        $venta = $this->actingAs($vendedor, 'web')->postJson('/api/comercial/ventas', [
            'operation_id' => (string) Str::uuid(), 'registro_id' => $qa['asignada']->id,
            'paquete_id' => $qa['paquetes'][0], 'revision_paquete' => 2,
        ])->assertCreated()->json('venta_id');
        $abono = (string) Str::uuid();
        DB::table('abonos')->insert([
            'id' => $abono, 'venta_id' => $venta, 'registrado_por' => $vendedor->id, 'serie' => 'A07',
            'referencia_fisica' => $prefijo, 'importe_cop' => 15000, 'medio' => 'efectivo', 'created_at' => now(),
        ]);
        $asignaciones = DB::table('asignaciones_comerciales')->where('vendedor_id', $vendedor->id)->count();
        $this->autenticar($qa['cuentas']['admin'])->postJson('/api/administracion/cuentas/'.$vendedor->id, [
            'accion' => 'clasificar-identificador', 'identificador_sin_buzon' => true,
        ])->assertNoContent();
        $anterior = $vendedor->email;
        $this->claveDesafio($anterior);
        $this->autenticar($vendedor->fresh());
        $this->postJson('/api/mi-perfil/identificador', [
            'email' => $prefijo.'.nuevo@example.invalid',
        ])->assertNoContent();

        $actual = $vendedor->fresh();
        $this->assertSame($vendedor->id, $actual->id);
        $this->assertSame($prefijo.'.nuevo@example.invalid', $actual->email);
        $this->assertNull($actual->email_verified_at);
        $this->assertSame($asignaciones, DB::table('asignaciones_comerciales')->where('vendedor_id', $vendedor->id)->count());
        $this->assertSame($vendedor->id, (int) DB::table('ventas')->where('id', $venta)->value('vendedor_id'));
        $this->assertSame($vendedor->id, (int) DB::table('abonos')->where('id', $abono)->value('registrado_por'));
        $this->assertDatabaseHas('eventos_de_cuenta', ['cuenta_id' => $vendedor->id, 'accion' => 'cambiar-identificador']);
        $this->assertSame('consumido', DB::table('desafios_de_registro')->where('clave', $this->claveDesafio($anterior, false))->value('estado'));
    }

    private function autenticar(User $cuenta, bool $refrescar = true, bool $reciente = true): self
    {
        // Cada ingreso es una sesión nueva y la solicitud llega con su cookie, como en el navegador.
        session()->invalidate();
        $this->withCredentials()->withCookie(config('session.cookie'), session()->getId());
        $vigente = $refrescar ? ($cuenta->fresh() ?? $cuenta) : $cuenta;
        $this->actingAs($vigente, 'web');
        session()->put('version_sesion', $vigente->version_sesion);
        if ($reciente) {
            PruebaDeIdentidad::registrar(session()->driver(), $vigente);
        }

        return $this;
    }

    private function interna(string $correo = ''): User
    {
        $cuenta = $this->cuenta('vendedor', $correo);
        $cuenta->forceFill(['identificador_sin_buzon' => true, 'cambio_clave_pendiente' => false])->save();

        return $cuenta->fresh();
    }

    private function cuenta(string $rol, string $correo = ''): User
    {
        $cuenta = User::create([
            'name' => 'Persona sintética', 'email' => $correo !== '' ? $correo : Str::uuid().'@example.invalid', 'password' => $this->clave,
        ]);
        $cuenta->roles()->attach(Rol::firstOrCreate(['codigo' => $rol])->id);

        return $cuenta->fresh();
    }

    private function claveDesafio(string $correo, bool $insertar = true): string
    {
        $clave = hash_hmac('sha256', implode("\0", [DesafioDeCorreo::CAMBIO_CORREO, 'correo', $correo]), app('encrypter')->getKey());
        if ($insertar) {
            DB::table('desafios_de_registro')->insert([
                'clave' => $clave, 'contexto' => str_repeat('a', 64), 'emision' => (string) Str::uuid(),
                'codigo_hmac' => str_repeat('b', 64), 'intentos' => 0, 'reenviar_desde' => 0,
                'vence_en' => now()->addMinutes(5)->timestamp, 'estado' => 'pendiente',
            ]);
        }

        return $clave;
    }
}
