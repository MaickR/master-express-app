<?php

namespace Tests\MySql;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;

/** ME-TAL-F3: existencias, movimientos, apartados, préstamos y devoluciones de Taller. */
class TallerInventarioTest extends CasoMySql
{
    protected array $tablas = [
        'users', 'roles', 'rol_user', 'ceremonias', 'eventos', 'registros', 'concesiones_taller', 'articulos_taller',
        'renglones_preparacion', 'operaciones_taller', 'ubicaciones_taller', 'concesiones_ubicacion_taller', 'existencias_taller',
        'apartados_taller', 'custodias_taller', 'salidas_taller', 'movimientos_inventario', 'incidencias_taller',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
    }

    public function test_caso_numerico_de_togas_con_prestamo_devolucion_y_cancelacion(): void
    {
        [$admin, $taller, $otra, $vendedor, $horizonte, $norte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega principal');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $toga = $this->articulo('Toga', 'TOG-01', 'Negra', 'reutilizable');

        // Sin conteo inicial no hay movimientos.
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $toga, 'ubicacion_id' => $bodega, 'cantidad' => 5, 'motivo' => 'Compra'])
            ->assertStatus(422)->assertJsonPath('message', fn ($texto) => str_contains($texto, 'no se ha contado'));
        $fila = $this->existenciaApi($bodega, $toga);
        $this->assertFalse($fila['contada']);
        $this->assertNull($fila['aptas']);

