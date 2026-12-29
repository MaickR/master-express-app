<?php

namespace Tests\MySql;

use App\Models\BusquedaGraduacion;
use App\Models\Graduando;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoGraduando;
use App\Servicios\AutorizacionDeDatos;
use Illuminate\Support\Facades\DB;

class UnionGraduandosTest extends CasoMySql
{
    use EscenarioInstitucion;

    private const array BUSQUEDA = ['institucion' => 'Colegio Los Robles', 'ciudad' => 'Bogotá', 'programa' => '11 B', 'tipo_documento' => 'tarjeta_identidad', 'numero_documento' => '1000000415'];

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cache.default' => 'array', 'cache.limiter' => 'array']);
        $this->admin = $this->cuenta('administrador');
    }

    public function test_mismo_documento_y_correo_se_une_sola_y_queda_como_automatica(): void
    {
        $persona = $this->graduando();
        $cuenta = $this->estudiante();
        $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);

        $union = VinculoGraduando::query()->sole();
        $this->assertSame([$cuenta->id, $persona->id, null, 'automatica', 'activo'], [$union->user_id, $union->graduando_id, $union->decidido_por, $union->origen, $union->estado]);
        $this->assertDatabaseHas('auditoria_vinculos_graduandos', ['vinculo_id' => $union->id, 'accion' => 'automatico', 'actor_id' => null]);
        $this->getJson('/api/mi-graduacion')->assertOk()->assertJsonPath('data.union', 'unida');
        $this->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertConflict();
        $this->como($this->admin)->getJson('/api/administracion/vinculos-graduandos/por-unir')->assertOk()
            ->assertJsonPath('unidas_solas_hoy', 1)->assertJsonPath('total', 0);
        $this->getJson('/api/administracion/actividad?modulo=vinculos')->assertOk()->assertJsonPath('data.0.accion', 'automatico')->assertJsonPath('data.0.actor', null);
    }

    public function test_lo_que_coincide_a_medias_pasa_a_administracion_y_la_persona_recibe_la_misma_respuesta(): void
    {
        $casos = [
            'correo_distinto' => fn () => $this->graduando(['correo' => 'mama@example.invalid']),
            'sin_correo' => fn () => $this->graduando(['correo' => null]),
            'otro_tipo' => fn () => $this->graduando(['tipo_documento' => 'CC']),
            'documento_distinto' => fn () => $this->graduando(['numero_documento' => '999']),
            'sin_documento' => fn () => $this->graduando(['tipo_documento' => null, 'numero_documento' => null]),
        ];
        $nadie = null;
        foreach ([null, ...array_keys($casos)] as $motivo) {
            DB::beginTransaction();
            if ($motivo !== null) {
                $casos[$motivo]();
            }
            $cuenta = $this->estudiante();
            $respuesta = $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202)->getContent();
            $portal = $this->getJson('/api/mi-graduacion')->assertOk()->assertJsonPath('data.union', 'en_revision')->assertJsonPath('data.ceremonias', []);
            $nadie ??= $respuesta;
            $this->assertSame($nadie, $respuesta, (string) $motivo);
            $this->assertSame(['autorizacion', 'busqueda', 'ceremonias', 'cuenta', 'union'], collect($portal->json('data'))->keys()->sort()->values()->all());
            $this->assertDatabaseCount('vinculos_de_graduandos', 0);
            $this->como($this->admin);
            if ($motivo === null) {
                $this->getJson('/api/administracion/vinculos-graduandos/por-unir?vista=en_espera')->assertJsonPath('total', 1)->assertJsonPath('data.0.busqueda.institucion', 'Colegio Los Robles')->assertJsonPath('data.0.posibles', []);
            } else {
                $this->getJson('/api/administracion/vinculos-graduandos/por-unir')->assertJsonPath('total', 1)->assertJsonPath('data.0.posibles.0.motivos', [$motivo])
                    ->assertJsonPath('data.0.cuenta.numero_documento', '1000000415')->assertJsonPath('conteos', ['por_unir' => 1, 'en_espera' => 0]);
            }
            DB::rollBack();
        }
    }

    public function test_tarjeta_y_cedula_con_el_mismo_numero_no_se_unen_solas_y_solo_administracion_junta_las_dos_fichas(): void
    {
        $tarjeta = $this->graduando();
        $cedula = $this->graduando(['tipo_documento' => 'CC']);
        $otra = $this->graduando(['numero_documento' => '555', 'correo' => 'otra@example.invalid']);
        $cuenta = $this->estudiante();
        $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $this->assertDatabaseCount('vinculos_de_graduandos', 0);

        $this->como($this->admin);
        $ruta = '/api/administracion/vinculos-graduandos';
        $this->getJson($ruta.'/por-unir')->assertJsonPath('total', 1)->assertJsonPath('data.0.posibles.0.motivos', ['doble'])->assertJsonPath('data.0.posibles.1.motivos', ['otro_tipo', 'doble']);
        $this->postJson($ruta, ['graduando_id' => $tarjeta->id, 'cuenta_id' => $cuenta->id])->assertCreated();
        $this->getJson($ruta.'/por-unir')->assertJsonPath('total', 1)->assertJsonPath('data.0.posibles.0.motivos', ['repetida', 'otro_tipo']);
        $this->postJson($ruta, ['graduando_id' => $otra->id, 'cuenta_id' => $cuenta->id])->assertConflict();
        $this->postJson($ruta, ['graduando_id' => $cedula->id, 'cuenta_id' => $cuenta->id])->assertCreated();
        $this->getJson($ruta.'/por-unir')->assertJsonPath('total', 0);
        $this->assertSame(2, VinculoGraduando::query()->where('user_id', $cuenta->id)->where('estado', 'activo')->count());
    }

    public function test_un_par_retirado_no_se_une_solo_pero_administracion_si_puede(): void
    {
        $persona = $this->graduando();
        $cuenta = $this->estudiante();
        $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $ruta = '/api/administracion/vinculos-graduandos';
        $this->como($this->admin)->postJson($ruta.'/'.VinculoGraduando::query()->value('id').'/anulacion', ['motivo' => 'Se unió a la persona equivocada.'])->assertOk();

        $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $persona->forceFill(['correo' => null])->save();
        $persona->forceFill(['correo' => $cuenta->email])->save();
        $this->assertSame(0, VinculoGraduando::query()->where('estado', 'activo')->count());
        $this->como($this->admin)->getJson($ruta.'/por-unir')->assertJsonPath('data.0.posibles.0.motivos', ['retirado'])->assertJsonPath('coinciden', 0);
        $this->postJson($ruta, ['graduando_id' => $persona->id, 'cuenta_id' => $cuenta->id])->assertCreated();
        $this->assertSame(['anulado', 'activo'], VinculoGraduando::query()->orderBy('id')->pluck('estado')->all());
        $this->assertDatabaseCount('auditoria_vinculos_graduandos', 3);
    }

    public function test_guardar_el_listado_o_corregir_los_datos_une_a_quien_esperaba(): void
    {
        $colegio = $this->institucion('Colegio Los Robles', '900000001');
        $evento = $this->programar($this->admin, $colegio);
        $cuenta = $this->estudiante();
        $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $fila = ['nombres' => 'Valentina', 'apellidos' => 'Soto Ríos', 'programa' => '11 B', 'tipo_documento' => 'TI', 'numero_documento' => '1000000415', 'correo' => $cuenta->email, 'telefono' => null];
        $this->como($this->representante($colegio))->postJson("/api/mi-institucion/{$colegio->id}/ceremonias/{$evento->ceremonias[0]->id}/listado", [
            'filas' => [$fila], 'operation_id' => $this->uuid(), 'autorizacion' => true,
        ])->assertSuccessful();
        $this->como($cuenta)->getJson('/api/mi-graduacion')->assertJsonPath('data.union', 'unida')->assertJsonPath('data.ceremonias.0.hora', '09:00')
            ->assertJsonPath('data.ceremonias.0.lugar', 'Auditorio Central')->assertJsonPath('data.ceremonias.0.dias', 30)->assertJsonPath('data.ceremonias.0.estado', 'por_venir');

        $otra = $this->estudiante('otra@example.invalid', '777');
        $persona = $this->graduando(['numero_documento' => '777', 'correo' => 'mal@example.invalid']);
        $this->como($this->admin)->postJson('/api/graduandos/'.$persona->id, ['nombre_completo' => $persona->nombre_completo, 'tipo_documento' => 'TI', 'numero_documento' => '777',
            'correo' => $otra->email, 'telefono' => null, 'revision' => 1])->assertOk();
        $this->assertDatabaseHas('vinculos_de_graduandos', ['user_id' => $otra->id, 'graduando_id' => $persona->id, 'origen' => 'automatica']);
    }

    public function test_no_es_la_misma_persona_y_unir_las_que_coinciden(): void
    {
        $parecida = $this->graduando(['correo' => 'mama@example.invalid']);
        $cuenta = $this->estudiante();
        $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $ruta = '/api/administracion/vinculos-graduandos';
        $par = ['graduando_id' => $parecida->id, 'cuenta_id' => $cuenta->id];
        foreach (['vendedor', 'finanzas', 'graduando'] as $rol) {
            $this->como($this->cuenta($rol))->postJson($ruta.'/descartes', $par)->assertForbidden();
            $this->getJson($ruta.'/por-unir')->assertForbidden();
            $this->postJson($ruta.'/coincidencias', ['cantidad' => 1])->assertForbidden();
        }
        $this->como($this->admin)->postJson($ruta.'/descartes', $par)->assertOk();
        $this->postJson($ruta.'/descartes', $par)->assertOk();
        $this->getJson($ruta.'/por-unir')->assertJsonPath('conteos', ['por_unir' => 0, 'en_espera' => 1]);
        $this->como($cuenta)->getJson('/api/mi-graduacion')->assertJsonPath('data.union', 'por_corregir');
        $parecida->forceFill(['correo' => $cuenta->email])->save();
        $this->assertDatabaseCount('vinculos_de_graduandos', 0);

        // Dos cuentas anteriores a la unión automática: coinciden en todo y nunca se compararon.
        foreach (['801', '802'] as $numero) {
            DB::table('graduandos')->insert(['nombre_completo' => 'Persona '.$numero, 'tipo_documento' => 'TI', 'numero_documento' => $numero, 'correo' => $numero.'@example.invalid', 'created_at' => now(), 'updated_at' => now()]);
            $this->estudiante($numero.'@example.invalid', $numero);
        }
        $this->como($this->admin)->getJson($ruta.'/por-unir')->assertJsonPath('coinciden', 2);
        $this->postJson($ruta.'/coincidencias', ['cantidad' => 1])->assertConflict()->assertJsonPath('codigo', 'cantidad_cambio')->assertJsonPath('cantidad', 2);
        $this->postJson($ruta.'/coincidencias', ['cantidad' => 2])->assertOk()->assertExactJson(['unidas' => 2, 'sin_unir' => 0]);
        $this->assertSame(2, VinculoGraduando::query()->where('decidido_por', $this->admin->id)->where('origen', 'administracion')->count());
    }

    public function test_avisa_correos_repetidos_y_una_segunda_cuenta_para_el_mismo_graduando(): void
    {
        $primera = $this->graduando();
        $this->graduando(['numero_documento' => '222']);
        $ruta = '/api/administracion/vinculos-graduandos';
        $this->como($this->admin)->getJson($ruta.'/por-unir')->assertJsonPath('correos_repetidos.total', 1)->assertJsonCount(2, 'correos_repetidos.grupos.0.personas');
        $duena = $this->estudiante();
        $this->como($duena)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $this->assertDatabaseHas('vinculos_de_graduandos', ['user_id' => $duena->id, 'graduando_id' => $primera->id]);

        $intrusa = $this->estudiante('compa@example.invalid');
        $this->como($intrusa)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $this->getJson('/api/mi-graduacion')->assertJsonPath('data.union', 'en_revision');
        $caso = $this->como($this->admin)->getJson($ruta.'/por-unir')->assertJsonPath('data.0.cuenta.id', $intrusa->id)->json('data.0.posibles.0');
        $this->assertSame(['ya_unido', 'correo_distinto'], $caso['motivos']);
        $this->assertSame($duena->email, $caso['otra_cuenta']['email']);
        $this->postJson($ruta, ['graduando_id' => $primera->id, 'cuenta_id' => $intrusa->id])->assertConflict();
    }

    public function test_una_cuenta_anterior_acepta_la_autorizacion_antes_de_ver_su_graduacion(): void
    {
        $this->graduando();
        $cuenta = $this->estudiante(autorizada: false, documento: null);
        $this->como($cuenta)->getJson('/api/mi-graduacion')->assertOk()->assertJsonPath('data.autorizacion.pendiente', true)
            ->assertJsonPath('data.autorizacion.falta_documento', true)->assertJsonPath('data.ceremonias', []);
        $this->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertConflict()->assertJsonPath('codigo', 'autorizacion_pendiente');
        $datos = ['mayor_de_edad' => false, 'acudiente_nombre' => 'Rosa Ríos', 'acudiente_celular' => '300 000 0002', 'autoriza_datos' => true, 'version_autorizacion' => AutorizacionDeDatos::VERSION];
        $this->postJson('/api/mi-graduacion/autorizacion', $datos)->assertUnprocessable()->assertJsonValidationErrors(['tipo_documento', 'numero_documento']);
        $datos += ['tipo_documento' => 'tarjeta_identidad', 'numero_documento' => '1000000415'];
        $this->postJson('/api/mi-graduacion/autorizacion', ['autoriza_datos' => false] + $datos)->assertUnprocessable();
        $this->postJson('/api/mi-graduacion/autorizacion', ['acudiente_nombre' => null] + $datos)->assertUnprocessable();
        $this->postJson('/api/mi-graduacion/autorizacion', $datos)->assertOk();
        $this->como($cuenta)->getJson('/api/mi-graduacion')->assertJsonPath('data.autorizacion.pendiente', false)->assertJsonPath('data.union', 'unida')->assertJsonPath('data.cuenta.acudiente', 'Rosa Ríos');
        // El documento ya no se cambia por esta vía.
        $this->postJson('/api/mi-graduacion/autorizacion', ['numero_documento' => '5'] + $datos)->assertOk();
        $this->assertSame('1000000415', $cuenta->fresh()->numero_documento);
        foreach (['administrador', 'vendedor', 'institucion'] as $rol) {
            $this->como($this->cuenta($rol))->getJson('/api/mi-graduacion')->assertForbidden();
        }
        $this->assertSame(0, BusquedaGraduacion::query()->count());
        $this->assertSame(0, Registro::query()->count());
    }

    public function test_un_cambio_de_hora_se_avisa_hasta_tocar_entendido_y_solo_en_la_cuenta_de_quien_lo_vio(): void
    {
        $colegio = $this->institucion('Colegio Los Robles', '900000001');
        $evento = $this->programar($this->admin, $colegio);
        $persona = $this->graduando();
        $registro = Registro::query()->forceCreate(['graduando_id' => $persona->id, 'ceremonia_id' => $evento->ceremonias[0]->id, 'programa_academico' => '11 B', 'actor_id' => $this->admin->id, 'operation_id' => $this->uuid(), 'huella_solicitud' => str_repeat('a', 64)]);
        $cuenta = $this->estudiante();
        $this->como($cuenta)->postJson('/api/mi-graduacion/busqueda', self::BUSQUEDA)->assertStatus(202);
        $this->getJson('/api/mi-graduacion')->assertJsonPath('data.ceremonias.0.cambio', null);
        $evento->ceremonias[0]->forceFill(['hora' => '10:00'])->save();

        $cambio = $this->getJson('/api/mi-graduacion')->assertJsonPath('data.ceremonias.0.cambio.campos', [['campo' => 'hora', 'antes' => '09:00', 'ahora' => '10:00']])->json('data.ceremonias.0.cambio');
        $ruta = "/api/mi-graduacion/ceremonias/{$registro->id}/entendido";
        $ajena = $this->estudiante('otra@example.invalid', '777');
        $negada = $this->como($ajena)->postJson($ruta, ['huella' => $cambio['huella']])->assertNotFound()->json('message');
        $this->assertSame($negada, $this->postJson('/api/mi-graduacion/ceremonias/999999/entendido', ['huella' => $cambio['huella']])->assertNotFound()->json('message'));

        $evento->ceremonias[0]->forceFill(['hora' => '11:00'])->save();
        $this->como($cuenta)->postJson($ruta, ['huella' => $cambio['huella']])->assertConflict();
        $huella = $this->getJson('/api/mi-graduacion')->json('data.ceremonias.0.cambio.huella');
        $this->postJson($ruta, ['huella' => $huella])->assertOk();
        $this->postJson($ruta, ['huella' => $huella])->assertOk();
        $this->getJson('/api/mi-graduacion')->assertJsonPath('data.ceremonias.0.cambio', null);
    }

    private function graduando(array $cambios = []): Graduando
    {
        return Graduando::query()->forceCreate($cambios + [
            'nombre_completo' => 'Valentina Soto Ríos', 'tipo_documento' => 'TI', 'numero_documento' => '1000000415', 'correo' => 'valentina@example.invalid',
        ])->refresh();
    }

    private function estudiante(string $correo = 'valentina@example.invalid', ?string $documento = '1000000415', bool $autorizada = true): User
    {
        $cuenta = $this->cuenta('graduando', $correo, ['name' => 'Valentina Soto Rios']);
        $cuenta->forceFill(['tipo_documento' => $documento === null ? null : 'tarjeta_identidad', 'numero_documento' => $documento, 'telefono' => '3000000000'])->save();
        if ($autorizada) {
            AutorizacionDeDatos::guardar($cuenta, ['mayor_de_edad' => true]);
        }

        return $cuenta->refresh();
    }
}
