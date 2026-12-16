<?php

namespace Tests\MySql;

use App\Models\User;
use App\Servicios\FolioVenta;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class FolioYGuiaTest extends CasoMySql
{
    public function test_el_folio_es_estable_unico_y_el_reintento_no_asigna_otro(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(8)), prefijo: 'folio'.Str::lower(Str::random(4)));
        $vendedor = $qa['cuentas']['a'];
        $operacion = (string) Str::uuid();
        $this->actingAs($vendedor);
        $venta = $this->postJson('/api/comercial/ventas', [
            'operation_id' => $operacion, 'registro_id' => $qa['asignada']->id,
            'paquete_id' => $qa['paquetes'][0], 'revision_paquete' => 2,
        ])->assertCreated()->json('venta_id');
        $folio = DB::table('ventas')->where('id', $venta)->value('folio');
        $this->assertNotNull($folio);
        $this->postJson('/api/comercial/ventas', [
            'operation_id' => $operacion, 'registro_id' => $qa['asignada']->id,
            'paquete_id' => $qa['paquetes'][0], 'revision_paquete' => 2,
        ])->assertCreated();
        $this->assertSame($folio, DB::table('ventas')->where('id', $venta)->value('folio'));
        $this->assertSame(1, DB::table('ventas')->where('folio', $folio)->count());
        $this->assertSame(FolioVenta::legible((int) $folio), $this->getJson('/api/comercial/ventas/'.$venta.'?propias=1')->assertOk()->json('folio'));
    }

    public function test_las_cuentas_nuevas_ven_la_guia_una_vez_y_las_existentes_no(): void
    {
        config(['comercial.habilitado' => true]);
        $existente = User::factory()->create();
        $existente->roles()->attach(DB::table('roles')->where('codigo', 'finanzas')->value('id'));
        DB::table('guias_rol')->insert(['user_id' => $existente->id, 'rol' => 'finanzas', 'vista_en' => now()]);
        $this->actingAs($existente->refresh())->getJson('/api/mi-sesion')->assertOk()->assertJsonPath('data.guias_vistas', ['finanzas']);
        $nueva = User::factory()->create();
        $nueva->roles()->attach(DB::table('roles')->where('codigo', 'finanzas')->value('id'));
        $this->actingAs($nueva->refresh())->getJson('/api/mi-sesion')->assertOk()->assertJsonPath('data.guias_vistas', []);
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'vendedor'])->assertForbidden();
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'finanzas'])->assertNoContent();
        $this->getJson('/api/mi-sesion')->assertJsonPath('data.guias_vistas', ['finanzas']);
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'finanzas'])->assertNoContent();
        $this->assertSame(1, DB::table('guias_rol')->where('user_id', $nueva->id)->count());
    }
}
