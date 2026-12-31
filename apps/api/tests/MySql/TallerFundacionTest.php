<?php

namespace Tests\MySql;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use App\Servicios\ClaveDeInscripcion;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TallerFundacionTest extends CasoMySql
{
    protected array $tablas = [
        'users', 'roles', 'rol_user', 'instituciones', 'sedes', 'eventos', 'ceremonias',
        'graduandos', 'registros', 'concesiones_taller', 'guias_rol',
    ];

    public function test_el_cliente_anterior_no_recibe_inventario_y_el_vigente_si(): void
    {
        $taller = $this->cuenta('taller.exclusivo@example.invalid', 'inventario');
        $mixta = $this->cuenta('taller.mixta@example.invalid', 'administrador', 'inventario');
        $this->actingAs($taller, 'web');

        $this->getJson('/api/mi-sesion')->assertForbidden()
            ->assertJsonPath('message', 'Actualiza MasterExpress Control para entrar a Taller.');
        $this->assertAuthenticated();
        $this->conContrato()->getJson('/api/mi-sesion')->assertOk()
            ->assertJsonPath('data.roles', ['inventario']);

        $this->actingAs($mixta, 'web');
        $anterior = $this->sinContrato()->getJson('/api/mi-sesion')->assertOk();
        $this->assertNotContains('inventario', $anterior->json('data.roles'));
        $this->assertContains('administrador', $anterior->json('data.roles'));
        $this->conContrato()->getJson('/api/mi-sesion')->assertOk()
            ->assertJsonPath('data.roles', ['administrador', 'inventario']);
    }

    public function test_login_de_taller_exige_el_cliente_vigente_y_rechaza_cuentas_bloqueadas(): void
    {
        $taller = $this->cuenta('ingreso.taller@example.invalid', 'inventario');
        $this->postJson('/login', ['email' => $taller->email, 'password' => 'Clave-taller-12'])->assertUnprocessable();
        $this->conContrato()->postJson('/login', ['email' => $taller->email, 'password' => 'Clave-taller-12'])->assertNoContent();
        $this->postJson('/logout')->assertNoContent();

        $suspendida = $this->cuenta('suspendida.taller@example.invalid', 'inventario');
        $suspendida->forceFill(['activa' => false])->save();
        $this->conContrato()->postJson('/login', ['email' => $suspendida->email, 'password' => 'Clave-taller-12'])->assertUnprocessable();
    }

    public function test_la_revocacion_de_sesion_cierra_el_panel(): void
    {
        config(['sanctum.stateful' => ['127.0.0.1:5173']]);
        $revocada = $this->cuenta('revocada.taller@example.invalid', 'inventario');
        $revocada->forceFill(['version_sesion' => 1])->save();
        $this->actingAs($revocada->fresh(), 'web');
        $this->conContrato()->getJson('/api/taller/panel', [
            'Origin' => 'http://127.0.0.1:5173',
            'Referer' => 'http://127.0.0.1:5173/',
        ])->assertUnauthorized();
    }

