<?php

namespace Tests\MySql;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/** Pedidos de prendas: lo que arma Administración, lo que prepara Taller y las cuentas que ven los dos. */
class TallerPedidosTest extends CasoMySql
{
    protected array $tablas = ['users', 'ceremonias', 'necesidades_preparacion', 'renglones_preparacion', 'cubiertas_preparacion', 'alcances_taller',
        'prendas_de_componentes', 'custodias_taller', 'salidas_taller', 'movimientos_inventario', 'incidencias_taller', 'operaciones_taller'];

    private User $admin;

    private User $taller;

    private int $bodega;

    private int $consecutivo = 0;

    protected function setUp(): void
    {
        parent::setUp();
        config(['taller.habilitado' => true]);
        $this->admin = $this->cuenta('administrador');
        $this->taller = $this->cuenta('inventario');
        $this->como($this->admin);
        $this->bodega = (int) $this->postJson('/api/administracion/taller/ubicaciones', ['nombre' => 'Bodega de pruebas'])->assertOk()->json('id');
    }

    public function test_un_pedido_por_graduando_llega_a_taller_sin_permiso_por_ceremonia(): void
    {
        $estola = $this->prenda('Estola azul', 'hace', [null => 0]);
        $ceremonia = $this->ceremonia(20, ['estolas'], 20);
        $personas = $this->personas($ceremonia);
        $falta = $this->getJson('/api/administracion/taller/pedidos?vista=falta')->assertOk();
        $this->assertSame([1, 0, 0], array_values($falta->json('conteos')));
        $falta->assertJsonPath('data.0.pidio', ['estolas'])->assertJsonPath('data.0.graduandos', 20);
        $this->como($this->taller)->getJson('/api/taller/tablero')->assertOk()->assertJsonPath('data', []);

        $this->como($this->admin);
        $this->pedir($ceremonia, 0, [[$estola[''], 10, array_slice($personas, 0, 10)]])->assertOk()->assertJsonPath('revision', 1);
        $this->assertSame([10, 10], [(int) DB::table('renglones_preparacion')->value('cantidad_confirmada'), DB::table('cubiertas_preparacion')->count()]);
        $this->getJson('/api/administracion/taller/pedidos?vista=taller')->assertOk()->assertJsonPath('conteos', ['falta' => 0, 'taller' => 1, 'sin_prendas' => 0])
            ->assertJsonPath('data.0.prendas.0.faltan', 10);

        // Sin concesión alguna, Taller ve el pedido nuevo, también en las pantallas que ya existían.
        $this->assertSame(0, DB::table('concesiones_taller')->count());
        $tablero = $this->como($this->taller)->getJson('/api/taller/tablero')->assertOk()->assertJsonPath('data.0.aviso.tipo', 'nuevo')->assertJsonPath('data.0.prendas.0.pedidas', 10);
        $this->getJson('/api/taller/ceremonias/'.$ceremonia)->assertOk();
        $this->getJson('/api/taller/panel')->assertOk()->assertJsonPath('produccion.prendas.total', 10);
        foreach (['correo', 'documento', 'telefono', 'precio', '@example'] as $privado) {
            $this->assertStringNotContainsString($privado, $tablero->getContent());
        }
        $visto = ['intencion' => (string) Str::uuid(), 'visto' => $tablero->json('data.0.aviso.visto')];
        $this->postJson("/api/taller/pedidos/{$ceremonia}/visto", $visto)->assertOk();
        $this->postJson("/api/taller/pedidos/{$ceremonia}/visto", $visto)->assertOk()->assertJsonPath('recuperada', true);
        $this->getJson('/api/taller/tablero')->assertJsonPath('data.0.aviso', null);

        // Denegado: sin personas válidas, dos tallas a la vez, menos cantidad que nombres, o una cuenta de Taller.
        $this->postJson("/api/administracion/taller/pedidos/{$ceremonia}", ['intencion' => (string) Str::uuid(), 'revision' => 1, 'prendas' => []])->assertForbidden();
        $this->como($this->admin);
        $ajena = $this->personas($this->ceremonia(30, ['togas'], 1))[0];
        $this->pedir($ceremonia, 1, [[$estola[''], 1, [$ajena]]])->assertUnprocessable();
        $this->pedir($ceremonia, 1, [[$estola[''], 2, array_slice($personas, 0, 3)]])->assertUnprocessable();
        $toga = $this->prenda('Toga negra', 'presta', ['Talla S' => 5, 'Talla M' => 5]);
        $this->pedir($ceremonia, 1, [[$toga['Talla S'], 1, [$personas[0]]], [$toga['Talla M'], 1, [$personas[0]]]])->assertUnprocessable();
        $this->assertSame(1, (int) DB::table('necesidades_preparacion')->value('revision'));
    }

    public function test_los_nombres_se_reparten_dentro_de_la_cantidad_y_quien_llega_despues_se_avisa(): void
    {
        $toga = $this->prenda('Toga negra', 'presta', ['Talla M' => 30]);
        $ceremonia = $this->ceremonia(25, ['togas'], 3);
        $this->pedir($ceremonia, 0, [[$toga['Talla M'], 12, []]])->assertOk();
        $personas = $this->personas($ceremonia);
        $this->pedir($ceremonia, 1, [[$toga['Talla M'], 12, $personas]])->assertOk();
        $fila = DB::table('renglones_preparacion')->first();
        $this->assertSame([12, 9, 3], [(int) $fila->cantidad_confirmada, (int) $fila->colectivo_por_hacer, DB::table('cubiertas_preparacion')->count()]);
        // Guardar lo mismo no cambia nada ni avisa a Taller.
        $this->pedir($ceremonia, 2, [[$toga['Talla M'], 12, $personas]])->assertOk()->assertJsonPath('revision', 2);

        $this->travel(5)->minutes();
        $nueva = $this->inscribir($ceremonia, 'Persona Nueva', 'Derecho');
        $provisional = $this->inscribir($ceremonia, 'Persona Provisional', 'Derecho', 'provisional');
        $detalle = $this->getJson("/api/administracion/taller/pedidos/{$ceremonia}")->assertOk();
        $filas = collect($detalle->json('personas'))->keyBy('registro_id');
        $this->assertSame([true, false], [$filas[$nueva]['llego_despues'], $filas[$personas[0]]['llego_despues']]);
        $this->assertSame('por_confirmar', $filas[$provisional]['impedimento']);
        $this->getJson('/api/administracion/taller/pedidos?vista=taller')->assertJsonPath('data.0.nuevos', 2);
        $this->pedir($ceremonia, 2, [[$toga['Talla M'], 12, [$provisional]]])->assertUnprocessable();
        $this->pedir($ceremonia, 2, [[$toga['Talla M'], 12, [...$personas, $nueva]]])->assertOk();
        $this->assertSame(12, (int) DB::table('renglones_preparacion')->value('cantidad_confirmada'));
    }