        $conteo = ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'aptas' => 38, 'danadas' => 0, 'por_inspeccionar' => 0];
        $intencion = (string) Str::uuid();
        $primera = $this->registrar('/api/taller/inventario/conteos', $conteo, $intencion)->assertOk();
        $this->assertMatchesRegularExpression('/^MI-\d{6}$/', $primera->json('referencias.0'));
        $repetida = $this->registrar('/api/taller/inventario/conteos', $conteo, $intencion)->assertOk();
        $this->assertTrue($repetida->json('recuperada'));
        $this->assertSame($primera->json('constancia'), $repetida->json('constancia'));
        $this->registrar('/api/taller/inventario/conteos', ['aptas' => 40] + $conteo, $intencion)->assertStatus(409);
        $this->registrar('/api/taller/inventario/conteos', $conteo)->assertStatus(409);
        $this->assertSame(1, DB::table('movimientos_inventario')->where('tipo', 'conteo_inicial')->count());

        $renglon = $this->confirmar($horizonte->id, $toga, 'Togas de Horizonte', 42);
        $vista = $this->renglonCeremonia($horizonte->id, $renglon);
        $this->assertSame([42, 38, 4], [$vista['por_cubrir'], $vista['disponibles'], $vista['faltantes']]);
        $this->assertSame('prestamo', $vista['salida']);

        // Apartar solo lo disponible; nunca más de lo que falta cubrir.
        $this->apartar($renglon, $bodega, 39)->assertStatus(422);
        $this->apartar($renglon, $bodega, 30)->assertOk();
        $vista = $this->renglonCeremonia($horizonte->id, $renglon);
        $this->assertSame([30, 12, 8, 4], [$vista['apartadas'], $vista['por_cubrir'], $vista['disponibles'], $vista['faltantes']]);
        $this->assertSaldo($bodega, $toga, 38, 30, 8, 0, 0, 0);

        // Otra ceremonia no puede usar lo apartado para Horizonte.
        $norteRenglon = $this->confirmar($norte->id, $toga, 'Togas del Norte', 10);
        $this->apartar($norteRenglon, $bodega, 9)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'Solo hay 8'));

        // Contadas y separadas, salen sin haber pasado por Producción.
        $apartado = (int) DB::table('apartados_taller')->where('renglon_id', $renglon)->value('id');
        $prestamo = $this->despachar($apartado, 20)->assertOk();
        $this->assertStringContainsString('por recibir cuando vuelvan', $prestamo->json('resumen'));
        $this->assertSaldo($bodega, $toga, 18, 10, 8, 0, 0, 20);
        $vista = $this->renglonCeremonia($horizonte->id, $renglon);
        $this->assertSame([10, 20, 12, 20], [$vista['apartadas'], $vista['prestadas'], $vista['por_cubrir'], $vista['pendientes_devolucion']]);
        $custodia = $vista['custodias'][0];
        $this->assertSame(20, $custodia['pendientes']);

        // Devolución parcial: 17 aptas y 1 dañada. Repetir la intención no suma nada.
        $devolucion = (string) Str::uuid();
        $cuerpo = ['revision' => $custodia['revision'], 'aptas' => 17, 'danadas' => 1, 'por_inspeccionar' => 0];
        $this->registrar('/api/taller/custodias/'.$custodia['id'].'/devoluciones', $cuerpo, $devolucion)->assertOk();
        $this->assertSaldo($bodega, $toga, 35, 10, 25, 1, 0, 2);
        $this->registrar('/api/taller/custodias/'.$custodia['id'].'/devoluciones', $cuerpo, $devolucion)->assertOk()->assertJsonPath('recuperada', true);
        $this->assertSaldo($bodega, $toga, 35, 10, 25, 1, 0, 2);
        $existencia = DB::table('existencias_taller')->where('articulo_id', $toga)->where('ubicacion_id', $bodega)->first();
        $this->assertSame(36, (int) $existencia->aptas + (int) $existencia->danadas);
        $this->registrar('/api/taller/custodias/'.$custodia['id'].'/devoluciones', ['revision' => $custodia['revision'], 'aptas' => 1])->assertStatus(409);
        $vigente = $this->renglonCeremonia($horizonte->id, $renglon)['custodias'][0];
        $this->registrar('/api/taller/custodias/'.$custodia['id'].'/devoluciones', ['revision' => $vigente['revision'], 'aptas' => 3])
            ->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'Solo quedan 2'));
        $this->assertSame(1, DB::table('incidencias_taller')->where('tipo', 'dano')->where('ceremonia_id', $horizonte->id)->count());

        // Movimiento completo y saldo coherente con la existencia.
        $movimiento = DB::table('movimientos_inventario')->where('tipo', 'devolucion')->first();
        $this->assertSame($taller->id, (int) $movimiento->actor_id);
        $this->assertSame('pieza', $movimiento->unidad);
        $this->assertSame('mixta', $movimiento->condicion);
        $this->assertSame((int) $horizonte->id, (int) $movimiento->ceremonia_id);
        $this->assertEquals(['aptas' => 35, 'apartadas' => 10, 'disponibles' => 25, 'danadas' => 1, 'por_inspeccionar' => 0, 'prestadas' => 2],
            json_decode($movimiento->saldo, true));
        $this->assertSame(DB::table('operaciones_taller')->whereNotNull('ubicacion_id')->where('accion', '<>', 'diferencia')->count(),
            DB::table('movimientos_inventario')->count());

        // Cancelación: no se aparta ni se despacha; la custodia sigue y se puede devolver y liberar.
        DB::table('eventos')->where('id', $horizonte->evento_id)->update(['cancelado_en' => now()]);
        $this->apartar($renglon, $bodega, 1)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'cancelada'));
        $apartadoFila = DB::table('apartados_taller')->where('id', $apartado)->first();
        $this->despachar($apartado, 1)->assertStatus(422);
        $vista = $this->renglonCeremonia($horizonte->id, $renglon);
        $this->assertTrue($vista['cancelada']);
        $this->assertSame(2, $vista['custodias'][0]['pendientes']);
        // Administración ve lo que queda por cerrar del evento.
        $this->actingAs($admin, 'web');
        $this->getJson('/api/administracion/taller/eventos/'.$horizonte->evento_id.'/trabajo')->assertOk()
            ->assertJsonPath('data.apartadas', 10)->assertJsonPath('data.prestadas', 2);
        $this->actingAs($taller, 'web');
        $this->registrar('/api/taller/custodias/'.$custodia['id'].'/devoluciones', ['revision' => $vista['custodias'][0]['revision'], 'aptas' => 1, 'por_inspeccionar' => 1])->assertOk();
        $this->registrar('/api/taller/apartados/'.$apartado.'/liberacion', ['revision' => (int) $apartadoFila->revision, 'cantidad' => 10, 'motivo' => 'Ceremonia cancelada'])->assertOk();
        $this->assertSaldo($bodega, $toga, 36, 0, 36, 1, 1, 0);
        $this->assertSame(0, DB::table('custodias_taller')->where('id', $custodia['id'])->value('prestadas') - 20);

        // Inspección, daño y diferencia.
        $revision = fn () => (int) DB::table('existencias_taller')->where('articulo_id', $toga)->where('ubicacion_id', $bodega)->value('revision');
        $this->registrar('/api/taller/inventario/inspecciones', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'revision' => $revision(), 'aptas' => 2])->assertStatus(422);
        $this->registrar('/api/taller/inventario/inspecciones', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'revision' => $revision(), 'aptas' => 1])->assertOk();
        $vieja = $revision();
        $this->registrar('/api/taller/inventario/danos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'revision' => $vieja, 'cantidad' => 2, 'motivo' => 'Costura abierta'])->assertOk();
        $this->registrar('/api/taller/inventario/danos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'revision' => $vieja, 'cantidad' => 1, 'motivo' => 'Mancha'])->assertStatus(409);
        $this->assertSaldo($bodega, $toga, 35, 0, 35, 3, 0, 0);
        $antes = DB::table('existencias_taller')->where('articulo_id', $toga)->first();
        $this->registrar('/api/taller/inventario/diferencias', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'cantidad' => 1, 'descripcion' => 'Faltó una al recontar'])
            ->assertOk()->assertJsonPath('referencias.0', fn ($r) => str_starts_with($r, 'IN-'));
        $this->assertEquals($antes, DB::table('existencias_taller')->where('articulo_id', $toga)->first());
        $this->registrar('/api/taller/inventario/consumos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'revision' => $revision(), 'cantidad' => 1, 'motivo' => 'Uso'])->assertStatus(422);

        // Permisos: Administración supervisa sin escribir; otros roles y cuentas sin ubicación quedan fuera.
        $this->actingAs($admin, 'web');
        $this->registrar('/api/taller/inventario/danos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'revision' => $revision(), 'cantidad' => 1, 'motivo' => 'x'])->assertForbidden();
        $this->getJson('/api/administracion/taller/inventario/existencias?ubicacion='.$bodega)->assertOk()->assertJsonPath('ubicacion.nombre', 'Bodega principal');
        $this->getJson('/api/administracion/taller/inventario/movimientos')->assertOk()->assertJsonPath('meta.total', DB::table('movimientos_inventario')->count());
        $this->actingAs($vendedor, 'web');
        $this->getJson('/api/taller/inventario/existencias')->assertForbidden();
        $this->getJson('/api/administracion/taller/ubicaciones')->assertForbidden();
        $this->actingAs($otra, 'web');
        $this->getJson('/api/taller/inventario/existencias')->assertOk()->assertJsonPath('ubicacion', null);
        $this->getJson('/api/taller/inventario/existencias?ubicacion='.$bodega)->assertNotFound();
        $this->getJson('/api/taller/inventario/movimientos/'.$movimiento->id)->assertNotFound();
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $toga, 'ubicacion_id' => $bodega, 'cantidad' => 1, 'motivo' => 'x'])->assertNotFound();

        // Revocar la ubicación corta escrituras y constancias; el historial se conserva.
        $this->actingAs($admin, 'web');
        $concesion = (int) DB::table('concesiones_ubicacion_taller')->where('cuenta_id', $taller->id)->value('id');
        $this->postJson('/api/administracion/taller/ubicaciones/concesiones/'.$concesion.'/revocacion')->assertOk();
        $this->actingAs($taller, 'web');
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $toga, 'ubicacion_id' => $bodega, 'cantidad' => 1, 'motivo' => 'x'])->assertNotFound();
        $this->getJson('/api/taller/operaciones/'.$intencion)->assertNotFound();
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $this->getJson('/api/taller/operaciones/'.$intencion)->assertOk()->assertJsonPath('recuperada', true);

        // Una ubicación inactiva conserva el historial y no admite movimientos.
        $this->actingAs($admin, 'web');
        $ubicacion = DB::table('ubicaciones_taller')->where('id', $bodega)->first();
        $this->postJson('/api/administracion/taller/ubicaciones/'.$bodega, ['revision' => (int) $ubicacion->revision, 'activa' => false])->assertOk();
        $this->actingAs($taller, 'web');
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $toga, 'ubicacion_id' => $bodega, 'cantidad' => 1, 'motivo' => 'x'])->assertStatus(422);

        // El historial no tiene rutas de edición ni borrado.
        foreach (Route::getRoutes() as $ruta) {
            if (str_contains($ruta->uri(), 'inventario/movimientos')) {
                $this->assertSame(['GET', 'HEAD'], $ruta->methods());
            }
        }
    }

    public function test_prenda_elaborada_entrada_explicita_consumible_y_unidades(): void
    {
        [$admin, $taller, , , $horizonte] = $this->escenario();
        $taller2 = $this->cuenta('taller2.f3@example.invalid', 'inventario');
        $bodega = $this->ubicacion($admin, 'Bodega de estolas');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $estola = $this->articulo('Estola', 'EST-F3', 'Bordada', 'personalizado');
        $medalla = $this->articulo('Medalla', 'MED-F3', null, 'terminado');
        $hilo = $this->articulo('Hilo dorado', 'HIL-F3', null, 'consumible');
        $tela = $this->articulo('Tela satinada', 'TEL-F3', null, 'consumible', 'metro');

        // Conteo en cero verificado: distinto de «Sin conteo inicial».
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $estola, 'ubicacion_id' => $bodega, 'aptas' => 0])->assertOk()
            ->assertJsonPath('resumen', fn ($t) => str_contains($t, 'no hay'));
        $fila = $this->existenciaApi($bodega, $estola);
        $this->assertTrue($fila['contada']);
        $this->assertSame(0, $fila['aptas']);
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $tela, 'ubicacion_id' => $bodega, 'aptas' => 3])
            ->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'metro'));

        // La producción terminada no entra sola; la entrada explícita no se acredita dos veces.
        $renglon = $this->confirmar($horizonte->id, $estola, 'Estolas bordadas', 5);
        $this->preparar($renglon, 3);
        $this->assertSame(0, (int) DB::table('existencias_taller')->where('articulo_id', $estola)->value('aptas'));
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $estola, 'ubicacion_id' => $bodega, 'cantidad' => 3, 'motivo' => 'x'])
            ->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'Producción'));
        $revision = fn () => (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision');
        $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', ['revision' => $revision(), 'ubicacion_id' => $bodega, 'cantidad' => 4])->assertStatus(422);
        $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', ['revision' => $revision() - 1, 'ubicacion_id' => $bodega, 'cantidad' => 3])->assertStatus(409);
        $ingreso = $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', ['revision' => $revision(), 'ubicacion_id' => $bodega, 'cantidad' => 3])->assertOk();
        $this->assertStringContainsString('Estolas bordadas', $ingreso->json('resumen'));
        $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', ['revision' => $revision(), 'ubicacion_id' => $bodega, 'cantidad' => 1])
            ->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'ya están guardadas'));
        $this->assertSame(3, (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('ingresadas_inventario'));
        $this->assertSame(['color' => 'Verde'], json_decode(DB::table('movimientos_inventario')->where('tipo', 'entrada_produccion')->value('especificacion'), true));

        // El retrabajo no saca del inventario lo que ya entró.
        $this->postJson('/api/taller/renglones/'.$renglon.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision(), 'ambito' => 'colectivo',
            'origen' => 'lista', 'destino' => 'en_elaboracion', 'cantidad' => 1, 'causa' => 'retrabajo',
        ])->assertStatus(422);

        // Entrega definitiva: sin custodia y sin doble descuento.
        $existencia = fn () => (int) DB::table('existencias_taller')->where('articulo_id', $estola)->value('revision');
        $this->apartar($renglon, $bodega, 3, $existencia())->assertOk();
        $apartado = DB::table('apartados_taller')->where('renglon_id', $renglon)->first();
        $this->despachar((int) $apartado->id, 3, (int) $apartado->revision)->assertOk()->assertJsonPath('resumen', fn ($t) => str_contains($t, 'definitiva'));
        $this->assertSaldo($bodega, $estola, 0, 0, 0, 0, 0, 0);
        $this->assertSame(0, DB::table('custodias_taller')->where('renglon_id', $renglon)->count());
        $this->assertSame(3, (int) DB::table('apartados_taller')->where('id', $apartado->id)->value('entregadas'));
        $this->assertSame(['color' => 'Verde'], json_decode(DB::table('movimientos_inventario')->where('tipo', 'entrega')->value('especificacion'), true));
        $vista = $this->renglonCeremonia($horizonte->id, $renglon);
        $this->assertSame([3, 2, 'entrega'], [$vista['entregadas'], $vista['por_cubrir'], $vista['salida']]);

        // Prenda individual: solo a la persona con su prenda lista.
        $personas = DB::table('registros')->where('ceremonia_id', $horizonte->id)->orderBy('id')->pluck('id')->all();
        $this->postJson('/api/taller/renglones/'.$renglon.'/asignaciones', ['intencion' => (string) Str::uuid(), 'revision' => $revision(), 'cantidad' => 1, 'registros' => [$personas[0]]])->assertOk();
        $this->postJson('/api/taller/renglones/'.$renglon.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision(), 'ambito' => 'individual', 'origen' => 'por_hacer', 'destino' => 'en_elaboracion', 'cantidad' => 1, 'registros' => [$personas[0]],
        ])->assertOk();
        $this->postJson('/api/taller/renglones/'.$renglon.'/avances', [
            'intencion' => (string) Str::uuid(), 'revision' => $revision(), 'ambito' => 'individual', 'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => 1, 'registros' => [$personas[0]],
        ])->assertOk();
        $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', ['revision' => $revision(), 'ubicacion_id' => $bodega, 'cantidad' => 1])->assertOk();
        $this->apartar($renglon, $bodega, 1, $existencia())->assertOk();
        $individual = DB::table('apartados_taller')->where('renglon_id', $renglon)->orderByDesc('id')->first();
        $this->despachar((int) $individual->id, 1, (int) $individual->revision, $personas[1])->assertStatus(422);
        $this->despachar((int) $individual->id, 1, (int) $individual->revision, $personas[0])->assertOk()
            ->assertJsonPath('resumen', fn ($t) => str_contains($t, 'Ana Ruiz'));
        $this->assertSame($personas[0], (int) DB::table('salidas_taller')->whereNotNull('registro_id')->value('registro_id'));

        // Prendas terminadas y material, con sus ciclos.
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $medalla, 'ubicacion_id' => $bodega, 'aptas' => 0])->assertOk();
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'material', 'articulo_id' => $medalla, 'ubicacion_id' => $bodega, 'cantidad' => 10, 'motivo' => 'x'])->assertStatus(422);
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $medalla, 'ubicacion_id' => $bodega, 'cantidad' => 10, 'motivo' => 'Llegaron del proveedor'])->assertOk();
        $this->assertSaldo($bodega, $medalla, 10, 0, 10, 0, 0, 0);
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $hilo, 'ubicacion_id' => $bodega, 'aptas' => 5])->assertOk();
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'material', 'articulo_id' => $hilo, 'ubicacion_id' => $bodega, 'cantidad' => 10, 'motivo' => 'Compra de carretes'])->assertOk();
        $hiloRevision = fn () => (int) DB::table('existencias_taller')->where('articulo_id', $hilo)->value('revision');
        $this->registrar('/api/taller/inventario/consumos', ['articulo_id' => $hilo, 'ubicacion_id' => $bodega, 'revision' => $hiloRevision(), 'cantidad' => 4, 'motivo' => 'Bordado de estolas'])->assertOk();
        $this->registrar('/api/taller/inventario/consumos', ['articulo_id' => $hilo, 'ubicacion_id' => $bodega, 'revision' => $hiloRevision(), 'cantidad' => 20, 'motivo' => 'x'])->assertStatus(422);
        $this->assertSaldo($bodega, $hilo, 11, 0, 11, 0, 0, 0);

        // Un artículo inactivo conserva el historial y no admite entradas nuevas.
        $articulo = DB::table('articulos_taller')->where('id', $medalla)->first();
        $this->postJson('/api/taller/articulos/'.$medalla.'/estado', ['intencion' => (string) Str::uuid(), 'revision' => (int) $articulo->revision, 'activo' => false])->assertOk();
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $medalla, 'ubicacion_id' => $bodega, 'cantidad' => 1, 'motivo' => 'x'])->assertStatus(422);
        $this->getJson('/api/taller/inventario/movimientos?q=Medalla')->assertOk()->assertJsonPath('meta.total', 2);
        $this->assertTrue(collect($this->getJson('/api/taller/inventario/existencias?ubicacion='.$bodega.'&q=Medalla')->json('data'))->first()['contada']);

        // Una cuenta Taller sin la concesión de la ceremonia no aparta ni ve la ceremonia.
        $this->conceder($admin, $taller2, $bodega);
        $this->actingAs($taller2, 'web');
        $this->getJson('/api/taller/ceremonias/'.$horizonte->id.'/inventario')->assertNotFound();
        $this->apartar($renglon, $bodega, 1, $existencia())->assertNotFound();
    }

    // ---------------------------------------------------------------- Apoyos

    /** La necesidad confirmada no puede bajar por debajo de lo ya apartado, entregado o prestado. */
    public function test_la_cantidad_confirmada_no_baja_de_los_compromisos_fisicos(): void
    {
        [$admin, $taller, , , $horizonte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega de compromisos');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $toga = $this->articulo('Toga', 'TOG-CMP', 'Negra', 'reutilizable');
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'aptas' => 38, 'danadas' => 0, 'por_inspeccionar' => 0])->assertOk();
        $renglon = $this->confirmar($horizonte->id, $toga, 'Togas con compromisos', 42);
        $this->apartar($renglon, $bodega, 30)->assertOk();

        $corregir = fn (int $cantidad) => $this->postJson('/api/taller/renglones/'.$renglon, [
            'intencion' => (string) Str::uuid(), 'revision' => (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision'),
            'causa' => 'Cambia el grupo', 'cantidad' => $cantidad,
        ]);
        $corregir(10)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'separad'));
        $this->assertSame(42, (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('cantidad_confirmada'));
        $corregir(30)->assertOk();
        $this->assertSame(30, (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('cantidad_confirmada'));
        $corregir(29)->assertStatus(422);

        // Lo apartado que se libera vuelve a permitir bajar la necesidad.
        $apartado = (int) DB::table('apartados_taller')->where('renglon_id', $renglon)->value('id');
        $this->registrar('/api/taller/apartados/'.$apartado.'/liberacion', ['revision' => (int) DB::table('apartados_taller')->where('id', $apartado)->value('revision'), 'cantidad' => 20, 'motivo' => 'Se reduce el grupo'])->assertOk();
        $corregir(10)->assertOk();
    }

    /** Una prenda personalizada solo se aparta con lo que este trabajo llevó a esa misma ubicación. */
    public function test_la_prenda_personalizada_no_se_confunde_entre_trabajos_ni_ubicaciones(): void
    {
        [$admin, $taller, , , $horizonte, $norte] = $this->escenario();
        $bodegaA = $this->ubicacion($admin, 'Bodega A personalizadas');
        $bodegaB = $this->ubicacion($admin, 'Bodega B personalizadas');
        $this->conceder($admin, $taller, $bodegaA);
        $this->conceder($admin, $taller, $bodegaB);
        $this->actingAs($taller, 'web');
        $banda = $this->articulo('Banda bordada', 'BAN-PER', null, 'personalizado');
        foreach ([$bodegaA, $bodegaB] as $sitio) {
            $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $banda, 'ubicacion_id' => $sitio, 'aptas' => 0])->assertOk();
        }
        $uno = $this->confirmar($horizonte->id, $banda, 'Bandas de Horizonte', 5);
        $dos = $this->confirmar($norte->id, $banda, 'Bandas del Norte', 5);
        $this->preparar($uno, 5);
        $this->preparar($dos, 5);
        $revision = fn (int $renglon) => (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision');
        $this->registrar('/api/taller/renglones/'.$uno.'/ingresos', ['revision' => $revision($uno), 'ubicacion_id' => $bodegaA, 'cantidad' => 5])->assertOk();
        $this->registrar('/api/taller/renglones/'.$dos.'/ingresos', ['revision' => $revision($dos), 'ubicacion_id' => $bodegaB, 'cantidad' => 5])->assertOk();

        // La consulta cuenta lo mismo que el apartado aceptará: lo de B es del otro trabajo.
        $vista = $this->renglonCeremonia($horizonte->id, $uno);
        $this->assertSame([5, 0, 0], [$vista['disponibles'], $vista['faltantes'], $vista['sin_contar']]);
        $enB = collect($vista['ubicaciones'])->firstWhere('ubicacion_id', $bodegaB);
        $this->assertSame([0, 5, 'otro_trabajo'], [$enB['disponibles'], $enB['libres'], $enB['restriccion']]);

        // Las cinco de Horizonte están en A: en B solo hay prendas del trabajo del Norte.
        $this->apartar($uno, $bodegaB, 5)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'personalizada'));
        $this->apartar($dos, $bodegaA, 5)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'personalizada'));
        $this->assertSame(0, (int) DB::table('apartados_taller')->count());
        $this->apartar($uno, $bodegaA, 5)->assertOk();
        $this->apartar($dos, $bodegaB, 5)->assertOk();
    }

    /** Un daño no dice de qué trabajo era la pieza: cada trabajo solo aparta lo que tiene garantizado en el peor caso. */
    public function test_el_dano_no_deja_apartar_prendas_personalizadas_de_otro_trabajo(): void
    {
        [$admin, $taller, , , $horizonte, $norte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega de danos');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $banda = $this->articulo('Banda bordada', 'BAN-DAN', null, 'personalizado');
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $banda, 'ubicacion_id' => $bodega, 'aptas' => 0])->assertOk();
        $uno = $this->confirmar($horizonte->id, $banda, 'Bandas de Horizonte', 5);
        $dos = $this->confirmar($norte->id, $banda, 'Bandas del Norte', 5);
        $this->preparar($uno, 5);
        $this->preparar($dos, 5);
        $ingresar = fn (int $renglon, int $cantidad) => $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', [
            'revision' => (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision'), 'ubicacion_id' => $bodega, 'cantidad' => $cantidad,
        ])->assertOk();
        $ingresar($uno, 5);
        $ingresar($dos, 4);
        $existencia = fn () => DB::table('existencias_taller')->where('ubicacion_id', $bodega)->where('articulo_id', $banda)->first();
        $this->registrar('/api/taller/inventario/danos', ['articulo_id' => $banda, 'ubicacion_id' => $bodega, 'cantidad' => 2, 'motivo' => 'Bordado roto', 'revision' => (int) $existencia()->revision])->assertOk();

        // Quedan 7 aptas: de cada trabajo solo se garantizan 3 y 2.
        $vista = $this->renglonCeremonia($horizonte->id, $uno);
        $this->assertSame([3, 2, 'dano'], [$vista['disponibles'], $vista['faltantes'], $vista['ubicaciones'][0]['restriccion']]);
        $this->apartar($uno, $bodega, 4)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'daño'));
        $this->apartar($dos, $bodega, 3)->assertStatus(422);
        $this->apartar($uno, $bodega, 3)->assertOk();
        $this->apartar($dos, $bodega, 2)->assertOk();
        $this->apartar($uno, $bodega, 1)->assertStatus(422);

        // Lo que ingresa después del daño no puede ser lo dañado.
        $ingresar($dos, 1);
        $this->apartar($dos, $bodega, 1)->assertOk();
        $this->assertSame(6, (int) $existencia()->apartadas);
    }

    /** Cargar una ceremonia no cuesta más consultas por tener más renglones, y cada ubicación conserva su regla. */
    public function test_las_consultas_de_una_ceremonia_no_crecen_con_sus_renglones(): void
    {
        [$admin, $taller, , , $horizonte, $norte] = $this->escenario();
        $bodegaA = $this->ubicacion($admin, 'Bodega A de consultas');
        $bodegaB = $this->ubicacion($admin, 'Bodega B de consultas');
        $this->conceder($admin, $taller, $bodegaA);
        $this->conceder($admin, $taller, $bodegaB);
        $this->actingAs($taller, 'web');
        $ingresar = fn (int $renglon, int $ubicacion, int $cantidad) => $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', [
            'revision' => (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision'), 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad,
        ])->assertOk();
        $banda = $this->articulo('Banda bordada', 'BAN-CON', null, 'personalizado');
        foreach ([$bodegaA, $bodegaB] as $sitio) {
            $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $banda, 'ubicacion_id' => $sitio, 'aptas' => 0])->assertOk();
        }
        $uno = $this->confirmar($horizonte->id, $banda, 'Bandas de Horizonte', 5);
        $dos = $this->confirmar($norte->id, $banda, 'Bandas del Norte', 4);
        $this->preparar($uno, 5);
        $this->preparar($dos, 4);
        $ingresar($uno, $bodegaA, 3);
        $ingresar($uno, $bodegaB, 2);
        $ingresar($dos, $bodegaB, 4);
        $revision = (int) DB::table('existencias_taller')->where('ubicacion_id', $bodegaB)->where('articulo_id', $banda)->value('revision');
        $this->registrar('/api/taller/inventario/danos', ['articulo_id' => $banda, 'ubicacion_id' => $bodegaB, 'cantidad' => 1, 'motivo' => 'Bordado roto', 'revision' => $revision])->assertOk();

        $sitios = collect($this->renglonCeremonia($horizonte->id, $uno)['ubicaciones'])->keyBy('ubicacion_id');
        $this->assertSame([3, 3, null], [$sitios[$bodegaA]['disponibles'], $sitios[$bodegaA]['libres'], $sitios[$bodegaA]['restriccion']]);
        $this->assertSame([1, 5, 'dano'], [$sitios[$bodegaB]['disponibles'], $sitios[$bodegaB]['libres'], $sitios[$bodegaB]['restriccion']]);

        $contar = function (string $ruta) use ($taller): int {
            $this->actingAs($taller->fresh(), 'web');
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson($ruta)->assertOk();
            $consultas = count(DB::getQueryLog());
            DB::disableQueryLog();

            return $consultas;
        };
        $rutas = ['/api/taller/ceremonias/'.$horizonte->id.'/necesidades', '/api/taller/ceremonias/'.$horizonte->id.'/inventario'];
        $conUnRenglon = array_map($contar, $rutas);

        $this->actingAs($taller, 'web');
        foreach (['CON-2', 'CON-3', 'CON-4'] as $referencia) {
            $articulo = $this->articulo('Estola', $referencia, null, 'personalizado');
            $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $articulo, 'ubicacion_id' => $bodegaA, 'aptas' => 0])->assertOk();
            $renglon = $this->confirmar($horizonte->id, $articulo, 'Estolas '.$referencia, 2);
            $this->preparar($renglon, 2);
            $ingresar($renglon, $bodegaA, 2);
            $this->apartar($renglon, $bodegaA, 1)->assertOk();
        }

        $this->assertSame($conUnRenglon, array_map($contar, $rutas));
    }

    /** Sin conteo inicial no se sabe cuántas hay: la consulta no lo presenta como cero ni como faltante. */
    public function test_una_ubicacion_sin_contar_no_se_muestra_como_cero_confirmado(): void
    {
        [$admin, $taller, , , $horizonte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega por contar');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $birrete = $this->articulo('Birrete', 'BIR-SC', null, 'reutilizable');
        $renglon = $this->confirmar($horizonte->id, $birrete, 'Birretes', 5);

        $vista = $this->renglonCeremonia($horizonte->id, $renglon);
        $this->assertSame([null, null, 1], [$vista['disponibles'], $vista['faltantes'], $vista['sin_contar']]);
        $this->assertNull($vista['ubicaciones'][0]['disponibles']);

        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $birrete, 'ubicacion_id' => $bodega, 'aptas' => 0, 'danadas' => 0, 'por_inspeccionar' => 0])->assertOk();
        $vista = $this->renglonCeremonia($horizonte->id, $renglon);
        $this->assertSame([0, 5, 0], [$vista['disponibles'], $vista['faltantes'], $vista['sin_contar']]);
    }

    /** El historial de un artículo se filtra por su identificador: un nombre parecido no se mezcla, ni entre páginas. */
    public function test_los_movimientos_de_un_articulo_no_incluyen_los_de_otro_con_nombre_parecido(): void
    {
        [$admin, $taller] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega de hilos');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        config(['taller.pagina' => 2]);
        $hilo = $this->articulo('Hilo dorado', 'HIL-1', null, 'consumible');
        $parecido = $this->articulo('Hilo dorado fino', 'HIL-2', null, 'consumible');
        foreach ([$hilo, $parecido] as $articulo) {
            $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $articulo, 'ubicacion_id' => $bodega, 'aptas' => 4, 'danadas' => 0, 'por_inspeccionar' => 0])->assertOk();
            foreach ([1, 2] as $cantidad) {
                $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'material', 'articulo_id' => $articulo, 'ubicacion_id' => $bodega, 'cantidad' => $cantidad, 'motivo' => 'Compra'])->assertOk();
            }
        }

        $this->getJson('/api/taller/inventario/movimientos?q=Hilo%20dorado')->assertOk()->assertJsonPath('meta.total', 6);
        foreach ([1, 2] as $pagina) {
            $respuesta = $this->getJson('/api/taller/inventario/movimientos?articulo='.$hilo.'&page='.$pagina)->assertOk()->assertJsonPath('meta.total', 3);
            $this->assertSame(['Hilo dorado · HIL-1'], collect($respuesta->json('data'))->pluck('articulo')->unique()->values()->all());
        }
        $this->getJson('/api/taller/inventario/movimientos?articulo=abc')->assertUnprocessable();
    }

    /** El trabajo dice lo que consta por persona; lo entregado al grupo no se atribuye y lo terminado va al final. */
    public function test_el_trabajo_muestra_la_entrega_de_cada_persona_y_lo_pendiente_va_primero(): void
    {
        [$admin, $taller, , , $horizonte, $norte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega de entregas');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $estola = $this->articulo('Estola', 'EST-P', null, 'personalizado');
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $estola, 'ubicacion_id' => $bodega, 'aptas' => 0])->assertOk();
        $renglon = $this->confirmar($horizonte->id, $estola, 'Estolas de Horizonte', 2);
        $pendiente = $this->confirmar($norte->id, $estola, 'Estolas del Norte', 3);
        $revision = fn () => (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision');
        $ana = (int) DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('nombre_completo', 'Ana Ruiz')->value('registros.id');
        $this->registrar('/api/taller/renglones/'.$renglon.'/asignaciones', ['revision' => $revision(), 'cantidad' => 1, 'registros' => [$ana], 'especificacion' => ['color' => 'Azul']])->assertOk();
        foreach ([['por_hacer', 'en_elaboracion'], ['en_elaboracion', 'lista']] as [$origen, $destino]) {
            $this->registrar('/api/taller/renglones/'.$renglon.'/avances', ['revision' => $revision(), 'ambito' => 'individual', 'origen' => $origen, 'destino' => $destino, 'cantidad' => 1, 'registros' => [$ana]])->assertOk();
            $this->registrar('/api/taller/renglones/'.$renglon.'/avances', ['revision' => $revision(), 'ambito' => 'colectivo', 'origen' => $origen, 'destino' => $destino, 'cantidad' => 1])->assertOk();
        }
        $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', ['revision' => $revision(), 'ubicacion_id' => $bodega, 'cantidad' => 2])->assertOk();
        $this->apartar($renglon, $bodega, 2)->assertOk();
        $apartado = (int) DB::table('apartados_taller')->where('renglon_id', $renglon)->value('id');
        $this->despachar($apartado, 1)->assertOk();

        $persona = $this->getJson('/api/taller/produccion/'.$renglon)->assertOk()->json('data.asignaciones.0');
        $this->assertSame([0, 0, 'Azul'], [$persona['entregadas'], $persona['prestadas'], $persona['especificacion']['color']]);
        $this->despachar($apartado, 1, null, $ana)->assertOk();
        $persona = $this->getJson('/api/taller/produccion/'.$renglon)->assertOk()->json('data.asignaciones.0');
        $this->assertSame([1, 0], [$persona['entregadas'], $persona['prestadas']]);

        $this->assertSame([$pendiente, $renglon], array_column($this->getJson('/api/taller/produccion')->assertOk()->json('data'), 'id'));
    }

    public function test_las_tareas_dicen_el_paso_exacto_y_respetan_las_autorizaciones(): void
    {
        [$admin, $taller, $otra, , $horizonte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega Tareas');
        $this->actingAs($taller, 'web');
        $estola = $this->articulo('Estola', 'EST-TAR', null, 'elaborado');
        $toga = $this->articulo('Toga', 'TOG-TAR', null, 'reutilizable');
        $estolas = $this->confirmar($horizonte->id, $estola, 'Estolas', 4);
        $togas = $this->confirmar($horizonte->id, $toga, 'Togas', 2);
        $tareas = fn (string $tipo) => collect($this->getJson('/api/taller/panel')->assertOk()->json('produccion.tareas'))->where('tipo', $tipo)->values();
        // Las togas se prestan: no son trabajo por hacer.
        $this->assertSame([[$estolas, 'empezar']], $tareas('terminar')->map(fn ($tarea) => [$tarea['renglon_id'], $tarea['paso']])->all());
        $this->preparar($estolas, 3);
        // Sin ubicación autorizada no se ofrece un formulario que se va a rechazar.
        $this->assertCount(0, $tareas('entregar'));
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $paso = fn (int $renglon) => $tareas('entregar')->firstWhere('renglon_id', $renglon);
        // Sin contar no se inventa un cero: la tarea es contar. Contada y sin ninguna, dice que faltan.
        $this->assertSame(['contar', 'contar'], [$paso($estolas)['paso'], $paso($togas)['paso']]);
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $estola, 'ubicacion_id' => $bodega, 'aptas' => 0])->assertOk();
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'aptas' => 0])->assertOk();
        $this->assertSame(['faltan', 2], [$paso($togas)['paso'], $paso($togas)['cantidad']]);
        $this->registrar('/api/taller/inventario/entradas', ['tipo' => 'prendas', 'articulo_id' => $toga, 'ubicacion_id' => $bodega, 'cantidad' => 5, 'motivo' => 'Compra'])->assertOk();
        $this->assertSame(['entregar', 3], [$paso($estolas)['paso'], $paso($estolas)['cantidad']]);
        $this->assertSame(['entregar', 2, true], [$paso($togas)['paso'], $paso($togas)['cantidad'], $paso($togas)['se_presta']]);
        $this->registrar('/api/taller/renglones/'.$estolas.'/ingresos', ['revision' => (int) DB::table('renglones_preparacion')->where('id', $estolas)->value('revision'), 'ubicacion_id' => $bodega, 'cantidad' => 3])->assertOk();
        $this->assertSame(['entregar', 3], [$paso($estolas)['paso'], $paso($estolas)['cantidad']]);
        $this->apartar($togas, $bodega, 2)->assertOk();
        $this->assertSame(['entregar', 2], [$paso($togas)['paso'], $paso($togas)['cantidad']]);
        $this->despachar((int) DB::table('apartados_taller')->where('renglon_id', $togas)->value('id'), 2)->assertOk();
        $this->assertNull($paso($togas));
        $recibir = $tareas('recibir');
        $this->assertCount(1, $recibir);
        $this->assertSame([2, $bodega], [$recibir[0]['cantidad'], $recibir[0]['ubicacion_id']]);
        $this->assertSame((int) DB::table('custodias_taller')->where('renglon_id', $togas)->value('id'), $recibir[0]['custodia_id']);

        // Otra cuenta no ve nada de esto ni conociendo los identificadores.
        $this->actingAs($otra, 'web');
        $this->getJson('/api/taller/panel')->assertOk()->assertJsonPath('produccion.tareas', [])->assertJsonPath('produccion.prendas.total', 0);
        $this->getJson('/api/taller/produccion/'.$estolas)->assertNotFound();
        $this->getJson('/api/taller/ceremonias/'.$horizonte->id.'/inventario')->assertNotFound();
        $this->registrar('/api/taller/custodias/'.$recibir[0]['custodia_id'].'/devoluciones', ['revision' => 1, 'aptas' => 1])->assertNotFound();
    }

    /** Un solo envío guarda lo que falta, separa y entrega; cada paso queda en el historial con su propio saldo. */
    public function test_la_entrega_en_un_paso_deja_los_tres_movimientos_y_no_se_repite(): void
    {
        [$bodega, $estola, $renglon, $horizonte] = $this->paraEntregar(10, 0, 8);
        $vista = $this->renglonCeremonia($horizonte, $renglon);
        $this->assertSame([8, 8, 8], [$vista['entregables'], $vista['por_salir'], $vista['ubicaciones'][0]['alcanzan']]);
        $intencion = (string) Str::uuid();
        $cuerpo = $this->cuerpoEntrega($renglon, $bodega, 5);
        $primera = $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $cuerpo, $intencion)->assertOk()
            ->assertJsonPath('guardadas', 5)->assertJsonPath('resumen', fn ($t) => str_contains($t, 'Se entregaron 5'));
        $this->assertCount(3, $primera->json('referencias'));
        $movimientos = DB::table('movimientos_inventario')->where('renglon_id', $renglon)->orderBy('id')->get();
        $this->assertSame(['entrada_produccion', 'apartado', 'entrega'], $movimientos->pluck('tipo')->all());
        $this->assertSame([[5, 0], [5, 5], [0, 0]], $movimientos->map(fn ($m) => array_values(array_intersect_key(json_decode($m->saldo, true), ['aptas' => 1, 'apartadas' => 1])))->all());
        $this->assertCount(1, $movimientos->pluck('operacion_id')->unique());
        // Solo se guardó lo pedido, no las ocho terminadas.
        $this->assertSame(5, (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('ingresadas_inventario'));

        // El mismo envío, aunque las revisiones ya cambiaron, devuelve la misma constancia.
        $repetida = $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $cuerpo, $intencion)->assertOk()->assertJsonPath('recuperada', true);
        $this->assertSame($primera->json('constancia'), $repetida->json('constancia'));
        $this->getJson('/api/taller/operaciones/'.$intencion)->assertOk()->assertJsonPath('resumen', $primera->json('resumen'));
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', ['cantidad' => 4] + $cuerpo, $intencion)->assertStatus(409);
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $cuerpo)->assertStatus(409);
        $this->assertSame(5, (int) DB::table('salidas_taller')->where('renglon_id', $renglon)->sum('cantidad'));
        $this->assertSaldo($bodega, $estola, 0, 0, 0, 0, 0, 0);

        // Lo ya guardado y lo ya separado salen primero: solo se guarda lo que falta para la cantidad pedida.
        $this->registrar('/api/taller/renglones/'.$renglon.'/ingresos', ['revision' => $this->revisionDe($renglon), 'ubicacion_id' => $bodega, 'cantidad' => 2])->assertOk();
        $this->apartar($renglon, $bodega, 1)->assertOk();
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $this->cuerpoEntrega($renglon, $bodega, 3))->assertOk()->assertJsonPath('guardadas', 1);
        $this->assertSame([8, 0], [(int) DB::table('salidas_taller')->where('renglon_id', $renglon)->sum('cantidad'), (int) DB::table('apartados_taller')->where('renglon_id', $renglon)->sum('pendientes')]);
        $this->assertSaldo($bodega, $estola, 0, 0, 0, 0, 0, 0);
    }

    /** Si el último paso falla, no queda guardado, separado ni entregado nada, y se puede repetir. */
    public function test_la_entrega_en_un_paso_que_falla_a_mitad_no_deja_nada(): void
    {
        [$bodega, $estola, $renglon] = $this->paraEntregar(10, 0, 8);
        $tablas = ['movimientos_inventario', 'apartados_taller', 'salidas_taller', 'custodias_taller', 'operaciones_taller'];
        $foto = fn () => [array_map(fn ($tabla) => DB::table($tabla)->count(), $tablas),
            (array) DB::table('existencias_taller')->where('articulo_id', $estola)->first(), (array) DB::table('renglones_preparacion')->where('id', $renglon)->first()];
        $antes = $foto();
        $cuerpo = $this->cuerpoEntrega($renglon, $bodega, 5);
        $fallar = true;
        $llego = false;
        DB::connection()->beforeExecuting(function (string $sql) use (&$fallar, &$llego): void {
            if ($fallar && str_contains(strtolower($sql), 'insert into `salidas_taller`')) {
                $llego = true;
                throw new \RuntimeException('Fallo provocado en el último paso.');
            }
        });
        $intencion = (string) Str::uuid();
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $cuerpo, $intencion)->assertStatus(500);
        $this->assertTrue($llego);
        $this->assertSame($antes, $foto());
        $this->getJson('/api/taller/operaciones/'.$intencion)->assertNotFound();
        $fallar = false;
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $cuerpo, $intencion)->assertOk()->assertJsonPath('recuperada', false);
    }

    /** Dos entregas a la vez pueden chocar más de una vez en la base: se reintenta un número limitado de veces y se anota una sola. */
    public function test_la_entrega_se_repite_si_choca_con_otra_y_se_anota_una_sola_vez(): void
    {
        [$bodega, , $renglon] = $this->paraEntregar(10, 0, 8);
        $choques = 2;
        DB::connection()->beforeExecuting(function (string $sql) use (&$choques): void {
            if ($choques > 0 && str_contains(strtolower($sql), 'insert into `operaciones_taller`')) {
                $choques--;
                throw new QueryException('mysql_pruebas', $sql, [], new \RuntimeException('1213 choque provocado'));
            }
        });
        $cuerpo = $this->cuerpoEntrega($renglon, $bodega, 5);
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $cuerpo)->assertOk()->assertJsonPath('recuperada', false);
        $this->assertSame(0, $choques);
        $this->assertSame([1, 5], [DB::table('salidas_taller')->where('renglon_id', $renglon)->count(), (int) DB::table('salidas_taller')->where('renglon_id', $renglon)->sum('cantidad')]);

        // Si no deja de chocar, falla sin guardar nada.
        $choques = 50;
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $this->cuerpoEntrega($renglon, $bodega, 3))->assertStatus(500);
        $this->assertSame(46, $choques);
        $this->assertSame(5, (int) DB::table('salidas_taller')->where('renglon_id', $renglon)->sum('cantidad'));
    }

    public function test_la_entrega_en_un_paso_respeta_permisos_existencias_y_cancelacion(): void
    {
        [$bodega, $estola, $renglon, $horizonte, $admin, $taller, $otra, $vendedor] = $this->paraEntregar(10, 0, 4);
        $ruta = '/api/taller/renglones/'.$renglon.'/entregas';
        $cuerpo = $this->cuerpoEntrega($renglon, $bodega, 2);
        // Otro rol, cuenta sin la ceremonia, cuenta con la bodega y sin la ceremonia, y al revés.
        $this->actingAs($vendedor, 'web');
        $this->registrar($ruta, $cuerpo)->assertForbidden();
        $this->actingAs($otra, 'web');
        $this->registrar($ruta, $cuerpo)->assertNotFound();
        $this->conceder($admin, $otra, $bodega);
        $this->actingAs($otra, 'web');
        $this->registrar($ruta, $cuerpo)->assertNotFound();
        $ajena = $this->ubicacion($admin, 'Bodega ajena');
        $sinContar = $this->ubicacion($admin, 'Bodega sin contar');
        $this->conceder($admin, $taller, $sinContar);
        $this->actingAs($taller, 'web');
        $this->registrar($ruta, ['ubicacion_id' => $ajena] + $cuerpo)->assertNotFound();
        $this->registrar($ruta, ['ubicacion_id' => $sinContar] + $cuerpo)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'no se ha contado'));
        $this->registrar($ruta, ['cantidad' => 0] + $cuerpo)->assertUnprocessable();
        $this->registrar($ruta, ['cantidad' => 5] + $cuerpo)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'solo hay 4'));
        $this->registrar($ruta, ['revision' => $cuerpo['revision'] - 1] + $cuerpo)->assertStatus(409);
        $this->registrar($ruta, ['revision_existencia' => $cuerpo['revision_existencia'] + 1] + $cuerpo)->assertStatus(409);

        // Más de las que hay en la bodega: dice cuántas se pueden y no guarda nada.
        $toga = $this->articulo('Toga', 'TOG-ENT', null, 'reutilizable');
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'aptas' => 3])->assertOk();
        $togas = $this->confirmar($horizonte, $toga, 'Togas', 6);
        $vista = $this->renglonCeremonia($horizonte, $togas);
        $this->assertSame([3, 6], [$vista['entregables'], $vista['por_salir']]);
        $this->registrar('/api/taller/renglones/'.$togas.'/entregas', $this->cuerpoEntrega($togas, $bodega, 6))
            ->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'solo se pueden sacar 3'));

        // Prestada: crea el préstamo y vuelve completa.
        $this->registrar('/api/taller/renglones/'.$togas.'/entregas', $this->cuerpoEntrega($togas, $bodega, 3))->assertOk()
            ->assertJsonPath('guardadas', 0)->assertJsonPath('resumen', fn ($t) => str_contains($t, 'Se prestaron 3'));
        $custodia = DB::table('custodias_taller')->where('renglon_id', $togas)->first();
        $this->registrar('/api/taller/custodias/'.$custodia->id.'/devoluciones', ['revision' => (int) $custodia->revision, 'aptas' => 2, 'danadas' => 1])->assertOk();
        $this->assertSaldo($bodega, $toga, 2, 0, 2, 1, 0, 0);

        $cuerpo = $this->cuerpoEntrega($renglon, $bodega, 2);
        DB::table('eventos')->where('id', DB::table('ceremonias')->where('id', $horizonte)->value('evento_id'))->update(['cancelado_en' => now()]);
        $this->registrar($ruta, $cuerpo)->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'cancelada'));
        $this->assertSame(0, DB::table('salidas_taller')->where('renglon_id', $renglon)->count());
        $this->assertSame(0, $this->renglonCeremonia($horizonte, $renglon)['entregables']);
    }

    /** Prestadas y ya hechas: de lo contado en la bodega a la ceremonia, sin «Empecé» ni «Terminé». */
    public function test_lo_que_ya_viene_hecho_sale_de_la_bodega_sin_pasar_por_produccion(): void
    {
        [$admin, $taller, , , $horizonte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega de ya hechas');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $toga = $this->articulo('Toga', 'TOG-HEC', null, 'reutilizable');
        $medalla = $this->articulo('Medalla', 'MED-HEC', null, 'terminado');
        $togas = $this->confirmar($horizonte->id, $toga, 'Togas', 8);
        $medallas = $this->confirmar($horizonte->id, $medalla, 'Medallas', 4);
        foreach ([[$toga, 10], [$medalla, 6]] as [$articulo, $aptas]) {
            $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $articulo, 'ubicacion_id' => $bodega, 'aptas' => $aptas])->assertOk();
        }

        // Suman en el total y no son trabajo por hacer, ni empezado, ni terminado.
        $panel = $this->getJson('/api/taller/panel')->assertOk()->json('produccion');
        $this->assertSame(['total' => 12, 'por_hacer' => 0, 'en_elaboracion' => 0, 'listas' => 0, 'se_hacen' => 0, 'ya_hechas' => 12], $panel['prendas']);
        $this->assertSame([0, 0], [$panel['pendientes'], $panel['listas']]);
        $this->assertSame(['entregar' => 2], collect($panel['tareas'])->countBy('tipo')->all());
        foreach (['pendiente', 'listas', 'riesgo', 'sin_estimacion'] as $vista) {
            $this->getJson('/api/taller/produccion?vista='.$vista)->assertOk()->assertJsonPath('total', 0);
        }
        $this->getJson('/api/taller/produccion')->assertOk()->assertJsonPath('total', 2);

        foreach ([$togas, $medallas] as $renglon) {
            $this->getJson('/api/taller/produccion/'.$renglon)->assertOk()->assertJsonPath('data.de_bodega', true)->assertJsonPath('data.saldos.pendientes', 0);
            $this->registrar('/api/taller/renglones/'.$renglon.'/avances', ['revision' => $this->revisionDe($renglon), 'ambito' => 'colectivo',
                'origen' => 'por_hacer', 'destino' => 'en_elaboracion', 'cantidad' => 1])
                ->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, 'ya viene hecha'));
        }

        // Una con nombre, sin haberla empezado, y el resto para el grupo; nunca más de lo confirmado.
        $ana = (int) DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('nombre_completo', 'Ana Ruiz')->value('registros.id');
        $this->registrar('/api/taller/renglones/'.$togas.'/asignaciones', ['revision' => $this->revisionDe($togas), 'cantidad' => 1, 'registros' => [$ana]])->assertOk();
        $ruta = '/api/taller/renglones/'.$togas.'/entregas';
        $this->registrar($ruta, $this->cuerpoEntrega($togas, $bodega, 8))->assertStatus(422)->assertJsonPath('message', fn ($t) => str_contains($t, '7'));
        $this->registrar($ruta, ['registro_id' => $ana] + $this->cuerpoEntrega($togas, $bodega, 1))->assertOk()
            ->assertJsonPath('guardadas', 0)->assertJsonPath('resumen', fn ($t) => str_contains($t, 'Ana Ruiz'));
        $this->registrar($ruta, $this->cuerpoEntrega($togas, $bodega, 7))->assertOk()->assertJsonPath('resumen', fn ($t) => str_contains($t, 'Se prestaron 7'));
        $this->registrar($ruta, $this->cuerpoEntrega($togas, $bodega, 1))->assertStatus(422);
        $this->registrar('/api/taller/renglones/'.$medallas.'/entregas', $this->cuerpoEntrega($medallas, $bodega, 4))->assertOk()
            ->assertJsonPath('resumen', fn ($t) => str_contains($t, 'Se entregaron 4'));
        $this->assertSaldo($bodega, $toga, 2, 0, 2, 0, 0, 8);
        $this->assertSaldo($bodega, $medalla, 2, 0, 2, 0, 0, 0);
        $this->assertSame(['recibir'], collect($this->getJson('/api/taller/panel')->json('produccion.tareas'))->pluck('tipo')->unique()->values()->all());

        // Las prestadas vuelven completas y Producción no registró ningún paso.
        foreach (DB::table('custodias_taller')->where('renglon_id', $togas)->get() as $custodia) {
            $this->registrar('/api/taller/custodias/'.$custodia->id.'/devoluciones', ['revision' => (int) $custodia->revision, 'aptas' => (int) $custodia->prestadas])->assertOk();
        }
        $this->assertSaldo($bodega, $toga, 10, 0, 10, 0, 0, 0);
        $this->assertSame(0, DB::table('movimientos_produccion')->whereIn('renglon_id', [$togas, $medallas])->count());
    }

    /** Lo que se anotó en Producción antes de esta regla ni estorba ni se borra. */
    public function test_los_pasos_anotados_antes_no_impiden_prestar_y_siguen_en_el_historial(): void
    {
        [$admin, $taller, , , $horizonte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega con historia');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $toga = $this->articulo('Toga', 'TOG-HIS', null, 'elaborado');
        $renglon = $this->confirmar($horizonte->id, $toga, 'Togas', 6);
        $this->preparar($renglon, 2);
        $this->registrar('/api/taller/renglones/'.$renglon.'/avances', ['revision' => $this->revisionDe($renglon), 'ambito' => 'colectivo',
            'origen' => 'por_hacer', 'destino' => 'en_elaboracion', 'cantidad' => 3])->assertOk();
        DB::table('articulos_taller')->where('id', $toga)->update(['modalidad' => 'reutilizable', 'reutilizable' => true]);
        $historia = fn () => DB::table('movimientos_produccion')->where('renglon_id', $renglon)->orderBy('id')->get()->all();
        $antes = $historia();
        $this->assertCount(3, $antes);

        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'aptas' => 9])->assertOk();
        $this->getJson('/api/taller/panel')->assertOk()->assertJsonPath('produccion.prendas.ya_hechas', 6)->assertJsonPath('produccion.pendientes', 0);
        $corregir = fn (int $cantidad) => $this->registrar('/api/taller/renglones/'.$renglon, ['revision' => $this->revisionDe($renglon), 'causa' => 'Cambia el grupo', 'cantidad' => $cantidad]);
        $corregir(4)->assertOk();
        $this->registrar('/api/taller/renglones/'.$renglon.'/entregas', $this->cuerpoEntrega($renglon, $bodega, 4))->assertOk();
        $corregir(3)->assertStatus(422);
        $corregir(5)->assertOk();
        $this->assertSame([5, 1], [$this->getJson('/api/taller/produccion/'.$renglon)->json('data.saldos.confirmadas'), $this->renglonCeremonia($horizonte->id, $renglon)['por_salir']]);
        $this->assertEquals($antes, $historia());
        $this->assertCount(3, collect($this->getJson('/api/taller/produccion/'.$renglon.'/historial')->assertOk()->json('data'))->where('tipo', 'avance'));
    }

    /** Entregar en un paso no abre la puerta a las personalizadas de otro trabajo ni a otra persona. */
    public function test_la_entrega_en_un_paso_no_toma_personalizadas_de_otro_trabajo(): void
    {
        [$admin, $taller, , , $horizonte, $norte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega personalizadas');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $banda = $this->articulo('Banda bordada', 'BAN-ENT', null, 'personalizado');
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $banda, 'ubicacion_id' => $bodega, 'aptas' => 0])->assertOk();
        $uno = $this->confirmar($horizonte->id, $banda, 'Bandas de Horizonte', 4);
        $dos = $this->confirmar($norte->id, $banda, 'Bandas del Norte', 5);
        [$ana, $marta] = DB::table('registros')->where('ceremonia_id', $horizonte->id)->orderBy('id')->pluck('id')->all();
        $this->registrar('/api/taller/renglones/'.$uno.'/asignaciones', ['revision' => $this->revisionDe($uno), 'cantidad' => 1, 'registros' => [$ana]])->assertOk();
        foreach ([['por_hacer', 'en_elaboracion'], ['en_elaboracion', 'lista']] as [$origen, $destino]) {
            $this->registrar('/api/taller/renglones/'.$uno.'/avances', ['revision' => $this->revisionDe($uno), 'ambito' => 'individual', 'origen' => $origen, 'destino' => $destino, 'cantidad' => 1, 'registros' => [$ana]])->assertOk();
        }
        $this->preparar($uno, 2);
        $this->preparar($dos, 5);
        $this->registrar('/api/taller/renglones/'.$dos.'/ingresos', ['revision' => $this->revisionDe($dos), 'ubicacion_id' => $bodega, 'cantidad' => 5])->assertOk();

        // Hay cinco guardadas del Norte: Horizonte solo cuenta con sus tres terminadas.
        $this->assertSame(3, $this->renglonCeremonia($horizonte->id, $uno)['entregables']);
        $ruta = '/api/taller/renglones/'.$uno.'/entregas';
        $this->registrar($ruta, ['registro_id' => $marta] + $this->cuerpoEntrega($uno, $bodega, 1))->assertStatus(422);
        $this->registrar($ruta, ['registro_id' => $ana] + $this->cuerpoEntrega($uno, $bodega, 1))->assertOk()
            ->assertJsonPath('guardadas', 1)->assertJsonPath('resumen', fn ($t) => str_contains($t, 'Ana Ruiz'));
        $this->registrar($ruta, $this->cuerpoEntrega($uno, $bodega, 3))->assertStatus(422);
        $this->registrar($ruta, $this->cuerpoEntrega($uno, $bodega, 2))->assertOk()->assertJsonPath('guardadas', 2);
        $this->assertSame(['entrega' => 2], DB::table('movimientos_inventario')->where('renglon_id', $uno)->where('tipo', 'entrega')->get()->countBy('tipo')->all());
        // Las del Norte siguen intactas y completas.
        $this->assertSame([5, 5], [(int) DB::table('existencias_taller')->where('articulo_id', $banda)->value('aptas'), $this->renglonCeremonia($norte->id, $dos)['entregables']]);
    }

    /** @return array{0: int, 1: int, 2: int, 3: int, 4: User, 5: User, 6: User, 7: User} */
    private function paraEntregar(int $confirmadas, int $guardadas, int $terminadas): array
    {
        [$admin, $taller, $otra, $vendedor, $horizonte] = $this->escenario();
        $bodega = $this->ubicacion($admin, 'Bodega de una entrega');
        $this->conceder($admin, $taller, $bodega);
        $this->actingAs($taller, 'web');
        $estola = $this->articulo('Estola', 'EST-ENT', null, 'elaborado');
        $this->registrar('/api/taller/inventario/conteos', ['articulo_id' => $estola, 'ubicacion_id' => $bodega, 'aptas' => $guardadas])->assertOk();
        $renglon = $this->confirmar($horizonte->id, $estola, 'Estolas', $confirmadas);
        $this->preparar($renglon, $terminadas);

        return [$bodega, $estola, $renglon, $horizonte->id, $admin, $taller, $otra, $vendedor];
    }

    private function revisionDe(int $renglon): int
    {
        return (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision');
    }

    private function cuerpoEntrega(int $renglon, int $ubicacion, int $cantidad): array
    {
        return ['revision' => $this->revisionDe($renglon), 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad,
            'revision_existencia' => (int) DB::table('existencias_taller')->where('ubicacion_id', $ubicacion)
                ->where('articulo_id', DB::table('renglones_preparacion')->where('id', $renglon)->value('articulo_id'))->value('revision')];
    }

    private function escenario(): array
    {
        $admin = $this->cuenta('admin.f3@example.invalid', 'administrador');
        $taller = $this->cuenta('taller.f3@example.invalid', 'inventario');
        $otra = $this->cuenta('otra.f3@example.invalid', 'inventario');
        $vendedor = $this->cuenta('venta.f3@example.invalid', 'vendedor');
        $horizonte = $this->ceremonia(Institucion::query()->create(['nombre' => 'Instituto Horizonte F3', 'tipo' => 'universidad']), $admin, '2099-04-17', 'Ceremonia de Horizonte');
        $norte = $this->ceremonia(Institucion::query()->create(['nombre' => 'Colegio del Norte F3', 'tipo' => 'colegio']), $admin, '2099-05-01', 'Ceremonia del Norte');
        $this->inscribir($horizonte, 'Ana Ruiz', 'Medicina');
        $this->inscribir($horizonte, 'Marta Soler', 'Derecho');
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $taller->id, 'ceremonias' => [$horizonte->id, $norte->id]])->assertOk();

        return [$admin, $taller, $otra, $vendedor, $horizonte, $norte];
    }

    private function ubicacion(User $admin, string $nombre): int
    {
        $this->actingAs($admin, 'web');
        $id = (int) $this->postJson('/api/administracion/taller/ubicaciones', ['nombre' => $nombre])->assertOk()->json('id');
        // * Un lugar nuevo se autoriza solo a las cuentas limitadas. Estas pruebas miran el permiso lugar por lugar: parten sin él.
        DB::table('concesiones_ubicacion_taller')->where('ubicacion_id', $id)->delete();
        $this->postJson('/api/administracion/taller/ubicaciones', ['nombre' => mb_strtoupper($nombre)])->assertUnprocessable();

        return $id;
    }

    private function conceder(User $admin, User $cuenta, int $ubicacion): void
    {
        $this->actingAs($admin, 'web');
        $this->postJson('/api/administracion/taller/ubicaciones/concesiones', ['cuenta_id' => $cuenta->id, 'ubicacion_id' => $ubicacion])->assertOk();
    }

    private function articulo(string $nombre, string $referencia, ?string $variante, string $modalidad, string $unidad = 'pieza'): int
    {
        return (int) $this->postJson('/api/taller/articulos', [
            'intencion' => (string) Str::uuid(), 'nombre' => $nombre, 'referencia' => $referencia, 'variante' => $variante,
            'unidad_base' => $unidad, 'modalidad' => $modalidad, 'campos' => $modalidad === 'personalizado' ? ['color'] : [],
            'reutilizable' => $modalidad === 'reutilizable', 'personalizado' => $modalidad === 'personalizado',
        ])->assertOk()->json('articulo.id');
    }

    private function confirmar(int $ceremonia, int $articulo, string $finalidad, int $cantidad): int
    {
        $especificacion = DB::table('articulos_taller')->where('id', $articulo)->value('modalidad') === 'personalizado' ? ['color' => 'Verde'] : null;

        return (int) $this->postJson('/api/taller/ceremonias/'.$ceremonia.'/necesidades', array_filter([
            'intencion' => (string) Str::uuid(), 'finalidad' => $finalidad, 'articulo_id' => $articulo,
            'estado' => 'confirmado', 'cantidad' => $cantidad, 'especificacion' => $especificacion,
        ]))->assertOk()->json('trabajo.id');
    }

    /** Registra la preparación del grupo en Producción. */
    private function preparar(int $renglon, int $cantidad): void
    {
        foreach ([['por_hacer', 'en_elaboracion'], ['en_elaboracion', 'lista']] as [$origen, $destino]) {
            $this->postJson('/api/taller/renglones/'.$renglon.'/avances', [
                'intencion' => (string) Str::uuid(), 'revision' => (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('revision'),
                'ambito' => 'colectivo', 'origen' => $origen, 'destino' => $destino, 'cantidad' => $cantidad,
            ])->assertOk();
        }
    }

    private function apartar(int $renglon, int $ubicacion, int $cantidad, ?int $revision = null)
    {
        $revision ??= (int) DB::table('existencias_taller')->where('ubicacion_id', $ubicacion)
            ->where('articulo_id', DB::table('renglones_preparacion')->where('id', $renglon)->value('articulo_id'))->value('revision');

        return $this->registrar('/api/taller/renglones/'.$renglon.'/apartados', ['revision' => $revision, 'ubicacion_id' => $ubicacion, 'cantidad' => $cantidad]);
    }

    private function despachar(int $apartado, int $cantidad, ?int $revision = null, ?int $registro = null)
    {
        $revision ??= (int) DB::table('apartados_taller')->where('id', $apartado)->value('revision');

        return $this->registrar('/api/taller/apartados/'.$apartado.'/salidas', array_filter(['revision' => $revision, 'cantidad' => $cantidad, 'registro_id' => $registro]));
    }

    private function registrar(string $ruta, array $cuerpo, ?string $intencion = null)
    {
        return $this->postJson($ruta, $cuerpo + ['intencion' => $intencion ?? (string) Str::uuid()]);
    }

    private function existenciaApi(int $ubicacion, int $articulo): array
    {
        return collect($this->getJson('/api/taller/inventario/existencias?ubicacion='.$ubicacion)->assertOk()->json('data'))
            ->firstWhere('articulo_id', $articulo);
    }

    private function renglonCeremonia(int $ceremonia, int $renglon): array
    {
        $datos = $this->getJson('/api/taller/ceremonias/'.$ceremonia.'/inventario')->assertOk()->json();

        return collect($datos['data'])->firstWhere('id', $renglon) + ['cancelada' => $datos['cancelada']];
    }

    private function assertSaldo(int $ubicacion, int $articulo, int $aptas, int $apartadas, int $disponibles, int $danadas, int $inspeccion, int $prestadas): void
    {
        $fila = $this->existenciaApi($ubicacion, $articulo);
        $this->assertSame(
            ['aptas' => $aptas, 'apartadas' => $apartadas, 'disponibles' => $disponibles, 'danadas' => $danadas, 'por_inspeccionar' => $inspeccion, 'prestadas' => $prestadas],
            array_intersect_key($fila, array_flip(['aptas', 'apartadas', 'disponibles', 'danadas', 'por_inspeccionar', 'prestadas'])),
        );
        $sql = DB::table('existencias_taller')->where('articulo_id', $articulo)->where('ubicacion_id', $ubicacion)->first();
        $this->assertSame([$aptas, $apartadas, $danadas, $inspeccion], [(int) $sql->aptas, (int) $sql->apartadas, (int) $sql->danadas, (int) $sql->por_inspeccionar]);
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

    private function ceremonia(Institucion $institucion, User $actor, string $fecha, string $nombre): Ceremonia
    {
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => $fecha, 'actor_id' => $actor->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre.Str::uuid()),
        ]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill(['evento_id' => $evento->id, 'nombre' => $nombre, 'orden' => 1, 'hora' => '08:15:00']);
        $ceremonia->saveOrFail();

        return $ceremonia;
    }

    private function inscribir(Ceremonia $ceremonia, string $nombre, ?string $programa): void
    {
        $graduando = Graduando::query()->create(['nombre_completo' => $nombre]);
        (new Registro)->forceFill([
            'graduando_id' => $graduando->id, 'ceremonia_id' => $ceremonia->id, 'actor_id' => $ceremonia->evento->actor_id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre.$ceremonia->id.Str::uuid()),
            'programa_academico' => $programa, 'origen_operativo' => 'institucional',
        ])->saveOrFail();
    }
}
