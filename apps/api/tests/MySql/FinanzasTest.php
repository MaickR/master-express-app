<?php

namespace Tests\MySql;

use App\Models\Rol;
use App\Servicios\FolioVenta;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class FinanzasTest extends CasoMySql
{
    private const RECIBOS = '/api/comercial/recibos';

    private const VENTAS = '/api/comercial/ventas';

    private const PANEL = '/api/comercial/panel-finanzas';

    private function escenario(): array
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true, 'gastos.habilitados' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(18)), prefijo: 'fin01');
        [$a, $b] = $qa['paquetes'];
        DB::table('paquetes')->where('id', $a)->update(['precio' => 320000]);
        DB::table('paquetes')->where('id', $b)->update(['precio' => 180000]);
        $venta = $this->actingAs($qa['cuentas']['a'])->postJson(self::VENTAS, [
            'operation_id' => (string) Str::uuid(), 'registro_id' => $qa['asignada']->id,
            'lineas' => [['paquete_id' => $a, 'revision_paquete' => 2], ['paquete_id' => $b, 'revision_paquete' => 2]],
        ])->assertCreated()->json('venta_id');

        return $qa['cuentas'] + ['venta' => $venta, 'abono' => $this->abonar($venta, '120000', '000181')];
    }

    private function abonar(string $venta, string $importe, string $numero): string
    {
        return $this->postJson(self::VENTAS.'/'.$venta.'/abonos', [
            'operation_id' => (string) Str::uuid(), 'importe_cop' => $importe,
            'serie' => 'A', 'referencia_fisica' => $numero, 'medio' => 'Efectivo',
        ])->assertCreated()->json('abono_id');
    }

    public function test_lectura_con_asignacion_residual_exige_rol_vigente(): void
    {
        $this->getJson(self::RECIBOS)->assertUnauthorized();
        ['a' => $a, 'b' => $b] = $this->escenario();
        $this->getJson(self::RECIBOS.'?propias=1')->assertOk()->assertJsonPath('total', 1);
        $this->actingAs($b)->getJson(self::RECIBOS.'?propias=0&buscar=000181&vendedor_id='.$a->id)
            ->assertOk()->assertJsonPath('total', 0);
        $a->roles()->sync([Rol::where('codigo', 'colaborador')->firstOrFail()->id]);
        $this->assertDatabaseHas('asignaciones_comerciales', ['vendedor_id' => $a->id]);
        $this->actingAs($a->refresh());
        foreach (['', '?propias=0', '?propias=1&buscar=000181'] as $query) {
            $this->getJson(self::RECIBOS.$query)->assertForbidden();
        }
    }

    public function test_comercio_apagado_no_admite_lectura_propia(): void
    {
        $this->escenario();
        config(['comercial.habilitado' => false]);
        $this->getJson(self::RECIBOS.'?propias=1')->assertServiceUnavailable();
    }

    public function test_alcance_de_lectura_y_cuenta_multirrol(): void
    {
        $this->getJson(self::PANEL)->assertUnauthorized();
        ['a' => $a, 'b' => $b, 'admin' => $admin, 'finanzas' => $f] = $this->escenario();
        foreach ([$f, $admin] as $global) {
            $this->actingAs($global)->getJson(self::RECIBOS)->assertOk()->assertJsonPath('total', 1);
            $this->getJson(self::RECIBOS.'?propias=1')->assertForbidden();
        }
        $this->getJson(self::PANEL)->assertForbidden();
        $this->actingAs($a)->getJson(self::PANEL)->assertForbidden();
        $this->actingAs($f)->getJson(self::RECIBOS.'?cuenta_finanzas='.$b->id)->assertForbidden();
        $this->getJson(self::RECIBOS.'?cuenta_finanzas[]=1')->assertForbidden();
        $this->getJson(self::RECIBOS.'?estado=ajeno')->assertUnprocessable();
        $this->getJson(self::RECIBOS.'?buscar=%25')->assertOk()->assertJsonPath('total', 0);
        $this->getJson(self::RECIBOS.'?propias[]=1')->assertUnprocessable();
        $b->roles()->attach(Rol::where('codigo', 'finanzas')->firstOrFail()->id);
        $this->actingAs($b)->getJson(self::RECIBOS)->assertOk()->assertJsonPath('total', 1);
        $this->getJson(self::RECIBOS.'?propias=1')->assertOk()->assertJsonPath('total', 0);
        $this->getJson(self::PANEL.'?cuenta_finanzas='.$b->id)->assertOk();
        $b->activa = false;
        $this->getJson(self::RECIBOS)->assertForbidden();
        $this->getJson(self::PANEL)->assertForbidden();
        config(['comercial.habilitado' => false]);
        $this->actingAs($f)->getJson(self::PANEL)->assertServiceUnavailable();
        $this->getJson(self::RECIBOS)->assertServiceUnavailable();
    }

    public function test_recibo_exacto_paginado_y_coste_por_lista(): void
    {
        ['a' => $a, 'venta' => $venta, 'abono' => $id, 'admin' => $admin, 'finanzas' => $f] = $this->escenario();
        $ruta = self::VENTAS.'/'.$venta;
        $exacta = $ruta.'?historial=1&abono_id='.$id;
        $this->getJson($exacta)->assertForbidden();
        $this->actingAs($admin)->getJson($exacta)->assertForbidden();
        $this->actingAs($f);
        $medir = function () {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson(self::RECIBOS)->assertOk();
            $this->getJson(self::VENTAS.'?historial=1')->assertOk();
            $cantidad = count(DB::getQueryLog());
            DB::disableQueryLog();

            return $cantidad;
        };
        $una = $medir();
        $this->actingAs($a);
        DB::table('abonos')->where('id', $id)->update(['created_at' => now()->subDay()]);
        for ($i = 0; $i < 25; $i++) {
            $this->abonar($venta, '1', 'serie-'.$i);
            $otra = (array) DB::table('ventas')->where('id', $venta)->first();
            // * El folio es único: una venta clonada pide el suyo a la misma secuencia del producto.
            $otra = ['id' => (string) Str::uuid(), 'folio' => FolioVenta::reservar()] + $otra;
            DB::table('ventas')->insert($otra);
        }
        $this->actingAs($f);
        $this->assertSame($una, $medir());
        $this->getJson(self::RECIBOS.'?page=2')->assertOk()->assertJsonPath('data.0.id', $id);
        $this->getJson($ruta.'?historial=1&page=2')->assertOk()->assertJsonPath('recibos.data.0.id', $id);
        $this->getJson($exacta)->assertOk()->assertJsonPath('recibos.total', 1)
            ->assertJsonPath('recibos.data.0.id', $id)->assertJsonPath('recibos.data.0.registrador', $a->name)
            ->assertJsonPath('nombre', 'Ana Morales QA')->assertJsonPath('ceremonia', 'Ceremonia Horizonte')
            ->assertJsonMissingPath('inscripcion')->assertJsonPath('abonado_cop', '120025');
        $this->getJson(self::VENTAS.'/'.$otra['id'].'?historial=1&abono_id='.$id)->assertNotFound();
        $this->getJson($ruta.'?abono_id='.$id)->assertUnprocessable();
        foreach (['page=1', 'atencion=abonos-por-confirmar', 'propias=0', 'abono_id=invalido'] as $filtro) {
            $this->getJson($exacta.'&'.$filtro)->assertUnprocessable();
        }
    }

    public function test_confirmacion_auditada_y_repeticion_solo_con_autorizacion_actual(): void
    {
        ['venta' => $venta, 'abono' => $abono, 'finanzas' => $f, 'a' => $v, 'admin' => $a] = $this->escenario();
        $otro = $this->abonar($venta, '80000', '000184');
        $ruta = self::VENTAS.'/'.$venta.'/abonos/'.$abono.'/confirmacion';
        $operacion = ['operation_id' => (string) Str::uuid()];
        $v->roles()->attach(Rol::where('codigo', 'finanzas')->sole()->id);
        $this->actingAs($v)->postJson($ruta, $operacion)->assertForbidden();
        $this->actingAs($a)->postJson($ruta, $operacion)->assertForbidden();
        $this->actingAs($f)->postJson($ruta.'?cuenta_finanzas='.$v->id, $operacion)->assertForbidden();
        foreach (['importe_cop', 'confirmado_por', 'confirmado_en', 'actor_id', 'cuenta_finanzas'] as $campo) {
            $this->postJson($ruta.'?cuenta_finanzas='.$f->id, $operacion + [$campo => '1'])->assertUnprocessable();
        }
        $ajeno = DB::table('ventas')->where('id', $venta)->first();
        $ajeno->id = (string) Str::uuid();
        $ajeno->folio = FolioVenta::reservar();
        DB::table('ventas')->insert((array) $ajeno);
        $this->postJson(self::VENTAS.'/'.$ajeno->id.'/abonos/'.$abono.'/confirmacion', $operacion)->assertNotFound();
        $this->assertDatabaseMissing('operaciones_comerciales', ['abono_id' => $abono, 'accion' => 'confirmar']);
        $this->assertDatabaseHas('abonos', ['id' => $abono, 'confirmado_en' => null]);

        $constancia = $this->postJson($ruta.'?cuenta_finanzas='.$f->id, $operacion)->assertOk()->assertJson([
            'venta_id' => $venta, 'abono_id' => $abono, 'accion' => 'confirmar',
            'importe_cop' => '120000', 'confirmado_por' => $f->id,
        ] + $operacion)->json();
        $this->assertDatabaseHas('abonos', ['id' => $abono, 'confirmado_por' => $f->id,
            'confirmado_en' => Carbon::parse($constancia['confirmado_en'])->utc()->toDateTimeString()]);
        $this->postJson($ruta, $operacion)->assertOk()->assertExactJson($constancia);
        $this->postJson(self::VENTAS.'/'.$venta.'/abonos/'.$otro.'/confirmacion', $operacion)->assertConflict();
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid()])->assertConflict();
        $this->assertSame(1, DB::table('operaciones_comerciales')->where('abono_id', $abono)->where('accion', 'confirmar')->count());

        $f->forceFill(['activa' => false])->saveOrFail();
        $this->actingAs($f->refresh())->postJson($ruta, $operacion)->assertForbidden();
        $this->getJson(self::VENTAS.'/'.$venta.'?historial=1&abono_id='.$abono)->assertForbidden();
    }

    public function test_panel_acumula_pendientes_y_separa_fechas_de_venta_confirmacion_y_pago(): void
    {
        $this->travelTo(now('America/Bogota')->startOfDay()->addMinute());
        ['venta' => $venta, 'abono' => $id, 'admin' => $admin, 'finanzas' => $f] = $this->escenario();
        $otro = $this->abonar($venta, '80000', '000184');
        DB::table('ventas')->where('id', $venta)->update(['created_at' => now()->subMinutes(2)]);
        DB::table('abonos')->where('venta_id', $venta)->update(['created_at' => now()->subMinutes(2)]);
        $this->actingAs($admin);
        foreach (['140000', '20000'] as $valor) {
            $gastos[] = $this->postJson('/api/administracion/gastos', [
                'operation_id' => (string) Str::uuid(), 'concepto' => 'Gasto de control '.$valor,
                'categoria' => 'Operación', 'fecha' => now('America/Bogota')->subDay()->toDateString(), 'importe_cop' => $valor,
            ])->assertCreated()->json('data.id');
        }
        $this->actingAs($f);
        $this->getJson(self::PANEL)->assertOk()->assertJsonPath('recibos.cantidad', 2)->assertJsonPath('gastos.pendientes', 2);
        $this->postJson(self::VENTAS.'/'.$venta.'/abonos/'.$id.'/confirmacion', ['operation_id' => (string) Str::uuid()])->assertOk();
        $this->postJson('/api/comercial/gastos/'.$gastos[0].'/pago', [
            'operation_id' => (string) Str::uuid(), 'revision' => 1, 'fecha_pago' => now('America/Bogota')->toDateString(),
        ])->assertOk();
        $this->getJson(self::PANEL)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('recibos.cantidad', 1)->assertJsonPath('recibos.por_verificar_cop', '80000')
            ->assertJsonPath('cartera.pendientes', 1)->assertJsonPath('cartera.saldo_cop', '380000')
            ->assertJsonPath('hoy_actividad.vendido_cop', '0')->assertJsonPath('hoy_actividad.recaudado_cop', '120000')
            ->assertJsonPath('gastos.pendientes', 1)->assertJsonPath('gastos.pendiente_cop', '20000')
            ->assertJsonPath('gastos.resultado_caja_cop', '-20000');
        $this->postJson(self::VENTAS.'/'.$venta.'/abonos/'.$otro.'/confirmacion', ['operation_id' => (string) Str::uuid()])->assertOk();
        $this->getJson(self::VENTAS.'/'.$venta.'?historial=1')->assertOk()->assertJson([
            'precio_cop' => '500000', 'abonado_cop' => '200000', 'recaudado_cop' => '200000',
            'por_verificar_cop' => '0', 'saldo_cop' => '300000', 'maximo_cop' => '300000',
        ]);
        config(['gastos.habilitados' => false]);
        $this->getJson(self::PANEL)->assertOk()->assertJsonPath('gastos', ['disponible' => false])
            ->assertJsonPath('recibos.cantidad', 0)->assertJsonPath('hoy_actividad.recaudado_cop', '200000');
    }
}