    public function test_bajar_un_pedido_guarda_lo_terminado_y_no_baja_de_lo_que_salio(): void
    {
        $estola = $this->prenda('Estola azul', 'hace', [null => 0])[''];
        $ceremonia = $this->ceremonia(20, ['estolas'], 6);
        $personas = $this->personas($ceremonia);
        $this->pedir($ceremonia, 0, [[$estola, 10, $personas]])->assertOk();
        $renglon = (int) DB::table('renglones_preparacion')->value('id');
        $this->como($this->taller);
        $operacion = ['intencion' => (string) Str::uuid(), 'revision' => 1, 'hechas' => 8];
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", $operacion)->assertOk()->assertJsonPath('recuperada', false);
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", $operacion)->assertOk()->assertJsonPath('recuperada', true);
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", ['hechas' => 1] + $operacion)->assertConflict();
        $this->assertSame([6, 2], [DB::table('cubiertas_preparacion')->where('estado', 'lista')->count(), (int) DB::table('renglones_preparacion')->value('colectivo_listas')]);
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", ['intencion' => (string) Str::uuid(), 'revision' => 2, 'hechas' => 3])->assertUnprocessable();

        // Baja de 10 a 5: quedan 5 terminadas para cinco personas y 3 entran a la bodega.
        $this->como($this->admin);
        $this->pedir($ceremonia, 1, [[$estola, 5, array_slice($personas, 0, 5)]])->assertOk()->assertJsonPath('sobrantes.0.cantidad', 3);
        $this->assertSame([5, 0, 3], [(int) DB::table('renglones_preparacion')->value('cantidad_confirmada'), (int) DB::table('renglones_preparacion')->value('ingresadas_inventario'), $this->guardadas($estola)]);
        $this->como($this->taller)->getJson('/api/taller/tablero')->assertJsonPath('data.0.aviso.tipo', 'nuevo')->assertJsonPath('data.0.prendas.0.libres_en_bodega', 3);

        // Salen las 5: ya no se puede quitar a quien la recibió ni bajar de ahí.
        $this->entregar($ceremonia, [[$renglon, 5]])->assertOk();
        $this->assertSame([5, 3], [(int) DB::table('salidas_taller')->whereNotNull('registro_id')->sum('cantidad'), $this->guardadas($estola)]);
        $this->como($this->admin);
        $this->pedir($ceremonia, 2, [[$estola, 5, array_slice($personas, 1, 4)]])->assertUnprocessable();
        $this->pedir($ceremonia, 2, [])->assertUnprocessable();
        // Las que piden de más pueden salir de las libres de la bodega, sin contarlas dos veces.
        $this->pedir($ceremonia, 2, [[$estola, 8, array_slice($personas, 0, 5)]])->assertOk();
        $this->como($this->taller);
        $revision = (int) DB::table('renglones_preparacion')->value('revision');
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", ['intencion' => (string) Str::uuid(), 'revision' => $revision, 'de_bodega' => 4])->assertUnprocessable();
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", ['intencion' => (string) Str::uuid(), 'revision' => $revision, 'de_bodega' => 3])->assertOk();
        $this->getJson('/api/taller/tablero')->assertJsonPath('data.0.prendas.0.faltan', 0)->assertJsonPath('data.0.prendas.0.libres_en_bodega', 0)->assertJsonPath('data.0.prendas.0.entregables', 3);
        $this->assertSame(3, $this->guardadas($estola));
        $this->entregar($ceremonia, [[$renglon, 3]])->assertOk();
        $this->assertSame(0, $this->guardadas($estola));
    }

    public function test_corregir_terminadas_y_dejar_de_pedir_una_prenda(): void
    {
        $estola = $this->prenda('Estola azul', 'hace', [null => 0])[''];
        $ceremonia = $this->ceremonia(20, ['estolas'], 4);
        $this->pedir($ceremonia, 0, [[$estola, 6, $this->personas($ceremonia)]])->assertOk();
        $renglon = (int) DB::table('renglones_preparacion')->value('id');
        $corregir = fn (int $total, int $revision) => $this->postJson("/api/taller/pedidos/renglones/{$renglon}/correccion", ['intencion' => (string) Str::uuid(), 'revision' => $revision, 'terminadas' => $total]);
        $this->como($this->taller);
        $corregir(5, 1)->assertOk();
        $corregir(2, 1)->assertConflict();
        $corregir(7, 2)->assertUnprocessable();
        $corregir(3, 2)->assertOk();
        $this->getJson('/api/taller/tablero')->assertJsonPath('data.0.prendas.0.listas', 3)->assertJsonPath('data.0.prendas.0.faltan', 3);
        $this->entregar($ceremonia, [[$renglon, 2]])->assertOk();
        $corregir(1, (int) DB::table('renglones_preparacion')->value('revision'))->assertUnprocessable();
        $corregir(2, (int) DB::table('renglones_preparacion')->value('revision'))->assertOk();
        // El historial de la pantalla anterior sigue leyendo estas operaciones.
        $this->getJson("/api/taller/produccion/{$renglon}/historial")->assertOk();
        $this->getJson("/api/taller/produccion/{$renglon}")->assertOk()->assertJsonPath('data.integridad', 'consistente');

        $otra = $this->ceremonia(40, ['estolas'], 2);
        $this->como($this->admin);
        $this->pedir($otra, 0, [[$estola, 2, []]])->assertOk();
        $this->pedir($otra, 1, [])->assertOk();
        $retirado = DB::table('renglones_preparacion')->orderByDesc('id')->first();
        $this->assertSame(['no_requerido', null], [$retirado->estado, $retirado->cantidad_confirmada]);
        $this->assertSame(2, DB::table('revisiones_preparacion')->where('renglon_id', $retirado->id)->count());
        $this->getJson('/api/administracion/taller/pedidos?vista=falta')->assertJsonPath('data.0.ceremonia_id', $otra);
        $this->pedir($otra, 2, [[$estola, 3, []]])->assertOk();
        $this->assertSame([2, 3], [DB::table('renglones_preparacion')->count(), (int) DB::table('renglones_preparacion')->where('id', $retirado->id)->value('cantidad_confirmada')]);
    }

