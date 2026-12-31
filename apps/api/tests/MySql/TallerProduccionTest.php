<?php

namespace Tests\MySql;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TallerProduccionTest extends CasoMySql
{
    protected array $tablas = [
        'users', 'roles', 'rol_user', 'instituciones', 'eventos', 'ceremonias', 'graduandos', 'registros',
        'concesiones_taller', 'articulos_taller', 'necesidades_preparacion', 'renglones_preparacion',
        'cubiertas_preparacion', 'movimientos_produccion', 'operaciones_taller', 'capacidades_preparacion',
        'jornadas_preparacion', 'capacidades_renglon', 'avisos_preparacion', 'revisiones_preparacion',
        'paquetes', 'ventas', 'lineas_venta', 'abonos',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_el_control_de_42_estolas_conserva_el_individual_y_no_toca_el_dinero(): void
    {
        Carbon::setTestNow(Carbon::parse('2027-04-14 09:00:00', 'America/Bogota'));
        [$admin, $taller, $otra, $vendedor, $ceremonia, $ajena] = $this->escenario();
        $venta = $this->ventaDeControl($vendedor, $admin, $ceremonia);
        $antes = $this->fotoDinero();
        $this->actingAs($taller, 'web');

        $estola = $this->articulo('Estola', 'EST-42', 'Lisa', ['color', 'bordado']);
        $this->conContrato()->postJson('/api/taller/articulos', $this->cuerpoArticulo('estola', 'EST-42', 'lisa'))
            ->assertUnprocessable()->assertJsonValidationErrors(['referencia']);
        $this->assertSame(1, DB::table('articulos_taller')->where('referencia_normalizada', 'est-42')->count());
        $birrete = $this->articulo('Birrete', 'BIR-42', null, []);
        $this->conContrato()->postJson('/api/taller/articulos/'.$estola['id'].'/estado', [
            'intencion' => (string) Str::uuid(), 'revision' => $estola['revision'], 'activo' => false,
        ])->assertOk();
        $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Estolas de la ceremonia', 'articulo_id' => $estola['id'],
            'estado' => 'confirmado', 'cantidad' => 42, 'plazo' => '2027-04-16', 'responsable_id' => $taller->id,
        ])->assertStatus(422);
        $estola = $this->conContrato()->postJson('/api/taller/articulos/'.$estola['id'].'/estado', [
            'intencion' => (string) Str::uuid(), 'revision' => $estola['revision'] + 1, 'activo' => true,
        ])->assertOk()->json('articulo');

