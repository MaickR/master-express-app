<?php

namespace Tests\MySql;

use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PagoGastoTest extends CasoMySql
{
    private const PENDIENTES = '/api/comercial/gastos/pendientes';

    private const GESTION = '/api/administracion/gastos';

    protected array $tablas = ['users', 'roles', 'rol_user', 'gastos', 'auditoria_gastos', 'pagos_gastos'];

    protected function setUp(): void
    {
        parent::setUp();
        config(['gastos.habilitados' => true, 'comercial.habilitado' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
    }

    private function cuenta(array $roles, array $atributos = []): User
    {
        $cuenta = User::factory()->create($atributos);
        $cuenta->roles()->attach(Rol::query()->whereIn('codigo', $roles)->pluck('id'));

        return $cuenta->refresh();
    }

    private function gasto(User $admin, string $importe = '55000', array $cambios = []): string
    {
        return $this->actingAs($admin)->postJson(self::GESTION, $cambios + [
            'operation_id' => (string) Str::uuid(), 'concepto' => 'Transporte de equipos QA', 'categoria' => 'Operación',
            'fecha' => now('America/Bogota')->subDay()->toDateString(), 'importe_cop' => $importe,
        ])->assertCreated()->json('data.id');
    }

    private function pago(array $cambios = []): array
    {
        return $cambios + ['operation_id' => (string) Str::uuid(), 'revision' => 1, 'fecha_pago' => now('America/Bogota')->toDateString()];
    }

    private function ruta(string $gasto, ?User $cuenta = null): string
    {
        return '/api/comercial/gastos/'.$gasto.'/pago'.($cuenta ? '?cuenta_finanzas='.$cuenta->id : '');
    }

    public function test_pendientes_paginan_marcan_propios_y_releen_un_gasto(): void
    {
        $this->getJson(self::PENDIENTES)->assertUnauthorized();
        $admin = $this->cuenta(['administrador']);
        $af = $this->cuenta(['administrador', 'finanzas']);
        $f = $this->cuenta(['finanzas']);
        $base = DB::table('gastos')->whereNull('anulado_en')->whereNotIn('id', DB::table('pagos_gastos')->select('gasto_id'))->count();
        $ids = [];
        for ($i = 1; $i <= 25; $i++) {
            $ids[] = $this->gasto($admin, (string) (1000 + $i), ['concepto' => 'Gasto QA '.$i, 'fecha' => '2026-01-'.str_pad((string) $i, 2, '0', STR_PAD_LEFT)]);
        }
        $propio = $this->gasto($af, '7000', ['fecha' => '2025-12-31']);
        $this->actingAs($af)->getJson(self::PENDIENTES.'?gasto='.$propio)->assertOk()->assertJsonPath('data.0.propio', true)
            ->assertJsonMissingPath('data.0.responsable_id');
        $pagina = $this->actingAs($f)->getJson(self::PENDIENTES.'?cuenta_finanzas='.$f->id)->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')->assertJsonPath('total', $base + 26)->assertJsonPath('per_page', 25);
        $this->assertSame(['id', 'concepto', 'categoria', 'descripcion', 'fecha', 'importe_cop', 'revision', 'propio', 'registrado_por', 'ceremonia', 'graduacion', 'graduacion_fecha'], array_keys($pagina->json('data.0')));
        $this->assertFalse(collect($pagina->json('data'))->contains('propio', true));
        $this->getJson(self::PENDIENTES.'?gasto='.$ids[24])->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.importe_cop', '1025')->assertJsonPath('data.0.revision', 1)->assertJsonPath('data.0.propio', false);
        $this->getJson(self::PENDIENTES.'?gasto='.Str::uuid())->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('total', 0);
        foreach (['gasto=no-uuid', 'gasto='.$ids[0].'&page=1', 'page=0', 'page=100001', 'cuenta_finanzas='.$admin->id] as $consulta) {
            $this->getJson(self::PENDIENTES.'?'.$consulta)->assertStatus(str_contains($consulta, 'cuenta') ? 403 : 422);
        }
        if ($base === 0) {
            $this->getJson(self::PENDIENTES)->assertJsonPath('data.0.id', $ids[24])->assertJsonPath('data.24.id', $ids[0]);
            $this->getJson(self::PENDIENTES.'?page=2')->assertJsonPath('data.0.id', $propio)->assertJsonPath('current_page', 2);
        }
        $this->getJson(self::PENDIENTES.'?page=9')->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('current_page', 9);
        foreach ([['administrador'], ['vendedor'], ['colaborador'], ['graduando'], ['institucion'], ['inventario']] as $roles) {
            $this->actingAs($this->cuenta($roles))->getJson(self::PENDIENTES)->assertForbidden();
        }
        $this->actingAs($this->cuenta(['finanzas'], ['activa' => false]))->getJson(self::PENDIENTES)->assertForbidden();
        $this->actingAs($this->cuenta(['finanzas'], ['cambio_clave_pendiente' => true]))->getJson(self::PENDIENTES)->assertForbidden();
        config(['gastos.habilitados' => false]);
        $this->actingAs($f)->getJson(self::PENDIENTES)->assertOk()->assertExactJson(['disponible' => false]);
    }

    public function test_pago_valido_constancia_opcionales_referencia_y_repeticion(): void
    {
        $admin = $this->cuenta(['administrador']);
        $f = $this->cuenta(['finanzas'], ['name' => 'Ana Sol QA']);
        [$uno, $dos, $tres] = [$this->gasto($admin), $this->gasto($admin, '20000'), $this->gasto($admin, '40000')];
        $this->actingAs($f);
        $entrada = $this->pago(['fecha_pago' => now('America/Bogota')->subDays(3)->toDateString()]);
        $constancia = $this->postJson($this->ruta($uno, $f), $entrada)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.gasto_id', $uno)->assertJsonPath('data.importe_cop', '55000')->assertJsonPath('data.revision', 2)
            ->assertJsonPath('data.confirmado_por', $f->id)->assertJsonPath('data.confirmador', 'Ana Sol QA')
            ->assertJsonPath('data.concepto', 'Transporte de equipos QA')->assertJsonPath('data.categoria', 'Operación')
            ->assertJsonPath('data.fecha_pago', $entrada['fecha_pago'])->assertJsonPath('data.medio', null)
            ->assertJsonPath('data.referencia', null)->assertJsonPath('data.operation_id', $entrada['operation_id'])->json();
        $fila = DB::table('pagos_gastos')->where('gasto_id', $uno)->sole();
        $this->assertSame($constancia['data']['confirmado_en'], now()->parse($fila->confirmado_en, 'UTC')->toIso8601ZuluString());
        $this->assertSame($entrada['fecha_pago'], $fila->fecha_pago);
        $this->assertSame(2, DB::table('gastos')->where('id', $uno)->value('revision'));
        $this->postJson($this->ruta($uno), $entrada)->assertOk()->assertExactJson($constancia);
        $this->postJson($this->ruta($uno), ['fecha_pago' => now('America/Bogota')->toDateString()] + $entrada)->assertConflict();
        $this->postJson($this->ruta($uno), $this->pago(['revision' => 2]))->assertConflict();
        $this->postJson($this->ruta($dos), $this->pago(['medio' => '  Transferencia ', 'referencia' => '0000217']))->assertOk()
            ->assertJsonPath('data.medio', 'Transferencia')->assertJsonPath('data.referencia', '0000217');
        $this->postJson($this->ruta($tres), $this->pago(['medio' => '', 'referencia' => '   ']))->assertOk()
            ->assertJsonPath('data.medio', null)->assertJsonPath('data.referencia', null);
        $this->assertDatabaseHas('pagos_gastos', ['gasto_id' => $dos, 'referencia' => '0000217']);
        $this->assertSame(1, DB::table('pagos_gastos')->where('gasto_id', $uno)->count());
        $this->assertSame(1, DB::table('auditoria_gastos')->where('gasto_id', $uno)->where('accion', 'pagar')->count());
        $this->getJson(self::PENDIENTES.'?gasto='.$uno)->assertOk()->assertJsonCount(0, 'data');

        $this->actingAs($admin);
        $this->postJson(self::GESTION.'/'.$uno, ['operation_id' => (string) Str::uuid(), 'revision' => 2, 'concepto' => 'Otro',
            'categoria' => 'Operación', 'fecha' => now('America/Bogota')->toDateString(), 'importe_cop' => '1'])->assertConflict();
        $this->postJson(self::GESTION.'/'.$uno.'/anulacion', ['operation_id' => (string) Str::uuid(), 'revision' => 2,
            'motivo' => 'Ensayo de anulación posterior'])->assertConflict();
        $this->assertDatabaseHas('gastos', ['id' => $uno, 'importe_cop' => 55000, 'anulado_en' => null, 'revision' => 2]);
    }

    public function test_valida_fecha_bogota_longitudes_y_rechaza_datos_del_servidor(): void
    {
        $admin = $this->cuenta(['administrador']);
        $f = $this->cuenta(['finanzas']);
        $gasto = $this->gasto($admin);
        $this->actingAs($f);
        $ruta = $this->ruta($gasto, $f);
        $this->travelTo(now()->parse('2026-12-15 03:30:00', 'UTC'));
        $this->postJson($ruta, $this->pago(['fecha_pago' => '2026-12-15']))->assertUnprocessable()->assertJsonValidationErrors('fecha_pago');
        foreach (['2026-02-30', '14/12/2026', '0999-12-31', '2026-12-14T00:00:00', ''] as $fecha) {
            $this->postJson($ruta, $this->pago(['fecha_pago' => $fecha]))->assertUnprocessable()->assertJsonValidationErrors('fecha_pago');
        }
        $this->postJson($ruta, $this->pago(['medio' => str_repeat('m', 51)]))->assertUnprocessable()->assertJsonValidationErrors('medio');
        $this->postJson($ruta, $this->pago(['referencia' => str_repeat('7', 121)]))->assertUnprocessable()->assertJsonValidationErrors('referencia');
        foreach ([0, 4294967295, 'uno', null] as $revision) {
            $this->postJson($ruta, $this->pago(['revision' => $revision]))->assertUnprocessable()->assertJsonValidationErrors('revision');
        }
        $this->postJson($ruta, $this->pago(['operation_id' => 'no-uuid']))->assertUnprocessable();
        foreach (['importe_cop' => '1', 'confirmado_por' => $admin->id, 'confirmado_en' => '2026-12-01 00:00:00', 'actor_id' => $admin->id,
            'responsable_id' => $f->id, 'estado' => 'pagado', 'gasto_id' => (string) Str::uuid(), 'cuenta_finanzas' => $f->id] as $campo => $valor) {
            $this->postJson($ruta, $this->pago([$campo => $valor]))->assertUnprocessable()->assertJsonValidationErrors('cuerpo');
        }
        $this->postJson($this->ruta($gasto).'?cuenta_finanzas='.$admin->id, $this->pago())->assertForbidden();
        $this->assertDatabaseMissing('pagos_gastos', ['gasto_id' => $gasto]);
        $this->assertDatabaseMissing('auditoria_gastos', ['gasto_id' => $gasto, 'accion' => 'pagar']);
        $this->postJson($ruta, $this->pago(['fecha_pago' => '2026-12-14', 'medio' => str_repeat('m', 50), 'referencia' => str_repeat('0', 120)]))
            ->assertOk()->assertJsonPath('data.referencia', str_repeat('0', 120))->assertJsonPath('data.fecha_pago', '2026-12-14');
        $this->travelBack();
    }

    public function test_separacion_de_responsable_roles_y_estado_de_la_cuenta(): void
    {
        $af = $this->cuenta(['administrador', 'finanzas']);
        $propio = $this->gasto($af);
        $this->actingAs($af)->postJson($this->ruta($propio, $af), $this->pago())->assertForbidden();
        $replica = $this->pago();
        $this->postJson($this->ruta($propio), $replica)->assertForbidden();
        $this->postJson($this->ruta($propio), $replica)->assertForbidden();
        foreach ([['administrador'], ['vendedor'], ['colaborador'], ['graduando'], ['institucion'], ['inventario'], ['vendedor', 'administrador']] as $roles) {
            $this->actingAs($this->cuenta($roles))->postJson($this->ruta($propio), $this->pago())->assertForbidden();
        }
        foreach ([['activa' => false], ['cambio_clave_pendiente' => true]] as $estado) {
            $this->actingAs($this->cuenta(['finanzas'], $estado))->postJson($this->ruta($propio), $this->pago())->assertForbidden();
        }
        $vf = $this->cuenta(['vendedor', 'finanzas']);
        $this->actingAs($vf)->postJson($this->ruta(Str::uuid()->toString()), $this->pago())->assertNotFound();
        $this->assertDatabaseMissing('pagos_gastos', ['gasto_id' => $propio]);
        $this->postJson($this->ruta($propio, $vf), $this->pago())->assertOk()->assertJsonPath('data.confirmado_por', $vf->id);
        auth()->logout();
        $this->flushSession();
        $this->postJson($this->ruta($propio), $this->pago())->assertUnauthorized();
    }

    public function test_lecturas_con_numero_de_consultas_constante(): void
    {
        $admin = $this->cuenta(['administrador']);
        $f = $this->cuenta(['finanzas']);
        // Las dos páginas ya tienen filas: así cuentan los mismos datos relacionados.
        for ($i = 0; $i < 26; $i++) {
            $this->gasto($admin, (string) (50 + $i));
        }
        $medir = function () use ($f): array {
            $this->actingAs($f);
            $conteos = [];
            foreach ([self::PENDIENTES, self::PENDIENTES.'?page=2', '/api/comercial/conciliacion', '/api/comercial/panel-finanzas'] as $ruta) {
                DB::flushQueryLog();
                DB::enableQueryLog();
                $inicio = hrtime(true);
                $this->getJson($ruta)->assertOk();
                $conteos[$ruta] = [count(DB::getQueryLog()), round((hrtime(true) - $inicio) / 1e6)];
                DB::disableQueryLog();
            }

            return $conteos;
        };
        $una = $medir();
        for ($i = 0; $i < 25; $i++) {
            $this->gasto($admin, (string) (100 + $i));
        }
        $muchas = $medir();
        $this->assertSame(array_column($una, 0), array_column($muchas, 0));
    }

    public function test_revision_anulacion_pago_ajeno_version_de_sesion_y_servicio(): void
    {
        $admin = $this->cuenta(['administrador']);
        [$f, $otro] = [$this->cuenta(['finanzas']), $this->cuenta(['finanzas'])];
        [$cambiado, $anulado, $ajeno] = [$this->gasto($admin), $this->gasto($admin, '20000'), $this->gasto($admin, '40000')];
        $this->postJson(self::GESTION.'/'.$cambiado, ['operation_id' => (string) Str::uuid(), 'revision' => 1, 'concepto' => 'Transporte de equipos QA',
            'categoria' => 'Operación', 'fecha' => now('America/Bogota')->subDay()->toDateString(), 'importe_cop' => '58000'])->assertOk();
        $this->postJson(self::GESTION.'/'.$anulado.'/anulacion', ['operation_id' => (string) Str::uuid(), 'revision' => 1,
            'motivo' => 'Registro duplicado QA'])->assertOk();
        $this->actingAs($otro)->postJson($this->ruta($ajeno), $this->pago())->assertOk();
        $this->actingAs($f);
        $cotejo = $this->pago();
        $this->postJson($this->ruta($cambiado, $f), $cotejo)->assertConflict()->assertJsonPath('message', 'El gasto cambió. Revisa el importe vigente.');
        $this->getJson(self::PENDIENTES.'?gasto='.$cambiado)->assertJsonPath('data.0.revision', 2)->assertJsonPath('data.0.importe_cop', '58000');
        $this->assertDatabaseMissing('auditoria_gastos', ['operation_id' => $cotejo['operation_id']]);
        $this->postJson($this->ruta($cambiado), $this->pago(['revision' => 2]))->assertOk()->assertJsonPath('data.importe_cop', '58000')
            ->assertJsonPath('data.revision', 3);
        foreach ([$anulado, $ajeno] as $gasto) {
            $this->postJson($this->ruta($gasto), $this->pago())->assertConflict()->assertJsonPath('message', 'El gasto ya fue pagado o anulado.');
            $this->getJson(self::PENDIENTES.'?gasto='.$gasto)->assertOk()->assertJsonCount(0, 'data');
        }
        $this->assertSame($otro->id, DB::table('pagos_gastos')->where('gasto_id', $ajeno)->value('confirmado_por'));
        $this->assertDatabaseMissing('pagos_gastos', ['gasto_id' => $anulado]);
        $pendiente = $this->gasto($admin, '9000');
        $this->actingAs($f);
        DB::table('users')->where('id', $f->id)->increment('version_sesion');
        $this->postJson($this->ruta($pendiente), $this->pago())->assertUnauthorized();
        config(['gastos.habilitados' => false]);
        $this->postJson($this->ruta($pendiente), $this->pago())->assertServiceUnavailable();
        $this->assertDatabaseMissing('pagos_gastos', ['gasto_id' => $pendiente]);
    }

    public function test_las_constancias_propias_sobreviven_al_reingreso_y_no_revelan_pagos_ajenos(): void
    {
        $admin = $this->cuenta(['administrador']);
        $f = $this->cuenta(['finanzas'], ['name' => 'Ana Sol QA']);
        $otro = $this->cuenta(['finanzas']);
        $multi = $this->cuenta(['administrador', 'finanzas']);
        $propio = $this->gasto($admin, '55000', ['concepto' => 'Sonido de la ceremonia QA']);
        $ajeno = $this->gasto($admin, '40000', ['concepto' => 'Montaje ajeno QA']);
        $pendiente = $this->gasto($admin, '9000', ['concepto' => 'Pendiente QA']);
        $pago = $this->pago(['medio' => 'Transferencia', 'referencia' => 'TR-55']);
        $this->actingAs($f)->postJson($this->ruta($propio, $f), $pago)->assertOk()->assertJsonPath('data.importe_cop', '55000');
        $this->actingAs($otro)->postJson($this->ruta($ajeno), $this->pago())->assertOk();
        auth()->logout();
        $this->actingAs($f->fresh());
        $lista = $this->getJson('/api/comercial/gastos/propios?cuenta_finanzas='.$f->id.'&buscar=Sonido')
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private')->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $propio)->assertJsonPath('data.0.importe_cop', '55000')
            ->assertJsonPath('data.0.fecha_pago', $pago['fecha_pago'])->assertJsonPath('data.0.medio', 'Transferencia')
            ->assertJsonPath('data.0.referencia', 'TR-55')->assertJsonPath('data.0.confirmador', 'Ana Sol QA');
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T/', $lista->json('data.0.confirmado_en'));
        $this->assertSame('55000', (string) DB::table('gastos')->where('id', $propio)->value('importe_cop'));
        $this->getJson('/api/comercial/gastos/propios?gasto='.$ajeno)->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('total', 0);
        $this->getJson('/api/comercial/gastos/propios?gasto='.$pendiente)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/comercial/gastos/propios?gasto='.(string) Str::uuid())->assertOk()->assertJsonCount(0, 'data');
        $this->assertSame(1, DB::table('pagos_gastos')->where('gasto_id', $propio)->count());
        $this->actingAs($otro)->getJson('/api/comercial/gastos/propios?gasto='.$propio)->assertOk()->assertJsonCount(0, 'data');
        $f->forceFill(['activa' => false])->save();
        $this->actingAs($f->fresh())->getJson('/api/comercial/gastos/propios')->assertForbidden();
        $this->actingAs($this->cuenta(['vendedor']))->getJson('/api/comercial/gastos/propios')->assertForbidden();
        $this->actingAs($multi)->getJson('/api/comercial/gastos/propios?cuenta_finanzas='.$otro->id)->assertForbidden();
        $this->assertSame($lista->json('data.0.concepto'), 'Sonido de la ceremonia QA');
    }
}