    public function test_faltantes_por_talla_entre_ceremonias_cercanas_y_devoluciones(): void
    {
        $toga = $this->prenda('Toga negra', 'presta', ['Talla M' => 10, 'Talla L' => 5]);
        $primera = $this->ceremonia(20, ['togas'], 1);
        $cercana = $this->ceremonia(26, ['togas'], 1);
        $lejana = $this->ceremonia(27, ['togas'], 1);
        $this->pedir($primera, 0, [[$toga['Talla M'], 7, []], [$toga['Talla L'], 2, []]])->assertOk();
        $this->travel(1)->seconds();
        // A seis días todavía chocan: tres ocupadas después y tres antes. A siete, ya no.
        $this->pedir($cercana, 0, [[$toga['Talla M'], 5, []], [$toga['Talla L'], 3, []]])->assertOk();
        $this->pedir($lejana, 0, [[$toga['Talla M'], 5, []]])->assertOk();
        $faltan = fn (): array => collect($this->getJson('/api/administracion/taller/pedidos?vista=taller')->json('data'))
            ->mapWithKeys(fn (array $fila) => [$fila['ceremonia_id'] => array_column($fila['prendas'], 'faltan', 'talla')])->all();
        // La lejana choca con la cercana, que se envió antes: 10 − 5 = 5 le alcanzan justo.
        $this->assertSame([$primera => ['Talla M' => 0, 'Talla L' => 0], $cercana => ['Talla M' => 2, 'Talla L' => 0], $lejana => ['Talla M' => 0]], $faltan());
        $this->assertSame(3, collect($this->getJson("/api/administracion/taller/pedidos/{$cercana}")->json('prendas'))->firstWhere('talla', 'Talla M')['alcanzan']);

        // Taller ve el mismo número y resuelve lo que falta.
        $this->como($this->taller);
        $fila = collect($this->getJson('/api/taller/tablero')->json('data'))->firstWhere('ceremonia_id', $cercana);
        $this->assertSame(2, $fila['prendas'][0]['faltan']);
        $faltante = ['intencion' => (string) Str::uuid(), 'ubicacion_id' => $this->bodega, 'prendas' => [['renglon_id' => $fila['prendas'][0]['renglon_id'], 'cantidad' => 2]]];
        $this->postJson("/api/taller/pedidos/{$cercana}/faltantes", $faltante)->assertOk();
        $this->postJson("/api/taller/pedidos/{$cercana}/faltantes", $faltante)->assertOk()->assertJsonPath('recuperada', true);
        $this->assertSame(12, $this->guardadas($toga['Talla M']));
        $this->como($this->admin);
        $this->assertSame(0, $faltan()[$cercana]['Talla M']);

        // Lo que salió para la primera vuelve antes de la lejana, pero no antes de la cercana.
        $this->como($this->taller);
        $renglon = (int) collect($this->getJson('/api/taller/tablero')->json('data'))->firstWhere('ceremonia_id', $primera)['prendas'][0]['renglon_id'];
        $this->entregar($primera, [[$renglon, 7]])->assertOk();
        $this->como($this->admin);
        $this->assertSame([0, 0], [$faltan()[$cercana]['Talla M'], $faltan()[$lejana]['Talla M']]);
        // Una devolución atrasada deja de contar.
        $this->travel(24)->days();
        $this->assertSame([0, 5], [$faltan()[$cercana]['Talla M'], $faltan()[$lejana]['Talla M']]);
    }

    public function test_una_prenda_que_se_queda_descuenta_todo_pedido_anterior(): void
    {
        $birrete = $this->prenda('Birrete dorado', 'llega', [null => 10])[''];
        $lejos = $this->ceremonia(90, ['birretes'], 1);
        $cerca = $this->ceremonia(10, ['birretes'], 1);
        $this->pedir($lejos, 0, [[$birrete, 8, []]])->assertOk();
        $this->travel(1)->seconds();
        $this->pedir($cerca, 0, [[$birrete, 4, []]])->assertOk();
        $this->getJson('/api/administracion/taller/pedidos?vista=taller')->assertJsonPath('data.0.prendas.0.faltan', 2)->assertJsonPath('data.1.prendas.0.faltan', 0);
        $renglon = (int) DB::table('renglones_preparacion')->orderByDesc('id')->value('id');
        $this->como($this->taller);
        $this->entregar($cerca, [[$renglon, 3]])->assertUnprocessable();
        $this->entregar($cerca, [[$renglon, 2]])->assertOk();
        $this->assertSame([0, 8], [DB::table('custodias_taller')->count(), $this->guardadas($birrete)]);
    }

