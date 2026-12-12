<?php

namespace Tests\MySql;

use Illuminate\Support\Facades\DB;

class ConsultasVendedorTest extends CasoMySql
{
    public function test_copia_completa_minima_y_revalidada_por_cuenta(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(18)), escalaPwa: true);
        $ruta = '/api/comercial/copia-vendedor';
        $this->getJson($ruta)->assertUnauthorized();
        $this->actingAs($qa['cuentas']['admin'])->getJson($ruta)->assertForbidden();
        $this->actingAs($qa['cuentas']['a'])->getJson($ruta.'?cuenta_consulta='.$qa['cuentas']['b']->id)->assertForbidden();
        $this->getJson($ruta.'?cuenta_consulta[]='.$qa['cuentas']['a']->id)->assertForbidden();
        $this->getJson($ruta.'?cuenta_consulta='.$qa['cuentas']['a']->id)
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('cuenta', $qa['cuentas']['a']->id)
            ->assertJsonPath('ambito', 'programacion-activa')
            ->assertJsonCount(27, 'ceremonias')->assertJsonCount(208, 'inscripciones')->assertJsonCount(26, 'paquetes')
            ->assertJsonMissingPath('inscripciones.0.correo')->assertJsonMissingPath('inscripciones.0.telefono')
            ->assertJsonMissingPath('inscripciones.0.numero_documento')->assertJsonMissingPath('paquetes.0.descripcion')
            ->assertJsonMissing(['nombre' => 'Graduando exclusivo Altamira QA'])
            ->assertJsonMissing(['nombre' => 'Graduando histórico QA'])
            ->assertJsonMissing(['nombre' => 'Graduando cancelado QA']);
        $this->actingAs($qa['cuentas']['b'])->getJson($ruta)->assertOk()
            ->assertJsonCount(1, 'ceremonias')->assertJsonCount(14, 'inscripciones')
            ->assertJsonPath('ceremonias.0.inscripciones_asignadas', 14);
        $this->actingAs($qa['cuentas']['vacio'])->getJson($ruta)->assertOk()->assertJsonCount(13, 'inscripciones');
        $this->actingAs($qa['cuentas']['d'])->getJson($ruta)->assertOk()->assertJsonCount(13, 'inscripciones');

        $this->actingAs($qa['cuentas']['admin'])->postJson('/api/comercial/asignaciones', [
            'registro_id' => $qa['mismaPersona']->id, 'vendedor_id' => $qa['cuentas']['a']->id, 'asignar' => false,
        ])->assertOk();
        DB::table('paquetes')->where('id', $qa['paquetes'][0])->update(['activo' => false]);
        $this->actingAs($qa['cuentas']['a'])->getJson($ruta)->assertOk()
            ->assertJsonCount(207, 'inscripciones')->assertJsonCount(25, 'paquetes')->assertJsonCount(26, 'ceremonias');
        config(['catalogo.habilitado' => false]);
        $this->getJson($ruta)->assertServiceUnavailable();
        $this->assertDatabaseCount('ventas', 0);
    }

    public function test_programacion_inscripciones_y_revocacion_solo_del_actor(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(18)));
        $ceremonias = '/api/comercial/ceremonias';
        $inscripciones = '/api/comercial/inscripciones';

        $this->getJson($ceremonias)->assertUnauthorized();
        $this->actingAs($qa['cuentas']['admin'])->getJson($ceremonias)->assertForbidden();
        $this->actingAs($qa['cuentas']['finanzas'])->getJson($inscripciones)->assertForbidden();
        $this->actingAs($qa['cuentas']['a'])->getJson($ceremonias.'?opciones=1')
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private')->assertJsonPath('total', 27)
            ->assertJsonPath('data.0.id', $qa['principal']->id)->assertJsonPath('data.0.inscripciones_asignadas', 27)
            ->assertJsonPath('data.0.lugar', 'Auditorio Norte')->assertJsonPath('data.0.lugar_particular', true)
            ->assertJsonPath('data.1.lugar', 'Salón principal')->assertJsonPath('data.1.lugar_particular', false)
            ->assertJsonCount(1, 'opciones.instituciones')->assertJsonMissing(['id' => $qa['suspendida']->id, 'nombre' => $qa['suspendida']->nombre]);
        $this->getJson($ceremonias.'?page=2')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('from', 26);
        $this->getJson($ceremonias.'?programacion=historica')->assertOk()->assertJsonPath('total', 2)
            ->assertJsonPath('data.0.estado', 'cancelado')->assertJsonPath('data.1.estado', 'finalizado');
        $this->getJson($ceremonias.'?programacion=proxima')->assertOk()->assertJsonPath('data.0.id', $qa['principal']->id);
        $this->getJson($ceremonias.'?desde=2026-10-03&hasta=2026-10-02')->assertUnprocessable();
        $this->getJson($ceremonias.'?buscar=Horizonte&institucion_id='.$qa['institucionA']->id)->assertOk()->assertJsonPath('total', 27);
        $this->getJson($ceremonias.'?institucion_id='.$qa['institucionB']->id.'&vendedor_id='.$qa['cuentas']['b']->id)->assertOk()->assertJsonPath('total', 0);
        $this->getJson($ceremonias.'/'.$qa['exclusiva']->id)->assertNotFound();
        $this->getJson($inscripciones.'?ceremonia_id='.$qa['exclusiva']->id)->assertOk()->assertJsonPath('total', 0);
        $this->getJson($inscripciones.'?opciones=1&ceremonia_id='.$qa['principal']->id.'&page=2')
            ->assertOk()->assertJsonPath('total', 27)->assertJsonCount(2, 'data')->assertJsonCount(1, 'opciones.instituciones')
            ->assertJsonPath('data.1.nombre', 'Ana Morales QA')->assertJsonPath('data.1.programa', 'Diseño y comunicación')
            ->assertJsonMissingPath('data.1.numero_documento')->assertJsonMissingPath('data.1.telefono')->assertJsonMissingPath('data.1.correo');
        $this->getJson($inscripciones.'?buscar=Ana+Morales')->assertOk()->assertJsonPath('total', 3);
        $this->getJson($inscripciones.'?buscar=%25')->assertOk()->assertJsonPath('total', 0);
        foreach (['registroB', 'sinAsignar', 'registroCancelado'] as $fuera) {
            $this->getJson($inscripciones.'/'.$qa[$fuera]->id)->assertNotFound();
        }
        $this->getJson($inscripciones.'/'.$qa['registroHistorico']->id)->assertOk()
            ->assertJsonPath('ceremonia', $qa['historica']->nombre);

        $this->actingAs($qa['cuentas']['b'])->getJson($ceremonias)->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.id', $qa['exclusiva']->id);
        $this->actingAs($qa['cuentas']['vacio'])->getJson($inscripciones.'?opciones=1')->assertOk()
            ->assertJsonPath('total', 0)->assertJsonCount(0, 'opciones.ceremonias');
        $this->actingAs($qa['cuentas']['admin'])->postJson('/api/comercial/asignaciones', [
            'registro_id' => $qa['mismaPersona']->id, 'vendedor_id' => $qa['cuentas']['a']->id, 'asignar' => false,
        ])->assertOk();
        $this->actingAs($qa['cuentas']['a'])->getJson($inscripciones.'/'.$qa['mismaPersona']->id)->assertNotFound();
        $this->getJson($ceremonias.'/'.$qa['alterna']->id)->assertNotFound();
        $this->getJson($ceremonias)->assertOk()->assertJsonPath('total', 26);
        $this->assertDatabaseCount('ventas', 0);
        config(['comercial.habilitado' => false]);
        $this->getJson($ceremonias)->assertServiceUnavailable();
    }

    public function test_catalogo_ordinario_solo_activo_con_paginacion_y_detalle(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(18)));
        $ruta = '/api/administracion/paquetes';

        $this->actingAs($qa['cuentas']['a'])->getJson($ruta.'?page=2')->assertOk()
            ->assertJsonPath('meta.total', 26)->assertJsonCount(1, 'data');
        $this->getJson($ruta.'?buscar=VEN02-01')->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.componentes.0.cantidad', 2)->assertJsonPath('data.0.revision', 2);
        $this->getJson($ruta.'?estado=inactivo')->assertOk()->assertJsonPath('meta.total', 0);
        foreach ([26, 27] as $indice) {
            $this->getJson($ruta.'/'.$qa['paquetes'][$indice])->assertNotFound();
        }
        $this->getJson($ruta.'/papelera')->assertForbidden();
        $this->postJson($ruta.'/'.$qa['paquetes'][0].'/estado', ['activo' => false, 'revision' => 2])->assertForbidden();
        $this->actingAs($qa['cuentas']['admin'])->getJson($ruta.'?estado=inactivo')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson($ruta.'/papelera')->assertOk()->assertJsonPath('meta.total', 1);
        $this->actingAs($qa['cuentas']['finanzas'])->getJson($ruta)->assertForbidden();
        $this->getJson('/api/comercial/ventas')->assertOk()->assertJsonPath('total', 0);
        $this->assertSame(0, DB::table('ventas')->count());
    }
}
