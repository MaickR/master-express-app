<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class VentaMultipaqueteTest extends CasoMySql
{
    public function test_varias_lineas_conservan_el_total_y_los_historicos(): void
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true]);
        $vendedor = $this->actor('vendedor');
        $otro = $this->actor('vendedor');
        $finanzas = $this->actor('finanzas');
        $admin = $this->actor('administrador');
        $institucion = Institucion::create(['nombre' => 'Instituto multipaquete QA', 'tipo' => 'universidad']);
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => now('America/Bogota')->addDay()->toDateString(),
            'actor_id' => $admin->id, 'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('a', 64), 'lugar' => 'Auditorio',
        ]);
        $evento->saveOrFail();
        $ceremonia = $evento->ceremonias()->create(['nombre' => 'Ceremonia multipaquete', 'orden' => 1, 'hora' => '09:00']);
        $registro = $this->inscripcion($ceremonia->id, $admin->id, 'Graduando multipaquete QA');
        DB::table('asignaciones_comerciales')->insert(['registro_id' => $registro->id, 'vendedor_id' => $vendedor->id]);
        $componentesA = [['tipo' => 'producto', 'nombre' => 'Retrato', 'cantidad' => 1]];
        $componentesB = [['tipo' => 'servicio', 'nombre' => 'Video', 'cantidad' => 1]];
        $paqueteA = $this->paquete('Paquete Alfa QA', 350000, $componentesA);
        $paqueteB = $this->paquete('Paquete Beta QA', 150000, $componentesB);
        $inactivo = $this->paquete('Paquete inactivo multipaquete', 10000, [], false);
        $ruta = '/api/comercial/ventas';
        $this->actingAs($vendedor);
        $antes = (int) DB::table('ventas')->sum('precio_cop');
        $operacion = (string) Str::uuid();
        $cuerpo = ['operation_id' => $operacion, 'registro_id' => $registro->id, 'lineas' => [
            ['paquete_id' => $paqueteA, 'revision_paquete' => 1],
            ['paquete_id' => $paqueteB, 'revision_paquete' => 1],
        ]];
        $this->postJson($ruta, $cuerpo + ['precio_cop' => '1'])->assertUnprocessable();
        $this->postJson($ruta, $cuerpo + ['vendedor_id' => $otro->id])->assertUnprocessable();
        DB::table('registros')->where('id', $registro->id)->update(['comercializable' => false]);
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro->id, 'lineas' => [
            ['paquete_id' => $paqueteA, 'revision_paquete' => 1],
        ]])->assertConflict();
        DB::table('registros')->where('id', $registro->id)->update(['comercializable' => true]);
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro->id, 'lineas' => [
            ['paquete_id' => $paqueteA, 'revision_paquete' => 1],
            ['paquete_id' => $paqueteA, 'revision_paquete' => 1],
        ]])->assertUnprocessable();
        $fallida = (string) Str::uuid();
        $this->postJson($ruta, ['operation_id' => $fallida, 'registro_id' => $registro->id, 'lineas' => [
            ['paquete_id' => $paqueteA, 'revision_paquete' => 1],
            ['paquete_id' => $paqueteB, 'revision_paquete' => 9],
        ]])->assertConflict();
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro->id, 'lineas' => [
            ['paquete_id' => $inactivo, 'revision_paquete' => 1],
        ]])->assertConflict();
        $this->assertDatabaseMissing('operaciones_comerciales', ['operation_id' => $fallida]);
        $this->assertSame($antes, (int) DB::table('ventas')->sum('precio_cop'));

        $venta = $this->postJson($ruta, $cuerpo)->assertCreated()->json('venta_id');
        $this->postJson($ruta, $cuerpo)->assertCreated()->assertJsonPath('venta_id', $venta);
        $this->postJson($ruta, ['lineas' => [['paquete_id' => $paqueteA, 'revision_paquete' => 1]]] + $cuerpo)->assertConflict();
        $this->assertSame(1, DB::table('ventas')->where('id', $venta)->count());
        $this->assertSame(2, DB::table('lineas_venta')->where('venta_id', $venta)->count());
        $this->assertSame(500000, (int) DB::table('ventas')->where('id', $venta)->value('precio_cop'));
        $this->assertSame(500000, (int) DB::table('lineas_venta')->where('venta_id', $venta)->sum('precio_cop'));
        $this->assertSame($vendedor->id, (int) DB::table('ventas')->where('id', $venta)->value('vendedor_id'));
        $this->assertSame(500000, (int) DB::table('ventas')->sum('precio_cop') - $antes);
        $this->assertSame(1000000, (int) DB::table('ventas')->join('lineas_venta', 'lineas_venta.venta_id', '=', 'ventas.id')
            ->where('ventas.id', $venta)->sum('ventas.precio_cop'));

        DB::table('paquetes')->where('id', $paqueteA)->update(['precio' => 999000, 'revision' => 2, 'nombre' => 'Precio nuevo']);
        $this->assertSame(350000, (int) DB::table('lineas_venta')->where('venta_id', $venta)->where('paquete_id', $paqueteA)->value('precio_cop'));
        $this->assertSame('Paquete Alfa QA', DB::table('lineas_venta')->where('venta_id', $venta)->where('paquete_id', $paqueteA)->value('nombre_paquete'));

        $detalle = $this->getJson($ruta.'/'.$venta.'?propias=1')->assertOk()
            ->assertJsonPath('precio_cop', '500000')->assertJsonPath('lineas_total', 2)
            ->assertJsonPath('lineas.0.precio_cop', '350000')->assertJsonPath('lineas.1.precio_cop', '150000')
            ->assertJsonPath('lineas.0.componentes.0.nombre', 'Retrato')->assertJsonPath('abonado_cop', '0')
            ->assertJsonPath('recaudado_cop', '0')->assertJsonPath('saldo_cop', '500000')->assertJsonPath('maximo_cop', '500000');
        $this->assertSame($venta, $detalle->json('id'));

        $abonos = $ruta.'/'.$venta.'/abonos';
        $confirmado = $this->postJson($abonos, ['operation_id' => (string) Str::uuid(), 'importe_cop' => '120000', 'serie' => 'QA-MP', 'referencia_fisica' => '500001', 'medio' => 'Efectivo'])
            ->assertCreated()->json('abono_id');
        $this->postJson($abonos, ['operation_id' => (string) Str::uuid(), 'importe_cop' => '80000', 'serie' => 'QA-MP', 'referencia_fisica' => '500001', 'medio' => 'Efectivo'])
            ->assertConflict();
        $pendiente = (string) Str::uuid();
        $abonoPendiente = $this->postJson($abonos, ['operation_id' => $pendiente, 'importe_cop' => '80000', 'serie' => 'QA-MP', 'referencia_fisica' => '500002', 'medio' => 'Transferencia'])
            ->assertCreated()->json('abono_id');
        $this->postJson($abonos, ['operation_id' => $pendiente, 'importe_cop' => '80000', 'serie' => 'QA-MP', 'referencia_fisica' => '500002', 'medio' => 'Transferencia'])
            ->assertCreated()->assertJsonPath('abono_id', $abonoPendiente);
        $this->actingAs($finanzas)->postJson($abonos.'/'.$confirmado.'/confirmacion', ['operation_id' => (string) Str::uuid()])->assertOk();
        $this->actingAs($vendedor)->getJson($ruta.'/'.$venta.'?propias=1')->assertOk()
            ->assertJsonPath('precio_cop', '500000')->assertJsonPath('abonado_cop', '200000')
            ->assertJsonPath('recaudado_cop', '120000')->assertJsonPath('por_verificar_cop', '80000')
            ->assertJsonPath('saldo_cop', '380000')->assertJsonPath('maximo_cop', '300000');
        $this->postJson($abonos, ['operation_id' => (string) Str::uuid(), 'importe_cop' => '300001', 'serie' => 'QA-MP', 'referencia_fisica' => '500003', 'medio' => 'Efectivo'])
            ->assertUnprocessable();
        $this->getJson('/api/comercial/recibos?propias=1&buscar=500002')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.importe_cop', '80000')
            ->assertJsonPath('data.0.venta_id', $venta)->assertJsonPath('data.0.lineas_total', 2)
            ->assertJsonPath('data.0.nombre', 'Graduando multipaquete QA');
        $this->getJson($ruta.'?propias=1&buscar=Paquete Beta QA')->assertOk()->assertJsonPath('data.0.id', $venta)
            ->assertJsonPath('data.0.precio_cop', '500000')->assertJsonPath('data.0.lineas_total', 2);
        $this->actingAs($otro)->getJson($ruta.'/'.$venta.'?propias=1')->assertNotFound();
        $this->postJson($abonos, ['operation_id' => (string) Str::uuid(), 'importe_cop' => '1', 'serie' => 'QA-MP', 'referencia_fisica' => '500009', 'medio' => 'Efectivo'])
            ->assertNotFound();
        $this->actingAs($admin)->postJson('/api/administracion/paquetes/'.$paqueteB.'/retiro', ['revision' => 1])
            ->assertOk()->assertJsonPath('referenciado', true);

        $historica = (string) Str::uuid();
        DB::table('ventas')->insert([
            'id' => $historica, 'registro_id' => $registro->id, 'vendedor_id' => $vendedor->id,
            'paquete_id' => $paqueteA, 'revision_paquete' => 1, 'referencia' => 'HIST-MP',
            'nombre_paquete' => 'Paquete Alfa QA', 'precio_cop' => 350000,
            'componentes' => json_encode($componentesA, JSON_THROW_ON_ERROR), 'created_at' => now(),
        ]);
        $this->actingAs($vendedor)->getJson($ruta.'/'.$historica.'?propias=1')->assertOk()
            ->assertJsonPath('precio_cop', '350000')->assertJsonPath('lineas.0.nombre_paquete', 'Paquete Alfa QA')
            ->assertJsonPath('lineas.0.componentes.0.nombre', 'Retrato');
        DB::table('lineas_venta')->insertUsing(
            ['venta_id', 'posicion', 'paquete_id', 'revision_paquete', 'referencia', 'nombre_paquete', 'precio_cop', 'componentes'],
            DB::table('ventas')->where('id', $historica)->select('id')->selectRaw('1, paquete_id, revision_paquete, referencia, nombre_paquete, precio_cop, componentes')
        );
        $this->assertSame(350000, (int) DB::table('ventas')->where('id', $historica)->value('precio_cop'));
        $this->assertSame(1, DB::table('lineas_venta')->where('venta_id', $historica)->count());
        $this->assertSame('Paquete Alfa QA', DB::table('ventas')->where('id', $historica)->value('nombre_paquete'));
    }

    public function test_la_venta_de_una_linea_y_los_listados_siguen_paginados(): void
    {
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true]);
        $vendedor = $this->actor('vendedor');
        $admin = $this->actor('administrador');
        $institucion = Institucion::create(['nombre' => 'Instituto paginado QA', 'tipo' => 'colegio']);
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => now('America/Bogota')->addDay()->toDateString(),
            'actor_id' => $admin->id, 'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('b', 64), 'lugar' => 'Salón',
        ]);
        $evento->saveOrFail();
        $ceremonia = $evento->ceremonias()->create(['nombre' => 'Ceremonia paginada', 'orden' => 1]);
        $registro = $this->inscripcion($ceremonia->id, $admin->id, 'Listado multipaquete QA');
        DB::table('asignaciones_comerciales')->insert(['registro_id' => $registro->id, 'vendedor_id' => $vendedor->id]);
        $paquete = $this->paquete('Paquete paginado QA', 10000, []);
        $this->actingAs($vendedor);
        $ruta = '/api/comercial/ventas';
        $venta = null;
        for ($i = 0; $i < 26; $i++) {
            $venta = $this->postJson($ruta, [
                'operation_id' => (string) Str::uuid(), 'registro_id' => $registro->id,
                'paquete_id' => $paquete, 'revision_paquete' => 1,
            ])->assertCreated()->json('venta_id');
        }
        $this->assertSame(1, DB::table('lineas_venta')->where('venta_id', $venta)->count());
        $this->getJson($ruta.'?propias=1&buscar=Listado multipaquete&page=2')->assertOk()->assertJsonPath('total', 26)->assertJsonCount(1, 'data');
        for ($i = 0; $i < 26; $i++) {
            $this->postJson($ruta.'/'.$venta.'/abonos', [
                'operation_id' => (string) Str::uuid(), 'importe_cop' => '1', 'serie' => 'QA-PG',
                'referencia_fisica' => 'PG-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT), 'medio' => 'Efectivo',
            ])->assertCreated();
        }
        $this->getJson('/api/comercial/recibos?propias=1&estado=por-verificar&buscar=Listado multipaquete&page=2')
            ->assertOk()->assertJsonPath('total', 26)->assertJsonPath('from', 26)
            ->assertJsonPath('data.0.importe_cop', '1');
        $this->getJson($ruta.'/'.$venta.'?propias=1')->assertOk()->assertJsonPath('abonado_cop', '26')->assertJsonPath('precio_cop', '10000');
    }

    private function inscripcion(int $ceremonia, int $admin, string $nombre): Registro
    {
        $registro = new Registro;
        $registro->forceFill([
            'graduando_id' => Graduando::create(['nombre_completo' => $nombre])->id,
            'ceremonia_id' => $ceremonia, 'actor_id' => $admin, 'operation_id' => (string) Str::uuid(),
            'huella_solicitud' => str_repeat('c', 64),
        ])->saveOrFail();

        return $registro;
    }

    private function paquete(string $nombre, int $precio, array $componentes, bool $activo = true): int
    {
        return DB::table('paquetes')->insertGetId([
            'nombre' => $nombre, 'referencia' => 'MP-'.strtoupper(bin2hex(random_bytes(4))), 'precio' => $precio,
            'componentes' => json_encode($componentes, JSON_THROW_ON_ERROR), 'activo' => $activo, 'revision' => 1,
        ]);
    }

    private function actor(string $rol): User
    {
        $usuario = User::factory()->create();
        $usuario->roles()->attach(Rol::where('codigo', $rol)->firstOrFail());

        return $usuario->refresh();
    }
}