    public function test_quien_compro_el_paquete_se_propone_y_una_venta_anulada_no_cuenta(): void
    {
        $estola = $this->prenda('Estola azul', 'hace', [null => 0])[''];
        $ceremonia = $this->ceremonia(20, ['estolas'], 3);
        [$uno, $dos] = $this->personas($ceremonia);
        $componentes = [['tipo' => 'producto', 'nombre' => 'Estola bordada', 'cantidad' => 1], ['tipo' => 'servicio', 'nombre' => 'Fotografía', 'cantidad' => 1]];
        $paquete = DB::table('paquetes')->insertGetId(['referencia' => 'PED-1', 'nombre' => 'Paquete estola', 'precio' => 100000, 'activo' => true, 'componentes' => json_encode($componentes), 'created_at' => now(), 'updated_at' => now()]);
        $this->venta($uno, $paquete, $componentes, null);
        $this->venta($dos, $paquete, $componentes, null);
        $this->getJson("/api/administracion/taller/pedidos/{$ceremonia}")->assertOk()->assertJsonPath('personas.0.compro', [])->assertJsonPath('componentes_por_definir', 2);

        $relaciones = $this->getJson('/api/administracion/taller/componentes')->assertOk();
        $familia = collect($relaciones->json('prendas'))->firstWhere('nombre', 'Estola azul')['familia'];
        $datos = ['intencion' => (string) Str::uuid(), 'paquete_id' => $paquete, 'componente' => 'Estola bordada', 'familia' => $familia];
        $this->postJson('/api/administracion/taller/componentes', $datos)->assertOk();
        $this->postJson('/api/administracion/taller/componentes', $datos)->assertOk()->assertJsonPath('recuperada', true);
        $this->postJson('/api/administracion/taller/componentes', ['intencion' => (string) Str::uuid(), 'componente' => 'Fotografía', 'familia' => null] + $datos)->assertOk();
        $this->postJson('/api/administracion/taller/componentes', ['intencion' => (string) Str::uuid(), 'componente' => 'No existe'] + $datos)->assertUnprocessable();
        $compro = fn () => collect($this->getJson("/api/administracion/taller/pedidos/{$ceremonia}")->assertJsonPath('componentes_por_definir', 0)->json('personas'))->keyBy('registro_id');
        $this->assertSame([[$familia], [$familia]], [$compro()[$uno]['compro'], $compro()[$dos]['compro']]);
        $this->pedir($ceremonia, 0, [[$estola, 2, [$uno, $dos]]])->assertOk();

        DB::table('ventas')->where('registro_id', $dos)->update(['anulada_en' => now()]);
        $this->assertSame([[], [$familia], [$familia]], [$compro()[$dos]['compro'], $compro()[$dos]['ya_no_compro'], $compro()[$uno]['compro']]);
        $this->pedir($ceremonia, 1, [[$estola, 1, [$uno]]])->assertOk();
        $this->como($this->taller)->getJson('/api/administracion/taller/componentes')->assertForbidden();
    }

    public function test_recibir_con_danadas_y_perdidas_cierra_la_cuenta(): void
    {
        $toga = $this->prenda('Toga negra', 'presta', ['Talla M' => 10])['Talla M'];
        $ceremonia = $this->ceremonia(3, ['togas'], 6);
        $this->pedir($ceremonia, 0, [[$toga, 8, $this->personas($ceremonia)]])->assertOk();
        $renglon = (int) DB::table('renglones_preparacion')->value('id');
        $this->como($this->taller);
        $this->entregar($ceremonia, [[$renglon, 8]])->assertOk();
        $this->assertSame([2, 'Luz Marina Ruiz', 1, 7], [$this->guardadas($toga), DB::table('salidas_taller')->value('recibe'), DB::table('custodias_taller')->count(), DB::table('salidas_taller')->count()]);
        $recibir = fn (array $datos) => $this->postJson("/api/taller/pedidos/{$ceremonia}/recepcion", ['intencion' => (string) Str::uuid(), 'prendas' => [['renglon_id' => $renglon] + $datos]]);
        $recibir(['faltaban' => 8, 'bien' => 9])->assertUnprocessable();
        $recibir(['faltaban' => 7, 'bien' => 1])->assertConflict();
        $datos = ['intencion' => (string) Str::uuid(), 'prendas' => [['renglon_id' => $renglon, 'faltaban' => 8, 'bien' => 3, 'danadas' => 2, 'perdidas' => 1]]];
        $this->postJson("/api/taller/pedidos/{$ceremonia}/recepcion", $datos)->assertOk();
        $this->postJson("/api/taller/pedidos/{$ceremonia}/recepcion", $datos)->assertOk()->assertJsonPath('recuperada', true);
        $this->getJson('/api/taller/tablero')->assertJsonPath('data.0.prendas.0.por_volver', 2)->assertJsonPath('data.0.prendas.0.perdidas', 1);
        // La cuenta es la misma en las pantallas anteriores y en Bodega.
        $this->getJson("/api/taller/ceremonias/{$ceremonia}/inventario")->assertJsonPath('data.0.pendientes_devolucion', 2);
        $this->getJson('/api/taller/inventario/custodias')->assertJsonPath('data.0.pendientes', 2);
        $bodega = $this->getJson('/api/taller/bodega')->assertOk()->json('data.0');
        $this->assertSame([5, 2, 2, 0], [$bodega['guardadas'], $bodega['danadas'], $bodega['prestadas'], $bodega['pedidas']]);
        $this->assertSame(['dano', 'perdida'], DB::table('incidencias_taller')->orderBy('id')->pluck('tipo')->all());

        // También se recibe si la ceremonia se canceló.
        DB::table('eventos')->update(['cancelado_en' => now()]);
        $recibir(['faltaban' => 2, 'bien' => 2])->assertOk();
        $this->getJson("/api/taller/ceremonias/{$ceremonia}/inventario")->assertJsonPath('data.0.pendientes_devolucion', 0);
        $this->assertSame(7, $this->guardadas($toga));

        // Dañadas: se arreglan o salen de la cuenta, con la revisión de la bodega.
        $lugar = fn (): array => $this->getJson('/api/taller/bodega')->json('data.0.lugares.0');
        $mover = fn (string $ruta, int $cantidad, ?int $revision = null) => $this->postJson('/api/taller/bodega/'.$ruta, ['intencion' => (string) Str::uuid(), 'articulo_id' => $toga,
            'ubicacion_id' => $this->bodega, 'cantidad' => $cantidad, 'revision' => $revision ?? $lugar()['revision']]);
        $mover('arreglos', 3)->assertUnprocessable();
        $mover('arreglos', 1, 1)->assertConflict();
        $mover('arreglos', 1)->assertOk();
        $mover('bajas', 1)->assertOk();
        $this->assertSame([8, 0], [$lugar()['guardadas'], $lugar()['danadas']]);
        $this->getJson('/api/taller/inventario/movimientos?tipo=baja')->assertOk()->assertJsonPath('meta.total', 1);
    }

