<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Rol;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PanelVendedorTest extends CasoMySql
{
    private const PANEL = '/api/comercial/panel-vendedor';

    private const VENTAS = '/api/comercial/ventas';

    public function test_programacion_agrupa_asignaciones_y_usa_la_fecha_operativa(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(Str::random(24), escalaPwa: true, prefijo: 'ven06-test');
        $a = $qa['cuentas']['a'];

        $this->getJson(self::PANEL)->assertUnauthorized();
        $this->actingAs($qa['cuentas']['admin'])->getJson(self::PANEL)->assertForbidden();
        $this->actingAs($qa['cuentas']['finanzas'])->getJson(self::PANEL)->assertForbidden();
        $this->actingAs($a)->getJson(self::PANEL.'?cuenta_consulta='.$qa['cuentas']['b']->id)->assertForbidden();
        $this->getJson(self::PANEL)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('programacion.ceremonias_activas', 27)
            ->assertJsonPath('programacion.graduandos_asignados', 208)
            ->assertJsonPath('programacion.inscripciones_atendibles', 209)
            ->assertJsonPath('programacion.proxima_ceremonia.id', $qa['principal']->id)
            ->assertJsonPath('programacion.proxima_ceremonia.inscripciones_asignadas', 182)
            ->assertJsonPath('cartera.vendido_cop', '0');
        $this->getJson('/api/comercial/ceremonias?programacion=proxima&por_pagina=3')
            ->assertOk()->assertJsonCount(3, 'data')->assertJsonPath('total', 27)
            ->assertJsonPath('data.0.id', $qa['principal']->id);
        $this->getJson('/api/comercial/ceremonias?programacion=proxima&por_pagina=3&page=2')
            ->assertOk()->assertJsonCount(3, 'data')->assertJsonPath('from', 4)->assertJsonPath('to', 6);
        $this->getJson('/api/comercial/copia-vendedor')->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonCount(27, 'ceremonias')->assertJsonCount(208, 'inscripciones')
            ->assertJsonMissingPath('cartera')->assertJsonMissingPath('ventas')
            ->assertJsonMissing(['nombre' => 'Graduando exclusivo Altamira QA']);
        $this->actingAs($qa['cuentas']['b'])->getJson(self::PANEL)->assertOk()
            ->assertJsonPath('programacion.ceremonias_activas', 1)
            ->assertJsonPath('programacion.graduandos_asignados', 14)
            ->assertJsonPath('programacion.proxima_ceremonia.id', $qa['exclusiva']->id);
        foreach (['vacio', 'd'] as $cuenta) {
            $this->actingAs($qa['cuentas'][$cuenta])->getJson(self::PANEL)->assertOk()
                ->assertJsonPath('programacion.graduandos_asignados', 13);
        }

        $evento = Evento::findOrFail($qa['principal']->evento_id);
        $this->travelTo(now('America/Bogota')->setDateFrom($evento->fecha)->setTime(10, 0));
        $this->actingAs($a)->getJson(self::PANEL)->assertOk()
            ->assertJsonPath('programacion.ceremonias_activas', 27)
            ->assertJsonPath('programacion.proxima_ceremonia.id', $qa['alterna']->id);

        $evento->forceFill(['cancelado_en' => now(), 'cancelado_por' => $qa['cuentas']['admin']->id])->saveOrFail();
        $this->getJson(self::PANEL)->assertOk()->assertJsonPath('programacion.ceremonias_activas', 0)
            ->assertJsonPath('programacion.inscripciones_atendibles', 1)->assertJsonPath('programacion.proxima_ceremonia', null);
    }

    public function test_importes_idempotentes_y_retiro_de_asignacion_para_cuenta_multirrol(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(Str::random(24), prefijo: 'ven06-test');
        $a = $qa['cuentas']['a'];
        $b = $qa['cuentas']['b'];
        $finanzas = $qa['cuentas']['finanzas'];
        $admin = $qa['cuentas']['admin'];
        $operacionesPrevias = DB::table('ventas')->count();
        $vendidoPrevio = DB::table('ventas')->sum('precio_cop');
        $a->roles()->attach(Rol::where('codigo', 'finanzas')->sole()->id);
        DB::table('paquetes')->where('id', $qa['paquetes'][0])->update(['precio' => 350000]);
        $datos = $this->datosVenta($qa['asignada']->id, $qa['paquetes'][0]);
        $venta = $this->actingAs($a)->postJson(self::VENTAS, $datos)->assertCreated()->json('venta_id');
        $this->postJson(self::VENTAS, $datos)->assertCreated()->assertJsonPath('venta_id', $venta);
        $abonos = self::VENTAS.'/'.$venta.'/abonos';
        $recibo = ['medio' => 'Efectivo', 'serie' => 'QA-VEN06'];
        $primero = $recibo + ['operation_id' => Str::uuid()->toString(), 'referencia_fisica' => '0001', 'importe_cop' => '175000'];
        $segundo = $recibo + ['operation_id' => Str::uuid()->toString(), 'referencia_fisica' => '0002', 'importe_cop' => '175000'];
        $idPrimero = $this->postJson($abonos, $primero)->assertCreated()->json('abono_id');
        $idSegundo = $this->postJson($abonos, $segundo)->assertCreated()->json('abono_id');
        $this->postJson($abonos, $segundo)->assertCreated()->assertJsonPath('abono_id', $idSegundo);

        $ventaB = $this->actingAs($b)->postJson(self::VENTAS, $this->datosVenta($qa['registroB']->id, $qa['paquetes'][1]))
            ->assertCreated()->json('venta_id');
        $this->getJson(self::PANEL)->assertOk()->assertJsonPath('cartera.operaciones', 1)->assertJsonPath('cartera.vendido_cop', '130000');
        $this->getJson(self::VENTAS.'/'.$venta.'?propias=1')->assertNotFound();
        $this->actingAs($finanzas)->postJson($abonos.'/'.$idPrimero.'/confirmacion', ['operation_id' => Str::uuid()->toString()])->assertOk();
        $this->actingAs($a)->getJson(self::VENTAS.'/'.$ventaB.'?propias=1')->assertNotFound();
        $this->getJson(self::VENTAS.'?propias=1&atencion=abonos-por-confirmar')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $venta);

        DB::table('paquetes')->where('id', $qa['paquetes'][0])->update(['precio' => 400000, 'revision' => 3]);
        $this->comprobarImportes($venta, ['350000', '350000', '175000', '175000', '175000', '0'], 1);
        $this->actingAs($finanzas)->postJson($abonos.'/'.$idSegundo.'/confirmacion', ['operation_id' => Str::uuid()->toString()])->assertOk();
        $this->actingAs($a);
        $this->comprobarImportes($venta, ['350000', '350000', '350000', '0', '0', '0'], 0);

        foreach ([$a, $admin, $finanzas] as $actor) {
            $this->actingAs($actor)->getJson('/api/comercial/resumen')->assertOk()
                ->assertJsonPath('operaciones', $operacionesPrevias + 2)
                ->assertJsonPath('vendido_cop', (string) ($vendidoPrevio + 480000))->assertJsonMissingPath('maximo_cop');
        }
        $this->actingAs($admin)->postJson('/api/comercial/asignaciones', [
            'registro_id' => $qa['asignada']->id, 'vendedor_id' => $a->id, 'asignar' => false,
        ])->assertOk();
        $this->actingAs($a)->getJson(self::PANEL)->assertOk()->assertJsonPath('cartera.operaciones', 0);
        $this->getJson(self::VENTAS.'/'.$venta.'?propias=1')->assertNotFound();
        $this->postJson(self::VENTAS, $datos)->assertNotFound();
        $this->postJson($abonos, $segundo)->assertNotFound();
        $this->assertDatabaseHas('ventas', ['id' => $venta, 'precio_cop' => 350000]);
        $this->assertSame(2, DB::table('abonos')->where('venta_id', $venta)->count());
        $this->actingAs($qa['cuentas']['vacio'])->getJson(self::PANEL)->assertOk()
            ->assertJsonPath('programacion.inscripciones_atendibles', 0)->assertJsonPath('programacion.proxima_ceremonia', null)
            ->assertJsonPath('cartera.saldo_cop', '0');
        config(['comercial.habilitado' => false]);
        $this->getJson(self::PANEL)->assertServiceUnavailable();
    }

    public function test_paginacion_y_fecha_de_venta_no_recortan_el_total_del_panel(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(Str::random(24), prefijo: 'ven06-test');
        $this->actingAs($qa['cuentas']['a']);
        $this->travelTo(now('America/Bogota')->setTime(23, 59));
        $dia = now('America/Bogota')->toDateString();
        for ($i = 0; $i < 26; $i++) {
            $this->postJson(self::VENTAS, $this->datosVenta($qa['asignada']->id, $this->paqueteIgual($qa['paquetes'][0])))->assertCreated();
        }
        $this->getJson(self::VENTAS.'?propias=1&atencion=saldo-pendiente&buscar=Morales&desde='.$dia.'&hasta='.$dia.'&page=2')
            ->assertOk()->assertJsonPath('total', 26)->assertJsonPath('from', 26)->assertJsonCount(1, 'data');
        $otroDia = now('America/Bogota')->addDay()->toDateString();
        $this->getJson(self::VENTAS.'?propias=1&desde='.$otroDia)->assertOk()->assertJsonPath('total', 0);
        $this->getJson(self::PANEL.'?page=2&desde='.$otroDia)->assertOk()->assertJsonPath('cartera.operaciones', 26)
            ->assertJsonPath('cartera.vendido_cop', '2990000');
    }

    private function datosVenta(int $registro, int $paquete): array
    {
        return ['operation_id' => Str::uuid()->toString(), 'registro_id' => $registro, 'paquete_id' => $paquete, 'revision_paquete' => 2];
    }

    private function comprobarImportes(string $venta, array $esperados, int $porVerificar): void
    {
        $fila = DB::table('ventas')->where('id', $venta)->first();
        $abonos = DB::table('abonos')->where('venta_id', $venta);
        $registrado = $abonos->sum('importe_cop');
        $confirmado = $abonos->whereNotNull('confirmado_en')->sum('importe_cop');
        $this->assertSame($esperados, array_map(strval(...), [$fila->precio_cop, $registrado, $confirmado,
            $registrado - $confirmado, $fila->precio_cop - $confirmado, $fila->precio_cop - $registrado]));
        $panel = $this->getJson(self::PANEL)->assertOk()
            ->assertJsonPath('cartera.operaciones', 1)->assertJsonPath('cartera.ventas_por_verificar', $porVerificar)
            ->assertJsonPath('cartera.abonos_por_verificar', $porVerificar);
        $campos = ['vendido_cop', 'abonado_cop', 'recaudado_cop', 'por_verificar_cop', 'saldo_cop', 'maximo_cop'];
        foreach (array_combine($campos, $esperados) as $campo => $valor) {
            $panel->assertJsonPath('cartera.'.$campo, $valor);
        }
    }
}
