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

    public function test_el_formato_es_igual_en_php_y_sql_y_no_recorta_siete_cifras(): void
    {
        foreach ([1 => 'V-000001', 999999 => 'V-999999', 1000000 => 'V-1000000', 1000001 => 'V-1000001'] as $numero => $esperado) {
            $this->assertSame($esperado, FolioVenta::legible($numero));
            $this->assertSame($esperado, DB::selectOne('SELECT '.FolioVenta::sql('x.f').' f FROM (SELECT ? f) x', [$numero])->f);
        }
        $this->assertNull(DB::selectOne('SELECT '.FolioVenta::sql('x.f').' f FROM (SELECT NULL f) x')->f);
        $this->assertSame(3, FolioVenta::interpretar('V-000003'));
        $this->assertSame(3, FolioVenta::interpretar('000003'));
        $this->assertSame(3, FolioVenta::interpretar('v3'));
        $this->assertNull(FolioVenta::interpretar('A-000003'));
        $this->assertNull(FolioVenta::interpretar('3f2a9c1e'));
    }

    public function test_un_rollback_devuelve_el_numero_y_un_folio_externo_no_se_reemite(): void
    {
        DB::beginTransaction();
        $primero = FolioVenta::reservar();
        DB::rollBack();
        DB::beginTransaction();
        $this->assertSame($primero, FolioVenta::reservar());
        DB::rollBack();
        $valor = (int) DB::table('secuencias')->where('nombre', 'venta')->value('valor');
        DB::table('secuencias')->where('nombre', 'venta')->update(['valor' => 0]);
        try {
            $maximo = (int) DB::table('ventas')->max('folio');
            $this->assertSame($maximo + 1, FolioVenta::reservar());
        } finally {
            DB::table('secuencias')->where('nombre', 'venta')->update(['valor' => $valor]);
        }
    }

    public function test_la_migracion_posterior_numera_una_venta_sin_folio_sin_renumerar_las_demas(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(8)), prefijo: 'mig'.Str::lower(Str::random(4)));
        $this->actingAs($qa['cuentas']['a']);
        $ids = [];
        foreach ([0, 1] as $i) {
            $ids[] = $this->postJson('/api/comercial/ventas', ['operation_id' => (string) Str::uuid(),
                'registro_id' => $qa['asignada']->id, 'paquete_id' => $qa['paquetes'][$i], 'revision_paquete' => 2])->assertCreated()->json('venta_id');
        }
        $conservado = DB::table('ventas')->where('id', $ids[0])->value('folio');
        DB::table('ventas')->where('id', $ids[1])->update(['folio' => null]);
        $antes = DB::table('ventas')->where('id', $ids[1])->first(['precio_cop', 'vendedor_id', 'registro_id']);
        $maximo = (int) DB::table('ventas')->max('folio');
        $secuencia = (int) DB::table('secuencias')->where('nombre', 'venta')->value('valor');
        (require database_path('migrations/2026_12_16_000024_completar_folios_y_alinear_secuencia.php'))->up();
        $this->assertSame($conservado, DB::table('ventas')->where('id', $ids[0])->value('folio'));
        $nuevo = (int) DB::table('ventas')->where('id', $ids[1])->value('folio');
        $this->assertSame(max($maximo, $secuencia) + 1, $nuevo);
        $this->assertSame($nuevo, (int) DB::table('secuencias')->where('nombre', 'venta')->value('valor'));
        $this->assertEquals($antes, DB::table('ventas')->where('id', $ids[1])->first(['precio_cop', 'vendedor_id', 'registro_id']));
        $this->assertSame(0, DB::table('ventas')->whereNull('folio')->count());
    }

    public function test_la_busqueda_por_folio_es_exacta_paginada_y_respeta_el_ambito(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(8)), prefijo: 'busca'.Str::lower(Str::random(4)));
        ['a' => $vendedor, 'b' => $otro, 'finanzas' => $finanzas] = $qa['cuentas'];
        $this->actingAs($vendedor);
        $ventas = [];
        for ($i = 0; $i < 27; $i++) {
            $ventas[] = $this->postJson('/api/comercial/ventas', [
                'operation_id' => (string) Str::uuid(), 'registro_id' => $qa['asignada']->id,
                'paquete_id' => $this->paqueteIgual($qa['paquetes'][$i % 3]), 'revision_paquete' => 2,
            ])->assertCreated()->json('venta_id');
        }
        $this->actingAs($finanzas);
        $primera = array_column($this->getJson('/api/comercial/ventas?historial=1')->assertOk()->json('data'), 'id');
        $antigua = array_values(array_diff($ventas, $primera))[0];
        $this->actingAs($vendedor);
        $numero = (int) DB::table('ventas')->where('id', $antigua)->value('folio');
        $legible = FolioVenta::legible($numero);
        $this->postJson("/api/comercial/ventas/$antigua/abonos", [
            'operation_id' => (string) Str::uuid(), 'importe_cop' => (string) DB::table('ventas')->where('id', $antigua)->value('precio_cop'),
            'serie' => 'BUS', 'referencia_fisica' => (string) $numero, 'medio' => 'Efectivo',
        ])->assertCreated();
        $vendedor->forceFill(['activa' => false])->save();

        $this->actingAs($finanzas);
        $base = '/api/comercial/ventas?historial=1&cuenta_finanzas='.$finanzas->id;
        $this->assertGreaterThan(1, $this->getJson($base)->assertOk()->json('last_page'));
        $this->assertNotContains($antigua, array_column($this->getJson($base)->json('data'), 'id'));
        foreach ([$legible, substr($legible, 2), strtolower($legible)] as $texto) {
            $this->getJson($base.'&folio='.urlencode($texto))->assertOk()->assertJsonCount(1, 'data')
                ->assertJsonPath('data.0.id', $antigua)->assertJsonPath('data.0.folio', $legible)
                ->assertJsonPath('data.0.vendedor', $vendedor->name)->assertJsonPath('total', 1);
        }
        $this->getJson($base.'&folio=V-9999999')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson($base.'&folio=V-000000')->assertOk()->assertJsonCount(0, 'data');
        foreach (['BUS-1', 'abc', $antigua, '12345678901'] as $invalido) {
            $this->getJson($base.'&folio='.urlencode($invalido))->assertUnprocessable()->assertJsonValidationErrors('folio');
        }
        $this->getJson($base.'&folio='.$legible.'&atencion=saldo-pendiente')->assertJsonCount(1, 'data');
        $this->getJson($base.'&folio='.$legible.'&atencion=pagada')->assertJsonCount(0, 'data');
        $this->getJson($base.'&folio='.$legible.'&desde='.now('America/Bogota')->addDay()->toDateString())->assertJsonCount(0, 'data');
        $recibos = $this->getJson('/api/comercial/recibos?cuenta_finanzas='.$finanzas->id.'&folio='.$legible)->assertOk();
        $this->assertSame([$antigua], array_values(array_unique(array_column($recibos->json('data'), 'venta_id'))));
        $this->assertSame((string) $numero, $recibos->json('data.0.referencia_fisica'));
        $this->assertSame($legible, $recibos->json('data.0.folio'));

        $this->actingAs($otro);
        $this->getJson('/api/comercial/ventas?propias=1&folio='.$legible)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/comercial/recibos?propias=1&folio='.$legible)->assertOk()->assertJsonCount(0, 'data');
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
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'vendedor', 'cuenta' => $nueva->id])->assertForbidden();
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'finanzas'])->assertUnprocessable();
        // Una guía abierta por otra cuenta no marca la guía de la sesión actual.
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'finanzas', 'cuenta' => $existente->id])->assertConflict();
        $this->assertSame(0, DB::table('guias_rol')->where('user_id', $nueva->id)->count());
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'finanzas', 'cuenta' => $nueva->id])->assertNoContent();
        $this->getJson('/api/mi-sesion')->assertJsonPath('data.guias_vistas', ['finanzas']);
        $this->postJson('/api/mi-perfil/guia', ['rol' => 'finanzas', 'cuenta' => $nueva->id])->assertNoContent();
        $this->assertSame(1, DB::table('guias_rol')->where('user_id', $nueva->id)->count());
        $this->assertSame(1, DB::table('guias_rol')->where('user_id', $existente->id)->count());

        // Retirar y restituir el rol conserva la guía ya vista: una vez por cuenta y rol.
        $finanzas = DB::table('roles')->where('codigo', 'finanzas')->value('id');
        $nueva->roles()->detach($finanzas);
        $nueva->roles()->attach(DB::table('roles')->where('codigo', 'vendedor')->value('id'));
        $this->actingAs($nueva->refresh())->getJson('/api/mi-sesion')->assertJsonPath('data.guias_vistas', []);
        $nueva->roles()->attach($finanzas);
        $this->actingAs($nueva->refresh())->getJson('/api/mi-sesion')->assertJsonPath('data.guias_vistas', ['finanzas']);
    }
}