    public function test_ceremonia_cancelada_no_se_prepara_y_lo_terminado_pasa_a_la_bodega(): void
    {
        $estola = $this->prenda('Estola azul', 'hace', [null => 0])[''];
        $ceremonia = $this->ceremonia(20, ['estolas'], 2);
        $this->pedir($ceremonia, 0, [[$estola, 5, []]])->assertOk();
        $renglon = (int) DB::table('renglones_preparacion')->value('id');
        $this->como($this->taller);
        $this->ver($ceremonia)->assertOk();
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", ['intencion' => (string) Str::uuid(), 'revision' => 1, 'hechas' => 4])->assertOk();

        DB::table('eventos')->update(['fecha' => $this->fecha(22)]);
        $this->getJson('/api/taller/tablero')->assertJsonPath('data.0.aviso.cambios', ['fecha'])->assertJsonPath('data.0.aviso.antes.fecha', $this->fecha(20));
        DB::table('eventos')->update(['cancelado_en' => now()]);
        $this->getJson('/api/taller/tablero')->assertJsonPath('data.0.aviso.cambios', ['fecha', 'cancelada'])->assertJsonPath('data.0.prendas.0.entregables', 0);
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", ['intencion' => (string) Str::uuid(), 'revision' => 2, 'hechas' => 1])->assertUnprocessable();
        $this->entregar($ceremonia, [[$renglon, 1]])->assertUnprocessable();
        $this->postJson("/api/taller/pedidos/{$ceremonia}/visto", ['intencion' => (string) Str::uuid(), 'visto' => str_repeat('0', 64)])->assertConflict();
        $this->ver($ceremonia)->assertOk();
        $this->assertSame(4, $this->guardadas($estola));
        $this->getJson('/api/taller/tablero')->assertJsonPath('data', []);
        $this->como($this->admin);
        $this->pedir($ceremonia, 1, [[$estola, 6, []]])->assertUnprocessable();
    }

    public function test_una_cuenta_limitada_solo_ve_lo_elegido_y_otros_roles_no_entran(): void
    {
        $toga = $this->prenda('Toga negra', 'presta', ['Talla M' => 20])['Talla M'];
        $una = $this->ceremonia(20, ['togas'], 1);
        $otra = $this->ceremonia(40, ['togas'], 1);
        $this->pedir($una, 0, [[$toga, 2, []]])->assertOk();
        $this->pedir($otra, 0, [[$toga, 3, []]])->assertOk();
        $fila = collect($this->getJson('/api/administracion/taller/personas')->assertOk()->json('data'))->firstWhere('id', $this->taller->id);
        $this->assertFalse($fila['limitada']);
        $ruta = "/api/administracion/taller/personas/{$this->taller->id}/alcance";
        $this->postJson($ruta, ['intencion' => (string) Str::uuid(), 'limitada' => true, 'ceremonias' => [], 'huella' => $fila['huella']])->assertUnprocessable();
        $limitar = ['intencion' => (string) Str::uuid(), 'limitada' => true, 'ceremonias' => [$una], 'huella' => $fila['huella']];
        $this->postJson($ruta, $limitar)->assertOk();
        $this->postJson($ruta, $limitar)->assertOk()->assertJsonPath('recuperada', true);
        $this->postJson($ruta, ['intencion' => (string) Str::uuid()] + $limitar)->assertConflict();

        $this->como($this->taller);
        $this->assertSame([$una], array_column($this->getJson('/api/taller/tablero')->json('data'), 'ceremonia_id'));
        $this->getJson("/api/taller/ceremonias/{$otra}")->assertNotFound();
        $renglones = DB::table('renglones_preparacion')->orderBy('id')->pluck('id');
        // Conserva las bodegas: puede entregar lo suyo. Lo ajeno y lo inexistente responden igual.
        $entrega = ['intencion' => (string) Str::uuid(), 'recibe' => 'Luz Marina Ruiz', 'prendas' => [['renglon_id' => $renglones[0], 'revision' => 1, 'cantidad' => 1]]];
        $this->postJson("/api/taller/pedidos/{$una}/entrega", $entrega)->assertOk();
        $this->entregar($otra, [[$renglones[1], 1]])->assertNotFound();
        $this->entregar(999999, [[$renglones[1], 1]])->assertNotFound();
        $this->postJson("/api/taller/pedidos/{$otra}/visto", ['intencion' => (string) Str::uuid(), 'visto' => str_repeat('0', 64)])->assertNotFound();
        // Un lugar nuevo también se le autoriza.
        $this->como($this->admin);
        $nuevo = (int) $this->postJson('/api/administracion/taller/ubicaciones', ['nombre' => 'Bodega nueva'])->json('id');
        $this->como($this->taller);
        $this->assertContains($nuevo, array_column($this->getJson('/api/taller/bodega')->json('lugares'), 'id'));
        // El reintento vuelve a comprobar el permiso.
        DB::table('concesiones_taller')->where('cuenta_id', $this->taller->id)->update(['marca_vigente' => null]);
        $this->postJson("/api/taller/pedidos/{$una}/entrega", $entrega)->assertNotFound();

        $this->como($this->admin);
        $fila = collect($this->getJson('/api/administracion/taller/personas')->json('data'))->firstWhere('id', $this->taller->id);
        $this->postJson($ruta, ['intencion' => (string) Str::uuid(), 'limitada' => false, 'huella' => $fila['huella']])->assertOk();
        $this->como($this->taller);
        $this->assertCount(2, $this->getJson('/api/taller/tablero')->json('data'));

        foreach (['vendedor', 'finanzas', 'institucion', 'graduando'] as $rol) {
            $this->como($this->cuenta($rol));
            foreach (['taller/tablero', 'taller/bodega', 'administracion/taller/pedidos?vista=taller', "administracion/taller/pedidos/{$una}", 'administracion/taller/tablero', 'administracion/taller/bodega', 'administracion/taller/personas', 'administracion/taller/componentes'] as $lectura) {
                $this->getJson('/api/'.$lectura)->assertForbidden();
            }
            $this->entregar($una, [[$renglones[0], 1]])->assertForbidden();
            $this->pedir($una, 1, [])->assertForbidden();
        }
        $this->como($this->admin)->getJson('/api/taller/tablero')->assertForbidden();
    }

