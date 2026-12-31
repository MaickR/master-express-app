<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use App\Servicios\NombresParecidos;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GestionVentasTest extends CasoMySql
{
    private const string VENTAS = '/api/comercial/ventas';

    protected function setUp(): void
    {
        parent::setUp();
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true]);
    }

    public function test_un_recibo_paga_las_compras_de_varias_personas(): void
    {
        [$vendedor, $finanzas, $ceremonia, $paquete] = $this->escenario();
        $otro = $this->actor('vendedor');
        DB::table('autorizaciones_ceremonia')->insert(['ceremonia_id' => $ceremonia, 'vendedor_id' => $otro->id]);
        $ventas = collect(['Ana Ruiz', 'Beto Ruiz', 'Caro Ruiz'])->map(fn (string $nombre): string => $this->vender($vendedor, $this->inscribir($ceremonia, $nombre), $paquete));
        $parte = fn (int $numero, array $cambios = []): array => $cambios + ['operation_id' => (string) Str::uuid(), 'importe_cop' => '50000', 'serie' => 'A', 'referencia_fisica' => '100', 'medio' => 'Efectivo', 'parte' => $numero, 'partes' => 3];
        $ruta = fn (int $cual): string => self::VENTAS.'/'.$ventas[$cual].'/abonos';

        $this->postJson($ruta(0), $parte(1, ['parte' => 4]))->assertUnprocessable();
        $this->postJson($ruta(0), $parte(1, ['parte' => null]))->assertUnprocessable();
        $primera = $this->postJson($ruta(0), $parte(1))->assertCreated()->json('abono_id');
        // Repetir la parte, cambiar cuántas son, otro medio, otro vendedor o usarlo suelto es un error.
        $this->postJson($ruta(1), $parte(1))->assertConflict();
        $this->postJson($ruta(1), $parte(2, ['partes' => 2]))->assertConflict();
        $this->postJson($ruta(1), $parte(2, ['medio' => 'Nequi']))->assertConflict();
        $this->postJson($ruta(1), array_diff_key($parte(1), ['parte' => 1, 'partes' => 1]))->assertConflict();
        $ajena = $this->vender($otro, $this->inscribir($ceremonia, 'Dora Paz'), $paquete);
        $this->postJson(self::VENTAS.'/'.$ajena.'/abonos', $parte(2))->assertConflict();
        $this->actingAs($vendedor)->postJson($ruta(1), $parte(2))->assertCreated();
        $this->postJson($ruta(2), $parte(3))->assertCreated();

        $this->getJson('/api/comercial/recibos?propias=1&buscar=100&por_pagina=10')->assertOk()->assertJsonPath('total', 3)
            ->assertJsonPath('data.0.recibo_total_cop', '150000')->assertJsonPath('data.0.partes', 3);
        // Una novedad y su corrección valen para el recibo completo.
        $this->actingAs($finanzas)->postJson($ruta(0).'/'.$primera.'/novedad', ['operation_id' => (string) Str::uuid(), 'motivo' => 'El número no es ese'])->assertOk();
        $this->assertSame(3, DB::table('abonos')->where('novedad', 'El número no es ese')->count());
        $this->actingAs($vendedor)->postJson($ruta(0).'/'.$primera.'/correccion', ['operation_id' => (string) Str::uuid(), 'serie' => 'A', 'referencia_fisica' => '101', 'medio' => 'Efectivo'])->assertOk();
        $this->assertSame(3, DB::table('abonos')->where('referencia_fisica', '101')->whereNull('novedad')->count());
    }

    public function test_el_valor_se_corrige_solo_cuando_finanzas_avisa(): void
    {
        [$vendedor, $finanzas, $ceremonia, $paquete] = $this->escenario();
        $venta = $this->vender($vendedor, $this->inscribir($ceremonia, 'Elena Ruiz'), $paquete);
        $abono = $this->abonar($venta, '700', '50000');
        $ruta = self::VENTAS.'/'.$venta.'/abonos/'.$abono;
        $cambio = fn (string $valor): array => ['operation_id' => (string) Str::uuid(), 'serie' => 'QA', 'referencia_fisica' => '700', 'medio' => 'Nequi', 'importe_cop' => $valor];
        $this->postJson($ruta.'/correccion', $cambio('60000'))->assertConflict();
        $this->actingAs($finanzas)->postJson($ruta.'/novedad', ['operation_id' => (string) Str::uuid(), 'motivo' => 'El valor no es igual.'])->assertOk();
        $this->actingAs($vendedor);
        foreach (['40000', '100001'] as $fuera) {
            $this->postJson($ruta.'/correccion', $cambio($fuera))->assertConflict();
        }
        $this->postJson($ruta.'/correccion', $cambio('0'))->assertUnprocessable();
        $this->assertDatabaseHas('abonos', ['id' => $abono, 'importe_cop' => 50000, 'medio' => 'Efectivo']);
        $this->postJson($ruta.'/correccion', $cambio('60000'))->assertOk()->assertJsonPath('antes.importe_cop', '50000');
        $this->assertDatabaseHas('abonos', ['id' => $abono, 'importe_cop' => 60000, 'medio' => 'Nequi', 'novedad' => null]);
    }

    public function test_finanzas_confirma_varios_y_dice_por_que_no_los_demas(): void
    {
        [$vendedor, $finanzas, $ceremonia, $paquete] = $this->escenario();
        $abonos = collect(range(1, 3))->map(fn (int $n): string => $this->abonar($this->vender($vendedor, $this->inscribir($ceremonia, 'Persona '.chr(64 + $n).' Mil'), $paquete), (string) $n, $n === 3 ? '50000' : '100000'));
        DB::table('abonos')->where('id', $abonos[2])->update(['registrado_por' => $finanzas->id]);
        $cuerpo = ['operation_id' => (string) Str::uuid(), 'abonos' => $abonos->all()];
        $ruta = '/api/comercial/recaudos/confirmacion';
        $this->postJson($ruta, $cuerpo)->assertForbidden();
        $this->actingAs($finanzas)->getJson('/api/comercial/recaudos/por-vendedor')->assertOk()->assertJsonCount(2, 'data');
        foreach ([1, 2] as $_) {
            $this->postJson($ruta, $cuerpo)->assertOk()->assertJsonPath('confirmados', [$abonos[0], $abonos[1]])->assertJsonPath('total_cop', '200000')
                ->assertJsonPath('omitidos.0.motivo', 'Lo registraste tú. Debe confirmarlo otra persona.');
        }
        $this->assertSame(2, DB::table('operaciones_comerciales')->where('accion', 'confirmar')->count());
        $this->assertSame(2, DB::table('ventas')->whereNotNull('pagada_en')->count());
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid()] + $cuerpo)->assertOk()->assertJsonPath('confirmados', [])->assertJsonPath('omitidos.0.motivo', 'Ya estaba confirmado.');
        // Todo pagado pero sin confirmar ya no se cobra, y las fechas pueden ser las de la confirmación.
        $this->getJson(self::VENTAS.'?atencion=por-cobrar')->assertOk()->assertJsonPath('total', 1);
        $hoy = now('America/Bogota')->toDateString();
        $ayer = now('America/Bogota')->subDay()->toDateString();
        DB::table('abonos')->update(['created_at' => now()->subDays(3)]);
        $this->getJson('/api/comercial/recibos?estado=confirmado&por_fecha=confirmacion&desde='.$hoy.'&hasta='.$hoy)->assertOk()->assertJsonPath('total', 2);
        $this->getJson('/api/comercial/recibos?estado=confirmado&desde='.$ayer.'&hasta='.$hoy)->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/comercial/panel-finanzas')->assertOk()->assertJsonPath('recibos.atrasados', 1)->assertJsonPath('recibos.por_corregir', 0);
        $suya = DB::table('abonos')->where('id', $abonos[2])->value('venta_id');
        $this->postJson(self::VENTAS.'/'.$suya.'/abonos/'.$abonos[2].'/novedad', ['operation_id' => (string) Str::uuid(), 'motivo' => 'El valor no es igual.'])->assertOk();
        $this->getJson('/api/comercial/panel-finanzas')->assertJsonPath('recibos.atrasados', 0)->assertJsonPath('recibos.por_corregir', 1)->assertJsonPath('recibos.por_corregir_cop', '50000');
        $this->getJson('/api/comercial/recaudos/por-vendedor')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($vendedor)->getJson('/api/comercial/panel-vendedor')->assertOk()->assertJsonPath('cartera.recibos_por_corregir', 1);
        $this->actingAs($finanzas);
        $venta = DB::table('abonos')->where('id', $abonos[0])->value('venta_id');
        $this->postJson(self::VENTAS.'/'.$venta.'/abonos/'.$abonos[0].'/novedad', ['operation_id' => (string) Str::uuid(), 'motivo' => 'Tarde para esto'])->assertConflict();
    }

    public function test_anular_conserva_la_venta_y_libera_el_paquete(): void
    {
        [$vendedor, $finanzas, $ceremonia, $paquete] = $this->escenario();
        $persona = $this->inscribir($ceremonia, 'Elsa Mora');
        $venta = $this->vender($vendedor, $persona, $paquete);
        $anular = ['operation_id' => (string) Str::uuid(), 'motivo' => 'Se equivocó de persona'];
        $ruta = self::VENTAS.'/'.$venta.'/anulacion';
        $this->actingAs($finanzas)->postJson($ruta, $anular)->assertForbidden();
        $otro = $this->actor('vendedor');
        DB::table('autorizaciones_ceremonia')->insert(['ceremonia_id' => $ceremonia, 'vendedor_id' => $otro->id]);
        $this->actingAs($otro)->postJson($ruta, $anular)->assertNotFound();
        $this->actingAs($vendedor)->postJson($ruta, ['motivo' => ''] + $anular)->assertUnprocessable();
        $this->postJson($ruta, $anular)->assertOk()->assertJsonPath('accion', 'anular');
        $this->postJson($ruta, $anular)->assertOk();
        $this->postJson($ruta, ['operation_id' => (string) Str::uuid()] + $anular)->assertConflict();
        $this->postJson(self::VENTAS.'/'.$venta.'/abonos', $this->pago('9', '100000'))->assertConflict();

        $this->getJson('/api/comercial/panel-vendedor')->assertOk()->assertJsonPath('cartera.operaciones', 0)->assertJsonPath('cartera.saldo_cop', '0');
        $this->getJson(self::VENTAS.'?propias=1')->assertOk()->assertJsonPath('total', 0);
        $this->getJson(self::VENTAS.'?propias=1&atencion=anuladas')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.motivo_anulacion', 'Se equivocó de persona');
        $this->getJson(self::VENTAS.'/'.$venta.'?propias=1')->assertOk()->assertJsonPath('anulada_por', $vendedor->name)->assertJsonPath('lineas.0.componentes.0.nombre', 'Toga');
        $this->getJson('/api/comercial/inscripciones?con_compra=1&compra=sin-compra')->assertOk()->assertJsonPath('total', 1);

        $nueva = $this->vender($vendedor, $persona, $paquete);
        $this->abonar($nueva, '10', '100000');
        $this->postJson(self::VENTAS.'/'.$nueva.'/anulacion', ['operation_id' => (string) Str::uuid()] + $anular)->assertConflict();
    }

    public function test_la_ceremonia_dice_quien_compro_quien_debe_y_quien_pago(): void
    {
        [$vendedor, , $ceremonia, $paquete] = $this->escenario();
        $otro = $this->actor('vendedor');
        DB::table('autorizaciones_ceremonia')->insert(['ceremonia_id' => $ceremonia, 'vendedor_id' => $otro->id]);
        $this->inscribir($ceremonia, 'Zoe Sin');
        $debe = $this->vender($vendedor, $this->inscribir($ceremonia, 'Mia Debe'), $paquete);
        $this->abonar($debe, '1', '50000');
        $this->abonar($this->vender($vendedor, $this->inscribir($ceremonia, 'Leo Paga'), $paquete), '2', '100000');
        $this->vender($otro, $this->inscribir($ceremonia, 'Ana Ajena'), $paquete);

        $lista = fn (string $filtro = ''): string => '/api/comercial/inscripciones?con_compra=1&por_pagina=10&ceremonia_id='.$ceremonia.$filtro;
        $this->actingAs($vendedor)->getJson($lista())->assertOk()->assertJsonPath('total', 4)
            ->assertJsonPath('data.0.nombre', 'Ana Ajena')->assertJsonPath('data.0.compra', 'debe')->assertJsonPath('data.0.por_cobrar_cop', '0')->assertJsonPath('data.0.paquetes_comprados.0.venta_id', null)
            ->assertJsonPath('data.2.nombre', 'Mia Debe')->assertJsonPath('data.2.por_cobrar_cop', '50000')->assertJsonPath('data.2.venta_por_cobrar', $debe);
        $this->getJson($lista('&compra=sin-compra'))->assertJsonPath('total', 1)->assertJsonPath('data.0.nombre', 'Zoe Sin')->assertJsonPath('data.0.celular', '3001234567');
        $this->getJson($lista('&compra=pagado'))->assertJsonPath('total', 1)->assertJsonPath('data.0.nombre', 'Leo Paga');
        $this->getJson('/api/comercial/ceremonias?con_compra=1&por_pagina=10')->assertOk()->assertJsonPath('data.0.inscripciones_asignadas', 4)->assertJsonPath('data.0.con_compra', 3);
        $this->getJson(self::VENTAS.'?propias=1&por_pagina=10')->assertOk()->assertJsonPath('per_page', 10)->assertJsonPath('data.0.celular', '3001234567');
    }

    public function test_registrar_en_una_ceremonia_pasada_se_confirma(): void
    {
        [$vendedor, , $ceremonia] = $this->escenario(-3);
        $alta = ['operation_id' => (string) Str::uuid(), 'ceremonia_id' => $ceremonia, 'nombres' => 'Iván', 'apellidos' => 'Peña', 'telefono' => '3009998877'];
        $this->actingAs($vendedor)->postJson('/api/comercial/inscripciones/alta-operativa', $alta)->assertConflict()->assertJsonPath('codigo', 'ceremonia_pasada');
        $this->postJson('/api/comercial/inscripciones/alta-operativa', $alta + ['ya_paso' => true])->assertOk()->assertJsonPath('resultado', 'inscrito');
        $this->getJson('/api/comercial/ceremonias?programacion=pasada')->assertOk()->assertJsonPath('total', 1);
    }

    public function test_reconoce_nombres_parecidos(): void
    {
        foreach ([['José Pérez', 'jose perez'], ['Ana María Gómez Ruiz', 'Ana Gómez'], ['Gómez Ruiz Ana', 'Ana Gómez'], ['Carolina Rodríguez', 'Carolina Rodrigues'], ['María de los Ángeles Díaz', 'Maria Angeles Diaz']] as [$uno, $otro]) {
            $this->assertTrue(NombresParecidos::coinciden($uno, $otro), $uno.' / '.$otro);
        }
        foreach ([['Ana Gómez', 'Ana Ruiz'], ['Luis Paz', 'Luisa Paz'], ['Pedro Díaz', 'Pablo Díaz']] as [$uno, $otro]) {
            $this->assertFalse(NombresParecidos::coinciden($uno, $otro), $uno.' / '.$otro);
        }
    }

    /** @return array{User, User, int, int} */
    private function escenario(int $dias = 5): array
    {
        $vendedor = $this->actor('vendedor');
        $institucion = Institucion::create(['nombre' => 'Instituto de ventas QA', 'tipo' => 'universidad']);
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => now('America/Bogota')->addDays($dias)->toDateString(), 'actor_id' => $vendedor->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('a', 64), 'lugar' => 'Auditorio',
        ]);
        $evento->saveOrFail();
        $ceremonia = $evento->ceremonias()->create(['nombre' => 'Ceremonia de ventas', 'orden' => 1, 'hora' => '09:00'])->id;
        DB::table('autorizaciones_ceremonia')->insert(['ceremonia_id' => $ceremonia, 'vendedor_id' => $vendedor->id]);
        $paquete = DB::table('paquetes')->insertGetId([
            'nombre' => 'Paquete de ventas QA', 'referencia' => 'GV-'.strtoupper(bin2hex(random_bytes(4))), 'precio' => 100000,
            'componentes' => json_encode([['tipo' => 'producto', 'nombre' => 'Toga', 'cantidad' => 1]], JSON_THROW_ON_ERROR), 'activo' => true, 'revision' => 1,
        ]);

        return [$vendedor, $this->actor('finanzas'), $ceremonia, $paquete];
    }

    private function inscribir(int $ceremonia, string $nombre): int
    {
        $graduando = (new Graduando)->forceFill(['nombre_completo' => $nombre, 'telefono' => '3001234567']);
        $graduando->save();
        $registro = (new Registro)->forceFill([
            'graduando_id' => $graduando->id, 'ceremonia_id' => $ceremonia, 'actor_id' => User::query()->value('id'),
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('c', 64),
        ]);
        $registro->saveOrFail();

        return $registro->id;
    }

    private function vender(User $vendedor, int $registro, int $paquete): string
    {
        return $this->actingAs($vendedor)->postJson(self::VENTAS, ['operation_id' => (string) Str::uuid(), 'registro_id' => $registro, 'paquete_id' => $paquete, 'revision_paquete' => 1])
            ->assertCreated()->json('venta_id');
    }

    private function abonar(string $venta, string $numero, string $valor): string
    {
        return $this->postJson(self::VENTAS.'/'.$venta.'/abonos', $this->pago($numero, $valor))->assertCreated()->json('abono_id');
    }

    /** @return array<string, string> */
    private function pago(string $numero, string $valor): array
    {
        return ['operation_id' => (string) Str::uuid(), 'importe_cop' => $valor, 'serie' => 'QA', 'referencia_fisica' => $numero, 'medio' => 'Efectivo'];
    }

    private function actor(string $rol): User
    {
        $usuario = User::factory()->create();
        $usuario->roles()->attach(Rol::where('codigo', $rol)->firstOrFail());

        return $usuario->refresh();
    }
}
