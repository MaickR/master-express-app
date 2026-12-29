<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\MedioDePago;
use App\Models\Pedido;
use App\Models\Registro;
use App\Models\ReporteDePago;
use App\Models\User;
use App\Models\VinculoGraduando;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

class PagosReportadosTest extends CasoMySql
{
    use EscenarioGraduando;

    private const string PORTAL = '/api/mi-graduacion';

    private const string FINANZAS = '/api/comercial/pagos-reportados';

    private User $admin;

    private User $vendedor;

    private User $finanzas;

    private User $cuenta;

    private Registro $registro;

    private Evento $evento;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'catalogo.habilitado' => true, 'portal.disco' => 'prueba']);
        Storage::fake('prueba');
        $this->admin = $this->cuenta('administrador');
        $this->vendedor = $this->cuenta('vendedor', null, ['name' => 'NOMBRE-DEL-VENDEDOR']);
        $this->finanzas = $this->cuenta('finanzas');
        $this->evento = $this->graduacion($this->admin);
        ['cuenta' => $this->cuenta, 'registro' => $this->registro] = $this->unida($this->admin, $this->evento);
        $this->abrirMedios();
    }

    public function test_un_reporte_no_mueve_el_saldo_y_si_llego_crea_un_solo_abono_confirmado(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $datos = $this->reporte(['venta_id' => $venta, 'valor' => '200000', 'imagen' => $this->jpg()]);
        $id = $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $datos)->assertCreated()->json('data.id');
        $this->postJson(self::PORTAL.'/reportes', $datos)->assertCreated()->assertJsonPath('data.id', $id);
        $this->postJson(self::PORTAL.'/reportes', ['valor' => '1000'] + $datos)->assertConflict();
        $this->assertDatabaseCount('reportes_de_pago', 1);
        $this->assertCount(1, Storage::disk('prueba')->allFiles());

        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.saldo', '500000')->assertJsonPath('data.ventas.0.abonos', [])
            ->assertJsonPath('data.ventas.0.reportes.0.estado', 'en_verificacion');
        $this->como($this->vendedor)->getJson("/api/comercial/ventas/{$venta}?propias=1")->assertOk()->assertJsonPath('pago_reportado', ['cantidad' => 1, 'importe_cop' => '200000'])
            ->assertJsonPath('maximo_cop', '500000')->assertJsonPath('por_verificar_cop', '0')->assertJsonPath('saldo_cop', '500000');
        $this->getJson('/api/comercial/ventas?propias=1')->assertJsonPath('data.0.pago_reportado.cantidad', 1);

        $this->como($this->finanzas)->getJson(self::FINANZAS)->assertOk()->assertJsonPath('total', 1)->assertJsonPath('suman_cop', '200000')->assertJsonPath('conteos.por_verificar', 1);
        $this->getJson(self::FINANZAS.'/'.$id)->assertOk()->assertJsonPath('data.compra.maximo_cop', '500000')->assertJsonPath('data.quien_pago', 'Rosa Ríos')->assertJsonPath('data.con_foto', true);
        $this->responder($id, ['respuesta' => 'llego', 'valor' => '200000'])->assertUnprocessable()->assertJsonValidationErrors('visto_en_cuenta');
        $this->responder($id, ['respuesta' => 'llego', 'visto_en_cuenta' => true])->assertUnprocessable()->assertJsonValidationErrors('valor');
        $respuesta = ['respuesta' => 'llego', 'valor' => '200000', 'visto_en_cuenta' => true, 'revision' => 1, 'operation_id' => $this->uuid()];
        $primera = $this->postJson(self::FINANZAS."/{$id}/respuesta", $respuesta)->assertOk()->assertJsonPath('data.registrado_cop', '200000');
        $this->assertEquals($primera->json(), $this->postJson(self::FINANZAS."/{$id}/respuesta", $respuesta)->assertOk()->json());
        $this->responder($id, ['respuesta' => 'llego', 'valor' => '200000', 'visto_en_cuenta' => true], 2)->assertConflict();

        $abono = DB::table('abonos')->sole();
        $this->assertSame([$this->cuenta->id, $this->finanzas->id, 200000, 'Transferencia'], [$abono->registrado_por, $abono->confirmado_por, $abono->importe_cop, $abono->medio]);
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.saldo', '300000')->assertJsonPath('data.ventas.0.reportes', [])->assertJsonPath('data.ventas.0.abonos.0.estado', 'confirmado');
        // El siguiente pago con el mismo comprobante ya no pasa, escrito como sea.
        foreach (['M-123 456', 'm123456', 'M 1234-56'] as $escrito) {
            $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'comprobante' => $escrito]))->assertUnprocessable()->assertJsonValidationErrors('comprobante');
        }
    }

    public function test_nadie_ve_ni_paga_lo_ajeno_y_lo_inexistente_responde_igual(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $paquete = $this->paquete(['vende_portal' => true]);
        $this->como($this->cuenta);
        $reporte = $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'imagen' => $this->jpg()]))->assertCreated()->json('data.id');
        $pedido = $this->pedir($paquete)->json('data.id');
        $this->get(self::PORTAL."/reportes/{$reporte}/comprobante")->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('Content-Type', 'image/jpeg');

        ['cuenta' => $ajena] = $this->unida($this->admin, $this->evento, '777', 'otra@example.invalid');
        $this->como($ajena);
        $this->assertSame(['ventas' => [], 'pedidos' => []], array_intersect_key($this->getJson(self::PORTAL.'/compras')->json('data'), ['ventas' => 0, 'pedidos' => 0]));
        $casos = [
            [fn (string $id) => $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $id, 'comprobante' => 'OTRO-1'])), $venta, $this->uuid()],
            [fn (int $id) => $this->postJson(self::PORTAL.'/reportes', $this->reporte(['pedido_id' => $id, 'comprobante' => 'OTRO-2'])), $pedido, 999999],
            [fn (int $id) => $this->postJson(self::PORTAL."/pedidos/{$id}/cierre"), $pedido, 999999],
            [fn (int $id) => $this->postJson(self::PORTAL."/reportes/{$id}/correccion", $this->reporte([])), $reporte, 999999],
            [fn (int $id) => $this->postJson(self::PORTAL."/reportes/{$id}/entendido"), $reporte, 999999],
            [fn (int $id) => $this->getJson(self::PORTAL."/reportes/{$id}/comprobante"), $reporte, 999999],
            [fn (int $id) => $this->postJson(self::PORTAL.'/pedidos', ['registro_id' => $id, 'paquete_id' => $paquete->id, 'revision' => 1, 'operation_id' => $this->uuid()]), $this->registro->id, 999999],
        ];
        foreach ($casos as [$llamar, $ajeno, $inexistente]) {
            $this->assertSame($llamar($ajeno)->assertNotFound()->getContent(), $llamar($inexistente)->assertNotFound()->getContent());
        }
        foreach (['administrador', 'vendedor', 'colaborador', 'graduando', 'institucion', 'inventario'] as $rol) {
            $this->como($this->cuenta($rol));
            $this->getJson(self::FINANZAS)->assertForbidden();
            $this->getJson(self::FINANZAS."/{$reporte}")->assertForbidden();
            $this->getJson(self::FINANZAS."/{$reporte}/comprobante")->assertForbidden();
            $this->responder($reporte, ['respuesta' => 'no_llego', 'motivo' => 'No aparece'], como: false)->assertForbidden();
        }
        // Al retirar la unión, la cuenta deja de ver lo que pagó en el siguiente toque.
        VinculoGraduando::query()->where('user_id', $this->cuenta->id)->update(['estado' => 'anulado']);
        $this->como($this->cuenta)->getJson(self::PORTAL."/reportes/{$reporte}/comprobante")->assertNotFound();
        $this->assertSame(1, Registro::query()->whereKey($this->registro->id)->comprometidos()->count());
    }

    public function test_llega_menos_llega_de_mas_y_cuando_ya_no_queda_saldo_pide_confirmarlo(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $menos = $this->avisar(['venta_id' => $venta, 'valor' => '300000', 'comprobante' => 'UNO-1']);
        $this->responder($menos, ['respuesta' => 'llego', 'valor' => '100000', 'visto_en_cuenta' => true])->assertOk()->assertJsonPath('data.registrado_cop', '100000');
        $mas = $this->avisar(['venta_id' => $venta, 'valor' => '400000', 'comprobante' => 'DOS-2']);
        $sobra = $this->avisar(['venta_id' => $venta, 'valor' => '10000', 'comprobante' => 'TRES-3']);
        $this->responder($mas, ['respuesta' => 'llego', 'valor' => '450000', 'visto_en_cuenta' => true])->assertOk()->assertJsonPath('data.registrado_cop', '400000')->assertJsonPath('data.excedente_cop', '50000');
        $this->responder($sobra, ['respuesta' => 'llego', 'valor' => '10000', 'visto_en_cuenta' => true])->assertConflict()->assertJsonPath('codigo', 'sin_saldo');
        $this->responder($sobra, ['respuesta' => 'llego', 'valor' => '10000', 'visto_en_cuenta' => true, 'todo_excedente' => true])->assertOk()->assertJsonPath('data.excedente_cop', '10000');
        $this->assertSame(500000, (int) DB::table('abonos')->sum('importe_cop'));
        $this->assertSame(60000, (int) ReporteDePago::query()->sum('excedente_cop'));
        $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'comprobante' => 'CUATRO-4']))->assertConflict();
        $this->como($this->finanzas)->getJson(self::FINANZAS.'?vista=resueltos')->assertJsonPath('total', 3)->assertJsonPath('resueltos_hoy', 3);
    }

    public function test_el_vendedor_ya_lo_habia_registrado_y_se_une_sin_crear_otro(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $reporte = $this->avisar(['venta_id' => $venta, 'valor' => '200000']);
        $abono = $this->abonar($this->vendedor, $venta, 200000, cambios: ['medio' => 'Transferencia', 'referencia_fisica' => 'm 123-456']);
        $this->responder($reporte, ['respuesta' => 'llego', 'valor' => '200000', 'visto_en_cuenta' => true])->assertConflict();

        ['registro' => $otro] = $this->unida($this->admin, $this->evento, '777', 'otra@example.invalid');
        $ajeno = $this->abonar($this->vendedor, $this->vender($this->vendedor, $otro), 1000);
        $this->responder($reporte, ['respuesta' => 'ya_registrado', 'abono_id' => $ajeno])->assertNotFound();
        $this->responder($reporte, ['respuesta' => 'ya_registrado', 'abono_id' => $abono])->assertOk()->assertJsonPath('data.abono_confirmado', false);
        $this->assertSame(2, DB::table('abonos')->count());
        $this->assertNull(DB::table('abonos')->where('id', $abono)->value('confirmado_en'));

        // Un número que ya está en un abono del vendedor no se puede avisar.
        $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'comprobante' => 'M123456']))->assertUnprocessable();
        $segundo = $this->avisar(['venta_id' => $venta, 'comprobante' => 'NUEVO-9']);
        $this->responder($segundo, ['respuesta' => 'ya_registrado', 'abono_id' => $abono])->assertConflict();
    }

    public function test_falta_un_dato_se_corrige_y_no_llego_se_cierra_y_se_puede_avisar_otra_vez(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $id = $this->avisar(['venta_id' => $venta]);
        $this->como($this->cuenta)->postJson(self::PORTAL."/reportes/{$id}/correccion", $this->reporte([]))->assertConflict();
        $this->responder($id, ['respuesta' => 'falta_dato'])->assertUnprocessable()->assertJsonValidationErrors('motivo');
        $this->responder($id, ['respuesta' => 'falta_dato', 'motivo' => 'El número no coincide con el banco.'])->assertOk();
        $this->assertSame(['valentina@example.invalid', 'Falta un dato de tu pago | MasterExpress'], $this->correo());
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.reportes.0.motivo', 'El número no coincide con el banco.');
        $correccion = $this->reporte(['comprobante' => 'BUENO-77']);
        $this->postJson(self::PORTAL."/reportes/{$id}/correccion", $correccion)->assertOk();
        $this->postJson(self::PORTAL."/reportes/{$id}/correccion", $correccion)->assertOk();
        $this->assertSame(1, DB::table('eventos_de_reporte')->where('accion', 'corregido')->count());
        // Finanzas tenía abierta la versión anterior.
        $this->responder($id, ['respuesta' => 'no_llego', 'motivo' => 'No aparece'], 2)->assertConflict();
        $this->responder($id, ['respuesta' => 'no_llego', 'motivo' => 'No aparece en la cuenta.'])->assertOk();
        $this->assertSame('No encontramos tu pago | MasterExpress', $this->correo()[1]);
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.reportes.0.estado', 'no_llego')->assertJsonPath('data.ventas.0.saldo', '500000');
        $this->postJson(self::PORTAL."/reportes/{$id}/entendido")->assertOk();
        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.reportes', []);
        $otra = $this->avisar(['venta_id' => $venta, 'comprobante' => 'BUENO-77']);
        $this->responder($otra, ['respuesta' => 'llego', 'valor' => '100000', 'visto_en_cuenta' => true])->assertOk();
        $this->assertNull($this->correo());
    }

    public function test_cancelan_con_un_reporte_pendiente(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $id = $this->avisar(['venta_id' => $venta]);
        $paquete = $this->paquete(['vende_portal' => true]);
        $this->evento->forceFill(['cancelado_en' => now(), 'cancelado_por' => $this->admin->id])->save();
        $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'comprobante' => 'OTRO-1']))->assertConflict();
        $this->pedir($paquete, 409);
        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.ceremonia.estado', 'cancelada');
        $this->responder($id, ['respuesta' => 'llego', 'valor' => '100000', 'visto_en_cuenta' => true])->assertOk();
        $this->assertSame(100000, (int) DB::table('abonos')->sum('importe_cop'));
    }

    public function test_un_pedido_guarda_su_precio_no_es_venta_y_el_primer_pago_lo_convierte_una_sola_vez(): void
    {
        $paquete = $this->paquete(['nombre' => 'Fotos digitales', 'precio' => 90000, 'vende_portal' => true, 'fotos_digitales' => 10, 'fotos_impresas' => 0]);
        $oculto = $this->paquete();
        $this->como($this->cuenta)->getJson(self::PORTAL.'/paquetes')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.precio', '90000')->assertJsonPath('data.0.fotos', ['digitales' => 10, 'impresas' => 0]);
        $this->pedir($oculto, 409);
        $pedido = $this->pedir($paquete)->json('data');
        $this->assertSame($pedido['id'], $this->pedir($paquete, 200)->json('data.id'));
        $this->assertMatchesRegularExpression('/\AP-\d{6}\z/', $pedido['folio']);
        foreach (['ventas', 'abonos', 'operaciones_comerciales'] as $tabla) {
            $this->assertDatabaseCount($tabla, 0);
        }
        $this->como($this->finanzas)->getJson('/api/comercial/resumen')->assertJsonPath('operaciones', 0)->assertJsonPath('vendido_cop', '0');

        $paquete->forceFill(['precio' => 150000, 'nombre' => 'Otro nombre', 'fotos_digitales' => 1, 'revision' => 2])->save();
        $uno = $this->avisar(['pedido_id' => $pedido['id'], 'valor' => '40000', 'comprobante' => 'UNO-1']);
        $dos = $this->avisar(['pedido_id' => $pedido['id'], 'valor' => '50000', 'comprobante' => 'DOS-2']);
        $this->como($this->cuenta)->postJson(self::PORTAL."/pedidos/{$pedido['id']}/cierre")->assertConflict();
        $this->responder($uno, ['respuesta' => 'llego', 'valor' => '40000', 'visto_en_cuenta' => true])->assertOk();
        $this->responder($dos, ['respuesta' => 'llego', 'valor' => '50000', 'visto_en_cuenta' => true])->assertOk();
        $venta = DB::table('ventas')->sole();
        $this->assertSame([null, 'portal', 90000, 'Fotos digitales'], [$venta->vendedor_id, $venta->origen, $venta->precio_cop, $venta->nombre_paquete]);
        $linea = DB::table('lineas_venta')->sole();
        $this->assertSame([10, 0], [$linea->fotos_digitales, $linea->fotos_impresas]);
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.pedidos', [])->assertJsonPath('data.ventas.0.saldo', '0')->assertJsonCount(2, 'data.ventas.0.abonos');
        // Ya es venta: el mismo paquete se puede volver a pedir con el precio de ahora.
        $this->pedir($paquete->refresh());
    }

    public function test_un_pedido_vence_pero_no_mientras_se_verifica_un_pago(): void
    {
        $paquete = $this->paquete(['precio' => 90000, 'vende_portal' => true]);
        $this->como($this->cuenta);
        $viejo = $this->pedir($paquete)->json('data.id');
        $this->travel(6)->days();
        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.pedidos', []);
        $this->postJson(self::PORTAL.'/reportes', $this->reporte(['pedido_id' => $viejo]))->assertConflict();
        $nuevo = $this->pedir($paquete)->json('data.id');
        $this->assertNotSame($viejo, $nuevo);
        $this->assertSame(Pedido::VENCIDO, Pedido::query()->find($viejo)->estado);

        $reporte = $this->avisar(['pedido_id' => $nuevo]);
        $this->travel(6)->days();
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.pedidos.0.abierto', true);
        $this->responder($reporte, ['respuesta' => 'no_llego', 'motivo' => 'No aparece en la cuenta.'])->assertOk();
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.pedidos.0.abierto', false)->assertJsonPath('data.pedidos.0.reportes.0.estado', 'no_llego');
        $this->postJson(self::PORTAL."/reportes/{$reporte}/entendido")->assertOk();
        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.pedidos', []);
    }

    public function test_pedido_abierto_y_reporte_sin_resolver_comprometen_la_inscripcion(): void
    {
        $paquete = $this->paquete(['vende_portal' => true]);
        $this->como($this->cuenta);
        $pedido = $this->pedir($paquete)->json('data.id');
        VinculoGraduando::query()->update(['estado' => 'anulado']);
        $comprometida = fn (): bool => Registro::query()->whereKey($this->registro->id)->comprometidos()->exists();
        $this->assertTrue($comprometida());
        $this->assertSame(['un pedido del portal abierto'], $this->registro->compromisos());
        VinculoGraduando::query()->update(['estado' => 'activo']);
        $reporte = $this->avisar(['pedido_id' => $pedido]);
        VinculoGraduando::query()->update(['estado' => 'anulado']);
        $this->travel(6)->days();
        $this->assertSame(['un pedido del portal abierto', 'un pago por verificar'], $this->registro->compromisos());
        $this->responder($reporte, ['respuesta' => 'no_llego', 'motivo' => 'No aparece en la cuenta.'])->assertOk();
        $this->assertFalse($comprometida());
        $this->assertSame([], $this->registro->compromisos());
    }

    public function test_una_venta_del_portal_aparece_en_cada_listado_total_y_reporte_y_no_en_vendedor(): void
    {
        $normal = $this->vender($this->vendedor, $this->registro);
        $this->abonar($this->vendedor, $normal, 100000, $this->finanzas);
        $paquete = $this->paquete(['precio' => 90000, 'vende_portal' => true]);
        $this->como($this->cuenta);
        $reporte = $this->avisar(['pedido_id' => $this->pedir($paquete)->json('data.id'), 'valor' => '40000']);
        $this->responder($reporte, ['respuesta' => 'llego', 'valor' => '40000', 'visto_en_cuenta' => true])->assertOk();
        $portal = DB::table('ventas')->where('origen', 'portal')->value('id');

        foreach ([$this->admin, $this->finanzas] as $actor) {
            $this->como($actor)->getJson('/api/comercial/ventas?historial=1')->assertOk()->assertJsonPath('total', 2)
                ->assertJsonFragment(['id' => $portal, 'vendedor' => 'Portal'])->assertJsonFragment(['id' => $normal, 'vendedor' => 'NOMBRE-DEL-VENDEDOR']);
            $this->getJson('/api/comercial/ventas?historial=1&vendedor=portal')->assertJsonPath('total', 1)->assertJsonPath('data.0.vendedor', 'Portal')->assertJsonPath('data.0.saldo_cop', '50000');
            $this->getJson("/api/comercial/ventas/{$portal}?historial=1")->assertOk()->assertJsonPath('vendedor', 'Portal')->assertJsonPath('recaudado_cop', '40000');
            $this->getJson('/api/comercial/resumen')->assertJsonPath('operaciones', 2)->assertJsonPath('vendido_cop', '590000')->assertJsonPath('recaudado_cop', '140000')->assertJsonPath('saldo_cop', '450000');
            $this->getJson('/api/comercial/ventas/informe')->assertOk()->assertJsonCount(2, 'filas')->assertJsonPath('totales.recaudado_cop', '140000');
        }
        $this->como($this->admin)->getJson('/api/administracion/reportes/recaudos')->assertOk()->assertJsonFragment(['medio' => 'Transferencia', 'recibos' => 1, 'recaudado_cop' => '40000']);
        $this->como($this->finanzas)->getJson('/api/comercial/recibos')->assertJsonPath('total', 2)->assertJsonFragment(['venta_id' => $portal, 'vendedor' => 'Portal']);
        $this->getJson('/api/comercial/panel-finanzas')->assertOk()->assertJsonPath('hoy_actividad.vendido_cop', '590000')->assertJsonPath('hoy_actividad.recaudado_cop', '140000')->assertJsonPath('cartera.saldo_cop', '450000');
        $this->como($this->vendedor)->getJson('/api/comercial/ventas?propias=1')->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $normal);
        $this->getJson("/api/comercial/ventas/{$portal}?propias=1")->assertNotFound();
        $this->getJson('/api/comercial/resumen')->assertJsonPath('operaciones', 1)->assertJsonPath('saldo_cop', '400000');
        $this->como($this->cuenta);
        $saldos = collect($this->getJson(self::PORTAL.'/compras')->json('data.ventas'))->sum(fn (array $una): int => (int) $una['saldo']);
        $this->assertSame(450000, $saldos);
        $this->como($this->admin)->getJson('/api/administracion/actividad?modulo=ventas')->assertOk()->assertJsonFragment(['accion' => 'vender-portal']);
    }

    public function test_el_archivo_se_comprueba_por_su_contenido_y_sin_medios_no_se_puede_pagar(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $this->como($this->cuenta);
        foreach (['no-es-base64!', base64_encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), base64_encode("\xFF\xD8\xFF".'texto'), base64_encode('GIF89a'.str_repeat("\0", 40)), base64_encode(substr(base64_decode($this->jpg()), 0, 60))] as $falsa) {
            $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'imagen' => $falsa]))->assertUnprocessable()->assertJsonValidationErrors('imagen');
        }
        $grande = base64_encode(base64_decode($this->jpg()).str_repeat("\0", 5 * 1024 * 1024));
        $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'imagen' => $grande]))->assertUnprocessable()->assertJsonValidationErrors('imagen');
        $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'fecha_pago' => $this->dia(1)]))->assertUnprocessable()->assertJsonValidationErrors('fecha_pago');
        $this->assertSame([], Storage::disk('prueba')->allFiles());
        $this->assertDatabaseCount('reportes_de_pago', 0);

        MedioDePago::query()->delete();
        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.se_puede_pagar', false);
        $this->getJson(self::PORTAL.'/medios-de-pago')->assertExactJson(['data' => ['cuenta' => null, 'enlace' => null]]);
        $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta]))->assertConflict();
    }

    private function abrirMedios(): void
    {
        MedioDePago::query()->forceCreate(['tipo' => 'cuenta', 'activo' => true, 'banco' => 'Banco de ejemplo', 'tipo_cuenta' => 'ahorros', 'numero' => '000-000000-00', 'titular' => 'Master Express', 'actor_id' => $this->admin->id]);
    }

    private function pedir($paquete, int $estado = 201): TestResponse
    {
        return $this->como($this->cuenta)->postJson(self::PORTAL.'/pedidos', ['registro_id' => $this->registro->id, 'paquete_id' => $paquete->id, 'revision' => $paquete->revision, 'operation_id' => $this->uuid()])->assertStatus($estado);
    }

    private function reporte(array $cambios): array
    {
        return $cambios + ['valor' => '100000', 'medio' => 'transferencia', 'comprobante' => 'M123456', 'quien_pago' => 'Rosa Ríos', 'fecha_pago' => $this->dia(0), 'operation_id' => $this->uuid()];
    }

    private function avisar(array $cambios): int
    {
        return $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $this->reporte($cambios))->assertCreated()->json('data.id');
    }

    private function responder(int $id, array $datos, ?int $revision = null, bool $como = true): TestResponse
    {
        $caso = $como ? $this->como($this->finanzas) : $this;

        return $caso->postJson(self::FINANZAS."/{$id}/respuesta", $datos + ['revision' => $revision ?? ReporteDePago::query()->whereKey($id)->value('revision'), 'operation_id' => $this->uuid()]);
    }

    /** @return array{string, string}|null Destinatario y asunto del siguiente correo en cola. */
    private function correo(): ?array
    {
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        Artisan::call('queue:work', ['connection' => 'database', '--queue' => 'registro-graduando', '--once' => true]);
        $mensaje = $transporte->messages()->first()?->getOriginalMessage();

        return $mensaje === null ? null : [$mensaje->getTo()[0]->getAddress(), $mensaje->getSubject()];
    }

    private function jpg(): string
    {
        $imagen = imagecreatetruecolor(40, 40);
        ob_start();
        imagejpeg($imagen);

        return base64_encode((string) ob_get_clean());
    }
}