    public function test_el_color_de_una_prenda_se_ve_en_el_pedido_y_en_los_avisos(): void
    {
        foreach ([['Negra', 'reutilizable', true], ['Vino tinto', 'elaborado', false], ['Negra, talla M', 'reutilizable', true]] as $i => [$variante, $modalidad, $vuelve]) {
            DB::table('articulos_taller')->insert(['nombre' => 'Toga', 'variante' => $variante, 'variante_normalizada' => mb_strtolower($variante), 'referencia' => 'TOGA', 'referencia_normalizada' => 'toga'.$i,
                'modalidad' => $modalidad, 'reutilizable' => $vuelve, 'unidad_base' => 'pieza', 'unidad_normalizada' => 'pieza', 'campos_especificacion' => '[]', 'creado_por' => $this->admin->id, 'created_at' => now(), 'updated_at' => now()]);
        }
        $ceremonia = $this->ceremonia(20, ['togas'], 2);
        $catalogo = collect($this->getJson("/api/administracion/taller/pedidos/{$ceremonia}")->assertOk()->json('prendas'));
        $this->assertSame(['Toga negra', 'Toga vino tinto'], $catalogo->pluck('nombre')->unique()->sort()->values()->all());
        $this->assertSame(['talla M'], $catalogo->pluck('talla')->filter()->values()->all());
        $this->assertSame(['Toga negra', 'Toga vino tinto'], collect($this->getJson('/api/administracion/taller/componentes')->assertOk()->json('prendas'))->pluck('nombre')->sort()->values()->all());
        $vino = (int) DB::table('articulos_taller')->where('variante', 'Vino tinto')->value('id');
        $this->pedir($ceremonia, 0, [[$vino, 2, $this->personas($ceremonia)]])->assertOk();
        $this->como($this->taller)->getJson('/api/taller/tablero')->assertJsonPath('data.0.prendas.0.nombre', 'Toga vino tinto')->assertJsonPath('data.0.prendas.0.talla', null);
        $renglon = (int) DB::table('renglones_preparacion')->value('id');
        $this->postJson("/api/taller/pedidos/renglones/{$renglon}/terminadas", ['intencion' => (string) Str::uuid(), 'revision' => 1, 'hechas' => 2])->assertOk();
        $this->assertStringContainsString('Toga vino tinto', $this->entregar($ceremonia, [[$renglon, 2]])->assertOk()->json('resumen'));
    }

    public function test_taller_ve_que_lleva_cada_graduando_por_paginas_y_sin_datos_privados(): void
    {
        $estola = $this->prenda('Estola azul', 'hace', [null => 0])[''];
        $toga = $this->prenda('Toga negra', 'presta', ['Talla M' => 30])['Talla M'];
        $ceremonia = $this->ceremonia(20, ['estolas', 'togas'], 12);
        $personas = $this->personas($ceremonia);
        $this->pedir($ceremonia, 0, [[$estola, 3, array_slice($personas, 0, 2)], [$toga, 12, $personas]])->assertOk();
        $this->como($this->taller);
        $ruta = "/api/taller/pedidos/{$ceremonia}";
        $todos = $this->getJson($ruta)->assertOk()->assertJsonPath('graduandos.conteos', ['todos' => 12, 'por_hacer' => 2, 'por_entregar' => 12])
            ->assertJsonPath('sin_nombre', 1)->assertJsonPath('graduandos.meta', ['current_page' => 1, 'last_page' => 2, 'total' => 12, 'per_page' => 10])->assertJsonCount(10, 'graduandos.data');
        $this->assertSame(['registro_id', 'nombre', 'grupo', 'prendas'], array_keys($todos->json('graduandos.data.0')));
        foreach (['correo', 'documento', 'telefono', 'precio'] as $privado) {
            $this->assertStringNotContainsString($privado, $todos->getContent());
        }
        $this->getJson($ruta.'?page=2')->assertOk()->assertJsonCount(2, 'graduandos.data');
        $this->getJson($ruta.'?ver=por_hacer')->assertOk()->assertJsonCount(2, 'graduandos.data')->assertJsonPath('graduandos.data.0.prendas.0.estado', 'por_hacer');
        $this->getJson($ruta.'?ver=otra')->assertUnprocessable();
        // La cifra de la ficha es la del tablero.
        $this->assertSame($this->getJson('/api/taller/tablero')->json('data.0.prendas'), $this->getJson($ruta)->json('ceremonia.prendas'));

        $renglon = (int) DB::table('renglones_preparacion')->where('articulo_id', $toga)->value('id');
        $this->entregar($ceremonia, [[$renglon, 12]])->assertOk();
        $this->getJson($ruta.'?ver=por_entregar')->assertJsonPath('graduandos.conteos', ['todos' => 12, 'por_hacer' => 2, 'por_entregar' => 2]);

        $this->getJson('/api/taller/pedidos/999999')->assertNotFound();
        DB::table('alcances_taller')->insert(['cuenta_id' => $this->taller->id, 'limitada_por' => $this->admin->id, 'created_at' => now(), 'updated_at' => now()]);
        $this->getJson($ruta)->assertNotFound();
        foreach (['administrador', 'vendedor', 'finanzas', 'institucion', 'graduando'] as $rol) {
            $this->como($this->cuenta($rol))->getJson($ruta)->assertForbidden();
        }
    }