        $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Estolas de la ceremonia', 'articulo_id' => $estola['id'],
            'estado' => 'confirmado', 'cantidad' => 42, 'plazo' => '2027-04-16', 'responsable_id' => $taller->id,
            'especificacion' => ['medida_prenda' => '90'],
        ])->assertUnprocessable();
        $creada = $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Estolas de la ceremonia', 'articulo_id' => $estola['id'],
            'estado' => 'confirmado', 'cantidad' => 42, 'plazo' => '2027-04-16', 'responsable_id' => $taller->id,
            'especificacion' => ['color' => 'Azul'],
        ])->assertOk();
        $id = (int) $creada->json('trabajo.id');
        $revision = (int) $creada->json('trabajo.revision');
        $this->assertSame('0/42', $creada->json('trabajo.saldos.avance'));
        $this->assertSame(42, (int) $creada->json('trabajo.colectivo.por_hacer'));
        $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Birrete', 'articulo_id' => $birrete['id'], 'estado' => 'no_requerido',
        ])->assertOk();
        $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Alfileres de cortesía', 'estado' => 'por_definir',
        ])->assertOk();
        $this->assertSame(1, DB::table('renglones_preparacion')->where('estado', 'confirmado')->count());

        $rechazo = $this->avanzar($id, $revision, 'colectivo', 'por_hacer', 'lista', 1);
        $rechazo->assertStatus(422);
        $this->assertSame(42, (int) DB::table('renglones_preparacion')->where('id', $id)->value('colectivo_por_hacer'));

        $personas = $this->personas($ceremonia->id);
        $ana = collect($personas['Ana Ruiz'])->where('coincidencia', 'distinguible')->pluck('id')->all();
        $luis = collect($personas['Luis Gómez'])->where('coincidencia', 'indistinguible')->pluck('id')->all();
        $marta = $personas['Marta Soler'][0]['id'];
        $persona = $personas['Persona 06'][0]['id'];
        $provisional = $personas['Alta tardía'][0]['id'];
        $this->assertCount(2, $ana);
        $this->assertCount(2, $luis);
        foreach ([$ana[0], $ana[1], $marta, $persona] as $registro) {
            $asignacion = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/asignaciones', [
                'intencion' => (string) Str::uuid(), 'revision' => $revision, 'cantidad' => 1, 'registros' => [$registro],
            ])->assertOk();
            $revision = (int) $asignacion->json('trabajo.revision');
        }
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/asignaciones', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'cantidad' => 1, 'registros' => [$luis[0]],
        ])->assertStatus(422);
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/asignaciones', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'cantidad' => 1, 'registros' => [$provisional],
        ])->assertStatus(422);
        $this->assertSame(4, DB::table('cubiertas_preparacion')->where('renglon_id', $id)->count());
        $this->assertSame(38, (int) DB::table('renglones_preparacion')->where('id', $id)->value('colectivo_por_hacer'));

        $revision = $this->mover($id, $revision, 'colectivo', 'por_hacer', 'en_elaboracion', 35);
        $revision = $this->mover($id, $revision, 'colectivo', 'en_elaboracion', 'lista', 29);
        $revision = $this->mover($id, $revision, 'individual', 'por_hacer', 'en_elaboracion', 3, [$ana[0], $ana[1], $marta]);
        $revision = $this->mover($id, $revision, 'individual', 'en_elaboracion', 'lista', 1, [$ana[0]]);
        $this->cuadrar($id, 42, 4, 8, 30, 3, 6, 29);
        $this->assertSame([1, 2, 1], $this->individual($id));

        $revision = (int) $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/capacidad', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'nombre' => 'Mesa de estolas',
            'unidades_por_jornada' => 5, 'jornadas' => ['2027-04-15', '2027-04-14'],
        ])->assertOk()->json('trabajo.revision');
        $antesDeAvanzar = $this->conContrato()->getJson('/api/taller/produccion/'.$id)->assertOk()->json('data');
        $this->assertSame('30/42', $antesDeAvanzar['saldos']['avance']);
        $this->assertSame(12, $antesDeAvanzar['saldos']['pendientes']);
        $this->assertSame(3, $antesDeAvanzar['estimacion']['jornadas_necesarias']);
        $this->assertSame(2, $antesDeAvanzar['estimacion']['jornadas_disponibles']);
        $this->assertSame(1, $antesDeAvanzar['estimacion']['riesgo_jornadas']);
        $this->assertSame(2, $antesDeAvanzar['estimacion']['unidades_al_vencimiento']);
        $this->assertSame('calculada', $antesDeAvanzar['estimacion']['estado']);

        $intencion = (string) Str::uuid();
        $cuerpo = [
            'intencion' => $intencion, 'revision' => $revision, 'ambito' => 'colectivo',
            'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => 5, 'registros' => [],
        ];
        $hecho = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', $cuerpo)->assertOk();
        $constancia = (int) $hecho->json('constancia');
        $this->assertFalse($hecho->json('recuperada'));
        $this->assertGreaterThan($revision, (int) $hecho->json('trabajo.revision'));
        $this->assertGreaterThan($revision, (int) DB::table('renglones_preparacion')->where('id', $id)->value('revision'));
        $this->assertSame('35/42', $hecho->json('trabajo.saldos.avance'));
        $this->assertSame(7, $hecho->json('trabajo.saldos.pendientes'));
        $this->assertSame(35, $hecho->json('trabajo.saldos.listas'));
        $this->assertSame(3, $hecho->json('trabajo.saldos.en_elaboracion'));
        $this->assertSame(4, $hecho->json('trabajo.saldos.por_hacer'));
        $this->cuadrar($id, 42, 4, 3, 35, 3, 1, 34);
        $this->assertSame([1, 2, 1], $this->individual($id));
        $this->assertSame(1, DB::table('movimientos_produccion')->where('renglon_id', $id)->where('cantidad', 5)->where('ambito', 'colectivo')->count());

        $despues = $this->conContrato()->getJson('/api/taller/produccion/'.$id)->assertOk()->json('data');
        $this->assertSame(2, $despues['estimacion']['jornadas_necesarias']);
        $this->assertSame(2, $despues['estimacion']['jornadas_disponibles']);
        $this->assertSame(0, $despues['estimacion']['riesgo_jornadas']);
        $this->assertSame(0, $despues['estimacion']['unidades_al_vencimiento']);

        $exceso = $cuerpo;
        $exceso['intencion'] = (string) Str::uuid();
        $exceso['revision'] = (int) $despues['revision'];
        $exceso['cantidad'] = 7;
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', $exceso)->assertStatus(422);
        $this->cuadrar($id, 42, 4, 3, 35, 3, 1, 34);

        $repetida = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', $cuerpo)->assertOk();
        $this->assertTrue($repetida->json('recuperada'));
        $this->assertSame($constancia, (int) $repetida->json('constancia'));
        $this->assertSame(1, DB::table('movimientos_produccion')->where('cantidad', 5)->where('ambito', 'colectivo')->where('destino', 'lista')->count());
        $otraIntencion = $cuerpo;
        $otraIntencion['cantidad'] = 1;
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', $otraIntencion)->assertStatus(409);
        $vigente = (int) DB::table('renglones_preparacion')->where('id', $id)->value('revision');
        $respuesta = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'ambito' => 'colectivo',
            'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => 1, 'registros' => [],
        ]);
        $this->assertSame(409, $respuesta->status(), 'db='.$vigente.' enviada='.$revision.' '.$respuesta->getContent());
        $this->cuadrar($id, 42, 4, 3, 35, 3, 1, 34);
        $this->conContrato()->getJson('/api/taller/operaciones/'.$intencion)->assertOk()
            ->assertJsonPath('constancia', $constancia)->assertJsonPath('recuperada', true);

        $this->inscribir($ceremonia, 'Incorporación posterior', 'Programa nuevo');
        $revisada = $this->conContrato()->getJson('/api/taller/produccion/'.$id)->assertOk()->json('data');
        $this->assertSame(42, $revisada['saldos']['confirmadas']);
        $this->assertSame('35/42', $revisada['saldos']['avance']);
        $this->assertNotSame([], $revisada['diferencias']);
        $this->assertSame(44, $revisada['inscritos_efectivos']);

        $this->actingAs($admin, 'web');
        $this->conContrato()->getJson('/api/administracion/taller/produccion')->assertOk()
            ->assertJsonPath('data.0.saldos.avance', '35/42')
            ->assertJsonPath('data.0.saldos.confirmadas', 42);
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revisada['revision'], 'ambito' => 'colectivo',
            'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => 1,
        ])->assertForbidden();
        $this->actingAs($otra, 'web');
        $this->conContrato()->getJson('/api/taller/produccion/'.$id)->assertNotFound();
        $this->conContrato()->getJson('/api/taller/operaciones/'.$intencion)->assertNotFound();
        $this->actingAs($vendedor, 'web');
        $this->conContrato()->getJson('/api/taller/produccion')->assertForbidden();
        $this->actingAs($taller, 'web');
        $this->conContrato()->getJson('/api/taller/ceremonias/'.$ajena->id.'/necesidades')->assertNotFound();
        $this->assertEquals($antes, $this->fotoDinero());
        $this->assertSame(180000, (int) DB::table('ventas')->where('id', $venta)->value('precio_cop'));
        $this->assertSame(50000, (int) DB::table('abonos')->where('venta_id', $venta)->value('importe_cop'));
        $this->assertSame([1, 2, 1], $this->individual($id));
    }

    public function test_la_capacidad_compartida_no_se_cuenta_dos_veces_y_el_aviso_no_afirma_existencias(): void
    {
        Carbon::setTestNow(Carbon::parse('2027-04-14 09:00:00', 'America/Bogota'));
        $admin = $this->cuenta('admin.cap@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.cap@example.invalid', 'inventario');
        $horizonte = Institucion::query()->create(['nombre' => 'Instituto Horizonte', 'tipo' => 'universidad']);
        $primera = $this->ceremonia($horizonte, $admin, '2027-04-15', 'Ceremonia temprana', 10);
        $segunda = $this->ceremonia($horizonte, $admin, '2027-04-16', 'Ceremonia siguiente', 10);
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $taller->id, 'ceremonias' => [$primera->id, $segunda->id],
        ])->assertOk();
        $this->actingAs($taller, 'web');
        $estola = $this->articulo('Estola', 'EST-CAP', 'Lisa', []);
        $metro = $this->articulo('Cinta', 'CIN-CAP', null, [], 'metro');
        $temprana = $this->confirmar($primera->id, $estola['id'], 'Estolas tempranas', 12, '2027-04-15', $taller->id);
        $siguiente = $this->confirmar($segunda->id, $estola['id'], 'Estolas siguientes', 5, '2027-04-16', $taller->id);
        $creada = $this->conContrato()->postJson('/api/taller/renglones/'.$temprana.'/capacidad', [
            'intencion' => (string) Str::uuid(), 'revision' => 1, 'nombre' => 'Mesa compartida',
            'unidades_por_jornada' => 5, 'jornadas' => ['2027-04-14', '2027-04-15', '2027-04-16'],
        ])->assertOk();
        $capacidad = (int) $creada->json('referencia');
        $vinculo = $this->conContrato()->postJson('/api/taller/renglones/'.$siguiente.'/capacidad', [
            'intencion' => (string) Str::uuid(), 'revision' => 1, 'capacidad_id' => $capacidad,
        ])->assertOk();
        $this->assertSame($capacidad, (int) DB::table('capacidades_renglon')->where('renglon_id', $siguiente)->value('capacidad_id'));
        $this->assertSame(1, DB::table('capacidades_preparacion')->where('nombre', 'Mesa compartida')->count());
        $lista = collect($this->conContrato()->getJson('/api/taller/produccion')->assertOk()->json('data'))->keyBy('id');
        $this->assertSame(2, $lista[$temprana]['estimacion']['jornadas_disponibles']);
        $this->assertSame(1, $lista[$temprana]['estimacion']['riesgo_jornadas']);
        $this->assertSame(2, $lista[$temprana]['estimacion']['unidades_al_vencimiento']);
        $this->assertSame(1, $lista[$siguiente]['estimacion']['jornadas_disponibles']);
        $this->assertSame(0, $lista[$siguiente]['estimacion']['riesgo_jornadas']);
        $this->assertSame(0, $lista[$siguiente]['estimacion']['unidades_al_vencimiento']);
        $this->assertNotSame(
            $lista[$temprana]['estimacion']['jornadas_disponibles'],
            $lista[$temprana]['estimacion']['jornadas_necesarias'] + $lista[$siguiente]['estimacion']['jornadas_disponibles']
        );

        $sinPlazo = $this->confirmar($primera->id, $estola['id'], 'Sin plazo', 4, null, null);
        $this->conContrato()->postJson('/api/taller/renglones/'.$sinPlazo.'/capacidad', [
            'intencion' => (string) Str::uuid(), 'revision' => 1, 'capacidad_id' => $capacidad,
        ])->assertOk();
        $this->assertSame('sin_plazo', $this->conContrato()->getJson('/api/taller/produccion/'.$sinPlazo)->json('data.estimacion.estado'));
        $sinCapacidad = $this->confirmar($segunda->id, $metro['id'], 'Sin capacidad', 4, '2027-04-16', null);
        $this->assertSame('sin_capacidad', $this->conContrato()->getJson('/api/taller/produccion/'.$sinCapacidad)->json('data.estimacion.estado'));
        $incompatible = $this->confirmar($segunda->id, $metro['id'], 'Unidad distinta', 4, '2027-04-16', null);
        $this->conContrato()->postJson('/api/taller/renglones/'.$incompatible.'/capacidad', [
            'intencion' => (string) Str::uuid(), 'revision' => 1, 'capacidad_id' => $capacidad,
        ])->assertStatus(422);
        $this->assertSame('sin_capacidad', $this->conContrato()->getJson('/api/taller/produccion/'.$incompatible)->json('data.estimacion.estado'));

        $aviso = $this->conContrato()->postJson('/api/taller/renglones/'.$siguiente.'/avisos', [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $vinculo->json('trabajo.revision'), 'texto' => 'Falta tela azul. Aviso manual, sin existencia.',
        ])->assertOk();
        $detalle = $this->conContrato()->getJson('/api/taller/produccion/'.$siguiente)->assertOk()->json('data');
        $this->assertSame('manual', $detalle['avisos'][0]['origen']);
        $this->assertSame(0, $detalle['estimacion']['riesgo_jornadas']);
        $saldos = $detalle['saldos'];
        $this->conContrato()->postJson('/api/taller/renglones/'.$siguiente.'/avisos/'.$aviso->json('referencia').'/cierre', [
            'intencion' => (string) Str::uuid(), 'revision' => $detalle['revision'],
        ])->assertOk();
        $cerrado = $this->conContrato()->getJson('/api/taller/produccion/'.$siguiente)->json('data');
        $this->assertSame([], $cerrado['avisos']);
        $this->assertSame($saldos['confirmadas'], $cerrado['saldos']['confirmadas']);
        $this->assertSame($saldos['listas'], $cerrado['saldos']['listas']);
    }

    public function test_resuelve_por_definir_inicia_elaboracion_y_pagina_la_supervision(): void
    {
        $admin = $this->cuenta('admin.cierre@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.cierre@example.invalid', 'inventario');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto Cierre', 'tipo' => 'universidad']);
        $ceremonia = $this->ceremonia($institucion, $admin, '2027-06-01', 'Ceremonia desde cero', 8);
        $this->inscribir($ceremonia, 'Elena Mora', 'Derecho');
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $taller->id, 'ceremonias' => [$ceremonia->id]])->assertOk();
        $this->actingAs($taller, 'web');
        $articulo = $this->articulo('Toga', 'TOG-CIERRE', 'Negra', ['talla']);
        $creada = $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Togas por definir', 'estado' => 'por_definir',
        ])->assertOk();
        $id = (int) $creada->json('trabajo.id');
        $this->assertSame(1, DB::table('renglones_preparacion')->where('finalidad', 'Togas por definir')->count());
        $confirmada = $this->conContrato()->postJson('/api/taller/renglones/'.$id, [
            'intencion' => (string) Str::uuid(), 'revision' => 1, 'estado' => 'confirmado',
            'articulo_id' => $articulo['id'], 'cantidad' => 3, 'plazo' => '2027-05-30',
        ])->assertOk();
        $this->assertSame(1, DB::table('renglones_preparacion')->where('finalidad', 'Togas por definir')->count());
        $this->assertSame(3, (int) $confirmada->json('trabajo.colectivo.por_hacer'));
        $registro = (int) DB::table('registros')->where('ceremonia_id', $ceremonia->id)->value('id');
        $asignada = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/asignaciones', [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $confirmada->json('trabajo.revision'), 'cantidad' => 1, 'registros' => [$registro],
        ])->assertOk();
        $this->assertSame(3, (int) $asignada->json('trabajo.saldos.confirmadas'));
        $elaborada = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $asignada->json('trabajo.revision'),
            'ambito' => 'colectivo', 'origen' => 'por_hacer', 'destino' => 'en_elaboracion', 'cantidad' => 2, 'registros' => [],
        ])->assertOk();
        $this->assertSame(2, (int) $elaborada->json('trabajo.colectivo.en_elaboracion'));
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $elaborada->json('trabajo.revision'),
            'ambito' => 'colectivo', 'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => '1.5',
        ])->assertUnprocessable();

        $otra = $this->confirmar($ceremonia->id, $articulo['id'], 'Segunda prenda', 1, '2027-06-02', null);
        config(['taller.pagina' => 1]);
        $this->actingAs($admin, 'web');
        $pagina = $this->conContrato()->getJson('/api/administracion/taller/produccion?page=2')->assertOk();
        $this->assertSame(2, $pagina->json('last_page'));
        $this->assertSame($otra, (int) $pagina->json('data.0.id'));
        $this->conContrato()->getJson('/api/administracion/taller/produccion/'.$otra)->assertOk()->assertJsonPath('data.saldos.confirmadas', 1);
    }

    public function test_corregir_cantidad_conserva_lo_no_enviado_y_el_ciclo_individual_cierra_en_tres(): void
    {
        $admin = $this->cuenta('admin.gate@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.gate@example.invalid', 'inventario');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto Puerta', 'tipo' => 'universidad']);
        $ceremonia = $this->ceremonia($institucion, $admin, '2027-06-15', 'Ceremonia individual', 3);
        foreach (['Elena Mora', 'Pedro Díaz', 'Lucía Peña'] as $nombre) {
            $this->inscribir($ceremonia, $nombre, 'Derecho');
        }
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $taller->id, 'ceremonias' => [$ceremonia->id]])->assertOk();
        $this->actingAs($taller, 'web');
        $articulo = $this->articulo('Estola', 'EST-GATE', 'Lisa', ['color']);
        $creada = $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Estolas individuales', 'articulo_id' => $articulo['id'],
            'estado' => 'confirmado', 'cantidad' => 3, 'plazo' => '2027-06-14', 'responsable_id' => $taller->id,
            'especificacion' => ['color' => 'Azul'],
        ])->assertOk();
        $id = (int) $creada->json('trabajo.id');
        $revision = (int) $creada->json('trabajo.revision');
        $ids = DB::table('registros')->where('ceremonia_id', $ceremonia->id)->orderBy('id')->pluck('id')->map(fn ($valor) => (int) $valor)->all();
        foreach ($ids as $registro) {
            $asignada = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/asignaciones', [
                'intencion' => (string) Str::uuid(), 'revision' => $revision, 'cantidad' => 1, 'registros' => [$registro],
            ])->assertOk();
            $revision = (int) $asignada->json('trabajo.revision');
        }
        $this->assertSame(0, (int) DB::table('renglones_preparacion')->where('id', $id)->value('colectivo_por_hacer'));
        $elaborada = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'ambito' => 'individual',
            'origen' => 'por_hacer', 'destino' => 'en_elaboracion', 'cantidad' => 3, 'registros' => $ids,
        ])->assertOk();
        $revision = (int) $elaborada->json('trabajo.revision');
        $lista = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'ambito' => 'individual',
            'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => 3, 'registros' => $ids,
        ])->assertOk();
        $revision = (int) $lista->json('trabajo.revision');
        $devuelta = $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'ambito' => 'individual',
            'origen' => 'lista', 'destino' => 'en_elaboracion', 'cantidad' => 1, 'registros' => [$ids[0]], 'causa' => 'retrabajo',
        ])->assertOk();
        $revision = (int) $devuelta->json('trabajo.revision');
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'ambito' => 'individual',
            'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => 1, 'registros' => [$ids[0]],
        ])->assertOk();
        $this->assertSame(3, (int) DB::table('cubiertas_preparacion')->where('renglon_id', $id)->where('estado', 'lista')->sum('cantidad'));
        $this->assertSame(0, (int) DB::table('renglones_preparacion')->where('id', $id)->value('colectivo_listas'));

        $otra = $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Estolas con datos', 'articulo_id' => $articulo['id'],
            'estado' => 'confirmado', 'cantidad' => 4, 'plazo' => '2027-06-10', 'responsable_id' => $taller->id,
            'especificacion' => ['color' => 'Azul'],
        ])->assertOk();
        $otro = (int) $otra->json('trabajo.id');
        $this->conContrato()->postJson('/api/taller/renglones/'.$otro.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $otra->json('trabajo.revision'),
            'ambito' => 'colectivo', 'origen' => 'por_hacer', 'destino' => 'en_elaboracion', 'cantidad' => 1,
        ])->assertOk();
        $this->conContrato()->postJson('/api/taller/renglones/'.$otro, [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $otra->json('trabajo.revision') + 1,
            'cantidad' => 5, 'causa' => 'Se corrige solo la cantidad',
        ])->assertOk();
        $fila = DB::table('renglones_preparacion')->where('id', $otro)->first();
        $this->assertSame(5, (int) $fila->cantidad_confirmada);
        $this->assertSame($taller->id, (int) $fila->responsable_id);
        $this->assertSame('2027-06-10', substr((string) $fila->plazo_preparacion, 0, 10));
        $this->assertSame('Azul', json_decode($fila->especificacion, true)['color']);
        $this->assertSame(1, (int) $fila->colectivo_en_elaboracion);
        $spec = $this->conContrato()->postJson('/api/taller/renglones/'.$otro, [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $fila->revision,
            'especificacion' => ['color' => 'Verde'], 'causa' => 'Cambia el color',
        ])->assertOk();
        $this->assertSame('Verde', $spec->json('trabajo.especificacion.color'));
        $this->assertSame('Azul', json_decode((string) DB::table('movimientos_produccion')->where('renglon_id', $otro)->value('especificacion'), true)['color']);

        $pendiente = $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Estolas por definir', 'articulo_id' => $articulo['id'],
            'estado' => 'por_definir', 'plazo' => '2027-06-12', 'responsable_id' => $taller->id,
            'especificacion' => ['color' => 'Azul'],
        ])->assertOk();
        $porDefinir = (int) $pendiente->json('trabajo.id');
        $this->conContrato()->postJson('/api/taller/renglones/'.$porDefinir, [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $pendiente->json('trabajo.revision'),
            'causa' => 'Solo se anota la causa',
        ])->assertOk();
        $conservada = DB::table('renglones_preparacion')->where('id', $porDefinir)->first();
        $this->assertSame('por_definir', $conservada->estado);
        $this->assertSame($articulo['id'], (int) $conservada->articulo_id);
        $this->assertSame($taller->id, (int) $conservada->responsable_id);
        $this->assertSame('2027-06-12', substr((string) $conservada->plazo_preparacion, 0, 10));
        $this->assertSame('Azul', json_decode($conservada->especificacion, true)['color']);
        $this->conContrato()->postJson('/api/taller/renglones/'.$porDefinir, [
            'intencion' => (string) Str::uuid(), 'revision' => (int) $conservada->revision,
            'responsable_id' => null, 'causa' => 'Se quita el responsable',
        ])->assertOk();
        $this->assertNull(DB::table('renglones_preparacion')->where('id', $porDefinir)->value('responsable_id'));
        $this->assertSame('Azul', json_decode((string) DB::table('renglones_preparacion')->where('id', $porDefinir)->value('especificacion'), true)['color']);
    }

    public function test_una_asignacion_equivocada_se_corrige_antes_de_que_la_prenda_este_lista(): void
    {
        $admin = $this->cuenta('admin.correccion@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.correccion@example.invalid', 'inventario');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto Bordado', 'tipo' => 'universidad']);
        $ceremonia = $this->ceremonia($institucion, $admin, '2027-06-15', 'Ceremonia de bordados', 2);
        $this->inscribir($ceremonia, 'Elena Mora', 'Derecho');
        $this->inscribir($ceremonia, 'Pedro Díaz', 'Derecho');
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $taller->id, 'ceremonias' => [$ceremonia->id]])->assertOk();
        $this->actingAs($taller, 'web');
        $articulo = $this->articulo('Estola', 'EST-COR', null, ['bordado', 'color']);
        $id = $this->confirmar($ceremonia->id, $articulo['id'], 'Estolas bordadas', 2, '2027-06-14', null);
        [$elena, $pedro] = DB::table('registros')->where('ceremonia_id', $ceremonia->id)->orderBy('id')->pluck('id')->map(fn ($valor) => (int) $valor)->all();
        $revision = (int) $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/asignaciones', [
            'intencion' => (string) Str::uuid(), 'revision' => (int) DB::table('renglones_preparacion')->where('id', $id)->value('revision'),
            'cantidad' => 2, 'registros' => [$elena, $pedro], 'especificacion' => ['bordado' => 'Elena M.', 'color' => 'Azul'],
        ])->assertOk()->json('trabajo.revision');
        $corregir = fn (int $registro, int $revision, array $datos) => $this->conContrato()->postJson(
            '/api/taller/renglones/'.$id.'/asignaciones/'.$registro,
            ['intencion' => (string) Str::uuid(), 'revision' => $revision, 'causa' => 'El bordado era de otra persona', ...$datos],
        );
        $spec = fn (int $registro) => json_decode((string) DB::table('cubiertas_preparacion')->where('registro_id', $registro)->value('especificacion'), true);

        // Sin concesión de la ceremonia, o desde Administración, la corrección no escribe nada.
        $sinConcesion = $this->cuenta('taller.ajeno.correccion@example.invalid', 'inventario');
        foreach ([$sinConcesion, $admin] as $ajeno) {
            $this->actingAs($ajeno, 'web');
            $this->assertContains($corregir($pedro, $revision, ['accion' => 'quitar'])->status(), [403, 404]);
        }
        $this->assertSame(2, DB::table('cubiertas_preparacion')->where('renglon_id', $id)->count());
        $this->actingAs($taller, 'web');

        $corregir($pedro, $revision, ['accion' => 'especificacion', 'especificacion' => ['bordado' => 'Elena M.', 'color' => 'Azul']])->assertUnprocessable();
        $corregir($pedro, $revision, ['accion' => 'especificacion', 'especificacion' => ['talla' => 'M']])->assertUnprocessable();
        $corregir($pedro, $revision, ['accion' => 'especificacion', 'causa' => '  ', 'especificacion' => ['bordado' => 'Pedro D.']])->assertUnprocessable();
        $intencion = (string) Str::uuid();
        $cuerpo = ['intencion' => $intencion, 'accion' => 'especificacion', 'especificacion' => ['bordado' => 'Pedro D.', 'color' => 'Azul']];
        $primera = $corregir($pedro, $revision, $cuerpo)->assertOk()->json();
        $corregir($pedro, $revision, $cuerpo)->assertOk()->assertJsonPath('recuperada', true)->assertJsonPath('constancia', $primera['constancia']);
        $corregir($pedro, $revision, ['accion' => 'quitar'])->assertStatus(409);
        $revision = (int) $primera['trabajo']['revision'];
        $this->assertSame('Pedro D.', $spec($pedro)['bordado']);
        $this->assertSame('Elena M.', $spec($elena)['bordado']);
        $detalle = json_decode((string) DB::table('revisiones_preparacion')->where('renglon_id', $id)->orderByDesc('id')->value('detalle'), true);
        $this->assertSame('Elena M.', $detalle['anterior']['bordado']);

        $revision = $this->mover($id, $revision, 'individual', 'por_hacer', 'en_elaboracion', 1, [$pedro]);
        $corregir($pedro, $revision, ['accion' => 'quitar'])->assertUnprocessable();
        $revision = $this->mover($id, $revision, 'individual', 'en_elaboracion', 'lista', 1, [$pedro]);
        $corregir($pedro, $revision, ['accion' => 'especificacion', 'especificacion' => ['bordado' => 'Otro']])->assertUnprocessable();
        // Ya terminada: primero vuelve a elaboración como retrabajo y entonces admite la corrección.
        $revision = (int) $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'ambito' => 'individual',
            'origen' => 'lista', 'destino' => 'en_elaboracion', 'cantidad' => 1, 'registros' => [$pedro], 'causa' => 'retrabajo',
        ])->assertOk()->json('trabajo.revision');
        $revision = (int) $corregir($pedro, $revision, ['accion' => 'especificacion', 'especificacion' => ['bordado' => 'Pedro Díaz']])->assertOk()->json('trabajo.revision');
        $this->assertSame('Pedro Díaz', $spec($pedro)['bordado']);
        $revision = $this->mover($id, $revision, 'individual', 'en_elaboracion', 'lista', 1, [$pedro]);
        $revision = (int) $corregir($elena, $revision, ['accion' => 'quitar'])->assertOk()->json('trabajo.revision');
        $this->assertSame(0, DB::table('cubiertas_preparacion')->where('registro_id', $elena)->count());
        $this->cuadrar($id, 2, 1, 0, 1, 1, 0, 0);
        $corregir($elena, $revision, ['accion' => 'quitar'])->assertUnprocessable();
    }

    public function test_una_ceremonia_cancelada_deja_de_pedir_preparacion_y_conserva_el_historial(): void
    {
        $admin = $this->cuenta('admin.cancela@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.cancela@example.invalid', 'inventario');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto Cancelado', 'tipo' => 'universidad']);
        $ceremonia = $this->ceremonia($institucion, $admin, '2027-06-15', 'Ceremonia que se cancela', 4);
        $this->inscribir($ceremonia, 'Elena Mora', 'Derecho');
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $taller->id, 'ceremonias' => [$ceremonia->id]])->assertOk();
        $this->actingAs($taller, 'web');
        $articulo = $this->articulo('Estola', 'EST-CAN', null, ['color']);
        $id = $this->confirmar($ceremonia->id, $articulo['id'], 'Estolas', 4, '2027-06-14', null);
        $this->conContrato()->getJson('/api/taller/panel')->assertOk()->assertJsonPath('produccion.pendientes', 4)->assertJsonPath('ceremonias.0.necesidades', 1);
        $revision = (int) DB::table('renglones_preparacion')->where('id', $id)->value('revision');
        // Antes de cancelar, Administración ve lo que Taller tiene en curso. Solo ella.
        $trabajo = '/api/administracion/taller/eventos/'.$ceremonia->evento_id.'/trabajo';
        $this->getJson($trabajo)->assertForbidden();
        $this->actingAs($admin, 'web');
        $this->getJson($trabajo)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.trabajos', 1)->assertJsonPath('data.por_hacer', 4)->assertJsonPath('data.en_elaboracion', 0)
            ->assertJsonPath('data.listas', 0)->assertJsonPath('data.apartadas', 0)->assertJsonPath('data.prestadas', 0);
        $this->getJson('/api/administracion/taller/eventos/999999/trabajo')->assertNotFound();
        $this->actingAs($taller, 'web');
        DB::table('eventos')->where('id', $ceremonia->evento_id)->update(['cancelado_en' => now()]);

        $this->avanzar($id, $revision, 'colectivo', 'por_hacer', 'en_elaboracion', 1)->assertUnprocessable();
        $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia->id.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => 'Otra', 'articulo_id' => $articulo['id'], 'estado' => 'confirmado', 'cantidad' => 1,
        ])->assertUnprocessable();
        $this->conContrato()->postJson('/api/taller/renglones/'.$id, [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'cantidad' => 9, 'causa' => 'No debe entrar',
        ])->assertUnprocessable();
        $this->assertSame(4, (int) DB::table('renglones_preparacion')->where('id', $id)->value('cantidad_confirmada'));
        $this->assertSame(0, DB::table('movimientos_produccion')->where('renglon_id', $id)->count());
        $this->conContrato()->getJson('/api/taller/panel')->assertOk()->assertJsonPath('produccion.pendientes', 0)
            // Una cancelada no suma en ninguna cifra; el aviso llega como tarea.
            ->assertJsonPath('produccion.revisiones', 0)->assertJsonPath('produccion.prendas.total', 0)
            ->assertJsonPath('produccion.tareas.0.paso', 'cambio')->assertJsonPath('produccion.tareas.0.motivo', 'La ceremonia se canceló.');
        $this->conContrato()->getJson('/api/taller/produccion?vista=pendiente')->assertOk()->assertJsonPath('total', 0);
        $this->conContrato()->getJson('/api/taller/produccion/'.$id)->assertOk()->assertJsonPath('data.cancelada', true)->assertJsonPath('data.por_reconocer', true);
        $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/reconocimiento', ['intencion' => (string) Str::uuid(), 'revision' => $revision])
            ->assertOk()->assertJsonPath('trabajo.por_reconocer', false);
        $this->conContrato()->getJson('/api/taller/produccion/'.$id.'/historial')->assertOk();
    }

    public function test_las_cifras_cuadran_en_hoy_ficha_produccion_y_administracion(): void
    {
        // Las 23:30 del 14 en Bogotá ya son el 15 en UTC: la ceremonia del 14 sigue vigente.
        Carbon::setTestNow(Carbon::parse('2027-06-14 23:30:00', 'America/Bogota'));
        $admin = $this->cuenta('admin.cifras@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.cifras@example.invalid', 'inventario');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto Cifras', 'tipo' => 'universidad']);
        $crear = fn (string $fecha, string $nombre) => $this->ceremonia($institucion, $admin, $fecha, $nombre, null);
        [$pasada, $hoy, $futura, $cancelada, $ajena] = [$crear('2027-07-01', 'Pasada'), $crear('2027-06-14', 'De hoy'), $crear('2027-08-01', 'Futura'), $crear('2027-08-02', 'Cancelada'), $crear('2027-08-03', 'Ajena')];
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $taller->id, 'ceremonias' => [$pasada->id, $hoy->id, $futura->id, $cancelada->id]])->assertOk();
        $otra = $this->cuenta('otra.cifras@example.invalid', 'inventario');
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $otra->id, 'ceremonias' => [$ajena->id]])->assertOk();
        $this->actingAs($taller, 'web');
        $estola = $this->articulo('Estola', 'EST-CIF', null, ['color']);
        $toga = $this->conContrato()->postJson('/api/taller/articulos', ['modalidad' => 'reutilizable', 'personalizado' => false] + $this->cuerpoArticulo('Toga', 'TOG-CIF', null, []))->assertOk()->json('articulo');
        $hilo = $this->conContrato()->postJson('/api/taller/articulos', ['modalidad' => 'consumible', 'personalizado' => false] + $this->cuerpoArticulo('Hilo', 'HIL-CIF', null, []))->assertOk()->json('articulo');
        foreach ([[$pasada, 7, 2], [$hoy, 5, 1], [$futura, 10, 4], [$cancelada, 9, 3]] as [$ceremonia, $cantidad, $listas]) {
            $id = $this->confirmar($ceremonia->id, $estola['id'], 'Estolas', $cantidad, null, null);
            $revision = $this->mover($id, 1, 'colectivo', 'por_hacer', 'en_elaboracion', $listas + 1);
            $this->mover($id, $revision, 'colectivo', 'en_elaboracion', 'lista', $listas);
        }
        $this->confirmar($futura->id, $toga['id'], 'Togas prestadas', 6, null, null);
        $this->confirmar($futura->id, $hilo['id'], 'Hilo dorado', 30, null, null);
        $this->actingAs($otra, 'web');
        $this->confirmar($ajena->id, $estola['id'], 'Estolas ajenas', 50, null, null);
        DB::table('eventos')->where('id', $pasada->evento_id)->update(['fecha' => '2027-06-13']);
        DB::table('eventos')->where('id', $cancelada->evento_id)->update(['cancelado_en' => now()]);
        $this->actingAs($taller, 'web');

        // Hoy: 5 + 10 + 6. Ni la pasada, ni la cancelada, ni la ajena, ni el material. Las togas prestadas no son trabajo por hacer.
        $prendas = ['total' => 21, 'por_hacer' => 8, 'en_elaboracion' => 2, 'listas' => 5, 'se_hacen' => 15, 'ya_hechas' => 6];
        $panel = $this->conContrato()->getJson('/api/taller/panel')->assertOk()->json('produccion');
        $this->assertSame($prendas, $panel['prendas']);
        $this->assertSame($prendas['total'], $prendas['por_hacer'] + $prendas['en_elaboracion'] + $prendas['listas'] + $prendas['ya_hechas']);
        $this->assertSame([10, 5], [$panel['pendientes'], $panel['listas']]);
        $this->assertSame([[$hoy->id, 5], [$futura->id, 16]], array_map(fn ($fila) => [$fila['id'], $fila['total']], $panel['por_ceremonia']));

        // La que ya pasó se avisa aparte, con lo que quedó sin terminar.
        $this->assertSame(5, $panel['pasadas']['prendas']);
        $this->assertSame([$pasada->id], array_column($panel['pasadas']['ceremonias'], 'id'));
        $this->assertSame([5, 7], [$panel['pasadas']['ceremonias'][0]['trabajos'][0]['pendientes'], $panel['pasadas']['ceremonias'][0]['trabajos'][0]['confirmadas']]);
        $this->assertNotContains($pasada->id, array_column($panel['tareas'], 'ceremonia_id'));

        // Producción y Administración: las mismas cifras; cada filtro trae tantos trabajos como anuncia.
        $this->assertSame($prendas, $this->conContrato()->getJson('/api/taller/produccion')->assertOk()->json('prendas'));
        foreach (['', '&q=estola', '&q=futura'] as $busqueda) {
            $conteos = $this->conContrato()->getJson('/api/taller/produccion?vista='.$busqueda)->assertOk()->json('conteos');
            foreach (['todo' => '', 'pendiente' => 'pendiente', 'listas' => 'listas', 'revision' => 'revision', 'riesgo' => 'riesgo', 'sin_estimacion' => 'sin_estimacion', 'cerrados' => 'cerrados'] as $clave => $vista) {
                $this->conContrato()->getJson('/api/taller/produccion?vista='.$vista.$busqueda)->assertOk()->assertJsonPath('total', $conteos[$clave]);
            }
        }
        $this->conContrato()->getJson('/api/taller/produccion?vista=cerrados')->assertJsonPath('total', 2);
        $ficha = collect($this->conContrato()->getJson('/api/taller/ceremonias/'.$futura->id.'/necesidades')->assertOk()->json('data'))->where('modalidad', '!=', 'consumible');
        $this->assertSame(16, $ficha->sum('saldos.confirmadas'));
        $soloFutura = $this->conContrato()->getJson('/api/taller/produccion?q=Futura')->assertOk()->json('prendas');
        $this->actingAs($admin, 'web');
        $this->assertSame($soloFutura, $this->getJson('/api/administracion/taller/produccion?q=Futura')->assertOk()->json('prendas'));
        $this->assertSame(16, $soloFutura['total']);

        // Una acción cambia la cifra en la siguiente consulta, y pasada la medianoche la ceremonia de hoy deja de contar.
        $this->actingAs($taller, 'web');
        $trabajo = $this->conContrato()->getJson('/api/taller/produccion?q=De%20hoy')->json('data.0');
        $this->mover($trabajo['id'], $trabajo['revision'], 'colectivo', 'en_elaboracion', 'lista', 1);
        $this->conContrato()->getJson('/api/taller/panel')->assertJsonPath('produccion.prendas.listas', 6)->assertJsonPath('produccion.prendas.en_elaboracion', 1);
        Carbon::setTestNow(Carbon::parse('2027-06-15 00:05:00', 'America/Bogota'));
        $this->conContrato()->getJson('/api/taller/panel')->assertJsonPath('produccion.prendas.total', 16)->assertJsonPath('produccion.pasadas.prendas', 8);
    }

    public function test_los_cambios_dicen_que_hacer_y_el_historial_nombra_a_las_personas(): void
    {
        Carbon::setTestNow(Carbon::parse('2027-02-01 10:00:00', 'America/Bogota'));
        [, $taller, , , $ceremonia] = $this->escenario();
        $this->actingAs($taller, 'web');
        $estola = $this->articulo('Estola', 'EST-HIS', null, ['bordado']);
        $id = $this->confirmar($ceremonia->id, $estola['id'], 'Estolas', 3, '2027-04-10', null);
        $marta = (int) DB::table('registros as r')->join('graduandos as g', 'g.id', '=', 'r.graduando_id')->where('r.ceremonia_id', $ceremonia->id)->where('g.nombre_completo', 'Marta Soler')->value('r.id');
        $revision = (int) $this->conContrato()->postJson('/api/taller/renglones/'.$id.'/asignaciones', [
            'intencion' => (string) Str::uuid(), 'revision' => 1, 'cantidad' => 1, 'registros' => [$marta], 'especificacion' => ['bordado' => 'Marta S.'],
        ])->assertOk()->json('trabajo.revision');
        $this->mover($id, $revision, 'individual', 'por_hacer', 'en_elaboracion', 1, [$marta]);
        $historial = collect($this->conContrato()->getJson('/api/taller/produccion/'.$id.'/historial')->assertOk()->json('data'));
        $this->assertSame(['Marta Soler'], $historial->firstWhere('tipo', 'avance')['personas']);
        $this->assertSame(['Marta Soler'], $historial->firstWhere('asignadas', 1)['personas']);

        // Confirmados + provisionales = la lista completa.
        $lista = '/api/taller/ceremonias/'.$ceremonia->id.'/inscritos';
        $this->conContrato()->getJson($lista)->assertJsonPath('total', 44);
        $this->conContrato()->getJson($lista.'?clasificacion=efectivo')->assertJsonPath('total', 43);
        $this->conContrato()->getJson($lista.'?clasificacion=provisional')->assertJsonPath('total', 1)->assertJsonPath('data.0.nombre', 'Alta tardía');
        $this->conContrato()->getJson($lista.'?clasificacion=otra')->assertUnprocessable();
        $this->conContrato()->getJson($lista.'/'.$marta.'/preparacion')->assertOk()
            ->assertJsonPath('data.inscrito_en', '2027-02-01')->assertJsonPath('data.prendas.0.plazo', '2027-04-10')
            ->assertJsonPath('data.prendas.0.entregadas', 0)->assertJsonPath('data.prendas.0.salida_en', null);

        $this->inscribir($ceremonia, 'Persona nueva', 'Derecho');
        DB::table('eventos')->where('id', $ceremonia->evento_id)->update(['fecha' => '2027-04-05']);
        $cambios = $this->conContrato()->getJson('/api/taller/produccion/'.$id)->assertOk()->assertJsonPath('data.por_reconocer', true)->json('data.cambios');
        $this->assertCount(3, $cambios);
        $this->assertStringContainsString('17 de abril de 2027', $cambios[0]['que']);
        $this->assertStringContainsString('antes eran 43 y ahora son 44', $cambios[1]['que']);
        foreach ($cambios as $cambio) {
            $this->assertNotSame('', $cambio['hacer']);
        }
        $this->conContrato()->getJson('/api/taller/panel')->assertJsonPath('produccion.revisiones', 1)->assertJsonPath('produccion.tareas.0.paso', 'cambio');
    }

    /** @return array{0: User, 1: User, 2: User, 3: User, 4: Ceremonia, 5: Ceremonia} */
    private function escenario(): array
    {
        $admin = $this->cuenta('admin.f2@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.f2@example.invalid', 'inventario');
        $otra = $this->cuenta('otra.f2@example.invalid', 'inventario');
        $vendedor = $this->cuenta('venta.f2@example.invalid', 'vendedor');
        $horizonte = Institucion::query()->create(['nombre' => 'Instituto Horizonte', 'tipo' => 'universidad']);
        $norte = Institucion::query()->create(['nombre' => 'Colegio del Norte', 'tipo' => 'colegio']);
        $ceremonia = $this->ceremonia($horizonte, $admin, '2027-04-17', 'Ceremonia de Horizonte', 45);
        $ajena = $this->ceremonia($norte, $admin, '2027-05-01', 'Ceremonia ajena', null);
        for ($indice = 1; $indice <= 43; $indice++) {
            if ($indice === 1) {
                $this->inscribir($ceremonia, 'Ana Ruiz', 'Medicina');
            } elseif ($indice === 2) {
                $this->inscribir($ceremonia, 'Ana Ruiz', 'Derecho');
            } elseif ($indice === 3 || $indice === 4) {
                $this->inscribir($ceremonia, 'Luis Gómez', null);
            } elseif ($indice === 5) {
                $this->inscribir($ceremonia, 'Marta Soler', null);
            } else {
                $this->inscribir($ceremonia, sprintf('Persona %02d', $indice), 'Programa '.$indice);
            }
        }
        $this->inscribir($ceremonia, 'Alta tardía', 'Programa tardío', true);
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $taller->id, 'ceremonias' => [$ceremonia->id],
        ])->assertOk();
        $this->postJson('/api/administracion/taller/concesiones', [
            'cuenta_id' => $otra->id, 'ceremonias' => [$ajena->id],
        ])->assertOk();

        return [$admin, $taller, $otra, $vendedor, $ceremonia, $ajena];
    }

    /** @param list<string> $campos @return array<string, mixed> */
    private function articulo(string $nombre, string $referencia, ?string $variante, array $campos, string $unidad = 'pieza'): array
    {
        return $this->conContrato()->postJson('/api/taller/articulos', $this->cuerpoArticulo($nombre, $referencia, $variante, $campos, $unidad))
            ->assertOk()->json('articulo');
    }

    /** @param list<string> $campos */
    private function cuerpoArticulo(string $nombre, string $referencia, ?string $variante, array $campos = ['color', 'bordado'], string $unidad = 'pieza'): array
    {
        return [
            'intencion' => (string) Str::uuid(), 'nombre' => $nombre, 'referencia' => $referencia, 'variante' => $variante,
            'unidad_base' => $unidad, 'modalidad' => 'personalizado', 'personalizado' => true, 'campos' => $campos,
        ];
    }

    private function confirmar(int $ceremonia, int $articulo, string $finalidad, int $cantidad, ?string $plazo, ?int $responsable): int
    {
        return (int) $this->conContrato()->postJson('/api/taller/ceremonias/'.$ceremonia.'/necesidades', [
            'intencion' => (string) Str::uuid(), 'finalidad' => $finalidad, 'articulo_id' => $articulo,
            'estado' => 'confirmado', 'cantidad' => $cantidad, 'plazo' => $plazo, 'responsable_id' => $responsable,
        ])->assertOk()->json('trabajo.id');
    }

    /** @param list<int> $registros */
    private function mover(int $renglon, int $revision, string $ambito, string $origen, string $destino, int $cantidad, array $registros = []): int
    {
        return (int) $this->avanzar($renglon, $revision, $ambito, $origen, $destino, $cantidad, $registros)->assertOk()->json('trabajo.revision');
    }

    /** @param list<int> $registros */
    private function avanzar(int $renglon, int $revision, string $ambito, string $origen, string $destino, int $cantidad, array $registros = [])
    {
        return $this->conContrato()->postJson('/api/taller/renglones/'.$renglon.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision, 'ambito' => $ambito,
            'origen' => $origen, 'destino' => $destino, 'cantidad' => $cantidad, 'registros' => $registros,
        ]);
    }

    private function cuadrar(int $id, int $confirmadas, int $porHacer, int $elaboracion, int $listas, int $colPorHacer, int $colElaboracion, int $colListas): void
    {
        $fila = DB::table('renglones_preparacion')->where('id', $id)->first();
        $individual = DB::table('cubiertas_preparacion')->where('renglon_id', $id)->selectRaw('estado, sum(cantidad) as total')->groupBy('estado')->pluck('total', 'estado');
        $suma = (int) $fila->colectivo_por_hacer + (int) $fila->colectivo_en_elaboracion + (int) $fila->colectivo_listas
            + (int) ($individual['por_hacer'] ?? 0) + (int) ($individual['en_elaboracion'] ?? 0) + (int) ($individual['lista'] ?? 0);
        $this->assertSame($confirmadas, (int) $fila->cantidad_confirmada);
        $this->assertSame($confirmadas, $suma);
        $this->assertSame($porHacer, (int) $fila->colectivo_por_hacer + (int) ($individual['por_hacer'] ?? 0));
        $this->assertSame($elaboracion, (int) $fila->colectivo_en_elaboracion + (int) ($individual['en_elaboracion'] ?? 0));
        $this->assertSame($listas, (int) $fila->colectivo_listas + (int) ($individual['lista'] ?? 0));
        $this->assertSame($colPorHacer, (int) $fila->colectivo_por_hacer);
        $this->assertSame($colElaboracion, (int) $fila->colectivo_en_elaboracion);
        $this->assertSame($colListas, (int) $fila->colectivo_listas);
    }

    /** @return array{0: int, 1: int, 2: int} */
    private function individual(int $id): array
    {
        $filas = DB::table('cubiertas_preparacion')->where('renglon_id', $id)->selectRaw('estado, sum(cantidad) as total')->groupBy('estado')->pluck('total', 'estado');

        return [(int) ($filas['lista'] ?? 0), (int) ($filas['en_elaboracion'] ?? 0), (int) ($filas['por_hacer'] ?? 0)];
    }

    /** @return array<string, list<array<string, mixed>>> */
    private function personas(int $ceremonia): array
    {
        $grupos = [];
        foreach (['Ana Ruiz', 'Luis Gómez', 'Marta Soler', 'Persona 06', 'Alta tardía'] as $nombre) {
            $grupos[$nombre] = $this->conContrato()->getJson('/api/taller/ceremonias/'.$ceremonia.'/inscritos?q='.urlencode($nombre))
                ->assertOk()->json('data');
        }

        return $grupos;
    }

    private function ventaDeControl(User $vendedor, User $admin, Ceremonia $ceremonia): string
    {
        $registro = (int) DB::table('registros')->where('ceremonia_id', $ceremonia->id)->orderBy('id')->value('id');
        $paquete = DB::table('paquetes')->insertGetId([
            'referencia' => 'PKG-F2-CONTROL', 'nombre' => 'Paquete control', 'precio' => 180000,
            'componentes' => json_encode(['Estola'], JSON_THROW_ON_ERROR), 'activo' => true, 'revision' => 1,
            'creado_por' => $admin->id, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $venta = (string) Str::uuid();
        DB::table('ventas')->insert([
            'id' => $venta, 'registro_id' => $registro, 'vendedor_id' => $vendedor->id, 'paquete_id' => $paquete,
            'revision_paquete' => 1, 'referencia' => 'PKG-F2-CONTROL', 'nombre_paquete' => 'Paquete control',
            'precio_cop' => 180000, 'componentes' => json_encode(['Estola'], JSON_THROW_ON_ERROR),
            'folio' => 920042, 'created_at' => now(),
        ]);
        DB::table('lineas_venta')->insert([
            'venta_id' => $venta, 'posicion' => 1, 'paquete_id' => $paquete, 'revision_paquete' => 1,
            'referencia' => 'PKG-F2-CONTROL', 'nombre_paquete' => 'Paquete control', 'precio_cop' => 180000,
            'componentes' => json_encode(['Estola'], JSON_THROW_ON_ERROR),
        ]);
        DB::table('abonos')->insert([
            'id' => (string) Str::uuid(), 'venta_id' => $venta, 'registrado_por' => $vendedor->id,
            'serie' => 'F2', 'referencia_fisica' => 'ABONO-F2-CONTROL', 'importe_cop' => 50000,
            'medio' => 'efectivo', 'created_at' => now(),
        ]);

        return $venta;
    }

    /** @return array<string, list<array<string, mixed>>> */
    private function fotoDinero(): array
    {
        $filas = fn (string $tabla) => DB::table($tabla)->orderBy('id')->get()->map(fn ($fila) => (array) $fila)->all();

        return ['ventas' => $filas('ventas'), 'lineas' => $filas('lineas_venta'), 'abonos' => $filas('abonos')];
    }

    private function conContrato(): static
    {
        return $this->withHeader('X-ME-Contrato', 'taller');
    }

    private function cuenta(string $correo, string ...$roles): User
    {
        $partes = explode('.', $correo);
        $cuenta = User::factory()->create([
            'email' => $correo, 'name' => ucfirst($partes[0]).' Prueba',
            'nombres' => ucfirst($partes[0]), 'apellidos' => 'Prueba', 'password' => 'Clave-taller-12',
        ]);
        $cuenta->roles()->attach(Rol::query()->whereIn('codigo', $roles)->pluck('id'));
        // * Una cuenta de Taller ve todos los pedidos salvo que esté limitada. Estas pruebas miran el permiso por ceremonia.
        if (in_array('inventario', $roles, true)) {
            DB::table('alcances_taller')->insert(['cuenta_id' => $cuenta->id, 'limitada_por' => $cuenta->id]);
        }

        return $cuenta->refresh();
    }

    private function ceremonia(Institucion $institucion, User $actor, string $fecha, string $nombre, ?int $estimacion): Ceremonia
    {
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => $fecha, 'actor_id' => $actor->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre.Str::uuid()),
        ]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill([
            'evento_id' => $evento->id, 'nombre' => $nombre, 'orden' => 1, 'hora' => '08:15:00',
            'graduandos_previstos' => $estimacion,
        ]);
        $ceremonia->saveOrFail();

        return $ceremonia;
    }

    private function inscribir(Ceremonia $ceremonia, string $nombre, ?string $programa, bool $provisional = false): void
    {
        $graduando = Graduando::query()->create(['nombre_completo' => $nombre]);
        (new Registro)->forceFill([
            'graduando_id' => $graduando->id, 'ceremonia_id' => $ceremonia->id, 'actor_id' => $ceremonia->evento->actor_id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre.$ceremonia->id.Str::uuid()),
            'programa_academico' => $programa, 'origen_operativo' => $provisional ? 'provisional' : 'institucional',
            'revision_operativa' => $provisional ? 'pendiente' : null,
        ])->saveOrFail();
    }
}
