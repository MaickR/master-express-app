<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class OperacionComercialTest extends CasoMySql
{
    public function test_venta_solo_con_revision_activa_y_asignacion_vigente(): void
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(18)));
        $this->actingAs($qa['cuentas']['a']);
        $ruta = '/api/comercial/ventas';
        $datos = ['operation_id' => (string) Str::uuid(), 'registro_id' => (string) $qa['asignada']->id,
            'paquete_id' => (string) $qa['paquetes'][0], 'revision_paquete' => '2'];
        $this->postJson($ruta, ['registro_id' => $qa['registroCancelado']->id] + $datos)->assertConflict();
        foreach ([26, 27] as $indice) {
            $this->postJson($ruta, ['paquete_id' => $qa['paquetes'][$indice]] + $datos)->assertConflict();
        }
        $this->assertDatabaseCount('ventas', 0);
        $paquete = DB::table('paquetes')->where('id', $datos['paquete_id']);
        $paquete->update(['precio' => 350000]);
        $id = $this->postJson($ruta, $datos)->assertCreated()->json('venta_id');
        $paquete->update(['precio' => 400000, 'revision' => 3, 'componentes' => '[]']);
        $this->postJson($ruta, $datos)->assertCreated()->assertJsonPath('venta_id', $id);
        $this->getJson($ruta.'/'.$id)->assertOk()->assertJsonPath('saldo_cop', '350000')
            ->assertJsonPath('precio_cop', '350000')->assertJsonCount(2, 'componentes');
        DB::table('asignaciones_comerciales')->where('registro_id', $datos['registro_id'])->delete();
        $this->postJson($ruta, $datos)->assertNotFound();
        $this->getJson($ruta.'/'.$id)->assertNotFound();
        $this->assertDatabaseCount('ventas', 1);
        $this->assertDatabaseCount('operaciones_comerciales', 1);
        $this->assertDatabaseCount('abonos', 0);
    }

    public function test_cartera_por_venta_incluye_recibos_fuera_de_pagina_y_protege_el_ambito(): void
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(18)));
        $actor = $qa['cuentas']['a'];
        $this->actingAs($actor);
        $ruta = '/api/comercial/ventas';
        $uuid = fn () => ['operation_id' => (string) Str::uuid()];
        DB::table('paquetes')->where('id', $qa['paquetes'][0])->update(['precio' => 350000]);
        for ($i = 0; $i < 26; $i++) {
            $ventas[] = $this->postJson($ruta, $uuid() + ['registro_id' => $qa['asignada']->id,
                'paquete_id' => $this->paqueteIgual($qa['paquetes'][0]), 'revision_paquete' => 2])->assertCreated()->json('venta_id');
        }
        $filtro = '?propias=1&buscar=Morales&institucion_id='.$qa['institucionA']->id.'&ceremonia_id='.$qa['principal']->id;
        $this->getJson($ruta.$filtro.'&page=2&opciones=1')->assertOk()->assertJsonPath('total', 26)
            ->assertJsonPath('data.0.nombre', 'Ana Morales QA')->assertJsonCount(1, 'opciones.instituciones');
        $this->getJson($ruta.'?propias=1&buscar=Altamira')->assertJsonPath('total', 0);
        $detalle = $ruta.'/'.$ventas[0];
        $abonos = $detalle.'/abonos';
        $recibo = ['serie' => '0001', 'referencia_fisica' => '000147', 'medio' => 'Efectivo'];
        foreach (['0', '-1', '1.5', '4294967296', '350001'] as $importe) {
            $this->postJson($abonos, $uuid() + $recibo + ['importe_cop' => $importe])->assertUnprocessable();
        }
        $primero = $uuid() + $recibo + ['importe_cop' => '175000'];
        $id = $this->postJson($abonos, $primero)->assertCreated()->json('abono_id');
        $this->postJson($ruta.'/'.$ventas[1].'/abonos', $uuid() + $primero)->assertConflict();
        $confirmar = $abonos.'/'.$id.'/confirmacion';
        $actor->roles()->attach(Rol::where('codigo', 'finanzas')->sole()->id);
        $this->postJson($confirmar, $uuid())->assertForbidden();
        $this->actingAs($qa['cuentas']['finanzas'])->postJson($confirmar, $uuid())->assertOk();
        $this->actingAs($actor);
        for ($i = 0; $i < 25; $i++) {
            $this->reciboDeAntes($ventas[0], $actor->id, 7000, '0001', '00'.$i);
        }
        $this->getJson($detalle.'?propias=1&page=2')->assertOk()->assertJsonPath('recibos.total', 26)
            ->assertJsonPath('recibos.from', 26)->assertJsonPath('abonado_cop', '350000')
            ->assertJsonPath('por_verificar_cop', '175000')->assertJsonPath('recaudado_cop', '175000')
            ->assertJsonPath('saldo_cop', '175000')->assertJsonPath('maximo_cop', '0');
        $this->getJson($ruta.$filtro.'&atencion=abonos-por-confirmar')->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.maximo_cop', '0');
        $this->postJson($abonos, $uuid() + ['importe_cop' => '1'] + $recibo)->assertUnprocessable();
        $this->actingAs($qa['cuentas']['b'])->getJson($detalle.'?propias=1')->assertNotFound();
        $this->getJson($ruta.$filtro)->assertJsonPath('total', 0);
        DB::table('asignaciones_comerciales')->where('registro_id', $qa['asignada']->id)->delete();
        $this->actingAs($actor)->getJson($detalle.'?propias=1')->assertNotFound();
        $this->postJson($abonos, $primero)->assertNotFound();
        $this->assertDatabaseCount('abonos', 26);
    }

    public function test_precio_historico_y_confirmacion_separada_del_registro(): void
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $admin = $this->actor('administrador');
        $vendedor = $this->actor('vendedor');
        $finanzas = $this->actor('finanzas');
        $institucion = Institucion::create(['nombre' => 'Colegio ficticio', 'tipo' => 'colegio']);
        $evento = new Evento(['fecha' => now('America/Bogota')->subDay()->toDateString()]);
        $evento->forceFill(['institucion_id' => $institucion->id, 'actor_id' => $admin->id, 'operation_id' => Str::uuid(), 'huella_solicitud' => str_repeat('a', 64)])->saveOrFail();
        $ceremonia = $evento->ceremonias()->create(['nombre' => 'Ceremonia de ensayo', 'orden' => 1]);
        $registro = new Registro;
        $registro->forceFill(['graduando_id' => Graduando::create(['nombre_completo' => 'Persona ficticia'])->id,
            'ceremonia_id' => $ceremonia->id, 'actor_id' => $admin->id, 'operation_id' => Str::uuid(), 'huella_solicitud' => str_repeat('b', 64)])->saveOrFail();
        $paquete = DB::table('paquetes')->insertGetId(['nombre' => 'Paquete ficticio', 'referencia' => '0007', 'precio' => 150000,
            'componentes' => json_encode([['nombre' => 'Impresión', 'tipo' => 'producto', 'cantidad' => 2]])]);
        $ruta = '/api/comercial/ventas';
        $alta = ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro->id, 'paquete_id' => $paquete, 'revision_paquete' => 1];
        $this->actingAs($admin)->postJson($ruta, $alta)->assertForbidden();
        $this->actingAs($vendedor)->postJson($ruta, $alta)->assertNotFound();
        $this->getJson('/api/comercial/inscripciones')->assertOk()->assertJsonPath('total', 0);
        $asignaciones = '/api/comercial/asignaciones';
        $asignacion = ['registro_id' => $registro->id, 'vendedor_id' => $vendedor->id, 'asignar' => true];
        $this->postJson($asignaciones, $asignacion)->assertForbidden();
        $this->actingAs($admin)->postJson($asignaciones, $asignacion)->assertOk();
        $this->postJson($asignaciones, $asignacion)->assertOk();
        $this->getJson($asignaciones.'?institucion_id='.$institucion->id.'&vendedor_id='.$vendedor->id)
            ->assertOk()->assertJsonPath('inscripciones.data.0.vendedor_id', $vendedor->id)
            ->assertJsonPath('opciones.eventos.0.id', $evento->id)->assertJsonStructure(['inscripciones' => ['data' => [['asignada_en']]]]);
        $this->getJson($asignaciones.'?programacion=historica&ceremonia_id='.$ceremonia->id)
            ->assertOk()->assertJsonPath('inscripciones.data.0.vendedores.0.id', $vendedor->id)
            ->assertJsonPath('totales.inscritos', 1)->assertJsonPath('totales.con_asignacion', 1)
            ->assertJsonPath('totales.sin_asignacion', 0);
        $this->getJson($asignaciones.'?programacion=activa&ceremonia_id='.$ceremonia->id)
            ->assertOk()->assertJsonPath('totales.inscritos', 0);
        $this->assertDatabaseCount('auditoria_asignaciones_comerciales', 1);
        $this->actingAs($vendedor);
        $this->getJson('/api/comercial/inscripciones')->assertOk()->assertJsonPath('data.0.id', $registro->id);
        $this->getJson('/api/administracion/paquetes')->assertOk()->assertJsonPath('meta.total', 1);
        $this->postJson($ruta, $alta + ['precio_cop' => '1'])->assertUnprocessable();
        $venta = $this->postJson($ruta, $alta)->assertCreated()->json('venta_id');
        $this->getJson($ruta.'/'.$venta)->assertOk()->assertJsonPath('inscripcion.nombre', 'Persona ficticia')
            ->assertJsonPath('recaudado_cop', '0')->assertJsonPath('saldo_cop', '150000')->assertJsonPath('recibos.total', 0);
        $this->postJson($ruta, ['revision_paquete' => 2] + $alta)->assertConflict();
        $this->assertDatabaseCount('ventas', 1);
        $this->assertDatabaseCount('operaciones_comerciales', 1);
        DB::table('paquetes')->where('id', $paquete)->update(['precio' => 180000, 'revision' => 2]);
        $this->postJson($ruta, $alta)->assertCreated()->assertJsonPath('venta_id', $venta);
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid()] + $alta)->assertConflict();
        $this->getJson($ruta.'/'.$venta)->assertOk()->assertJsonPath('precio_cop', '150000')->assertJsonPath('componentes.0.cantidad', 2);
        $abonos = $ruta.'/'.$venta.'/abonos';
        $recibo = ['operation_id' => (string) Str::uuid(), 'importe_cop' => '100000', 'referencia_fisica' => '00001', 'serie' => 'QA', 'medio' => 'Efectivo'];
        $id = $this->postJson($abonos, $recibo)->assertCreated()->json('abono_id');
        $this->postJson($abonos, $recibo)->assertCreated()->assertJsonPath('abono_id', $id);
        $this->postJson($abonos, ['importe_cop' => '55000'] + $recibo)->assertConflict();
        // El recibo físico ya se usó; el importe es el saldo completo para que decida la referencia.
        $this->postJson($abonos, ['operation_id' => (string) Str::uuid(), 'importe_cop' => '50000'] + $recibo)->assertConflict();
        $this->actingAs($admin)->getJson($ruta.'?atencion=abonos-por-confirmar')
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $venta);
        $this->getJson($ruta.'/'.$venta.'?atencion=abonos-por-confirmar')
            ->assertOk()->assertJsonPath('recibos.total', 1);
        $this->actingAs($vendedor);
        $confirmar = $abonos.'/'.$id.'/confirmacion';
        $accion = ['operation_id' => (string) Str::uuid()];
        $this->postJson($confirmar, $accion)->assertForbidden();
        $this->actingAs($finanzas)->getJson('/api/comercial/resumen')->assertOk()->assertJsonPath('recaudado_cop', '0');
        $this->postJson($confirmar, $accion)->assertOk();
        $this->postJson($confirmar, $accion)->assertOk();
        $this->actingAs($admin)->getJson('/api/comercial/resumen')->assertOk()->assertJsonPath('recaudado_cop', '100000')
            ->assertJsonPath('vendido_cop', '150000')->assertJsonPath('saldo_cop', '50000')->assertJsonPath('pendientes', 1);
        $this->getJson($ruta.'?atencion=abonos-por-confirmar')->assertOk()->assertJsonPath('total', 0);
        $this->getJson($ruta.'/'.$venta.'?atencion=abonos-por-confirmar')->assertOk()->assertJsonPath('recibos.total', 0);
        $this->getJson($ruta.'?atencion=saldo-pendiente')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.saldo_cop', '50000');
        $this->assertDatabaseCount('operaciones_comerciales', 3);
        $this->postJson('/api/administracion/paquetes/'.$paquete.'/retiro', ['revision' => 2])
            ->assertOk()->assertJsonPath('referenciado', true);
        $this->assertDatabaseHas('ventas', ['id' => $venta, 'paquete_id' => $paquete, 'precio_cop' => 150000]);
        $this->actingAs($vendedor)->getJson($ruta.'/'.$venta)->assertOk()
            ->assertJsonPath('precio_cop', '150000')->assertJsonPath('recibos.data.0.referencia_fisica', '00001');
        $this->getJson('/api/administracion/actividad')->assertForbidden();
        $this->actingAs($admin)->getJson('/api/administracion/actividad?modulo=ventas&referencia=00001')
            ->assertOk()->assertJsonPath('total', 2)->assertJsonPath('data.0.referencia', '00001')
            ->assertJsonMissingPath('data.0.actor_id')->assertJsonMissingPath('data.0.huella');
        $this->postJson('/api/administracion/paquetes/'.$paquete.'/restauracion', ['revision' => 3])
            ->assertOk()->assertJsonPath('data.activo', false);
        $this->postJson('/api/administracion/paquetes/'.$paquete.'/estado', ['revision' => 4, 'activo' => true])
            ->assertOk()->assertJsonPath('data.activo', true);
        $paqueteB = DB::table('paquetes')->insertGetId(['nombre' => 'Paquete ficticio B', 'referencia' => '0008', 'precio' => 200000, 'componentes' => '[]']);
        $altaB = ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro->id, 'paquete_id' => $paqueteB, 'revision_paquete' => 1];
        $this->actingAs($vendedor)->postJson($ruta, $altaB)->assertCreated();
        $ventaB = DB::table('ventas')->where('paquete_id', $paqueteB)->value('id');
        $reciboB = ['operation_id' => (string) Str::uuid(), 'importe_cop' => '200000', 'referencia_fisica' => '00002', 'serie' => 'QA', 'medio' => 'Efectivo'];
        $abonoB = $this->postJson($ruta.'/'.$ventaB.'/abonos', $reciboB)->assertCreated()->json('abono_id');
        $this->actingAs($finanzas)->postJson($ruta.'/'.$ventaB.'/abonos/'.$abonoB.'/confirmacion', ['operation_id' => (string) Str::uuid()])->assertOk();
        $this->actingAs($admin)->getJson('/api/comercial/resumen')->assertOk()
            ->assertJsonPath('operaciones', 2)->assertJsonPath('completas', 1)->assertJsonPath('pendientes', 1)
            ->assertJsonPath('vendido_cop', '350000')->assertJsonPath('recaudado_cop', '300000')
            ->assertJsonPath('abonado_cop', '300000')->assertJsonPath('saldo_cop', '50000');
        $this->getJson('/api/comercial/ventas/informe')->assertOk()->assertJsonPath('totales.vendido_cop', '350000')
            ->assertJsonCount(2, 'filas');
        $this->getJson('/api/comercial/ventas/informe?hasta=2000-01-01')->assertOk()->assertJsonPath('totales.vendido_cop', '0')
            ->assertJsonCount(0, 'filas');
        $this->actingAs($finanzas)->getJson('/api/comercial/ventas/informe')->assertOk();
        $this->actingAs($vendedor)->getJson('/api/comercial/ventas/informe')->assertForbidden();
        $this->actingAs($vendedor)->postJson($ruta.'/'.$venta.'/abonos', ['operation_id' => (string) Str::uuid(), 'importe_cop' => '4294967296', 'referencia_fisica' => '00003', 'serie' => 'QA', 'medio' => 'Efectivo'])->assertUnprocessable();
        $this->actingAs($admin)->postJson($asignaciones, ['asignar' => false] + $asignacion)->assertOk();
        $this->assertDatabaseCount('auditoria_asignaciones_comerciales', 2);
        $this->assertDatabaseCount('ventas', 2);
        $this->actingAs($vendedor);
        $this->getJson($ruta.'/'.$venta)->assertNotFound();
        $this->postJson($abonos, $recibo)->assertNotFound();
        $this->actingAs($this->actor('colaborador'))->getJson('/api/comercial/resumen')->assertForbidden();
        $this->actingAs($this->actor('vendedor'))->getJson($ruta.'/'.$venta)->assertNotFound();
        $this->getJson('/api/administracion/resumen')->assertForbidden();
        $this->actingAs($admin)->getJson('/api/administracion/resumen')->assertOk()->assertJsonPath('graduandos.total', 1);
        $this->getJson('/api/administracion/comunicaciones')->assertOk();
        $this->getJson('/api/graduandos/informe')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('filas.0.inscripciones', 1);
        $reportes = '/api/administracion/reportes';
        $this->getJson($reportes.'/programacion?institucion_id='.$institucion->id.'&exportar=1')
            ->assertOk()->assertJsonPath('data.0.inscripciones', 1)->assertJsonPath('data.0.graduandos', 1);
        $this->getJson($reportes.'/recaudos?medio=Efectivo')->assertOk()->assertJsonPath('data.0.recaudado_cop', '300000');
        $this->getJson($reportes.'/paquetes')->assertOk()->assertJsonPath('data.0.paquetes', 2);
        $this->actingAs($vendedor)->getJson($reportes.'/recaudos?exportar=1')->assertForbidden();
        $this->actingAs($admin);
        config(['gastos.habilitados' => true]);
        $hoy = now('America/Bogota')->toDateString();
        $gastos = [];
        foreach (['40000', '20000'] as $importe) {
            $gastos[] = $this->postJson('/api/administracion/gastos', [
                'operation_id' => (string) Str::uuid(), 'concepto' => 'Gasto sintético '.$importe,
                'categoria' => 'Operación', 'fecha' => $hoy, 'importe_cop' => $importe,
            ])->assertCreated()->json('data.id');
        }
        $this->getJson('/api/administracion/gastos/total')->assertOk()->assertJsonPath('data.registrados_cop', '60000');
        $this->getJson($reportes.'/gastos?categoria=Operación')->assertOk()->assertJsonPath('data.0.vigentes_cop', '60000');
        $pago = ['operation_id' => (string) Str::uuid(), 'revision' => 1, 'fecha_pago' => $hoy, 'referencia' => '000123'];
        $pagos = '/api/comercial/gastos';
        $corte = '/api/comercial/conciliacion';
        $rutaPago = $pagos.'/'.$gastos[0].'/pago';
        $this->postJson($rutaPago, $pago)->assertForbidden();
        $this->actingAs($finanzas)->getJson($pagos.'/pendientes')->assertOk()->assertJsonPath('total', 2);
        $this->postJson($rutaPago, $pago)->assertOk()->assertJsonPath('data.referencia', '000123');
        $this->postJson($rutaPago, $pago)->assertOk();
        $this->postJson($rutaPago, ['operation_id' => (string) Str::uuid()] + $pago)->assertConflict();
        $this->getJson($corte)->assertOk()->assertJsonPath('vendido_cop', '350000')->assertJsonPath('recaudado_cop', '300000')
            ->assertJsonPath('cartera_cop', '50000')->assertJsonPath('gastos_registrados_cop', '60000')
            ->assertJsonPath('gastos_pagados_cop', '40000')->assertJsonPath('gastos_pendientes_cop', '20000')
            ->assertJsonPath('resultado_caja_cop', '260000');
        $this->postJson($pagos.'/'.$gastos[1].'/pago', ['operation_id' => (string) Str::uuid()] + $pago)->assertOk();
        $this->actingAs($admin)->getJson($corte)->assertOk()->assertJsonPath('gastos_pagados_cop', '60000')
            ->assertJsonPath('gastos_pendientes_cop', '0')->assertJsonPath('resultado_caja_cop', '240000');
        $this->postJson('/api/administracion/gastos/'.$gastos[0].'/anulacion', [
            'operation_id' => (string) Str::uuid(), 'revision' => 2, 'motivo' => 'Ensayo',
        ])->assertConflict();
        $fechaSiguiente = now('America/Bogota')->addDay()->startOfDay();
        DB::table('abonos')->where('id', $abonoB)->update(['confirmado_en' => $fechaSiguiente->copy()->utc()]);
        DB::table('pagos_gastos')->where('gasto_id', $gastos[1])->update(['fecha_pago' => $fechaSiguiente->toDateString()]);
        $this->getJson($corte.'?hasta='.$hoy)->assertOk()->assertJsonPath('recaudado_cop', '100000')
            ->assertJsonPath('cartera_cop', '250000')->assertJsonPath('resultado_caja_cop', '60000');
        $this->travel(1)->days();
        $this->getJson($corte.'?desde='.$fechaSiguiente->toDateString())->assertOk()->assertJsonPath('vendido_cop', '0')
            ->assertJsonPath('recaudado_cop', '200000')->assertJsonPath('resultado_caja_cop', '180000');
        DB::table('abonos')->where('id', $abonoB)->update(['confirmado_en' => $fechaSiguiente->copy()->addDay()->utc()]);
        $this->getJson($corte.'?desde='.$fechaSiguiente->toDateString())->assertOk()
            ->assertJsonPath('recaudado_cop', '0')->assertJsonPath('resultado_caja_cop', '-20000');
        $this->travelBack();
    }

    public function test_el_indicador_comercial_controla_el_acceso_de_ambos_roles(): void
    {
        $admin = $this->actor('administrador');
        $this->actingAs($admin)->getJson('/api/comercial/resumen')->assertStatus(503);
        config(['comercial.habilitado' => false, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        auth()->logout();
        $this->flushSession();
        $vendedor = $this->actor('vendedor');
        $vendedor->forceFill(['password' => Hash::make('Clave-sintetica-qa-1')])->save();
        $credenciales = ['email' => $vendedor->email, 'password' => 'Clave-sintetica-qa-1'];
        $this->postJson('/login', $credenciales)->assertUnprocessable();
        config(['comercial.habilitado' => true]);
        $this->postJson('/login', $credenciales)->assertNoContent();
        $this->getJson('/api/mi-sesion')->assertOk()->assertJsonPath('data.roles', ['vendedor']);
        $this->getJson('/api/administracion/resumen')->assertForbidden();
    }

    private function actor(string $rol): User
    {
        $usuario = User::factory()->create();
        $usuario->roles()->attach(Rol::where('codigo', $rol)->firstOrFail());

        return $usuario->refresh();
    }
}
