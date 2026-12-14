<?php

namespace Tests\MySql;

use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class HistorialVendedorTest extends CasoMySql
{
    private const VENTAS = '/api/comercial/ventas';

    public function test_la_autoria_sobrevive_a_suspension_cambio_de_rol_y_reasignacion(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(Str::random(24), prefijo: 'historial07');
        ['a' => $a, 'b' => $b, 'admin' => $admin, 'finanzas' => $finanzas] = $qa['cuentas'];
        $cuenta = '/api/administracion/cuentas/'.$a->id;
        $asignaciones = '/api/comercial/asignaciones';
        $registro = $qa['sinAsignar']->id;
        $par = ['vendedor_id' => $a->id, 'registro_id' => $registro];
        $this->actingAs($admin)->postJson($asignaciones, $par + ['asignar' => true])->assertOk();
        $datos = ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro,
            'paquete_id' => $qa['paquetes'][0], 'revision_paquete' => 2];
        $venta = $this->actingAs($a)->postJson(self::VENTAS, $datos)->assertCreated()->json('venta_id');
        $detalle = self::VENTAS.'/'.$venta;
        $abono = $this->postJson($detalle.'/abonos', [
            'operation_id' => (string) Str::uuid(), 'serie' => '007', 'referencia_fisica' => '0001',
            'medio' => 'Efectivo', 'importe_cop' => '100000',
        ])->assertCreated()->json('abono_id');
        $historico = self::VENTAS.'?historial=1&vendedor_id='.$a->id;
        $this->getJson($historico)->assertForbidden();
        $this->getJson($detalle.'?historial=1')->assertForbidden();
        $this->getJson($detalle.'?propias=1')->assertOk()->assertJsonMissingPath('recibos.data.0.registrador');
        foreach (['graduando', 'institucion'] as $rol) {
            $externo = User::factory()->create();
            $externo->roles()->attach(Rol::where('codigo', $rol)->sole());
            $this->actingAs($externo)->getJson($historico)->assertForbidden();
            $this->getJson($detalle.'?historial=1')->assertForbidden();
        }
        $this->actingAs($finanzas)->postJson($detalle.'/abonos/'.$abono.'/confirmacion', [
            'operation_id' => (string) Str::uuid(),
        ])->assertOk();
        $this->actingAs($admin)->postJson($cuenta, ['accion' => 'suspender'])->assertNoContent();
        $this->postJson($cuenta, ['accion' => 'suspender'])->assertNoContent();
        $this->getJson($historico.'&vendedor=Valentina')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.cuenta_activa', 0)->assertJsonPath('data.0.rol_vendedor', 1);
        $this->getJson($historico.'&vendedor=%25')->assertOk()->assertJsonPath('total', 0);
        $this->postJson($cuenta, ['accion' => 'cambiar-rol', 'rol' => 'colaborador'])->assertNoContent();
        $this->postJson($cuenta, ['accion' => 'reactivar'])->assertNoContent();
        $this->postJson($asignaciones, $par + ['asignar' => false])->assertOk();
        $this->postJson($asignaciones, ['registro_id' => $registro, 'vendedor_id' => $b->id, 'asignar' => true])->assertOk();
        $actividad = '/api/administracion/actividad?cuenta='.$a->id;
        $this->getJson($actividad.'&modulo=asignaciones')->assertOk()->assertJsonPath('total', 2);
        $this->getJson($actividad.'&modulo=ventas')->assertOk()->assertJsonPath('total', 3);
        $this->getJson($actividad.'&modulo=cuentas&accion=suspender')->assertOk()->assertJsonPath('total', 1);
        $this->actingAs($a->fresh())->getJson($detalle)->assertForbidden();
        $this->actingAs($b)->getJson($detalle)->assertNotFound();
        $this->getJson($historico)->assertForbidden();
        foreach ([$finanzas, $admin] as $actor) {
            $this->actingAs($actor)->getJson($historico)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
                ->assertJsonPath('data.0.vendedor', $a->name)->assertJsonPath('data.0.rol_vendedor', 0)
                ->assertJsonPath('data.0.cuenta_activa', 1)->assertJsonPath('data.0.id', $venta);
            $this->getJson($detalle.'?historial=1')->assertOk()->assertJsonPath('vendedor_id', $a->id)
                ->assertJsonPath('recibos.data.0.registrador', $a->name)->assertJsonPath('recibos.data.0.confirmador', $finanzas->name)
                ->assertJsonPath('recibos.data.0.referencia_fisica', '0001')->assertJsonPath('recaudado_cop', '100000');
        }
        $this->postJson($cuenta, ['accion' => 'cambiar-rol', 'rol' => 'vendedor'])->assertNoContent();
        $this->actingAs($a->fresh())->postJson(self::VENTAS, $datos)->assertNotFound();
        $this->getJson($detalle.'?propias=1')->assertNotFound();
        $this->assertSame(1, DB::table('ventas')->where('vendedor_id', $a->id)->where('id', $venta)->count());
    }
}
