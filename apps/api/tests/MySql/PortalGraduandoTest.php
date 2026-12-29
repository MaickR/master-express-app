<?php

namespace Tests\MySql;

use App\Models\User;

class PortalGraduandoTest extends CasoMySql
{
    use EscenarioGraduando;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $this->admin = $this->cuenta('administrador');
    }

    public function test_mi_compra_trae_contenido_total_pagado_saldo_y_abonos_y_nada_interno(): void
    {
        $evento = $this->graduacion($this->admin);
        ['cuenta' => $cuenta, 'registro' => $registro] = $this->unida($this->admin, $evento);
        ['cuenta' => $ajena] = $this->unida($this->admin, $evento, '777', 'otra@example.invalid');
        $vendedor = $this->cuenta('vendedor', null, ['name' => 'NOMBRE-DEL-VENDEDOR']);
        $finanzas = $this->cuenta('finanzas', null, ['name' => 'NOMBRE-DE-FINANZAS']);
        $venta = $this->vender($vendedor, $registro);
        $this->abonar($vendedor, $venta, 120000, $finanzas);
        $this->abonar($vendedor, $venta, 80000);

        $respuesta = $this->como($cuenta)->getJson('/api/mi-graduacion/compras')->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonCount(1, 'data.ventas')->assertJsonPath('data.disponible', true)->assertJsonPath('data.ventas.0.folio', 'V-000001')
            ->assertJsonPath('data.ventas.0.total', '500000')->assertJsonPath('data.ventas.0.pagado', '120000')->assertJsonPath('data.ventas.0.saldo', '380000')
            ->assertJsonPath('data.ventas.0.paquetes.0.contenido.0', ['nombre' => 'Toga', 'cantidad' => 1])
            ->assertJsonPath('data.ventas.0.ceremonia.estado', 'por_venir');
        $this->assertEquals(['120000' => 'confirmado', '80000' => 'por_confirmar'], array_column($respuesta->json('data.ventas.0.abonos'), 'estado', 'valor'));
        foreach (['NOMBRE-DEL-VENDEDOR', 'NOMBRE-DE-FINANZAS', 'vendedor', 'registrado', 'RESPONSABLE-INTERNO', 'NOTA-INTERNA', 'servicio', 'prenda', 'talla'] as $interno) {
            $this->assertStringNotContainsString($interno, $respuesta->getContent());
        }

        $this->como($ajena)->getJson('/api/mi-graduacion/compras?venta='.$venta)->assertOk()->assertJsonPath('data.ventas', []);
        foreach (['administrador', 'vendedor', 'finanzas', 'institucion'] as $rol) {
            $this->como($this->cuenta($rol))->getJson('/api/mi-graduacion/compras')->assertForbidden();
        }
        config(['comercial.habilitado' => false]);
        $this->como($cuenta)->getJson('/api/mi-graduacion/compras')->assertOk()->assertExactJson(['data' => ['disponible' => false, 'se_puede_pagar' => false, 'ventas' => [], 'pedidos' => []]]);
    }

    public function test_cambia_su_celular_y_no_toca_el_del_listado(): void
    {
        ['cuenta' => $cuenta, 'registro' => $registro] = $this->unida($this->admin, $this->graduacion($this->admin));
        $registro->graduando->forceFill(['telefono' => '3000000001'])->save();
        $this->como($cuenta)->postJson('/api/mi-graduacion/celular', ['celular' => '300 123'])->assertUnprocessable()->assertJsonValidationErrors('celular');
        $this->postJson('/api/mi-graduacion/celular', ['celular' => '+57 300 123 4567'])->assertOk()->assertJsonPath('celular', '3001234567');
        $this->postJson('/api/mi-graduacion/celular', ['celular' => '3001234567'])->assertOk();
        $this->assertSame('3001234567', $cuenta->fresh()->telefono);
        $this->assertSame('3000000001', $registro->graduando->fresh()->telefono);
        $this->assertDatabaseCount('eventos_de_cuenta', 1);
        $this->como($this->cuenta('vendedor'))->postJson('/api/mi-graduacion/celular', ['celular' => '3001234567'])->assertForbidden();
    }

    public function test_el_nombre_y_el_perfil_interno_siguen_cerrados_para_el_graduando(): void
    {
        ['cuenta' => $cuenta] = $this->unida($this->admin, $this->graduacion($this->admin));
        $this->como($cuenta)->postJson('/api/mi-perfil', ['nombre' => 'Otro Nombre'])->assertForbidden();
        $this->getJson('/api/mi-perfil')->assertForbidden();
        $this->postJson('/api/mi-perfil/identificador', ['email' => 'x@example.invalid', 'current_password' => 'x'])->assertForbidden();
        $this->assertSame('Valentina Soto Rios', $cuenta->fresh()->name);
    }
}
