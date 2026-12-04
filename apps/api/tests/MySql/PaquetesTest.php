<?php

namespace Tests\MySql;

use App\Models\Paquete;
use App\Models\Rol;
use App\Models\User;

class PaquetesTest extends CasoMySql
{
    private const string RUTA = '/api/administracion/paquetes';

    protected array $tablas = ['users', 'roles', 'rol_user', 'paquetes', 'auditoria_paquetes'];

    protected function setUp(): void
    {
        parent::setUp();
        config(['catalogo.habilitado' => true]);
    }

    public function test_admin_gestiona_paquetes_y_conserva_referencia_identificador_y_revision(): void
    {
        $actor = $this->autenticar('administrador');
        $alta = $this->postJson(self::RUTA, $this->entrada())->assertCreated()
            ->assertHeader('Cache-Control', 'no-store, private')->assertJsonPath('data.referencia', '0007')
            ->assertJsonPath('data.precio', 0)->assertJsonPath('data.moneda', 'COP')
            ->assertJsonPath('data.activo', true)->assertJsonPath('data.revision', 1);
        $id = $alta->json('data.id');
        $this->assertIsString($id);
        $ruta = self::RUTA.'/'.$id;
        $edicion = ['revision' => 1, 'nombre' => 'Impresiones QA', 'precio' => '4294967295', 'descripcion' => 'Formato físico'];
        $this->postJson($ruta, $edicion + ['referencia' => 'OTRA'])->assertUnprocessable()->assertJsonValidationErrors('referencia');
        $this->postJson($ruta, $edicion)->assertOk()->assertJsonPath('data.id', $id)
            ->assertJsonPath('data.referencia', '0007')->assertJsonPath('data.precio', 4294967295)->assertJsonPath('data.revision', 2);
        $this->postJson($ruta, $edicion)->assertConflict();
        $this->postJson($ruta.'/estado', ['revision' => 1, 'activo' => false])->assertConflict();
        $this->postJson($ruta.'/estado', ['revision' => 2, 'activo' => false])->assertOk()
            ->assertJsonPath('data.revision', 3)->assertJsonPath('data.activo', false);
        $this->getJson(self::RUTA.'?estado=activo')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::RUTA.'?estado=inactivo&buscar=0007')->assertOk()->assertJsonPath('data.0.id', $id);
        $this->getJson($ruta)->assertOk()->assertJsonPath('data.descripcion', 'Formato físico');
        $this->postJson($ruta.'/estado', ['revision' => 3, 'activo' => true])->assertOk()->assertJsonPath('data.revision', 4);
        $this->deleteJson($ruta)->assertMethodNotAllowed();
        $this->assertDatabaseHas('paquetes', ['id' => $id, 'referencia' => '0007', 'precio' => 4294967295, 'activo' => 1,
            'creado_por' => $actor->id, 'actualizado_por' => $actor->id, 'revision' => 4]);
        $this->postJson($ruta.'/retiro', ['revision' => 3])->assertConflict();
        $this->postJson($ruta.'/retiro', ['revision' => 4])->assertOk()->assertJsonPath('referenciado', false);
        $this->getJson($ruta)->assertNotFound();
        $this->getJson(self::RUTA.'?estado=inactivo')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::RUTA.'/papelera?buscar=0007')->assertOk()->assertJsonPath('data.0.id', $id)
            ->assertJsonPath('data.0.activo', false)->assertJsonPath('data.0.revision', 5)
            ->assertJsonPath('data.0.precio', 4294967295);
        $this->postJson($ruta.'/estado', ['revision' => 5, 'activo' => true])->assertConflict();
        $this->postJson($ruta.'/restauracion', ['revision' => 4])->assertConflict();
        $this->postJson($ruta.'/restauracion', ['revision' => 5])->assertOk()->assertJsonPath('data.activo', false)
            ->assertJsonPath('data.retirado_en', null);
        $this->postJson($ruta.'/restauracion', ['revision' => 6])->assertConflict();
        $this->getJson(self::RUTA.'/papelera')->assertOk()->assertJsonCount(0, 'data');
        $this->assertDatabaseHas('auditoria_paquetes', ['paquete_id' => $id, 'actor_id' => $actor->id, 'accion' => 'retirar-paquete']);
        $this->assertDatabaseHas('auditoria_paquetes', ['paquete_id' => $id, 'actor_id' => $actor->id, 'accion' => 'restaurar-paquete']);
        $this->postJson($ruta.'/estado', ['revision' => 6, 'activo' => true])->assertOk()->assertJsonPath('data.activo', true);
    }

    public function test_papelera_pagina_solo_el_conjunto_filtrado(): void
    {
        $this->autenticar('administrador');
        $referencias = array_map(fn (int $indice) => 'PAPELERA'.$indice, range(1, 26));
        foreach ([...$referencias, 'OTRA-REFERENCIA'] as $referencia) {
            (new Paquete)->forceFill($this->entrada(['referencia' => $referencia]) + [
                'activo' => false, 'retirado_en' => now(),
            ])->saveOrFail();
        }
        Paquete::query()->create($this->entrada(['referencia' => 'PAPELERA-ACTIVO']));

        $ruta = self::RUTA.'/papelera?buscar=PAPELERA';
        $primera = $this->getJson($ruta)->assertOk()->assertJsonCount(25, 'data')
            ->assertJsonPath('meta.from', 1)->assertJsonPath('meta.to', 25)->assertJsonPath('meta.total', 26);
        $this->getJson($primera->json('links.next'))->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.from', 26)->assertJsonPath('meta.to', 26)->assertJsonPath('meta.total', 26)
            ->assertJsonPath('links.next', null);
        $this->getJson($ruta.'&desde='.now('America/Bogota')->addDay()->toDateString())
            ->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_api_rechaza_precios_invalidos_y_referencias_numericas_o_duplicadas(): void
    {
        $this->autenticar('administrador');
        foreach ([-1, '-1', '1e3', '1.0', '1.000', '1,000', '1 000', 1.5, 4294967296, '4294967296', '99999999999', true, [], null, ''] as $precio) {
            $this->postJson(self::RUTA, $this->entrada(['precio' => $precio]))
                ->assertUnprocessable()->assertJsonValidationErrors('precio');
        }
        foreach (['1e3', '1000.0'] as $literal) {
            $this->call('POST', self::RUTA, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
                '{"referencia":"C-0","nombre":"Ensayo","precio":'.$literal.'}')
                ->assertUnprocessable()->assertJsonValidationErrors('precio');
        }
        $this->postJson(self::RUTA, $this->entrada(['referencia' => 7]))->assertUnprocessable()->assertJsonValidationErrors('referencia');
        $this->assertDatabaseCount('paquetes', 0);
        $this->postJson(self::RUTA, $this->entrada(['referencia' => 'QA_001', 'precio' => 25]))->assertCreated();
        $this->postJson(self::RUTA, $this->entrada(['referencia' => 'qa_001']))->assertUnprocessable()->assertJsonValidationErrors('referencia');
        $this->assertDatabaseCount('paquetes', 1);
    }

    public function test_protege_lectura_y_escritura_en_todos_los_roles_y_sin_habilitacion(): void
    {
        $paquete = Paquete::query()->create($this->entrada());
        $ruta = self::RUTA.'/'.$paquete->id;
        $this->getJson(self::RUTA)->assertUnauthorized();
        $this->postJson(self::RUTA, $this->entrada())->assertUnauthorized();
        foreach (['vendedor', 'finanzas', 'inventario', 'graduando', 'institucion'] as $rol) {
            $this->autenticar($rol);
            $this->getJson(self::RUTA)->assertForbidden();
            $this->getJson($ruta)->assertForbidden();
            $this->postJson(self::RUTA, $this->entrada())->assertForbidden();
            $this->postJson($ruta, ['revision' => 1, 'nombre' => 'Cambio', 'precio' => '999'])->assertForbidden();
            $this->postJson($ruta.'/estado', ['revision' => 1, 'activo' => false])->assertForbidden();
        }
        $this->autenticar('administrador', ['activa' => false]);
        $this->getJson(self::RUTA)->assertForbidden();
        $this->autenticar('administrador', ['cambio_clave_pendiente' => true]);
        $this->getJson(self::RUTA)->assertForbidden();
        $this->autenticar('administrador');
        config(['catalogo.habilitado' => false]);
        $this->getJson(self::RUTA)->assertServiceUnavailable();
        $this->assertDatabaseHas('paquetes', ['id' => $paquete->id, 'precio' => 0, 'activo' => 1, 'revision' => 1]);
    }

    public function test_busca_texto_literal_y_pagina_en_el_servidor(): void
    {
        $this->autenticar('administrador');
        foreach (range(1, 26) as $indice) {
            Paquete::query()->create($this->entrada(['referencia' => 'QA-'.$indice]));
        }
        Paquete::query()->create($this->entrada(['referencia' => 'QA_001', 'nombre' => 'Impresiones % para QA']));
        $this->getJson(self::RUTA)->assertOk()->assertJsonCount(25, 'data')->assertJsonPath('meta.total', 27);
        $this->getJson(self::RUTA.'?page=2')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson(self::RUTA.'?buscar=QA_')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson(self::RUTA.'?buscar='.rawurlencode('%'))->assertOk()->assertJsonPath('data.0.referencia', 'QA_001');
        $this->getJson(self::RUTA.'?estado=otro&page=-1')->assertUnprocessable()->assertJsonValidationErrors(['estado', 'page']);
    }

    public function test_componentes_y_consulta_de_colaborador(): void
    {
        $this->autenticar('administrador');
        $componentes = [['tipo' => 'producto', 'nombre' => 'Impresión QA', 'cantidad' => 2], ['tipo' => 'servicio', 'nombre' => 'Entrega QA', 'cantidad' => 1]];
        $id = $this->postJson(self::RUTA, $this->entrada(['componentes' => $componentes]))->assertCreated()->assertJsonPath('data.componentes', $componentes)->json('data.id');
        foreach ([0, -1, 1.5, '1e3', 1000001] as $cantidad) {
            $this->postJson(self::RUTA.'/'.$id, ['revision' => 1, 'nombre' => 'QA', 'precio' => '25', 'componentes' => [['tipo' => 'producto', 'nombre' => 'QA', 'cantidad' => $cantidad]]])->assertUnprocessable();
        }
        $this->autenticar('colaborador');
        $this->getJson(self::RUTA)->assertOk()->assertJsonPath('data.0.componentes', $componentes);
        $this->postJson(self::RUTA, $this->entrada())->assertForbidden();
        $this->postJson(self::RUTA.'/'.$id.'/estado', ['revision' => 1, 'activo' => false])->assertForbidden();
        $this->autenticar('administrador');
        $this->postJson(self::RUTA.'/'.$id.'/estado', ['revision' => 1, 'activo' => false])->assertOk();
        $this->autenticar('colaborador');
        $this->getJson(self::RUTA)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::RUTA.'/'.$id)->assertNotFound();
    }

    private function autenticar(string $rol, array $atributos = []): User
    {
        $actor = User::factory()->create($atributos);
        $actor->roles()->attach(Rol::query()->where('codigo', $rol)->firstOrFail());
        $this->actingAs($actor->refresh(), 'web');

        return $actor;
    }

    private function entrada(array $ajustes = []): array
    {
        return array_replace(['referencia' => '0007', 'nombre' => 'Paquete ficticio', 'precio' => '0'], $ajustes);
    }
}
