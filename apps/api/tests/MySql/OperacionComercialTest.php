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
    public function test_precio_historico_y_confirmacion_separada_del_registro(): void
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $admin = $this->actor('administrador');
        $vendedor = $this->actor('vendedor');
        $finanzas = $this->actor('finanzas');
        $institucion = Institucion::create(['nombre' => 'Colegio ficticio', 'tipo' => 'colegio']);
        $evento = new Evento(['fecha' => '2026-11-29']);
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
        DB::table('asignaciones_comerciales')->insert(['registro_id' => $registro->id, 'vendedor_id' => $vendedor->id]);
        $this->getJson('/api/comercial/inscripciones')->assertOk()->assertJsonPath('data.0.id', $registro->id);
        $this->getJson('/api/administracion/paquetes')->assertOk()->assertJsonPath('meta.total', 1);
        $venta = $this->postJson($ruta, $alta)->assertCreated()->json('venta_id');
        DB::table('paquetes')->where('id', $paquete)->update(['precio' => 180000, 'revision' => 2]);
        $this->postJson($ruta, $alta)->assertCreated()->assertJsonPath('venta_id', $venta);
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid()] + $alta)->assertConflict();
        $this->getJson($ruta.'/'.$venta)->assertOk()->assertJsonPath('precio_cop', '150000')->assertJsonPath('componentes.0.cantidad', 2);
        $abonos = $ruta.'/'.$venta.'/abonos';
        $recibo = ['operation_id' => (string) Str::uuid(), 'importe_cop' => '50000', 'referencia_fisica' => '00001', 'serie' => 'QA', 'medio' => 'Efectivo'];
        $id = $this->postJson($abonos, $recibo)->assertCreated()->json('abono_id');
        $this->postJson($abonos, $recibo)->assertCreated()->assertJsonPath('abono_id', $id);
        $this->postJson($abonos, ['importe_cop' => '55000'] + $recibo)->assertConflict();
        $this->postJson($abonos, ['operation_id' => (string) Str::uuid()] + $recibo)->assertConflict();
        $confirmar = $abonos.'/'.$id.'/confirmacion';
        $accion = ['operation_id' => (string) Str::uuid()];
        $this->postJson($confirmar, $accion)->assertForbidden();
        $this->actingAs($finanzas)->getJson('/api/comercial/resumen')->assertOk()->assertJsonPath('recaudado_cop', '0');
        $this->postJson($confirmar, $accion)->assertOk();
        $this->postJson($confirmar, $accion)->assertOk();
        $this->actingAs($admin)->getJson('/api/comercial/resumen')->assertOk()->assertJsonPath('recaudado_cop', '50000')
            ->assertJsonPath('vendido_cop', '150000')->assertJsonPath('saldo_cop', '100000')->assertJsonPath('pendientes', 1);
        $this->assertDatabaseCount('operaciones_comerciales', 3);
        $paqueteB = DB::table('paquetes')->insertGetId(['nombre' => 'Paquete ficticio B', 'referencia' => '0008', 'precio' => 200000, 'componentes' => '[]']);
        $altaB = ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro->id, 'paquete_id' => $paqueteB, 'revision_paquete' => 1];
        $this->actingAs($vendedor)->postJson($ruta, $altaB)->assertCreated();
        $ventaB = DB::table('ventas')->where('paquete_id', $paqueteB)->value('id');
        $reciboB = ['operation_id' => (string) Str::uuid(), 'importe_cop' => '200000', 'referencia_fisica' => '00002', 'serie' => 'QA', 'medio' => 'Efectivo'];
        $abonoB = $this->postJson($ruta.'/'.$ventaB.'/abonos', $reciboB)->assertCreated()->json('abono_id');
        $this->actingAs($finanzas)->postJson($ruta.'/'.$ventaB.'/abonos/'.$abonoB.'/confirmacion', ['operation_id' => (string) Str::uuid()])->assertOk();
        $this->actingAs($admin)->getJson('/api/comercial/resumen')->assertOk()
            ->assertJsonPath('operaciones', 2)->assertJsonPath('completas', 1)->assertJsonPath('pendientes', 1)
            ->assertJsonPath('vendido_cop', '350000')->assertJsonPath('recaudado_cop', '250000')
            ->assertJsonPath('abonado_cop', '250000')->assertJsonPath('saldo_cop', '100000');
        $this->getJson('/api/comercial/ventas/informe')->assertOk()->assertJsonPath('totales.vendido_cop', '350000')
            ->assertJsonCount(2, 'filas');
        $this->getJson('/api/comercial/ventas/informe?hasta=2000-01-01')->assertOk()->assertJsonPath('totales.vendido_cop', '0')
            ->assertJsonCount(0, 'filas');
        $this->actingAs($finanzas)->getJson('/api/comercial/ventas/informe')->assertOk();
        $this->actingAs($vendedor)->getJson('/api/comercial/ventas/informe')->assertForbidden();
        $this->actingAs($vendedor)->postJson($ruta.'/'.$venta.'/abonos', ['operation_id' => (string) Str::uuid(), 'importe_cop' => '4294967296', 'referencia_fisica' => '00003', 'serie' => 'QA', 'medio' => 'Efectivo'])->assertUnprocessable();
        DB::table('asignaciones_comerciales')->where('vendedor_id', $vendedor->id)->delete();
        $this->getJson($ruta.'/'.$venta)->assertNotFound();
        $this->postJson($abonos, $recibo)->assertNotFound();
        $this->actingAs($this->actor('colaborador'))->getJson('/api/comercial/resumen')->assertForbidden();
        $this->actingAs($this->actor('vendedor'))->getJson($ruta.'/'.$venta)->assertNotFound();
        $this->getJson('/api/administracion/resumen')->assertForbidden();
        $this->actingAs($admin)->getJson('/api/administracion/resumen')->assertOk()->assertJsonPath('graduandos.total', 1);
        $this->getJson('/api/administracion/comunicaciones')->assertOk();
        $this->getJson('/api/graduandos/informe')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('filas.0.inscripciones', 1);
        config(['gastos.habilitados' => true]);
        foreach (['40000', '20000'] as $importe) {
            $this->postJson('/api/administracion/gastos', [
                'operation_id' => (string) Str::uuid(), 'concepto' => 'Gasto sintético '.$importe,
                'categoria' => 'Operación', 'fecha' => '2026-11-29', 'importe_cop' => $importe,
            ])->assertCreated();
        }
        $this->getJson('/api/administracion/gastos/total')->assertOk()->assertJsonPath('data.registrados_cop', '60000');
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
