<?php

namespace Tests\MySql;

use App\Models\Registro;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

class EnviosYMensajesTest extends CasoMySql
{
    use EscenarioFotos;

    private User $admin;

    private User $cuenta;

    private Registro $registro;

    protected function setUp(): void
    {
        parent::setUp();
        $this->almacenPropio();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $this->admin = $this->cuenta('administrador');
        ['cuenta' => $this->cuenta, 'registro' => $this->registro] = $this->unida($this->admin, $this->graduacion($this->admin));
        $this->pasada($this->registro->ceremonia->evento);
    }

    public function test_pide_corrige_y_sigue_el_envio_hasta_que_sale(): void
    {
        $venta = $this->comprar($this->registro, 0, 2);
        $this->como($this->admin)->getJson('/api/administracion/envios-de-fotos?vista=sin_datos')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.impresas', 2);
        $this->pedir($venta, ['celular' => '123'])->assertUnprocessable()->assertJsonValidationErrors('celular');
        $this->pedir($venta)->assertOk()->assertJsonPath('data.envio.estado', 'preparando')->assertJsonPath('data.envio.direccion', 'Calle 10 # 20-30');
        $this->pedir($venta, ['ciudad' => 'Tunja'])->assertConflict();
        $this->pedir($venta, ['ciudad' => 'Tunja', 'revision' => 1])->assertOk()->assertJsonPath('data.envio.ciudad', 'Tunja');

        $id = DB::table('envios_de_fotos')->value('id');
        $this->mover($id, 1, 'enviado', ['transportadora' => 'Servientrega', 'guia' => '123'])->assertConflict();
        $this->mover($id, 2, 'entregado', ['entregado_a' => 'Rosa'])->assertConflict();
        $this->mover($id, 2, 'enviado', ['transportadora' => 'Servientrega'])->assertUnprocessable()->assertJsonValidationErrors('guia');
        $this->mover($id, 2, 'enviado', ['transportadora' => 'Servientrega', 'guia' => '987'])->assertOk();
        $this->pedir($venta, ['revision' => 3])->assertConflict()->assertJsonPath('message', 'Tus fotos ya salieron. Si la dirección está mal, escríbenos por «Ayuda».');
        $this->como($this->cuenta)->getJson('/api/mi-graduacion/fotos')->assertJsonPath('data.compras.0.envio.guia', '987')->assertJsonPath('data.compras.0.envio.estado', 'enviado');
        $this->mover($id, 3, 'devuelto', ['motivo' => 'No había nadie'])->assertOk();
        $this->pedir($venta, ['revision' => 4, 'direccion' => 'Carrera 5 # 1-2'])->assertOk()->assertJsonPath('data.envio.estado', 'preparando')->assertJsonPath('data.envio.guia', null);
        $this->mover($id, 5, 'enviado', ['transportadora' => 'Servientrega', 'guia' => '988'])->assertOk();
        $this->mover($id, 6, 'entregado', ['entregado_a' => 'Rosa Ríos'])->assertOk()->assertJsonPath('data.entregado_a', 'Rosa Ríos');
        $this->assertDatabaseCount('eventos_de_envios', 7);
    }

    public function test_solo_con_la_compra_pagada_propia_y_con_impresas(): void
    {
        $this->pedir($this->comprar($this->registro, 0, 2, pagada: false))->assertConflict();
        $this->pedir($this->comprar($this->registro, 2, 0))->assertConflict();
        ['registro' => $otro] = $this->unida($this->admin, $this->registro->ceremonia->evento, '777', 'otra@example.invalid');
        $this->pedir($this->comprar($otro, 0, 2))->assertNotFound();
        $this->assertDatabaseCount('envios_de_fotos', 0);
    }

    public function test_las_recoge_y_repetir_no_duplica(): void
    {
        $venta = $this->comprar($this->registro, 0, 2);
        $cuerpo = ['modo' => 'recoge', 'revision' => 0, 'operation_id' => $this->uuid()];
        foreach ([1, 2] as $vez) {
            $this->como($this->cuenta)->postJson("/api/mi-graduacion/compras/{$venta}/envio", $cuerpo)->assertOk()->assertJsonPath('data.envio.modo', 'recoge')->assertJsonPath('data.envio.revision', 1);
        }
        $id = DB::table('envios_de_fotos')->value('id');
        $this->mover($id, 1, 'enviado', ['transportadora' => 'Servientrega', 'guia' => '1'])->assertConflict();
        $this->mover($id, 1, 'entregado', ['entregado_a' => 'Valentina'])->assertOk();
    }

