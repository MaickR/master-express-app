<?php

namespace Tests\MySql;

use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use RuntimeException;

/** Etapa 1: NIT, creación por Administración, invitación, unión, accesos, fugas y duplicados. */
class InstitucionBaseTest extends CasoMySql
{
    use EscenarioInstitucion;

    private const string BASE = '/api/administracion/instituciones';

    private const string SOLICITUDES = '/api/administracion/solicitudes-institucionales';

    private const array COMPROBADA = ['comprobacion' => 'Llamé al teléfono publicado por el colegio.'];

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        config(['queue.connections.database.connection' => 'mysql_pruebas', 'mail.default' => 'array']);
        $this->withoutMiddleware(PreventRequestForgery::class);
        $this->admin = $this->cuenta('administrador');
    }

    private function alta(array $cambios = []): array
    {
        return $cambios + ['nombre' => 'Colegio San Ficticio', 'tipo' => 'colegio', 'nit' => '900.123.456-8', 'ciudad' => 'Bogotá',
            'contacto_nombre' => 'Marta Ficticia', 'contacto_dato' => '3000000000', 'sede' => 'Sede Norte', 'operation_id' => $this->uuid()];
    }

    private function solicitud(string $correo, array $cambios = []): SolicitudInstitucional
    {
        $solicitud = new SolicitudInstitucional;
        $solicitud->forceFill($cambios + ['estado' => 'pendiente', 'tipo' => 'colegio', 'razon_social' => 'Gimnasio San Ficticio', 'nit' => '900123456',
            'sede_nombre' => 'Sede Centro', 'representante_nombre' => 'Marta Ficticia', 'cargo' => 'Secretaria', 'ciudad' => 'Medellín', 'email' => $correo,
            'telefono' => '3000000000', 'huella_solicitud' => str_repeat('a', 64), 'reserva_correo' => $correo, 'correo_verificado_en' => now(), 'requiere_activacion' => true])->save();

        return $solicitud;
    }

    private function correo(): string
    {
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        Artisan::call('queue:work', ['connection' => 'database', '--queue' => 'registro-institucion', '--once' => true]);

        return $transporte->messages()->sole()->getOriginalMessage()->getTextBody();
    }

    private function enlace(string $texto): array
    {
        $this->assertSame(1, preg_match('/activar-institucion#(\S+)/', $texto, $partes));
        parse_str($partes[1], $datos);

        return $datos;
    }

    public function test_administracion_crea_sin_registro_y_el_nit_es_uno_solo(): void
    {
        $datos = $this->alta();
        $id = $this->como($this->admin)->postJson(self::BASE, $datos)->assertCreated()
            ->assertJsonPath('data.nit', '900.123.456-8')->assertJsonPath('data.sedes.0.nombre', 'Sede Norte')->json('data.id');
        $this->postJson(self::BASE, $datos)->assertCreated()->assertJsonPath('data.id', $id);
        $this->postJson(self::BASE, ['nombre' => 'Otro'] + $datos)->assertConflict();
        foreach (['900123456', '9001234568', '900123456-8'] as $forma) {
            $this->postJson(self::BASE, $this->alta(['nit' => $forma, 'nombre' => 'Nombre distinto']))->assertConflict()
                ->assertJsonPath('codigo', 'nit_repetido')->assertJsonPath('instituciones.0.id', $id);
        }
        $this->postJson(self::BASE, $this->alta(['nit' => '900123456-7']))->assertUnprocessable()
            ->assertJsonPath('errors', ['institucion.nit' => ['El último número no corresponde. Debería ser 8.']]);
        $this->assertSame(1, Institucion::query()->count());

        // Sin NIT: avisa si ya hay un nombre parecido y deja continuar.
        $sinNit = $this->alta(['nit' => null, 'nombre' => 'COLEGIO SAN FICTICIO']);
        $this->postJson(self::BASE, $sinNit)->assertConflict()->assertJsonPath('codigo', 'nombre_parecido');
        $otra = $this->postJson(self::BASE, ['confirmar_parecida' => true] + $sinNit)->assertCreated()->assertJsonPath('data.nit', null)->json('data.id');
        $this->getJson(self::BASE.'?vista=sin_nit')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $otra);
        $this->getJson(self::BASE.'?vista=sin_cuenta')->assertOk()->assertJsonPath('total', 2)->assertJsonPath('data.0.cuenta', 'sin_cuenta');
        $this->getJson(self::BASE.'?buscar=900.123.456-8')->assertOk()->assertJsonPath('total', 1);

        // Completar el NIT con otro que ya existe se detiene; dos personas editando a la vez, gana la primera.
        $edicion = ['nombre' => 'Colegio San Ficticio', 'tipo' => 'colegio', 'nit' => '900123456', 'ciudad' => 'Bogotá', 'revision' => 1];
        $this->postJson(self::BASE.'/'.$otra, $edicion)->assertConflict()->assertJsonPath('codigo', 'nit_repetido');
        $this->postJson(self::BASE.'/'.$otra, ['nit' => '800197268'] + $edicion)->assertOk()->assertJsonPath('data.nit', '800.197.268-4');
        $this->postJson(self::BASE.'/'.$otra, ['nit' => '800197268'] + $edicion)->assertConflict();
        $this->postJson(self::BASE.'/'.$otra.'/sedes', ['nombre' => 'Sede Sur'])->assertCreated()->assertJsonCount(2, 'data.sedes');
        $this->postJson(self::BASE.'/'.$otra.'/sedes', ['nombre' => ' SEDE SUR '])->assertConflict();
    }

    public function test_otros_roles_no_administran_instituciones(): void
    {
        $institucion = $this->institucion('Colegio Uno', '900123456');
        $vinculo = $this->vinculoDe($this->representante($institucion))->id;
        foreach (['colaborador', 'graduando', 'institucion', 'vendedor', 'finanzas', 'inventario'] as $rol) {
            $this->como($this->cuenta($rol));
            $this->getJson(self::BASE)->assertForbidden();
            $this->postJson(self::BASE, $this->alta())->assertForbidden();
            $this->postJson(self::BASE.'/'.$institucion->id.'/sedes', ['nombre' => 'X'])->assertForbidden();
            $this->postJson(self::BASE.'/'.$institucion->id.'/invitaciones', ['representante' => 'Ana', 'email' => 'a@example.invalid'])->assertForbidden();
            $this->postJson(self::BASE.'/representantes/'.$vinculo.'/suspension', ['motivo' => 'Prueba'])->assertForbidden();
            $this->postJson(self::BASE.'/representantes/'.$vinculo.'/reactivacion')->assertForbidden();
        }
    }

    public function test_la_invitacion_llega_con_los_datos_llenos_y_se_activa_una_vez(): void
    {
        $id = $this->como($this->admin)->postJson(self::BASE, $this->alta())->json('data.id');
        $entrada = ['representante' => 'Marta Ficticia', 'email' => ' MARTA@example.invalid '];
        $this->postJson(self::BASE.'/'.$id.'/invitaciones', $entrada)->assertCreated()
            ->assertJsonPath('data.representantes.0.estado_acceso', 'pendiente_activacion')
            ->assertJsonPath('data.representantes.0.nivel', 'principal');
        $this->postJson(self::BASE.'/'.$id.'/invitaciones', $entrada)->assertConflict();
        $this->postJson(self::BASE.'/'.$id.'/invitaciones', ['representante' => 'Interna', 'email' => $this->admin->email])->assertConflict();
        $texto = $this->correo();
        $this->assertStringContainsString('vence 3 días', $texto);
        $enlace = $this->enlace($texto);
        $this->postJson('/api/registro-institucion/invitacion', $enlace)->assertOk()
            ->assertJsonPath('data.institucion.nit', '900.123.456-8')->assertJsonPath('data.representante', 'Marta Ficticia');
        $this->postJson('/api/registro-institucion/invitacion', ['token' => str_repeat('a', 64)] + $enlace)->assertUnprocessable();
        $clave = ['password' => 'Clave ficticia de QA', 'password_confirmation' => 'Clave ficticia de QA'];
        // El enlace de invitación no sirve para recuperar contraseñas ni la cuenta entra antes de activarse.
        $cuenta = User::query()->where('email', 'marta@example.invalid')->sole();
        $this->assertSame([], $cuenta->codigosDeSesion());
        $this->travel(2)->days();
        $this->postJson('/api/registro-institucion/activacion', $enlace + $clave + ['nombre' => 'Marta Inés Ficticia', 'cargo' => 'Coordinadora'])->assertNoContent();
        $this->postJson('/api/registro-institucion/activacion', $enlace + $clave)->assertUnprocessable();
        $cuenta->refresh();
        $this->assertSame(['institucion'], $cuenta->codigosDeSesion());
        $this->assertSame('Marta Inés Ficticia', $cuenta->name);
        $this->assertSame('Coordinadora', $this->vinculoDe($cuenta)->cargo);
    }

    public function test_un_registro_con_el_mismo_nit_se_compara_y_se_une_campo_por_campo(): void
    {
        $id = $this->como($this->admin)->postJson(self::BASE, $this->alta())->json('data.id');
        $this->programar($this->admin, Institucion::query()->find($id));
        $solicitud = $this->solicitud('marta@example.invalid');
        $ruta = self::SOLICITUDES.'/'.$solicitud->id;
        $detalle = $this->como($this->admin)->getJson($ruta)->assertOk()
            ->assertJsonPath('data.comparacion.mismo_nit.id', $id)->assertJsonPath('data.comparacion.mismo_nit.graduaciones', 1);
        $sede = $detalle->json('data.comparacion.mismo_nit.sedes.0.id');

        $this->postJson($ruta.'/aprobacion', [])->assertUnprocessable();
        $this->postJson($ruta.'/aprobacion', self::COMPROBADA)->assertConflict();
        $union = self::COMPROBADA + ['union' => ['institucion_id' => $id, 'campos' => ['nombre' => 'guardado', 'ciudad' => 'recibido'], 'sede_id' => $sede]];
        $ajena = $this->institucion('Colegio Ajeno', '800197268');
        $this->postJson($ruta.'/aprobacion', array_replace_recursive($union, ['union' => ['institucion_id' => $ajena->id]]))->assertConflict();
        $this->postJson($ruta.'/aprobacion', $union)->assertOk()->assertJsonPath('data.institucion_id', $id);
        $this->postJson($ruta.'/aprobacion', $union)->assertConflict();
        $institucion = Institucion::query()->find($id);
        $this->assertSame(['Colegio San Ficticio', 'Medellín'], [$institucion->nombre, $institucion->ciudad]);
        $this->assertSame(1, $institucion->sedes()->count());

        // La segunda persona entra a la misma institución, como Apoyo de su sede.
        $segunda = $this->solicitud('luis@example.invalid');
        $this->postJson(self::SOLICITUDES.'/'.$segunda->id.'/aprobacion', self::COMPROBADA + ['union' => ['institucion_id' => $id]])->assertOk();
        $this->assertSame(1, Institucion::query()->where('nit', '900123456')->count());
        $vinculo = $this->vinculoDe(User::query()->where('email', 'luis@example.invalid')->sole());
        $this->assertSame('apoyo', $vinculo->nivel);
        $this->assertSame(['Sede Centro'], $vinculo->sedesPermitidas()->pluck('nombre')->all());
        $this->assertStringContainsString('Llamé', $segunda->refresh()->comprobacion);
    }

    public function test_un_registro_sin_sede_se_une_a_una_guardada_y_no_crea_otra(): void
    {
        $institucion = $this->institucion('Colegio San Ficticio', '900123456', ['Norte', 'Sur']);
        [$norte, $sur] = $institucion->sedes()->orderBy('id')->pluck('id')->all();
        $aprobar = function (string $correo, array $union) use ($institucion) {
            $solicitud = $this->solicitud($correo, ['sede_nombre' => '']);
            $ruta = self::SOLICITUDES.'/'.$solicitud->id;
            $this->como($this->admin)->getJson($ruta)->assertOk()->assertJsonPath('data.sede_declarada', false);

            return $this->postJson($ruta.'/aprobacion', self::COMPROBADA + ['union' => ['institucion_id' => $institucion->id] + $union])
                ->assertOk()->json('data.sede_id');
        };
        $this->assertSame($norte, $aprobar('uno@example.invalid', []));
        $this->assertSame($sur, $aprobar('dos@example.invalid', ['sede_id' => $sur]));
        $this->assertSame($sur, $aprobar('tres@example.invalid', ['nivel' => 'apoyo', 'sedes' => [$sur]]));
        $this->assertSame(['Norte', 'Sur'], $institucion->sedes()->orderBy('id')->pluck('nombre')->all());

        // Una sede escrita que no existe sí es una decisión expresa: se agrega.
        $otra = $this->solicitud('cuatro@example.invalid', ['sede_nombre' => 'Centro']);
        $this->getJson(self::SOLICITUDES.'/'.$otra->id)->assertJsonPath('data.sede_declarada', true);
        $this->postJson(self::SOLICITUDES.'/'.$otra->id.'/aprobacion', self::COMPROBADA + ['union' => ['institucion_id' => $institucion->id]])->assertOk();
        $this->assertSame(3, $institucion->sedes()->count());
    }

    public function test_quien_se_registra_no_sabe_si_la_institucion_existe_y_sigue_su_solicitud(): void
    {
        $this->institucion('Colegio San Ficticio', '900123456');
        $datos = ['tipo' => 'colegio', 'razon_social' => 'Colegio San Ficticio', 'nit' => '900.123.456-8', 'sede' => '', 'representante' => 'Marta Ficticia',
            'telefono' => '3000000000', 'cargo' => 'Secretaria', 'ciudad' => 'Bogotá'];
        $recibo = $this->como($this->cuenta('graduando'))->postJson('/api/registro-institucion/representacion', $datos)->assertCreated()
            ->assertExactJsonStructure(['data' => ['id', 'estado', 'razon_social', 'creada_en', 'decidida_en', 'motivo', 'falta_activar', 'clave']]);
        $this->assertStringNotContainsStringIgnoringCase('existe', $recibo->content());
        $id = $recibo->json('data.id');
        $consulta = ['solicitud' => $id, 'clave' => $recibo->json('data.clave')];
        $ajena = $this->solicitud('otra@example.invalid');
        $this->postJson('/api/registro-institucion/estado', $consulta)->assertOk()->assertJsonPath('data.estado', 'pendiente');
        $this->postJson('/api/registro-institucion/estado', ['solicitud' => $ajena->id] + $consulta)->assertNotFound();
        $this->postJson('/api/registro-institucion/estado', ['solicitud' => 999999] + $consulta)->assertNotFound();
        $this->como($this->admin)->postJson(self::SOLICITUDES.'/'.$id.'/rechazo', ['motivo' => 'No pudimos comprobar la representación.'])->assertOk();
        $this->postJson('/api/registro-institucion/estado', $consulta)->assertOk()->assertJsonPath('data.motivo', 'No pudimos comprobar la representación.');
    }

    public function test_suspender_corta_en_la_siguiente_peticion_y_reactivar_devuelve_el_acceso(): void
    {
        $institucion = $this->institucion('Colegio Uno', '900123456', ['Norte', 'Sur']);
        $representante = $this->representante($institucion);
        $vinculo = $this->vinculoDe($representante);
        $this->como($representante)->getJson('/api/mi-institucion')->assertOk();
        $this->como($this->admin)->postJson(self::BASE.'/representantes/'.$vinculo->id.'/suspension', [])->assertUnprocessable();
        $this->postJson(self::BASE.'/representantes/'.$vinculo->id.'/suspension', ['motivo' => 'Dejó el colegio'])->assertOk()
            ->assertJsonPath('data.representantes.0.estado_acceso', 'suspendido');
        $this->como($representante)->getJson('/api/mi-institucion')->assertForbidden();
        $this->getJson('/api/graduandos')->assertForbidden();
        config(['app.key' => 'base64:'.base64_encode(random_bytes(32)), 'session.connection' => 'mysql_pruebas', 'sanctum.stateful' => ['127.0.0.1:5188']]);
        $this->getJson('/api/mi-sesion', ['Origin' => 'http://127.0.0.1:5188'])->assertForbidden();
        $this->como($this->admin)->postJson(self::BASE.'/representantes/'.$vinculo->id.'/reactivacion')->assertOk();
        $this->como($representante)->getJson('/api/mi-institucion')->assertOk();
        $this->assertDatabaseHas('eventos_de_cuenta', ['cuenta_id' => $representante->id, 'accion' => 'suspender-acceso']);

        $ajena = $this->institucion('Colegio Dos', '800197268')->sedes()->first();
        $ruta = self::BASE.'/representantes/'.$vinculo->id.'/alcance';
        $this->como($this->admin)->postJson($ruta, ['nivel' => 'apoyo', 'sedes' => [$ajena->id]])->assertConflict();
        $this->postJson($ruta, ['nivel' => 'apoyo', 'sedes' => []])->assertUnprocessable();
        $sur = $institucion->sedes()->where('nombre', 'Sur')->sole();
        $this->postJson($ruta, ['nivel' => 'apoyo', 'sedes' => [$sur->id]])->assertOk()->assertJsonPath('data.representantes.0.sedes.0.nombre', 'Sur');
    }

    public function test_no_repite_graduacion_ni_persona_sin_preguntar(): void
    {
        $institucion = $this->institucion('Colegio Uno', '900123456');
        $primera = $this->programar($this->admin, $institucion);
        $this->crearGraduacion($this->admin, $institucion)->assertConflict()->assertJsonPath('codigo', 'graduacion_repetida')->assertJsonPath('evento.id', $primera->id);
        $segunda = $this->programar($this->admin, $institucion, cambios: ['confirmar_repetida' => true]);

        $persona = fn (array $datos) => $this->como($this->admin)->postJson('/api/graduandos', $datos + ['nombre_completo' => 'Ana Ñáñez', 'operation_id' => $this->uuid()]);
        $ana = $persona(['tipo_documento' => 'TI', 'numero_documento' => '1000200300'])->assertCreated()->json('data.id');
        $persona(['tipo_documento' => 'CC', 'numero_documento' => '1000200300'])->assertConflict()
            ->assertJsonPath('codigo', 'documento_con_otro_tipo')->assertJsonPath('coincidencia.id', $ana);
        $this->assertSame(1, Graduando::query()->where('numero_documento', '1000200300')->count());
        foreach ([['CE', '12345'], ['PA', 'AB12345'], ['PT', '998877']] as [$tipo, $numero]) {
            $persona(['tipo_documento' => $tipo, 'numero_documento' => $numero])->assertCreated();
        }
        $persona(['tipo_documento' => 'CC', 'numero_documento' => 'AB9'])->assertUnprocessable();

        $inscribir = fn ($evento, array $extra = []) => $this->postJson('/api/ceremonias/'.$evento->ceremonias[0]->id.'/registros',
            $extra + ['evento_id' => $evento->id, 'graduando_id' => $ana, 'operation_id' => $this->uuid()]);
        $inscribir($primera)->assertCreated();
        $inscribir($segunda)->assertConflict()->assertJsonPath('codigo', 'otra_ceremonia_ese_dia');
        $inscribir($segunda, ['confirmar_mismo_dia' => true])->assertCreated();
    }

    public function test_un_salon_con_el_mismo_wifi_no_se_bloquea_y_el_correo_conserva_su_limite(): void
    {
        config(['cache.limiter' => 'array']);
        for ($numero = 0; $numero < 40; $numero++) {
            $this->postJson('/api/registro-graduando/codigo', ['email' => "alumno{$numero}@example.invalid"])->assertStatus(202);
        }
        for ($intento = 0; $intento < 2; $intento++) {
            $this->travel(61)->seconds();
            $this->postJson('/api/registro-graduando/codigo', ['email' => 'alumno1@example.invalid'])->assertStatus(202);
        }
        $this->travel(61)->seconds();
        $this->postJson('/api/registro-graduando/codigo', ['email' => 'alumno1@example.invalid'])->assertTooManyRequests();
    }

    public function test_la_migracion_del_nit_se_detiene_y_lista_los_repetidos(): void
    {
        $migracion = require database_path('migrations/2026_12_28_000028_normalizar_nit_institucional.php');
        $filas = [];
        foreach (['900123456-7', '9001234567'] as $nit) {
            $filas[$nit] = DB::table('instituciones')->insertGetId(['nombre' => 'Colegio repetido', 'tipo' => 'colegio', 'nit' => $nit]);
        }
        try {
            $migracion->up();
            $this->fail('Debía detenerse.');
        } catch (RuntimeException $error) {
            foreach ($filas as $nit => $id) {
                $this->assertStringContainsString("institución {$id} «Colegio repetido» ({$nit})", $error->getMessage());
            }
        }
        $this->assertSame(['900123456-7', '9001234567'], DB::table('instituciones')->orderBy('id')->pluck('nit')->all());
        DB::table('instituciones')->where('id', $filas['9001234567'])->update(['nit' => '800197268-4']);
        $migracion->up();
        $this->assertSame(['900123456', '800197268'], DB::table('instituciones')->orderBy('id')->pluck('nit')->all());
    }
}