    public function test_agregar_una_prenda_con_tallas_y_corregir_el_conteo(): void
    {
        $datos = ['intencion' => (string) Str::uuid(), 'nombre' => 'Toga vino tinto', 'clase' => 'presta', 'ubicacion_id' => $this->bodega,
            'tallas' => [['talla' => 'Talla XL', 'cantidad' => 2], ['talla' => 'Talla S', 'cantidad' => 4]]];
        $this->postJson('/api/administracion/taller/prendas', $datos)->assertOk();
        $this->postJson('/api/administracion/taller/prendas', $datos)->assertOk()->assertJsonPath('recuperada', true);
        $this->postJson('/api/administracion/taller/prendas', ['intencion' => (string) Str::uuid(), 'tallas' => [['talla' => 'talla s', 'cantidad' => 1]]] + $datos)->assertUnprocessable();
        $this->postJson('/api/administracion/taller/prendas', ['intencion' => (string) Str::uuid(), 'clase' => 'hace', 'tallas' => [['talla' => 'Talla M', 'cantidad' => 1]]] + $datos)->assertUnprocessable();
        $filas = $this->getJson('/api/administracion/taller/bodega')->assertOk()->json('data');
        $this->assertSame([['Talla S', 4], ['Talla XL', 2]], array_map(fn (array $fila) => [$fila['talla'], $fila['guardadas']], $filas));
        $this->assertSame($filas[0]['familia'], $filas[1]['familia']);

        $lugar = $filas[0]['lugares'][0];
        $contar = ['intencion' => (string) Str::uuid(), 'articulo_id' => $filas[0]['articulo_id'], 'ubicacion_id' => $this->bodega, 'cantidad' => 7, 'revision' => $lugar['revision']];
        $this->postJson('/api/administracion/taller/bodega/conteos', $contar)->assertOk();
        $this->postJson('/api/administracion/taller/bodega/conteos', $contar)->assertOk()->assertJsonPath('recuperada', true);
        $this->postJson('/api/administracion/taller/bodega/conteos', ['intencion' => (string) Str::uuid()] + $contar)->assertConflict();
        $this->assertSame([7, 3], [$this->guardadas($filas[0]['articulo_id']), (int) DB::table('movimientos_inventario')->where('tipo', 'ajuste')->value('cantidad')]);
        $this->como($this->taller);
        $this->postJson('/api/administracion/taller/bodega/conteos', ['intencion' => (string) Str::uuid(), 'revision' => $lugar['revision'] + 1] + $contar)->assertForbidden();
        $this->postJson('/api/taller/bodega/conteos', ['intencion' => (string) Str::uuid(), 'revision' => $lugar['revision'] + 1, 'cantidad' => 6] + $contar)->assertOk();
        // Los lugares anteriores siguen abriendo con los movimientos nuevos.
        $this->getJson('/api/taller/inventario/movimientos')->assertOk()->assertJsonPath('data.0.tipo', 'ajuste');
    }

    public function test_un_pedido_y_la_entrega_de_300_graduandos_responden_en_menos_de_cinco_segundos(): void
    {
        $toga = $this->prenda('Toga negra', 'presta', ['Talla S' => 100, 'Talla M' => 200]);
        $estola = $this->prenda('Estola azul', 'hace', [null => 0])[''];
        $ceremonia = $this->ceremonia(10, ['togas', 'estolas'], 300);
        $personas = $this->personas($ceremonia);
        $medir = function (callable $accion): array {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $inicio = hrtime(true);
            $accion()->assertOk();
            $medida = [(hrtime(true) - $inicio) / 1e9, count(DB::getQueryLog())];
            DB::disableQueryLog();

            return $medida;
        };
        $pedido = $medir(fn () => $this->pedir($ceremonia, 0, [[$toga['Talla S'], 100, array_slice($personas, 0, 100)], [$toga['Talla M'], 200, array_slice($personas, 100)], [$estola, 300, $personas]]));
        $detalle = $medir(fn () => $this->getJson("/api/administracion/taller/pedidos/{$ceremonia}"));
        $this->como($this->taller);
        $renglones = collect($this->getJson('/api/taller/tablero')->json('data.0.prendas'));
        $terminadas = $medir(fn () => $this->postJson('/api/taller/pedidos/renglones/'.$renglones->firstWhere('hace', true)['renglon_id'].'/terminadas', ['intencion' => (string) Str::uuid(), 'revision' => 1, 'hechas' => 300]));
        $entrega = $medir(fn () => $this->entregar($ceremonia, $renglones->map(fn (array $una) => [$una['renglon_id'], $una['pedidas']])->all()));
        $this->assertSame([600, 2], [DB::table('salidas_taller')->count(), DB::table('custodias_taller')->count()]);
        fwrite(STDERR, sprintf("\n300 graduandos: pedido %.2f s, detalle %.2f s, terminadas %.2f s, entrega %.2f s (%d consultas)\n", $pedido[0], $detalle[0], $terminadas[0], $entrega[0], $entrega[1]));
        foreach ([$pedido, $detalle, $terminadas, $entrega] as [$segundos, $consultas]) {
            $this->assertLessThan(5, $segundos);
            // Nunca una operación por persona.
            $this->assertLessThan(120, $consultas);
        }
    }

    public function test_lo_que_taller_ya_habia_anotado_se_edita_como_un_solo_pedido(): void
    {
        $toga = $this->prenda('Toga negra', 'presta', ['Talla M' => 20])['Talla M'];
        $ceremonia = $this->ceremonia(20, ['togas'], 4);
        DB::table('concesiones_taller')->insert(['cuenta_id' => $this->taller->id, 'ceremonia_id' => $ceremonia, 'vigente_desde' => now(), 'marca_vigente' => 1, 'concedida_por' => $this->admin->id]);
        $this->como($this->taller);
        foreach (['Graduandos' => 6, 'Profesores' => 4] as $finalidad => $cantidad) {
            $this->postJson("/api/taller/ceremonias/{$ceremonia}/necesidades", ['intencion' => (string) Str::uuid(), 'finalidad' => $finalidad, 'articulo_id' => $toga, 'estado' => 'confirmado', 'cantidad' => $cantidad])->assertOk();
        }
        // Lo anotó Taller: no se avisa a sí mismo, pero la revisión sube y Administración no guarda encima.
        $this->getJson('/api/taller/tablero')->assertJsonPath('data.0.aviso', null);
        $this->como($this->admin);
        $this->getJson("/api/administracion/taller/pedidos/{$ceremonia}")->assertJsonPath('prendas.0.pedidas', 10)->assertJsonPath('pedido.revision', 2);
        $this->pedir($ceremonia, 1, [[$toga, 7, []]])->assertConflict();
        $this->pedir($ceremonia, 2, [[$toga, 7, $this->personas($ceremonia)]])->assertOk();
        $this->assertSame(7, (int) DB::table('renglones_preparacion')->sum('cantidad_confirmada'));
        $this->pedir($ceremonia, 3, [])->assertOk();
        $this->assertSame(2, DB::table('renglones_preparacion')->where('estado', 'no_requerido')->count());
    }