    public function test_escribe_recibe_respuesta_y_se_resuelve(): void
    {
        $this->escribir(['motivo' => 'pago'])->assertUnprocessable()->assertJsonValidationErrors('recibo');
        $this->escribir(['motivo' => 'datos', 'recibo' => 'A-1'])->assertUnprocessable();
        $operacion = ['motivo' => 'pago', 'recibo' => 'A-120', 'operation_id' => $this->uuid()];
        $id = $this->escribir($operacion)->assertCreated()->json('data.id');
        $this->escribir($operacion)->assertCreated()->assertJsonPath('data.id', $id);
        $this->assertDatabaseCount('mensajes_de_graduandos', 1);

        $this->como($this->admin)->getJson('/api/administracion/mensajes?motivo=pago&buscar=A-120')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.numero', str_pad((string) $id, 4, '0', STR_PAD_LEFT));
        $this->getJson('/api/administracion/mensajes?motivo=fotos')->assertJsonCount(0, 'data');
        $this->getJson("/api/administracion/mensajes/{$id}")->assertOk()->assertJsonPath('data.ceremonias.0.registro_id', $this->registro->id);
        $this->atender($id, 1, ['texto' => 'Lo estamos buscando.'])->assertOk()->assertJsonPath('data.estado', 'respondida');
        $this->atender($id, 1, ['texto' => 'Otra respuesta'])->assertConflict();
        $respuesta = $this->como($this->cuenta)->getJson('/api/mi-graduacion/mensajes')->assertJsonPath('data.0.por_ver', true)->assertJsonPath('data.0.lineas.1.texto', 'Lo estamos buscando.');
        $this->assertStringNotContainsString($this->admin->name, $respuesta->getContent());
        $this->postJson("/api/mi-graduacion/mensajes/{$id}/visto")->assertOk();
        $this->postJson("/api/mi-graduacion/mensajes/{$id}/respuesta", ['texto' => 'Gracias, sigo esperando.', 'operation_id' => $this->uuid()])->assertOk();
        $this->getJson('/api/mi-graduacion/mensajes')->assertJsonPath('data.0.estado', 'enviada')->assertJsonPath('data.0.por_ver', false);
        $this->atender($id, 3, ['resuelto' => true])->assertOk()->assertJsonPath('data.estado', 'resuelta');
        $this->como($this->cuenta)->postJson("/api/mi-graduacion/mensajes/{$id}/respuesta", ['texto' => 'Una cosa más', 'operation_id' => $this->uuid()])->assertConflict();
        ['cuenta' => $otra] = $this->unida($this->admin, $this->registro->ceremonia->evento, '777', 'otra@example.invalid');
        $this->como($otra)->getJson('/api/mi-graduacion/mensajes')->assertJsonPath('data', []);
        $this->postJson("/api/mi-graduacion/mensajes/{$id}/visto")->assertNotFound();
        $this->postJson("/api/mi-graduacion/mensajes/{$id}/respuesta", ['texto' => 'No es mío', 'operation_id' => $this->uuid()])->assertNotFound();
    }

    public function test_esta_foto_no_es_mia_llega_con_la_foto_y_solo_si_es_suya(): void
    {
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->escribir(['motivo' => 'fotos', 'foto_id' => $una])->assertNotFound();
        $this->publicar($this->admin, $this->registro->id, $this->comprar($this->registro, 1), [$una])->assertOk();
        ['cuenta' => $otra] = $this->unida($this->admin, $this->registro->ceremonia->evento, '777', 'otra@example.invalid');
        $this->escribir(['motivo' => 'fotos', 'foto_id' => $una], $otra)->assertNotFound();
        $id = $this->escribir(['motivo' => 'fotos', 'foto_id' => $una])->assertCreated()->json('data.id');
        $this->como($this->admin)->getJson("/api/administracion/mensajes/{$id}")->assertJsonPath('data.foto', ['id' => $una, 'registro_id' => $this->registro->id, 'estado' => 'publicada']);
        $this->postJson("/api/administracion/fotos/personas/{$this->registro->id}/retiro", ['fotos' => [$una], 'motivo' => 'Es de otra persona', 'operation_id' => $this->uuid()])->assertOk();
        $this->como($this->cuenta)->getJson('/api/mi-graduacion/mensajes')->assertJsonPath('data.0.foto_id', null);
    }

    private function pedir(string $venta, array $cambios = []): TestResponse
    {
        return $this->como($this->cuenta)->postJson("/api/mi-graduacion/compras/{$venta}/envio", $cambios + ['modo' => 'direccion', 'departamento' => 'Boyacá', 'ciudad' => 'Duitama', 'direccion' => 'Calle 10 # 20-30', 'barrio' => 'Centro', 'indicaciones' => 'Casa azul', 'recibe' => 'Rosa Ríos', 'celular' => '3001234567', 'revision' => 0, 'operation_id' => $this->uuid()]);
    }

    private function mover(int $id, int $revision, string $estado, array $datos): TestResponse
    {
        return $this->como($this->admin)->postJson("/api/administracion/envios-de-fotos/{$id}", $datos + ['estado' => $estado, 'revision' => $revision, 'operation_id' => $this->uuid()]);
    }

    private function escribir(array $datos, ?User $quien = null): TestResponse
    {
        return $this->como($quien ?? $this->cuenta)->postJson('/api/mi-graduacion/mensajes', $datos + ['texto' => 'Pagué y no aparece.', 'operation_id' => $this->uuid()]);
    }

    private function atender(int $id, int $revision, array $datos): TestResponse
    {
        return $this->como($this->admin)->postJson("/api/administracion/mensajes/{$id}", $datos + ['resuelto' => false, 'revision' => $revision, 'operation_id' => $this->uuid()]);
    }
}
