<?php

namespace Tests\MySql;

use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\HistorialCorreo;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Models\VinculoInstitucional;
use App\Servicios\AutorizacionDeDatos;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\TestWith;
use RuntimeException;
use Symfony\Component\Mailer\Exception\UnexpectedResponseException;
use Symfony\Component\Mime\Email;

class RegistroInstitucionTest extends CasoMySql
{
    private const string BASE = '/api/registro-institucion/';

    private const string ADMIN = '/api/administracion/solicitudes-institucionales';

    private const string CORREO = 'rectoria@example.invalid';

    private const string CLAVE = 'Clave ficticia de QA';

    private const array COMPROBADA = ['comprobacion' => 'Llamé al teléfono publicado por la institución.'];

    private const string ORIGEN = 'http://127.0.0.1:5173';

    protected array $tablas = [
        'users', 'roles', 'rol_user', 'sessions', 'password_reset_tokens', 'jobs', 'failed_jobs',
        'instituciones', 'sedes', 'solicitudes_institucionales', 'vinculos_institucionales', 'desafios_de_registro',
        'historial_comunicaciones',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'app.key' => 'base64:'.base64_encode(random_bytes(32)),
            'session.driver' => 'database',
            'session.connection' => 'mysql_pruebas',
            'session.secure' => false,
            'session.domain' => null,
            'cache.limiter' => 'array',
            'queue.connections.database.connection' => 'mysql_pruebas',
            'queue.failed.driver' => 'database-uuids',
            'queue.failed.database' => 'mysql_pruebas',
            'cors.allowed_origins' => [self::ORIGEN],
            'sanctum.stateful' => ['127.0.0.1:5173', '127.0.0.1:8000'],
        ]);
        $this->app->bind(PreventRequestForgery::class, fn ($app) => new class($app, $app['encrypter']) extends PreventRequestForgery
        {
            protected function runningUnitTests(): bool
            {
                return false;
            }
        });
    }

    public function test_correo_institucional_sin_transporte_habilitado_no_crea_desafio_ni_trabajo(): void
    {
        $sesion = $this->get('/sanctum/csrf-cookie')->assertNoContent();
        $this->enviar('codigo', ['email' => 'institucion@example.org'], $sesion)->assertServiceUnavailable();

        config(['mail.default' => 'log']);
        $this->enviar('codigo', ['email' => self::CORREO], $sesion)->assertServiceUnavailable();
        $this->assertDatabaseCount('desafios_de_registro', 0);
        $this->assertDatabaseCount('jobs', 0);
    }

    public function test_codigo_institucional_vence_y_limita_solicitudes_por_correo(): void
    {
        $sesion = $this->get('/sanctum/csrf-cookie')->assertNoContent();
        $entrada = ['email' => self::CORREO];
        $this->freezeSecond();

        for ($emision = 0; $emision < 3; $emision++) {
            $this->enviar('codigo', $entrada, $sesion)->assertNoContent(202);
            $codigo = $this->procesarCodigo();
            if ($emision < 2) {
                $this->travel(60)->seconds();
            }
        }

        $this->travel(DesafioDeCorreo::VIGENCIA_MINUTOS)->minutes();
        $this->enviar('confirmacion', $entrada + ['codigo' => $codigo], $sesion)->assertUnprocessable();
        $this->enviar('codigo', $entrada, $sesion)->assertTooManyRequests();
        $this->assertDatabaseCount('desafios_de_registro', 1);
        $this->assertDatabaseCount('jobs', 0);
    }

    public function test_solicitud_nueva_queda_pendiente_hasta_aprobar_y_activar(): void
    {
        $antes = Institucion::query()->count();
        $sesion = $this->get('/sanctum/csrf-cookie')->assertNoContent();
        $this->enviar('codigo', ['email' => ' '.strtoupper(self::CORREO).' '], $sesion)->assertNoContent(202);
        $codigo = $this->procesarCodigo();
        $this->enviar('confirmacion', ['email' => self::CORREO, 'codigo' => $codigo], $sesion)->assertNoContent();
        $this->enviar('confirmacion', ['email' => self::CORREO, 'codigo' => $codigo], $sesion)->assertUnprocessable();

        $creada = $this->enviar('solicitud', $this->datos(['roles' => ['administrador']]), $sesion)
            ->assertUnprocessable()->assertJsonValidationErrors('solicitud');
        $this->assertSame(0, $creada->json('data.id') ?? 0);
        $alta = $this->enviar('solicitud', $this->datos(), $sesion)->assertCreated()
            ->assertHeader('Cache-Control', 'no-store, private');
        $id = $alta->json('data.id');
        $this->enviar('solicitud', $this->datos(), $sesion)->assertCreated()->assertJsonPath('data.id', $id);
        $this->assertSame(1, SolicitudInstitucional::query()->count());
        $this->assertDatabaseMissing('users', ['email' => self::CORREO]);
        $this->assertSame($antes, Institucion::query()->count());
        $this->assertSame('900123456', SolicitudInstitucional::query()->find($id)->nit);

        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.institucion@example.invalid'));
        $this->llamar('GET', self::ADMIN, [], $admin)->assertOk()->assertJsonPath('data.0.id', $id);
        $decision = $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)->assertOk();
        $this->assertSame('aprobada', $decision->json('data.estado'));
        $institucionId = $decision->json('data.institucion_id');
        $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)->assertConflict();
        $this->llamar('POST', self::ADMIN.'/'.$id.'/rechazo', ['motivo' => 'Motivo que ya no procede'], $admin)->assertConflict();
        $this->assertSame($antes + 1, Institucion::query()->count());
        $this->assertSame('900123456', Institucion::query()->find($institucionId)->nit);
        $this->assertSame(1, VinculoInstitucional::query()->where('estado', 'pendiente_activacion')->count());
        $catalogo = '/api/administracion/instituciones';
        $this->llamar('GET', $catalogo.'?buscar=Colegio', [], $admin)->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $institucionId);
        $this->llamar('GET', $catalogo.'?buscar=%25', [], $admin)->assertOk()->assertJsonPath('total', 0);
        $this->llamar('GET', $catalogo.'/'.$institucionId, [], $admin)->assertOk()
            ->assertJsonPath('data.representantes.0.estado_acceso', 'pendiente_activacion')
            ->assertJsonPath('data.eventos_activos', 0)->assertJsonPath('data.graduandos_inscritos', 0)
            ->assertJsonMissingPath('data.representantes.0.password');

        $mensaje = $this->procesarDecision();
        $this->assertSame('Tu solicitud institucional fue aprobada', $mensaje->getSubject());
        $this->assertStringContainsString('Colegio', $mensaje->getTextBody());
        $this->assertStringContainsString('Activar mi acceso', $mensaje->getHtmlBody());
        $this->assertSame(1, preg_match('/activar-institucion#([^\\s]+)/', $mensaje->getTextBody(), $enlace));
        parse_str(html_entity_decode($enlace[1]), $parametros);
        $usuario = User::query()->where('email', self::CORREO)->sole();
        $this->assertSame([], $usuario->roles()->pluck('codigo')->all());
        $this->enviar('login', ['email' => self::CORREO, 'password' => self::CLAVE], $sesion)->assertUnprocessable();

        $renovar = self::ADMIN.'/'.$id.'/renovacion-activacion';
        $this->llamar('POST', $renovar, [], $admin)->assertConflict();
        $anterior = $parametros['token'];
        DB::table('password_reset_tokens')->where('email', self::CORREO)->update(['created_at' => now()->subDays(4)]);
        $this->llamar('GET', self::ADMIN.'/'.$id, [], $admin)->assertOk()->assertJsonPath('data.puede_renovar_activacion', true);
        $this->llamar('POST', $renovar, [], $admin)->assertNoContent(202);
        $this->llamar('POST', $renovar, [], $admin)->assertConflict();
        $mensajeRenovado = $this->procesarDecision();
        $this->assertSame(1, preg_match('/activar-institucion#([^\s]+)/', $mensajeRenovado->getTextBody(), $enlace));
        parse_str(html_entity_decode($enlace[1]), $parametros);
        $this->assertTrue(! hash_equals($anterior, $parametros['token']));
        $this->enviar('activacion', [
            'email' => self::CORREO, 'token' => $anterior,
            'password' => self::CLAVE, 'password_confirmation' => self::CLAVE,
        ], $sesion)->assertUnprocessable()->assertJsonValidationErrors('token');
        $this->assertDatabaseHas('eventos_de_cuenta', ['cuenta_id' => $usuario->id, 'accion' => 'renovar-activacion']);

        $this->enviar('activacion', [
            'email' => self::CORREO, 'token' => $parametros['token'],
            'password' => self::CLAVE, 'password_confirmation' => self::CLAVE, 'roles' => ['administrador'],
        ], $sesion)->assertUnprocessable()->assertJsonValidationErrors('solicitud');
        $this->enviar('activacion', [
            'email' => self::CORREO, 'token' => $parametros['token'],
            'password' => self::CLAVE, 'password_confirmation' => self::CLAVE,
        ], $sesion)->assertNoContent();
        $this->enviar('activacion', [
            'email' => self::CORREO, 'token' => $parametros['token'],
            'password' => self::CLAVE, 'password_confirmation' => self::CLAVE,
        ], $sesion)->assertUnprocessable()->assertJsonValidationErrors('token');

        $usuario->refresh();
        $this->assertSame(['institucion'], $usuario->roles()->pluck('codigo')->all());
        $this->assertTrue($usuario->operaEnInstitucion($institucionId));
        $this->assertFalse($usuario->operaEnInstitucion($institucionId + 1));
        $this->assertNotNull($usuario->email_verified_at);
        $this->llamar('GET', $catalogo.'/'.$institucionId, [], $admin)->assertOk()
            ->assertJsonPath('data.representantes.0.estado_acceso', 'habilitado');
        $ingreso = $this->enviar('login', ['email' => self::CORREO, 'password' => self::CLAVE], $this->sesionNueva())->assertNoContent();
        $this->llamar('GET', '/api/mi-sesion', [], $ingreso)->assertOk()->assertJsonPath('data.roles', ['institucion']);
        $this->llamar('GET', "/api/mi-institucion/$institucionId/graduandos", [], $ingreso)->assertOk()->assertJsonCount(0, 'data');
        foreach (['/api/registros', '/api/graduandos', '/api/mi-institucion/'.($institucionId + 1).'/graduandos', '/api/instituciones', '/api/eventos', '/api/eventos/1/ceremonias', '/api/administracion/cuentas', self::ADMIN, $catalogo, $catalogo.'/'.$institucionId] as $ruta) {
            $this->llamar('GET', $ruta, [], $ingreso)->assertForbidden();
        }
        $this->llamar('POST', '/api/eventos', ['institucion_id' => $institucionId], $ingreso)->assertForbidden();
        $this->llamar('POST', '/api/registro-graduando/codigo', ['email' => self::CORREO], $this->sesionNueva())->assertNoContent(202);
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        $this->assertSame(0, Artisan::call('queue:work', [
            'connection' => 'database', '--queue' => 'registro-graduando', '--once' => true,
        ]));
        // * Quien ya tiene cuenta recibe un aviso para entrar, nunca un código.
        $aviso = $transporte->messages()->sole()->getOriginalMessage();
        $this->assertSame('Ya tienes cuenta | MasterExpress', $aviso->getSubject());
        $this->assertSame(0, preg_match('/\b[0-9]{6}\b/', $aviso->getTextBody()));
        $this->assertSame(1, User::query()->where('email', self::CORREO)->count());
        $this->assertSame(['institucion'], $usuario->refresh()->codigosDeSesion());
    }

    public function test_solicitud_sin_sede_se_consulta_y_aprueba_con_ambito_identificable(): void
    {
        $sesion = $this->sesionNueva();
        $this->enviar('codigo', ['email' => self::CORREO], $sesion)->assertNoContent(202);
        $this->enviar('confirmacion', ['email' => self::CORREO, 'codigo' => $this->procesarCodigo()], $sesion)->assertNoContent();
        $datos = $this->datos(['razon_social' => 'Colegio sin sede declarada']);
        unset($datos['sede']);
        $id = $this->enviar('solicitud', $datos, $sesion)->assertCreated()->assertJsonMissingPath('data.nit')->json('data.id');
        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.sede@example.invalid'));
        $this->llamar('GET', self::ADMIN.'?buscar='.rawurlencode('sin sede'), [], $admin)->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.sede', 'No especificada');
        $this->llamar('GET', self::ADMIN.'?buscar=%25', [], $admin)->assertOk()->assertJsonPath('total', 0);
        $aprobada = $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)->assertOk();
        $this->assertDatabaseHas('sedes', [
            'id' => $aprobada->json('data.sede_id'), 'institucion_id' => $aprobada->json('data.institucion_id'),
            'nombre' => 'Principal',
        ]);
    }

    public function test_cambio_de_correo_requiere_los_dos_codigos_y_la_sesion_original(): void
    {
        $actor = $this->cuenta(['administrador'], 'perfil.original@example.invalid');
        $otro = $this->cuenta(['administrador'], 'otro.perfil@example.invalid');
        $destino = 'perfil.nuevo@example.invalid';
        $sesion = $this->ingresar($actor);
        $segunda = $this->ingresar($actor);
        $ruta = '/api/mi-perfil/correo/';
        $this->llamar('POST', $ruta.'codigo-actual', ['email' => $otro->email], $sesion)
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->llamar('POST', $ruta.'codigo-actual', ['email' => $actor->email], $sesion)
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $solicitud = ['email' => strtoupper($destino)];
        $this->llamar('POST', $ruta.'codigo', $solicitud, $sesion)
            ->assertUnprocessable()->assertJsonValidationErrors('codigo_actual');
        $this->llamar('POST', $ruta.'codigo-actual', $solicitud, $sesion)->assertNoContent(202);
        $codigoActual = $this->procesarCodigo($actor->email, 'cambio-correo', 'Autoriza el cambio de tu correo | MasterExpress');
        // El primer código autoriza esa dirección y no otra.
        $this->llamar('POST', $ruta.'codigo', ['email' => 'otra.direccion@example.invalid', 'codigo_actual' => $codigoActual], $sesion)
            ->assertUnprocessable()->assertJsonValidationErrors('codigo_actual');
        $this->llamar('POST', $ruta.'codigo', $solicitud + ['codigo_actual' => $codigoActual], $sesion)
            ->assertNoContent(202);
        $codigo = $this->procesarCodigo($destino, 'cambio-correo');
        $this->assertSame($actor->email, $actor->fresh()->email);
        $datos = ['email' => $destino, 'codigo' => $codigo];
        $this->llamar('POST', $ruta.'confirmacion', $datos, $segunda)->assertUnprocessable()->assertJsonValidationErrors('codigo');
        $this->llamar('POST', $ruta.'confirmacion', $datos, $this->ingresar($otro))->assertUnprocessable()->assertJsonValidationErrors('codigo');
        $incorrecto = $codigo === '000000' ? '111111' : '000000';
        $this->llamar('POST', $ruta.'confirmacion', array_replace($datos, ['codigo' => $incorrecto]), $sesion)
            ->assertUnprocessable()->assertJsonValidationErrors('codigo');
        $this->assertDatabaseHas('desafios_de_registro', ['intentos' => 1, 'estado' => 'pendiente']);
        $renovada = $this->llamar('POST', $ruta.'confirmacion', $datos, $sesion)->assertNoContent();
        $this->llamar('GET', '/api/mi-sesion', [], $renovada)->assertOk()->assertJsonPath('data.correo', $destino);
        $this->llamar('GET', '/api/mi-sesion', [], $segunda)->assertUnauthorized();
        $aviso = $this->procesarAviso();
        $this->assertSame([$actor->email, 'Tu cuenta ya no usa este correo | MasterExpress'], [$aviso->getTo()[0]->getAddress(), $aviso->getSubject()]);
        $this->assertStringNotContainsString($destino, $aviso->getTextBody());
        $this->assertDatabaseHas('eventos_de_cuenta', ['actor_id' => $actor->id, 'cuenta_id' => $actor->id, 'accion' => 'cambiar-correo']);
        $actor->refresh();
        $this->assertSame($destino, $actor->email);
        $this->assertNotNull($actor->email_verified_at);
        $this->assertSame(['administrador'], $actor->codigosDeAcceso());
        $this->llamar('POST', $ruta.'confirmacion', $datos, $this->ingresar($actor))->assertUnprocessable();
    }

    public function test_el_graduando_cambia_correo_y_contrasena_sin_saber_si_otro_correo_tiene_cuenta(): void
    {
        $actor = $this->cuenta(['graduando'], 'graduando.original@example.invalid');
        $otro = $this->cuenta(['administrador'], 'ocupado@example.invalid');
        $sesion = $this->ingresar($actor);
        $ruta = '/api/mi-perfil/correo/';
        $pedir = function (string $correo) use ($actor, $ruta, &$sesion): TestResponse {
            $this->llamar('POST', $ruta.'codigo-actual', ['email' => $correo], $sesion)->assertNoContent(202);
            $actual = $this->procesarCodigo($actor->email, 'cambio-correo', 'Autoriza el cambio de tu correo | MasterExpress');

            return $this->llamar('POST', $ruta.'codigo', ['email' => $correo, 'codigo_actual' => $actual], $sesion)->assertNoContent(202);
        };
        $ocupado = $pedir($otro->email);
        $aviso = $this->procesarAviso();
        $this->assertSame([$otro->email, 'Ya tienes cuenta | MasterExpress'], [$aviso->getTo()[0]->getAddress(), $aviso->getSubject()]);
        $this->assertSame(0, preg_match('/\b[0-9]{6}\b/', $aviso->getTextBody()));

        $this->travel(2)->minutes();
        $libre = $pedir('graduando.nuevo@example.invalid');
        $this->assertSame($ocupado->getContent(), $libre->getContent());
        $codigo = $this->procesarCodigo('graduando.nuevo@example.invalid', 'cambio-correo');
        $this->llamar('POST', $ruta.'confirmacion', ['email' => $otro->email, 'codigo' => $codigo], $sesion)->assertUnprocessable();
        $anterior = $sesion;
        $sesion = $this->llamar('POST', $ruta.'confirmacion', ['email' => 'graduando.nuevo@example.invalid', 'codigo' => $codigo], $sesion)->assertNoContent();
        $this->assertSame('graduando.nuevo@example.invalid', $actor->fresh()->email);
        $this->llamar('GET', '/api/mi-sesion', [], $anterior)->assertUnauthorized();
        $this->assertSame($actor->email, $this->procesarAviso()->getTo()[0]->getAddress());

        $nueva = ['password' => 'otra-clave-ficticia-2026', 'password_confirmation' => 'otra-clave-ficticia-2026'];
        $this->llamar('POST', '/api/mi-perfil/contrasena/codigo', [], $sesion)->assertNoContent(202);
        $codigo = $this->procesarCodigo('graduando.nuevo@example.invalid', 'cambio-correo', 'Tu código para cambiar la contraseña | MasterExpress');
        $this->llamar('POST', '/api/mi-perfil/contrasena', $nueva, $sesion)->assertUnprocessable()->assertJsonValidationErrors('clave.codigo');
        $this->llamar('POST', '/api/mi-perfil/contrasena', $nueva + ['codigo' => $codigo], $sesion)->assertNoContent();
        $this->assertTrue(Hash::check('otra-clave-ficticia-2026', $actor->fresh()->password));
        $this->assertDatabaseHas('eventos_de_cuenta', ['cuenta_id' => $actor->id, 'accion' => 'cambiar-contrasena']);
    }

    #[TestWith([['graduando'], ['graduando', 'institucion']])]
    #[TestWith([['colaborador', 'graduando'], ['colaborador']])]
    public function test_cuenta_verificada_solicita_sin_duplicar_usuario_ni_roles(array $rolesOriginales, array $rolesDeSesion): void
    {
        $correo = 'existente@example.invalid';
        $titular = $rolesOriginales === ['graduando']
            ? $this->registrarGraduando($correo)
            : $this->cuenta($rolesOriginales, $correo);
        $claveOriginal = $titular->password;
        $sesionPublica = $this->sesionNueva();
        $this->enviar('codigo', ['email' => $titular->email], $sesionPublica)
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertDatabaseCount('jobs', 0);
        $this->enviar('representacion', $this->datos(), $sesionPublica)->assertUnauthorized();
        $sinVerificar = $this->cuenta(['colaborador'], 'noverificado@example.invalid', false);
        $this->llamar('POST', self::BASE.'representacion', $this->sinCorreo(), $this->ingresar($sinVerificar))->assertForbidden();

        $sesion = $this->ingresar($titular);
        $this->llamar('GET', '/api/mi-sesion', [], $sesion)->assertOk()
            ->assertJsonPath('data.id', $titular->id)
            ->assertJsonPath('data.roles', $rolesOriginales === ['graduando'] ? ['graduando'] : ['colaborador']);
        $this->llamar('POST', self::BASE.'representacion', $this->datos(['email' => $titular->email, 'user_id' => $titular->id]), $sesion)
            ->assertUnprocessable()->assertJsonValidationErrors('solicitud');
        $alta = $this->llamar('POST', self::BASE.'representacion', $this->sinCorreo([
            'tipo' => 'universidad', 'nit' => '800100200',
        ]), $sesion)->assertCreated();
        $id = $alta->json('data.id');
        $this->llamar('POST', self::BASE.'representacion', $this->sinCorreo([
            'tipo' => 'universidad', 'nit' => '800100200',
        ]), $sesion)->assertCreated()->assertJsonPath('data.id', $id);
        $this->assertSame(1, User::query()->where('email', $titular->email)->count());
        $this->assertEqualsCanonicalizing($rolesOriginales, $titular->roles()->pluck('codigo')->all());
        $this->llamar('GET', '/api/mi-institucion', [], $sesion)->assertForbidden();

        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.existente@example.invalid'));
        $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)->assertOk()
            ->assertJsonPath('data.requiere_activacion', false);
        $mensaje = $this->procesarDecision();
        $this->assertStringNotContainsString('activar-institucion', $mensaje->getTextBody());
        $this->assertStringContainsString('Ya puedes ingresar', $mensaje->getTextBody());
        $titular->refresh();
        $this->assertEqualsCanonicalizing([...$rolesOriginales, 'institucion'], $titular->roles()->pluck('codigo')->all());
        $this->assertSame($claveOriginal, $titular->password);
        $this->llamar('GET', '/api/mi-sesion', [], $sesion)->assertOk()
            ->assertJsonPath('data.id', $titular->id)->assertJsonPath('data.roles', $rolesDeSesion);
        $vinculo = VinculoInstitucional::query()->where('user_id', $titular->id)
            ->where('estado', VinculoInstitucional::ACTIVO)->sole();
        $this->llamar('GET', '/api/mi-institucion', [], $sesion)->assertOk()
            ->assertJsonPath('data.0.id', $vinculo->institucion_id)
            ->assertJsonPath('data.0.sedes.0.id', $vinculo->sede_id);
        if ($rolesOriginales === ['graduando']) {
            $nuevoIngreso = $this->ingresar($titular);
            $this->llamar('GET', '/api/mi-sesion', [], $nuevoIngreso)->assertOk()
                ->assertJsonPath('data.id', $titular->id)->assertJsonPath('data.roles', $rolesDeSesion);
            $this->llamar('GET', '/api/administracion/cuentas', [], $nuevoIngreso)->assertForbidden();
            $this->llamar('POST', '/api/eventos', [], $nuevoIngreso)->assertForbidden();
        }

        $vinculo->forceFill(['estado' => VinculoInstitucional::PENDIENTE])->save();
        $this->llamar('GET', '/api/mi-institucion', [], $sesion)->assertForbidden();
    }

    public function test_rechazo_exige_motivo_y_no_concede_acceso(): void
    {
        $id = $this->solicitudLista('universidad', '900555000', 'rechazo@example.invalid');
        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.rechazo@example.invalid'));
        $this->llamar('POST', self::ADMIN.'/'.$id.'/rechazo', [], $admin)->assertUnprocessable()->assertJsonValidationErrors('motivo');
        $this->llamar('POST', self::ADMIN.'/'.$id.'/rechazo', ['motivo' => 'corto'], $admin)->assertUnprocessable();
        $motivo = 'La documentación de la sede no permite verificar la representación.';
        $this->llamar('POST', self::ADMIN.'/'.$id.'/rechazo', ['motivo' => $motivo], $admin)->assertOk()
            ->assertJsonPath('data.estado', 'rechazada');
        $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)->assertConflict();
        $this->assertDatabaseMissing('users', ['email' => 'rechazo@example.invalid']);
        $this->assertSame(0, VinculoInstitucional::query()->count());
        $mensaje = $this->procesarDecision();
        $this->assertSame('Tu solicitud institucional no fue aprobada', $mensaje->getSubject());
        $this->assertStringContainsString($motivo, $mensaje->getHtmlBody());
        $this->assertStringContainsString($motivo, $mensaje->getTextBody());
        $historial = $this->llamar('GET', self::ADMIN.'/decisiones', [], $admin)->assertOk();
        $this->assertSame($motivo, $historial->json('data.0.motivo'));
        $this->assertSame(
            User::query()->where('email', 'admin.rechazo@example.invalid')->value('id'),
            $historial->json('data.0.administrador.id'),
        );
    }

    public function test_historial_esencial_pagina_y_filtra_sin_exponer_el_destinatario(): void
    {
        $correo = 'historial@example.invalid';
        $this->solicitudLista('colegio', '901010101', $correo);
        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.historial@example.invalid'));
        $colaborador = $this->ingresar($this->cuenta(['colaborador'], 'colaborador.historial@example.invalid'));
        $ruta = '/api/administracion/comunicaciones/historial';
        $this->llamar('GET', $ruta, [], $colaborador)->assertForbidden();

        for ($i = 0; $i < 24; $i++) {
            HistorialCorreo::registrar('recuperacion', 'procesado_local');
        }

        $this->llamar('GET', $ruta, [], $admin)->assertOk()->assertJsonCount(25, 'data')->assertJsonPath('total', 28);
        $pagina = $this->llamar('GET', $ruta.'?page=2', [], $admin)->assertOk()->assertJsonCount(3, 'data');
        $pagina->assertDontSee($correo)->assertJsonMissingPath('data.0.email')->assertJsonMissingPath('data.0.codigo')
            ->assertJsonMissingPath('data.0.token')->assertJsonMissingPath('data.0.enlace');
        $hoy = now('America/Bogota')->toDateString();
        $tipo = 'otp_'.DesafioDeCorreo::INSTITUCION;
        $this->llamar('GET', $ruta.'?tipo='.$tipo.'&estado=completada&desde='.$hoy.'&hasta='.$hoy, [], $admin)
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.estado', 'completada');
        $this->llamar('GET', $ruta.'?estado=desconocido', [], $admin)->assertUnprocessable()->assertJsonValidationErrors('estado');
    }

    public function test_fallo_de_correo_conserva_la_decision_y_el_reintento_no_duplica(): void
    {
        $id = $this->solicitudLista('colegio', '901000111', 'fallo@example.invalid');
        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.fallo@example.invalid'));
        $mailer = Mail::mailer();
        Mail::partialMock()->shouldReceive('mailer')->andReturn($mailer);
        Mail::shouldReceive('send')->once()->andReturnUsing(function (): never {
            throw new UnexpectedResponseException('SECRETO-QA token-privado fallo@example.invalid', 451);
        });
        $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)->assertOk();
        $this->assertSame(0, Artisan::call('queue:work', [
            'connection' => 'database', '--queue' => 'registro-institucion', '--once' => true,
        ]));
        $solicitud = SolicitudInstitucional::query()->find($id);
        $this->assertSame('aprobada', $solicitud->estado);
        $this->assertSame('fallida', $solicitud->notificacion_estado);
        $this->assertSame(SolicitudInstitucional::RECHAZO_SMTP, $solicitud->notificacion_detalle);
        $this->assertSame(1, Institucion::query()->where('nit', '901000111')->count());
        $fallo = DB::table('failed_jobs')->where('queue', 'registro-institucion')->sole();
        $this->assertStringContainsString(SolicitudInstitucional::RECHAZO_SMTP, $fallo->exception);
        $this->assertStringNotContainsString('SECRETO-QA', $fallo->exception);
        $this->assertStringNotContainsString('fallo@example.invalid', $fallo->exception);
        $this->assertStringNotContainsString('fallo@example.invalid', $fallo->payload);

        $solicitud->forceFill(['notificacion_detalle' => SolicitudInstitucional::FALLO_ENTREGA])->save();
        $this->llamar('POST', self::ADMIN.'/'.$id.'/notificacion', [], $admin)->assertConflict();
        $this->assertSame(0, DB::table('jobs')->count());
        $solicitud->forceFill(['notificacion_detalle' => SolicitudInstitucional::SIN_CONEXION])->save();
        $this->assertTrue($solicitud->avisoReintentable());
        $solicitud->forceFill(['notificacion_detalle' => SolicitudInstitucional::RECHAZO_SMTP])->save();

        $this->app->forgetInstance('mail.manager');
        Mail::clearResolvedInstances();
        $this->llamar('POST', self::ADMIN.'/'.$id.'/notificacion', [], $admin)->assertNoContent(202);
        $reenvio = $this->procesarDecision();
        $this->assertStringContainsString('901000111', Institucion::query()->where('nit', '901000111')->sole()->nit);
        $this->assertSame('enviada', $solicitud->refresh()->notificacion_estado);
        $this->assertSame('Tu solicitud institucional fue aprobada', $reenvio->getSubject());
        $this->assertSame(1, Institucion::query()->where('nit', '901000111')->count());
        $this->assertSame(1, VinculoInstitucional::query()->count());
        $this->llamar('POST', self::ADMIN.'/'.$id.'/notificacion', [], $admin)->assertConflict();
        $this->assertSame(0, DB::table('jobs')->count());
    }

    public function test_un_nit_guardado_no_crea_otra_institucion_ni_vincula_sin_decision(): void
    {
        Institucion::query()->forceCreate(['nombre' => 'Colegio San José', 'tipo' => 'colegio', 'nit' => '860000111']);
        $id = $this->solicitudLista('colegio', '860000111', 'repetido@example.invalid');
        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.nit@example.invalid'));
        $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)
            ->assertConflict();
        $this->assertSame('pendiente', SolicitudInstitucional::query()->find($id)->estado);
        $this->assertSame(1, Institucion::query()->where('nit', '860000111')->count());
        $this->assertDatabaseMissing('users', ['email' => 'repetido@example.invalid']);

        // Mismo nombre y NIT distinto: son dos instituciones.
        $primera = $this->solicitudLista('universidad', '700100200', 'una.colegio@example.invalid');
        $segunda = $this->solicitudLista('universidad', '700100300', 'otra.colegio@example.invalid');
        $this->llamar('POST', self::ADMIN.'/'.$primera.'/aprobacion', self::COMPROBADA, $admin)->assertOk();
        $this->llamar('POST', self::ADMIN.'/'.$segunda.'/aprobacion', self::COMPROBADA, $admin)->assertOk();
        $this->assertSame(2, Institucion::query()->where('nombre', 'Colegio San José')->whereIn('nit', ['700100200', '700100300'])->count());
        $this->procesarDecision();
        $this->procesarDecision();
    }

    public function test_otros_roles_no_deciden_y_el_otp_se_reutiliza(): void
    {
        $id = $this->solicitudLista('colegio', '123456789', 'otp@example.invalid');
        $this->llamar('GET', self::ADMIN)->assertUnauthorized();
        foreach (['colaborador', 'graduando'] as $rol) {
            $sesion = $this->ingresar($this->cuenta([$rol], $rol.'.decision@example.invalid'));
            $this->llamar('GET', self::ADMIN, [], $sesion)->assertForbidden();
            $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $sesion)->assertForbidden();
            $this->llamar('GET', self::ADMIN.'/'.$id, [], $sesion)->assertForbidden();
        }
        $vendedor = $this->cuenta(['vendedor'], 'vendedor.decision@example.invalid');
        $this->enviar('login', ['email' => $vendedor->email, 'password' => self::CLAVE], $this->sesionNueva())->assertUnprocessable();

        $sesion = $this->sesionNueva();
        $this->freezeSecond();
        $this->enviar('codigo', ['email' => 'reenvio@example.invalid'], $sesion)->assertNoContent(202);
        $this->procesarCodigo('reenvio@example.invalid');
        $this->travel(59)->seconds();
        $this->enviar('codigo', ['email' => 'reenvio@example.invalid'], $sesion)->assertTooManyRequests()->assertHeader('Retry-After', '1');
        $this->travel(1)->seconds();
        $this->enviar('codigo', ['email' => 'reenvio@example.invalid'], $sesion)->assertNoContent(202);
        $codigo = $this->procesarCodigo('reenvio@example.invalid');
        $falso = $codigo === '000000' ? '111111' : '000000';
        for ($intento = 0; $intento < 5; $intento++) {
            $this->enviar('confirmacion', ['email' => 'reenvio@example.invalid', 'codigo' => $falso], $sesion)
                ->assertUnprocessable();
        }
        $this->enviar('confirmacion', ['email' => 'reenvio@example.invalid', 'codigo' => $codigo], $sesion)
            ->assertTooManyRequests();
    }

    public function test_la_cola_mal_configurada_no_revierte_una_decision_ya_confirmada(): void
    {
        $id = $this->solicitudLista('colegio', '555000111', 'cola@example.invalid');
        $admin = $this->ingresar($this->cuenta(['administrador'], 'admin.cola@example.invalid'));
        Bus::partialMock()->shouldReceive('dispatch')->once()->andThrow(new RuntimeException('cola ficticia'));
        $this->llamar('POST', self::ADMIN.'/'.$id.'/aprobacion', self::COMPROBADA, $admin)->assertOk()
            ->assertJsonPath('data.notificacion.estado', 'pendiente');
        $this->assertSame('aprobada', SolicitudInstitucional::query()->find($id)->estado);
        $this->assertSame(1, Institucion::query()->where('nit', '555000111')->count());
        $this->assertDatabaseCount('jobs', 0);
    }

    #[TestWith(['nit', '900123456-7'])]
    #[TestWith(['cargo', ''])]
    #[TestWith(['ciudad', ''])]
    #[TestWith(['nit', '900-123-1'])]
    #[TestWith(['nit', 'ABC-1'])]
    #[TestWith(['nit', 900123456])]
    #[TestWith(['tipo', 'Colegio'])]
    #[TestWith(['tipo', 'instituto'])]
    #[TestWith(['representante', '123'])]
    #[TestWith(['telefono', '123'])]
    #[TestWith(['razon_social', ''])]
    #[TestWith(['sede', '***'])]
    #[TestWith(['email', 'no-es-correo'])]
    public function test_reglas_de_entrada(string $campo, mixed $valor): void
    {
        $sesion = $this->get('/sanctum/csrf-cookie')->assertNoContent();
        $this->enviar('solicitud', $this->datos([$campo => $valor]), $sesion)->assertUnprocessable();
    }

    private function registrarGraduando(string $correo): User
    {
        $ruta = '/api/registro-graduando/';
        $sesion = $this->sesionNueva();
        $this->llamar('POST', $ruta.'codigo', ['email' => $correo], $sesion)->assertNoContent(202);
        $codigo = $this->procesarCodigo($correo, 'registro-graduando');
        $this->llamar('POST', $ruta.'confirmacion', ['email' => $correo, 'codigo' => $codigo], $sesion)->assertNoContent();
        $this->llamar('POST', $ruta.'cuenta', [
            'email' => $correo, 'nombres' => 'Daniela', 'apellidos' => 'Rincón',
            'telefono' => '3000000000', 'tipo_documento' => 'cedula_ciudadania', 'numero_documento' => '1000000900',
            'mayor_de_edad' => true, 'autoriza_datos' => true, 'version_autorizacion' => AutorizacionDeDatos::VERSION,
            'password' => self::CLAVE, 'password_confirmation' => self::CLAVE,
        ], $sesion)->assertNoContent();

        return User::query()->where('email', $correo)->sole();
    }

    private function solicitudLista(string $tipo, string $nit, string $correo): int
    {
        $sesion = $this->sesionNueva();
        $this->enviar('codigo', ['email' => $correo], $sesion)->assertNoContent(202);
        $codigo = $this->procesarCodigo($correo);
        $this->enviar('confirmacion', ['email' => $correo, 'codigo' => $codigo], $sesion)->assertNoContent();
        $alta = $this->enviar('solicitud', $this->datos([
            'tipo' => $tipo, 'nit' => $nit, 'email' => $correo,
        ]), $sesion)->assertCreated();

        return $alta->json('data.id');
    }

    private function sinCorreo(array $reemplazos = []): array
    {
        $datos = $this->datos($reemplazos);
        unset($datos['email']);

        return $datos;
    }

    private function datos(array $reemplazos = []): array
    {
        return $reemplazos + [
            'tipo' => 'colegio',
            'razon_social' => 'Colegio San José',
            'nit' => '0900123456-8',
            'sede' => 'Sede Norte',
            'representante' => 'María-José D’Ávila',
            'email' => self::CORREO,
            'telefono' => '+57 (601) 555-0100',
            'cargo' => 'Secretaria',
            'ciudad' => 'Bogotá',
        ];
    }

    private function cuenta(array $roles, string $correo, bool $verificado = true): User
    {
        $usuario = User::factory()->create([
            'name' => 'Persona ficticia',
            'email' => $correo,
            'password' => self::CLAVE,
            'email_verified_at' => $verificado ? now() : null,
        ]);
        $usuario->roles()->attach(Rol::query()->whereIn('codigo', $roles)->pluck('id'));

        return $usuario->refresh();
    }

    private function sesionNueva(): TestResponse
    {
        $this->reiniciarPeticion();

        return $this->call('GET', 'http://127.0.0.1:8000/sanctum/csrf-cookie', [], [], [], [
            'HTTP_ORIGIN' => self::ORIGEN,
            'HTTP_ACCEPT' => 'application/json',
        ])->assertNoContent();
    }

    private function ingresar(User $usuario): TestResponse
    {
        $csrf = $this->sesionNueva();
        $respuesta = $this->enviar('login', ['email' => $usuario->email, 'password' => self::CLAVE], $csrf);
        $respuesta->assertNoContent();

        return $respuesta;
    }

    private function enviar(string $paso, array $datos, TestResponse $sesion, string $ip = '127.0.0.1'): TestResponse
    {
        $ruta = match ($paso) {
            'login' => '/login',
            'activacion' => self::BASE.'activacion',
            default => self::BASE.$paso,
        };

        return $this->llamar('POST', $ruta, $datos, $sesion, $ip);
    }

    private function reiniciarPeticion(): void
    {
        Auth::forgetGuards();
        $this->app->forgetInstance('auth.driver');
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');
        $this->app['cookie']->flushQueuedCookies();
    }

    private function llamar(string $metodo, string $ruta, array $datos = [], ?TestResponse $sesion = null, string $ip = '127.0.0.1'): TestResponse
    {
        $this->reiniciarPeticion();
        $cookies = [];
        $servidor = [
            'HTTP_ORIGIN' => self::ORIGEN,
            'HTTP_ACCEPT' => 'application/json',
            'CONTENT_TYPE' => 'application/json',
            'REMOTE_ADDR' => $ip,
        ];
        if ($sesion) {
            $cookie = config('session.cookie');
            $cookies[$cookie] = $sesion->getCookie($cookie, false)->getValue();
            $servidor['HTTP_X_XSRF_TOKEN'] = $sesion->getCookie('XSRF-TOKEN', false)->getValue();
        }

        $respuesta = $this->call($metodo, 'http://127.0.0.1:8000'.$ruta, [], $cookies, [], $servidor, $datos === [] && $metodo === 'GET'
            ? null : json_encode($datos, JSON_THROW_ON_ERROR));
        if (in_array($ruta, [self::BASE.'solicitud', self::BASE.'representacion'], true) && $respuesta->status() === 201
            && DB::table('jobs')->count() > 0) {
            $this->procesarRecepcion($respuesta);
        }

        return $respuesta;
    }

    private function procesarAviso(): Email
    {
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        Artisan::call('queue:work', ['connection' => 'database', '--queue' => 'cambio-correo', '--once' => true]);

        return $transporte->messages()->sole()->getOriginalMessage();
    }

    private function procesarCodigo(string $correo = self::CORREO, string $cola = 'registro-institucion', ?string $asunto = null): string
    {
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        $this->assertSame(0, Artisan::call('queue:work', [
            'connection' => 'database', '--queue' => $cola, '--once' => true,
        ]));
        $mensajes = $transporte->messages();
        $this->assertCount(1, $mensajes, Artisan::output().' jobs='.DB::table('jobs')->count().' failed='.DB::table('failed_jobs')->count());
        $mensaje = $mensajes->sole()->getOriginalMessage();
        $this->assertSame($correo, $mensaje->getTo()[0]->getAddress());
        $this->assertSame($asunto ?? match ($cola) {
            'registro-institucion' => 'Tu código institucional | MasterExpress',
            'cambio-correo' => 'Confirma tu nuevo correo | MasterExpress',
            default => 'Tu código de verificación | MasterExpress',
        }, $mensaje->getSubject());
        $this->assertSame(1, preg_match('/\b[0-9]{6}\b/', $mensaje->getTextBody(), $codigo));

        return $codigo[0];
    }

    /** El correo de recepción lleva el enlace para consultar el estado. */
    private function procesarRecepcion(TestResponse $alta): void
    {
        $mensaje = $this->procesarDecision();
        $this->assertSame('Recibimos tu solicitud | MasterExpress', $mensaje->getSubject());
        $this->assertStringContainsString('estado-solicitud#solicitud='.$alta->json('data.id').'&clave='.$alta->json('data.clave'), $mensaje->getTextBody());
    }

    private function procesarDecision(): Email
    {
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        $this->assertSame(0, Artisan::call('queue:work', [
            'connection' => 'database', '--queue' => 'registro-institucion', '--once' => true,
        ]));

        return $transporte->messages()->sole()->getOriginalMessage();
    }
}