    // ---------------------------------------------------------------- Apoyos

    private function como(User $cuenta): static
    {
        $this->app['auth']->forgetGuards();
        $this->actingAs($cuenta, 'web');

        return $this->withHeader('X-ME-Contrato', 'taller');
    }

    private function cuenta(string $rol): User
    {
        $cuenta = User::factory()->create(['name' => 'Persona '.(++$this->consecutivo), 'email' => "pedidos{$this->consecutivo}@example.invalid"]);
        $cuenta->roles()->attach(Rol::query()->where('codigo', $rol)->firstOrFail()->id);

        return $cuenta->refresh();
    }

    private function fecha(int $dias): string
    {
        return now('America/Bogota')->addDays($dias)->toDateString();
    }

    /** @param list<string> $servicios */
    private function ceremonia(int $dias, array $servicios, int $graduandos): int
    {
        $n = ++$this->consecutivo;
        $institucion = Institucion::query()->create(['nombre' => "Colegio de prueba {$n}", 'tipo' => 'colegio']);
        $evento = (new Evento)->forceFill(['institucion_id' => $institucion->id, 'fecha' => $this->fecha($dias), 'actor_id' => $this->admin->id, 'servicios' => $servicios,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', (string) $n)]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill(['evento_id' => $evento->id, 'nombre' => "Ceremonia {$n}", 'orden' => 1, 'hora' => '08:15:00']);
        $ceremonia->saveOrFail();
        for ($i = 1; $i <= $graduandos; $i++) {
            $this->inscribir((int) $ceremonia->id, "Graduando {$n} Número {$i}", $i % 2 ? '11 A' : '11 B');
        }

        return (int) $ceremonia->id;
    }

    private function inscribir(int $ceremonia, string $nombre, string $grupo, string $origen = 'institucional'): int
    {
        $graduando = DB::table('graduandos')->insertGetId(['nombre_completo' => $nombre, 'created_at' => now(), 'updated_at' => now()]);

        return DB::table('registros')->insertGetId(['graduando_id' => $graduando, 'ceremonia_id' => $ceremonia, 'programa_academico' => $grupo, 'origen_operativo' => $origen, 'actor_id' => $this->admin->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre), 'created_at' => now(), 'updated_at' => now()]);
    }

    /** @return list<int> */
    private function personas(int $ceremonia): array
    {
        return DB::table('registros')->where('ceremonia_id', $ceremonia)->orderBy('id')->pluck('id')->map(fn ($id) => (int) $id)->all();
    }

    /** @param array<string, int> $tallas @return array<string, int> artículo por talla */
    private function prenda(string $nombre, string $clase, array $tallas): array
    {
        $this->postJson('/api/administracion/taller/prendas', ['intencion' => (string) Str::uuid(), 'nombre' => $nombre, 'clase' => $clase, 'ubicacion_id' => $this->bodega,
            'tallas' => collect($tallas)->map(fn (int $cantidad, string $talla) => ['talla' => $talla === '' ? null : $talla, 'cantidad' => $cantidad])->values()->all()])->assertOk();

        return DB::table('articulos_taller')->where('nombre', $nombre)->get()->mapWithKeys(fn (object $fila) => [(string) $fila->variante => (int) $fila->id])->all();
    }

    /** @param list<array{0: int, 1: int, 2: list<int>}> $prendas */
    private function pedir(int $ceremonia, int $revision, array $prendas): TestResponse
    {
        return $this->postJson("/api/administracion/taller/pedidos/{$ceremonia}", ['intencion' => (string) Str::uuid(), 'revision' => $revision,
            'prendas' => array_map(fn (array $una) => ['articulo_id' => $una[0], 'cantidad' => $una[1], 'registros' => $una[2]], $prendas)]);
    }

    /** @param list<array{0: int, 1: int}> $prendas */
    private function entregar(int $ceremonia, array $prendas): TestResponse
    {
        return $this->postJson("/api/taller/pedidos/{$ceremonia}/entrega", ['intencion' => (string) Str::uuid(), 'recibe' => 'Luz Marina Ruiz', 'prendas' => array_map(fn (array $una) => [
            'renglon_id' => $una[0], 'revision' => (int) DB::table('renglones_preparacion')->where('id', $una[0])->value('revision'), 'cantidad' => $una[1]], $prendas)]);
    }

    private function ver(int $ceremonia): TestResponse
    {
        $fila = collect($this->getJson('/api/taller/tablero')->json('data'))->firstWhere('ceremonia_id', $ceremonia);

        return $this->postJson("/api/taller/pedidos/{$ceremonia}/visto", ['intencion' => (string) Str::uuid(), 'visto' => $fila['aviso']['visto']]);
    }

    private function guardadas(int $articulo): int
    {
        return (int) DB::table('existencias_taller')->where('articulo_id', $articulo)->sum('aptas');
    }

    private function venta(int $registro, int $paquete, array $componentes, ?string $anulada): void
    {
        $datos = ['paquete_id' => $paquete, 'revision_paquete' => 1, 'referencia' => 'PED-1', 'nombre_paquete' => 'Paquete estola', 'precio_cop' => 100000, 'componentes' => json_encode($componentes)];
        $id = (string) Str::uuid();
        DB::table('ventas')->insert($datos + ['id' => $id, 'registro_id' => $registro, 'vendedor_id' => $this->admin->id, 'anulada_en' => $anulada, 'folio' => 900000 + (++$this->consecutivo), 'created_at' => now()]);
        DB::table('lineas_venta')->insert($datos + ['venta_id' => $id, 'posicion' => 1]);
    }
}