    public function test_concesion_aislada_conteos_busqueda_y_homonimos(): void
    {
        $admin = $this->cuenta('admin.taller@example.invalid', 'administrador');
        $varias = $this->cuenta('varias.taller@example.invalid', 'inventario');
        $una = $this->cuenta('una.taller@example.invalid', 'inventario');
        $vacia = $this->cuenta('vacia.taller@example.invalid', 'inventario');
        $vendedor = $this->cuenta('vendedor.taller@example.invalid', 'vendedor');
        $horizonte = Institucion::query()->create(['nombre' => 'Instituto Horizonte', 'tipo' => 'universidad']);
        $norte = Institucion::query()->create(['nombre' => 'Colegio del Norte', 'tipo' => 'colegio']);
        $sede = $horizonte->sedes()->create(['nombre' => 'Sede Norte']);
        $grande = $this->ceremonia($horizonte, $admin, '2099-04-17', 'Ceremonia de la mañana', $sede->id, 'Auditorio Central', 45);
        $vaciaCeremonia = $this->ceremonia($horizonte, $admin, '2099-05-02', 'Ceremonia sin inscritos', $sede->id, 'Salón menor', null);
        $historica = $this->ceremonia($horizonte, $admin, '2020-01-15', 'Ceremonia histórica', $sede->id, 'Salón antiguo', null);
        $cancelada = $this->ceremonia($norte, $admin, '2099-06-01', 'Ceremonia cancelada', null, 'Patio', null);
        $cancelada->evento->forceFill(['cancelado_en' => now(), 'cancelado_por' => $admin->id])->save();
        $ajena = $this->ceremonia($norte, $admin, '2099-07-01', 'Ceremonia ajena', null, 'Aula 2', null);

        for ($indice = 1; $indice <= 42; $indice++) {
            if ($indice === 1) {
                $this->inscribir($grande, 'Ana Ruiz', 'Medicina');
            } elseif ($indice === 2) {
                $this->inscribir($grande, 'Ana Ruiz', 'Derecho');
            } elseif ($indice === 3 || $indice === 4) {
                $this->inscribir($grande, 'Luis Gómez', null);
            } elseif ($indice === 5) {
                $this->inscribir($grande, 'Marta Soler', null);
            } else {
                $this->inscribir($grande, sprintf('Persona %02d', $indice), 'Programa '.$indice);
            }
        }
        $this->inscribir($grande, 'Alta tardía', 'Programa tardío', provisional: true);

        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $varias->id,
            'ceremonias' => [$grande->id, $vaciaCeremonia->id, $historica->id, $cancelada->id],
        ])->assertOk()->assertJsonCount(4, 'concedidas');
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $varias->id, 'ceremonias' => [$grande->id],
        ])->assertOk()->assertJsonCount(0, 'concedidas')->assertJsonCount(1, 'ya_autorizadas');
        $this->assertSame(1, DB::table('concesiones_taller')->where('cuenta_id', $varias->id)->where('ceremonia_id', $grande->id)->where('marca_vigente', 1)->count());
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $una->id, 'ceremonias' => [$vaciaCeremonia->id],
        ])->assertOk();
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $vacia->id, 'ceremonias' => [999999],
        ])->assertUnprocessable();
        $suspendida = $this->cuenta('bloqueada.taller@example.invalid', 'inventario');
        $suspendida->forceFill(['activa' => false])->save();
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $suspendida->id, 'ceremonias' => [$grande->id],
        ])->assertUnprocessable();
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $vendedor->id, 'ceremonias' => [$grande->id],
        ])->assertNotFound();

        $this->actingAs($varias, 'web');
        $panel = $this->conContrato()->getJson('/api/taller/panel')->assertOk()
            ->assertJsonPath('ambito', 'con_ceremonias');
        $ids = collect($panel->json('ceremonias'))->pluck('id');
        $this->assertTrue($ids->contains($grande->id));
        $this->assertTrue($ids->contains($vaciaCeremonia->id));
        $this->assertFalse($ids->contains($historica->id));
        $this->assertFalse($ids->contains($cancelada->id));
        $this->assertFalse($ids->contains($ajena->id));
        $resumen = collect($panel->json('ceremonias'))->firstWhere('id', $grande->id);
        $this->assertSame(42, $resumen['inscritos_efectivos']);
        $this->assertSame(1, $resumen['inscripciones_provisionales']);
        $this->assertSame(45, $resumen['estimacion_asistentes']);
        $this->assertSame(42, DB::table('registros')->where('ceremonia_id', $grande->id)->where('origen_operativo', '!=', 'provisional')->count());

        $busqueda = $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id.'/inscritos?q='.urlencode('Persona 25'))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.nombre', 'Persona 25');
        $this->assertArrayNotHasKey('correo', $busqueda->json('data.0'));
        $this->conContrato()->getJson('/api/taller/ceremonias/'.$vaciaCeremonia->id.'/inscritos')->assertOk()->assertJsonPath('total', 0);
        $this->conContrato()->getJson('/api/taller/ceremonias/'.$ajena->id)->assertNotFound();
        $this->conContrato()->getJson('/api/taller/ceremonias?programacion=historica')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $historica->id);
        $this->conContrato()->getJson('/api/taller/ceremonias?programacion=cancelada')->assertOk()
            ->assertJsonPath('data.0.estado', 'cancelado');
        $this->conContrato()->getJson('/api/taller/ceremonias?q='.urlencode('Ajena'))->assertOk()->assertJsonPath('total', 0);

        $homonimos = $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id.'/inscritos?q='.urlencode('Ana Ruiz'))->assertOk();
        $this->assertSame(['distinguible', 'distinguible'], collect($homonimos->json('data'))->pluck('coincidencia')->sort()->values()->all());
        $ambiguos = $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id.'/inscritos?q='.urlencode('Luis Gómez'))->assertOk();
        $this->assertSame(['indistinguible', 'indistinguible'], collect($ambiguos->json('data'))->pluck('coincidencia')->all());
        $detalle = $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id.'/inscritos/'.$ambiguos->json('data.0.id'))
            ->assertOk()->assertJsonPath('data.vinculo_individual', 'diferido');
        $this->assertStringNotContainsString('uuid', json_encode($detalle->json()));
        $provisional = $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id.'/inscritos?q='.urlencode('Alta tardía'))
            ->assertJsonPath('data.0.clasificacion', 'provisional');

        $this->inscribir($grande, 'Incorporación posterior', 'Programa nuevo');
        $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id)->assertOk()->assertJsonPath('data.inscritos_efectivos', 43);
        $this->assertSame(43, DB::table('registros')->where('ceremonia_id', $grande->id)->where(function ($consulta): void {
            $consulta->where('origen_operativo', '!=', 'provisional')->orWhere('revision_operativa', 'resuelta');
        })->count());

        $this->actingAs($una, 'web');
        $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id)->assertNotFound();
        $this->actingAs($vacia, 'web');
        $this->conContrato()->getJson('/api/taller/panel')->assertOk()->assertJsonPath('ambito', 'vacio')->assertJsonPath('ceremonias', []);

        $this->actingAs($admin, 'web');
        $concesion = DB::table('concesiones_taller')->where('cuenta_id', $varias->id)->where('ceremonia_id', $grande->id)->where('marca_vigente', 1)->value('id');
        $this->postJson('/api/administracion/taller/concesiones/'.$concesion.'/revocacion')->assertOk();
        $this->postJson('/api/administracion/taller/concesiones/'.$concesion.'/revocacion')->assertConflict();
        $this->actingAs($varias, 'web');
        $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id)->assertNotFound();
        $this->conContrato()->getJson('/api/taller/ceremonias/'.$grande->id.'/inscritos')->assertNotFound();
        $this->assertSame(0, DB::table('asignaciones_comerciales')->count());
        $this->assertSame(0, DB::table('autorizaciones_ceremonia')->count());
    }

    public function test_otros_roles_no_ganan_acceso_y_la_guia_se_guarda_con_el_cliente_vigente(): void
    {
        $taller = $this->cuenta('guia.taller@example.invalid', 'inventario');
        $this->actingAs($taller, 'web');
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'inventario', 'cuenta' => $taller->id])->assertForbidden();
        $this->conContrato()->postJson('/api/mi-perfil/guia', ['rol' => 'inventario', 'cuenta' => $taller->id])->assertNoContent();
        $this->conContrato()->getJson('/api/mi-sesion')->assertJsonPath('data.guias_vistas', ['inventario']);
        $this->conContrato()->getJson('/api/comercial/panel-vendedor')->assertForbidden();

        foreach (['vendedor', 'finanzas', 'colaborador', 'graduando', 'institucion'] as $rol) {
            $this->actingAs($this->cuenta($rol.'.ajeno@example.invalid', $rol), 'web');
            $this->conContrato()->getJson('/api/taller/panel')->assertForbidden();
            $this->conContrato()->postJson('/api/administracion/taller/concesiones', [
                'cuenta_id' => $taller->id, 'ceremonias' => [1],
            ])->assertForbidden();
        }

        $temporal = $this->cuenta('temporal.taller@example.invalid', 'inventario');
        $temporal->forceFill(['cambio_clave_pendiente' => true])->save();
        $this->actingAs($temporal, 'web');
        $this->conContrato()->getJson('/api/taller/panel')->assertForbidden()
            ->assertJsonPath('message', 'Cambia tu contraseña temporal para continuar.');
    }

    public function test_la_clave_de_inscripcion_no_depende_del_normalizador(): void
    {
        $clave = new ClaveDeInscripcion;
        $this->assertSame($clave->plegar('José Pérez', true), $clave->plegar('Jose Perez', false));
        $this->assertSame($clave->plegar('ÁNA   RUIZ', true), $clave->plegar('ana ruiz', false));
        $this->assertNotSame($clave->par("Ana\nRuiz", ''), $clave->par('Ana', 'Ruiz'));
    }

    public function test_los_homonimos_se_clasifican_con_la_misma_clave_en_busqueda_y_detalle(): void
    {
        $admin = $this->cuenta('homonimos.admin@example.invalid', 'administrador');
        $taller = $this->cuenta('homonimos.taller@example.invalid', 'inventario');
        $ceremonia = $this->ceremonia(Institucion::query()->create(['nombre' => 'Instituto Claves', 'tipo' => 'universidad']), $admin, '2099-09-01', 'Ceremonia de claves', null, null, null);
        $this->inscribir($ceremonia, 'Ana Ruiz', 'Medicina');
        $this->inscribir($ceremonia, 'ÁNA   RUIZ', 'Derecho');
        $this->inscribir($ceremonia, 'Jose Perez', 'Derecho');
        $this->inscribir($ceremonia, 'José Pérez', 'derecho');
        $this->inscribir($ceremonia, 'Luz|Norte', null);
        $this->inscribir($ceremonia, 'Luz|Norte', '   ');
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $taller->id, 'ceremonias' => [$ceremonia->id],
        ])->assertOk();
        $this->actingAs($taller, 'web');
        $ana = $this->conContrato()->getJson('/api/taller/ceremonias/'.$ceremonia->id.'/inscritos?q='.urlencode('ana   ruiz'))->assertOk();
        $this->assertCount(2, $ana->json('data'));
        $this->assertSame(['distinguible', 'distinguible'], collect($ana->json('data'))->pluck('coincidencia')->all());
        $jose = $this->conContrato()->getJson('/api/taller/ceremonias/'.$ceremonia->id.'/inscritos?q='.urlencode('JOSE PEREZ'))->assertOk();
        $this->assertCount(2, $jose->json('data'));
        $this->assertSame(['indistinguible', 'indistinguible'], collect($jose->json('data'))->pluck('coincidencia')->all());
        $detalle = $this->conContrato()->getJson('/api/taller/ceremonias/'.$ceremonia->id.'/inscritos/'.$jose->json('data.0.id'))->assertOk();
        $this->assertSame('diferido', $detalle->json('data.vinculo_individual'));
        $this->assertSame($detalle->json('data.nombre'), $jose->json('data.0.nombre'));
        $luz = $this->conContrato()->getJson('/api/taller/ceremonias/'.$ceremonia->id.'/inscritos?q='.urlencode('Luz|Norte'))->assertOk();
        $this->assertSame(['indistinguible', 'indistinguible'], collect($luz->json('data'))->pluck('coincidencia')->all());
    }

    public function test_la_unicidad_impide_dos_concesiones_vigentes(): void
    {
        $admin = $this->cuenta('carrera.admin@example.invalid', 'administrador');
        $taller = $this->cuenta('carrera.taller@example.invalid', 'inventario');
        $ceremonia = $this->ceremonia(Institucion::query()->create(['nombre' => 'Instituto Carrera', 'tipo' => 'universidad']), $admin, '2099-08-01', 'Ceremonia única', null, null, null);
        $fila = [
            'cuenta_id' => $taller->id, 'ceremonia_id' => $ceremonia->id, 'vigente_desde' => now(),
            'marca_vigente' => 1, 'concedida_por' => $admin->id, 'created_at' => now(), 'updated_at' => now(),
        ];
        DB::table('concesiones_taller')->insert($fila);
        try {
            DB::table('concesiones_taller')->insert($fila);
            $this->fail('La segunda concesión vigente no debe guardarse.');
        } catch (UniqueConstraintViolationException) {
            $this->assertSame(1, DB::table('concesiones_taller')->where('marca_vigente', 1)->count());
        }
    }

    private function conContrato(): static
    {
        return $this->withHeader('X-ME-Contrato', 'taller');
    }

    private function sinContrato(): static
    {
        unset($this->defaultHeaders['X-ME-Contrato']);

        return $this;
    }

    private function cuenta(string $correo, string ...$roles): User
    {
        $partes = explode('.', $correo);
        $cuenta = User::factory()->create([
            'email' => $correo,
            'name' => ucfirst($partes[0]).' Prueba',
            'nombres' => ucfirst($partes[0]),
            'apellidos' => 'Prueba',
            'password' => 'Clave-taller-12',
        ]);
        $cuenta->roles()->attach(Rol::query()->whereIn('codigo', $roles)->pluck('id'));
        // * Una cuenta de Taller ve todos los pedidos salvo que esté limitada. Estas pruebas miran el permiso por ceremonia.
        if (in_array('inventario', $roles, true)) {
            DB::table('alcances_taller')->insert(['cuenta_id' => $cuenta->id, 'limitada_por' => $cuenta->id]);
        }

        return $cuenta->refresh();
    }

    private function ceremonia(Institucion $institucion, User $actor, string $fecha, string $nombre, ?int $sede, ?string $lugar, ?int $estimacion): Ceremonia
    {
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => $fecha, 'actor_id' => $actor->id, 'sede_id' => $sede,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('a', 64), 'lugar' => $lugar,
        ]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill([
            'evento_id' => $evento->id, 'nombre' => $nombre, 'orden' => 1, 'hora' => '08:15:00',
            'lugar' => $lugar, 'graduandos_previstos' => $estimacion,
        ]);
        $ceremonia->saveOrFail();

        return $ceremonia;
    }

    private function inscribir(Ceremonia $ceremonia, string $nombre, ?string $programa, bool $provisional = false): void
    {
        $graduando = Graduando::query()->create(['nombre_completo' => $nombre]);
        (new Registro)->forceFill([
            'graduando_id' => $graduando->id, 'ceremonia_id' => $ceremonia->id, 'actor_id' => $ceremonia->evento->actor_id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('b', 64), 'programa_academico' => $programa,
            'origen_operativo' => $provisional ? 'provisional' : 'institucional',
            'revision_operativa' => $provisional ? 'pendiente' : null,
        ])->saveOrFail();
    }
}
