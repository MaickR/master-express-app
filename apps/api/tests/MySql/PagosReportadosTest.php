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
        $datos = $this->reporte(['venta_id' => $venta, 'valor' => '300000']);
        $id = $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $datos)->assertCreated()->json('data.id');
        $this->postJson(self::PORTAL.'/reportes', $datos)->assertCreated()->assertJsonPath('data.id', $id);
        $this->postJson(self::PORTAL.'/reportes', ['valor' => '400000'] + $datos)->assertConflict();
        $this->assertDatabaseCount('reportes_de_pago', 1);
        $this->assertCount(1, Storage::disk('prueba')->allFiles());

        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.saldo', '500000')->assertJsonPath('data.ventas.0.abonos', [])
            ->assertJsonPath('data.ventas.0.reportes.0.estado', 'en_verificacion');
        $this->como($this->vendedor)->getJson("/api/comercial/ventas/{$venta}?propias=1")->assertOk()->assertJsonPath('pago_reportado', ['cantidad' => 1, 'importe_cop' => '300000'])
            ->assertJsonPath('maximo_cop', '500000')->assertJsonPath('por_verificar_cop', '0')->assertJsonPath('saldo_cop', '500000');
        $this->getJson('/api/comercial/ventas?propias=1')->assertJsonPath('data.0.pago_reportado.cantidad', 1);

        $this->como($this->finanzas)->getJson(self::FINANZAS)->assertOk()->assertJsonPath('total', 1)->assertJsonPath('suman_cop', '300000')->assertJsonPath('conteos.por_verificar', 1);
        $this->getJson(self::FINANZAS.'/'.$id)->assertOk()->assertJsonPath('data.compra.maximo_cop', '500000')->assertJsonPath('data.quien_pago', 'Rosa Ríos')->assertJsonPath('data.con_foto', true);
        $this->responder($id, ['respuesta' => 'llego', 'valor' => '300000'])->assertUnprocessable()->assertJsonValidationErrors('visto_en_cuenta');
        $this->responder($id, ['respuesta' => 'llego', 'visto_en_cuenta' => true])->assertUnprocessable()->assertJsonValidationErrors('valor');
        $respuesta = ['respuesta' => 'llego', 'valor' => '300000', 'visto_en_cuenta' => true, 'revision' => 1, 'operation_id' => $this->uuid()];
        $primera = $this->postJson(self::FINANZAS."/{$id}/respuesta", $respuesta)->assertOk()->assertJsonPath('data.registrado_cop', '300000');
        $this->assertEquals($primera->json(), $this->postJson(self::FINANZAS."/{$id}/respuesta", $respuesta)->assertOk()->json());
        $this->responder($id, ['respuesta' => 'llego', 'valor' => '300000', 'visto_en_cuenta' => true], 2)->assertConflict();

        $abono = DB::table('abonos')->sole();
        $this->assertSame([$this->cuenta->id, $this->finanzas->id, 300000, 'Transferencia'], [$abono->registrado_por, $abono->confirmado_por, $abono->importe_cop, $abono->medio]);
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.saldo', '200000')->assertJsonPath('data.ventas.0.reportes', [])->assertJsonPath('data.ventas.0.abonos.0.estado', 'confirmado');
        // El siguiente pago con el mismo comprobante ya no pasa, escrito como sea.
        foreach (['M-123 456', 'm123456', 'M 1234-56'] as $escrito) {
            $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'valor' => '200000', 'comprobante' => $escrito]))->assertUnprocessable()->assertJsonValidationErrors('comprobante');
        }
    }

    public function test_nadie_ve_ni_paga_lo_ajeno_y_lo_inexistente_responde_igual(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $paquete = $this->paquete(['vende_portal' => true]);
        $this->como($this->cuenta);
        $reporte = $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'valor' => '250000']))->assertCreated()->json('data.id');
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
        foreach (['vendedor', 'colaborador', 'graduando', 'institucion', 'inventario'] as $rol) {
            $this->como($this->cuenta($rol));
            $this->getJson(self::FINANZAS)->assertForbidden();
            $this->getJson(self::FINANZAS."/{$reporte}")->assertForbidden();
            $this->getJson(self::FINANZAS."/{$reporte}/comprobante")->assertForbidden();
            $this->responder($reporte, ['respuesta' => 'no_llego', 'motivo' => 'No aparece'], como: false)->assertForbidden();
        }
        // Administración mira el aviso y el comprobante, y no puede responder.
        $this->como($this->admin)->getJson(self::FINANZAS)->assertOk()->assertJsonPath('total', 1);
        $this->getJson(self::FINANZAS."/{$reporte}")->assertOk()->assertJsonPath('data.compra.minimo_cop', '250000');
        $this->get(self::FINANZAS."/{$reporte}/comprobante")->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        foreach ([['respuesta' => 'no_llego', 'motivo' => 'No aparece'], ['respuesta' => 'llego', 'valor' => '250000', 'visto_en_cuenta' => true]] as $respuesta) {
            $this->responder($reporte, $respuesta, como: false)->assertForbidden();
        }
        $this->assertSame('en_verificacion', ReporteDePago::query()->find($reporte)->estado);
        // Al retirar la unión, la cuenta deja de ver lo que pagó en el siguiente toque.
        VinculoGraduando::query()->where('user_id', $this->cuenta->id)->update(['estado' => 'anulado']);
        $this->como($this->cuenta)->getJson(self::PORTAL."/reportes/{$reporte}/comprobante")->assertNotFound();
        $this->assertSame(1, Registro::query()->whereKey($this->registro->id)->comprometidos()->count());
    }

    public function test_llega_menos_de_la_mitad_y_el_siguiente_pago_parte_de_lo_que_falta(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $menos = $this->avisar(['venta_id' => $venta, 'valor' => '300000', 'comprobante' => 'UNO-1']);
        // Con un aviso sin responder no se pide otro pago.
        $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'comprobante' => 'UNO-2']))->assertConflict();
        $this->responder($menos, ['respuesta' => 'llego', 'valor' => '100000', 'visto_en_cuenta' => true])->assertOk()->assertJsonPath('data.registrado_cop', '100000')->assertJsonPath('data.falta_cop', '150000');
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.ventas.0.minimo', '150000')->assertJsonPath('data.ventas.0.maximo', '400000')->assertJsonPath('data.ventas.0.falta', '150000');
        $this->rechazarValor(['venta_id' => $venta], ['149999', '400001']);

        $mas = $this->avisar(['venta_id' => $venta, 'valor' => '150000', 'comprobante' => 'DOS-2']);
        $this->responder($mas, ['respuesta' => 'llego', 'valor' => '450000', 'visto_en_cuenta' => true])->assertOk()->assertJsonPath('data.registrado_cop', '400000')->assertJsonPath('data.excedente_cop', '50000')->assertJsonPath('data.falta_cop', '0');
        $this->assertSame(500000, (int) DB::table('abonos')->sum('importe_cop'));
        $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'comprobante' => 'CUATRO-4']))->assertConflict();
        $this->como($this->finanzas)->getJson(self::FINANZAS.'?vista=resueltos')->assertJsonPath('total', 2)->assertJsonPath('resueltos_hoy', 2);
    }

    public function test_el_primer_pago_va_de_la_mitad_al_total_y_despues_solo_el_saldo(): void
    {
        $impar = $this->paquete(['precio' => 90001, 'vende_portal' => true]);
        $pedido = $this->pedir($impar)->json('data.id');
        $this->rechazarValor(['pedido_id' => $pedido], ['1', '45000', '90002']);
        $reporte = $this->avisar(['pedido_id' => $pedido, 'valor' => '45001', 'comprobante' => 'UNO-1']);
        // Finanzas pide otro dato: se corrige sin saltarse el mínimo.
        $this->responder($reporte, ['respuesta' => 'falta_dato', 'motivo' => 'Revisa el número.'])->assertOk();
        $this->como($this->cuenta)->postJson(self::PORTAL."/reportes/{$reporte}/correccion", $this->reporte(['valor' => '45000', 'comprobante' => 'UNO-1']))->assertUnprocessable()->assertJsonValidationErrors('valor');
        $this->postJson(self::PORTAL."/reportes/{$reporte}/correccion", $this->reporte(['valor' => '45001', 'comprobante' => 'UNO-1']))->assertOk();
        $this->responder($reporte, ['respuesta' => 'llego', 'valor' => '45001', 'visto_en_cuenta' => true])->assertOk();
        $portal = DB::table('ventas')->value('id');
        $this->rechazarValor(['venta_id' => $portal], ['44999', '45001', '100']);
        $this->avisar(['venta_id' => $portal, 'valor' => '45000', 'comprobante' => 'DOS-2']);

        // La misma regla para lo que registra el vendedor.
        $venta = $this->vender($this->vendedor, $this->registro);
        $this->getJson("/api/comercial/ventas/{$venta}?propias=1")->assertJsonPath('minimo_cop', '250000')->assertJsonPath('maximo_cop', '500000')->assertJsonPath('falta_cop', '0');
        $abonar = fn (string $importe): TestResponse => $this->como($this->vendedor)->postJson("/api/comercial/ventas/{$venta}/abonos", ['operation_id' => $this->uuid(), 'serie' => 'A', 'referencia_fisica' => substr($this->uuid(), 0, 12), 'medio' => 'Efectivo', 'importe_cop' => $importe]);
        foreach (['1', '249999', '500001'] as $importe) {
            $abonar($importe)->assertUnprocessable()->assertJsonValidationErrors('importe_cop');
        }
        $abonar('250000')->assertCreated();
        foreach (['249999', '100000', '250001'] as $importe) {
            $abonar($importe)->assertUnprocessable()->assertJsonValidationErrors('importe_cop');
        }
        $abonar('250000')->assertCreated();
        $abonar('1')->assertUnprocessable();
    }

    public function test_el_mismo_paquete_no_se_repite_y_solo_administracion_autoriza_otra_copia(): void
    {
        $paquete = $this->paquete(['nombre' => 'Álbum familiar', 'vende_portal' => true]);
        $pedido = $this->pedir($paquete)->json('data.id');
        // Sin pago avisado, el vendedor vende y el pedido se cierra.
        DB::table('asignaciones_comerciales')->insertOrIgnore(['registro_id' => $this->registro->id, 'vendedor_id' => $this->vendedor->id]);
        $vender = fn (?User $quien = null): TestResponse => $this->como($quien ?? $this->vendedor)->postJson('/api/comercial/ventas', ['operation_id' => $this->uuid(), 'registro_id' => $this->registro->id, 'paquete_id' => $paquete->id, 'revision_paquete' => $paquete->revision]);
        $venta = $vender()->assertCreated()->assertJsonPath('pedidos_cerrados', 1)->json('venta_id');
        $this->assertSame(Pedido::CERRADO, Pedido::query()->find($pedido)->estado);
        $vender()->assertConflict()->assertJsonPath('codigo', 'paquete_repetido')->assertJsonPath('venta_id', $venta)->assertJsonPath('folio', 'V-000001');
        $this->getJson("/api/comercial/inscripciones/{$this->registro->id}")->assertOk()->assertJsonPath('paquetes_comprados.0.venta_id', $venta)->assertJsonPath('paquetes_comprados.0.copia_autorizada', false);
        $otro = $this->cuenta('vendedor');
        DB::table('asignaciones_comerciales')->insert(['registro_id' => $this->registro->id, 'vendedor_id' => $otro->id]);
        $vender($otro)->assertConflict()->assertJsonPath('venta_id', null);
        $this->pedir($paquete, 409)->assertJsonPath('codigo', 'ya_lo_tienes')->assertJsonPath('venta_id', $venta);

        $autorizar = fn (array $cambios = []): TestResponse => $this->postJson("/api/comercial/ventas/{$venta}/segunda-copia", $cambios + ['paquete_id' => $paquete->id, 'motivo' => 'La familia pidió otro álbum.', 'operation_id' => $this->uuid()]);
        foreach ([$this->vendedor, $this->finanzas, $this->cuenta] as $actor) {
            $this->como($actor);
            $autorizar()->assertForbidden();
        }
        $this->como($this->admin);
        $autorizar(['motivo' => ''])->assertUnprocessable()->assertJsonValidationErrors('motivo');
        $autorizar(['paquete_id' => 999999])->assertNotFound();
        $autorizar()->assertCreated();
        $autorizar()->assertConflict();
        $this->getJson("/api/comercial/ventas/{$venta}?historial=1")->assertJsonPath('copias_autorizadas.0.motivo', 'La familia pidió otro álbum.')->assertJsonPath('copias_autorizadas.0.usada', false);
        // El graduando la toma y, si desiste, vuelve a quedar lista. Después la usa el vendedor, una sola vez.
        $segundo = $this->pedir($paquete)->json('data.id');
        $this->postJson(self::PORTAL."/pedidos/{$segundo}/cierre")->assertOk();
        $vender()->assertCreated();
        $vender()->assertConflict();
        $this->pedir($paquete, 409);
        $this->assertSame(2, DB::table('ventas')->count());
    }

    public function test_un_pedido_con_pago_avisado_bloquea_la_venta_y_otra_inscripcion_con_el_mismo_documento_tambien_cuenta(): void
    {
        $paquete = $this->paquete(['vende_portal' => true]);
        $reporte = $this->avisar(['pedido_id' => $this->pedir($paquete)->json('data.id')]);
        $this->registro->graduando->replicate()->forceFill(['tipo_documento' => 'CC'])->save();
        $misma = $this->inscribir(DB::table('graduandos')->where('tipo_documento', 'CC')->pluck('id')->map(fn ($id) => $this->registro->graduando->newQuery()->find($id))->sole(), $this->registro->ceremonia_id, $this->admin);
        $vender = function (int $registro) use ($paquete): TestResponse {
            DB::table('asignaciones_comerciales')->insertOrIgnore(['registro_id' => $registro, 'vendedor_id' => $this->vendedor->id]);

            return $this->como($this->vendedor)->postJson('/api/comercial/ventas', ['operation_id' => $this->uuid(), 'registro_id' => $registro, 'paquete_id' => $paquete->id, 'revision_paquete' => 1]);
        };
        foreach ([$this->registro->id, $misma->id] as $registro) {
            $vender($registro)->assertConflict()->assertJsonPath('codigo', 'pago_en_camino');
        }
        $this->responder($reporte, ['respuesta' => 'llego', 'valor' => '250000', 'visto_en_cuenta' => true])->assertOk();
        foreach ([$this->registro->id, $misma->id] as $registro) {
            $vender($registro)->assertConflict()->assertJsonPath('codigo', 'paquete_repetido')->assertJsonPath('venta_id', null);
        }
        $this->assertDatabaseCount('ventas', 1);
    }

    public function test_el_comprobante_es_obligatorio_y_puede_ser_pdf(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $this->como($this->cuenta);
        $this->postJson(self::PORTAL.'/reportes', ['imagen' => null] + $this->reporte(['venta_id' => $venta]))->assertUnprocessable()->assertJsonValidationErrors('imagen');
        $this->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'imagen' => base64_encode("%PDF-1.4\nsin final")]))->assertUnprocessable()->assertJsonValidationErrors('imagen');
        $this->assertDatabaseCount('reportes_de_pago', 0);
        $reporte = $this->avisar(['venta_id' => $venta, 'imagen' => base64_encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")]);
        $this->get(self::PORTAL."/reportes/{$reporte}/comprobante")->assertOk()->assertHeader('Content-Type', 'application/pdf')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->como($this->finanzas)->getJson(self::FINANZAS."/{$reporte}")->assertJsonPath('data.es_pdf', true);
        // Un aviso viejo, de cuando la foto era opcional, la pide al corregirlo.
        $this->responder($reporte, ['respuesta' => 'falta_dato', 'motivo' => 'Revisa el número.'])->assertOk();
        ReporteDePago::query()->whereKey($reporte)->update(['archivo' => null]);
        $this->como($this->cuenta)->postJson(self::PORTAL."/reportes/{$reporte}/correccion", ['imagen' => null] + $this->reporte([]))->assertUnprocessable()->assertJsonValidationErrors('imagen');
        $this->postJson(self::PORTAL."/reportes/{$reporte}/correccion", $this->reporte([]))->assertOk();
    }

    public function test_los_totales_por_origen_separan_lo_avisado_lo_registrado_y_lo_confirmado(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $this->abonar($this->vendedor, $venta, 250000);
        $uno = $this->paquete(['precio' => 90000, 'vende_portal' => true]);
        $dos = $this->paquete(['precio' => 60000, 'vende_portal' => true]);
        $llego = $this->avisar(['pedido_id' => $this->pedir($uno)->json('data.id'), 'valor' => '45000', 'comprobante' => 'UNO-1']);
        $this->responder($llego, ['respuesta' => 'llego', 'valor' => '45000', 'visto_en_cuenta' => true])->assertOk();
        $this->avisar(['pedido_id' => $this->pedir($dos)->json('data.id'), 'valor' => '30000', 'comprobante' => 'DOS-2']);
        foreach ([$this->admin, $this->finanzas] as $actor) {
            $this->como($actor)->getJson('/api/comercial/origenes')->assertOk()->assertExactJson([
                'vendedor' => ['ventas' => 1, 'vendido_cop' => '500000', 'avisado_cop' => '0', 'registrado_cop' => '250000', 'confirmado_cop' => '0', 'saldo_cop' => '500000', 'saldo_cancelado_cop' => '0'],
                'portal' => ['ventas' => 1, 'vendido_cop' => '90000', 'avisado_cop' => '30000', 'registrado_cop' => '45000', 'confirmado_cop' => '45000', 'saldo_cop' => '45000', 'saldo_cancelado_cop' => '0'],
                'total' => ['ventas' => 2, 'vendido_cop' => '590000', 'avisado_cop' => '30000', 'registrado_cop' => '295000', 'confirmado_cop' => '45000', 'saldo_cop' => '545000', 'saldo_cancelado_cop' => '0'],
            ]);
            $this->getJson('/api/comercial/origenes?desde='.$this->dia(1))->assertJsonPath('total.ventas', 0)->assertJsonPath('total.avisado_cop', '0');
        }
        foreach ([$this->vendedor, $this->cuenta] as $actor) {
            $this->como($actor)->getJson('/api/comercial/origenes')->assertForbidden();
        }
    }

    public function test_el_vendedor_ya_lo_habia_registrado_y_se_une_sin_crear_otro(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $reporte = $this->avisar(['venta_id' => $venta, 'valor' => '300000']);
        $abono = $this->abonar($this->vendedor, $venta, 300000, cambios: ['medio' => 'Transferencia', 'referencia_fisica' => 'm 123-456']);
        $this->responder($reporte, ['respuesta' => 'llego', 'valor' => '300000', 'visto_en_cuenta' => true])->assertConflict();

        ['registro' => $otro] = $this->unida($this->admin, $this->evento, '777', 'otra@example.invalid');
        $ajeno = $this->abonar($this->vendedor, $this->vender($this->vendedor, $otro), 250000);
        $this->responder($reporte, ['respuesta' => 'ya_registrado', 'abono_id' => $ajeno])->assertNotFound();
        $this->responder($reporte, ['respuesta' => 'ya_registrado', 'abono_id' => $abono])->assertOk()->assertJsonPath('data.abono_confirmado', false);
        $this->assertSame(2, DB::table('abonos')->count());
        $this->assertNull(DB::table('abonos')->where('id', $abono)->value('confirmado_en'));

        // Un número que ya está en un abono del vendedor no se puede avisar.
        $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $this->reporte(['venta_id' => $venta, 'valor' => '200000', 'comprobante' => 'M123456']))->assertUnprocessable()->assertJsonValidationErrors('comprobante');
        $segundo = $this->avisar(['venta_id' => $venta, 'valor' => '200000', 'comprobante' => 'NUEVO-9']);
        $this->responder($segundo, ['respuesta' => 'ya_registrado', 'abono_id' => $abono])->assertConflict();
        // El vendedor completa la venta antes de que Finanzas responda: lo que llega de más se anota solo si se confirma.
        $this->abonar($this->vendedor, $venta, 200000);
        $this->responder($segundo, ['respuesta' => 'llego', 'valor' => '10000', 'visto_en_cuenta' => true])->assertConflict()->assertJsonPath('codigo', 'sin_saldo');
        $this->responder($segundo, ['respuesta' => 'llego', 'valor' => '10000', 'visto_en_cuenta' => true, 'todo_excedente' => true])->assertOk()->assertJsonPath('data.excedente_cop', '10000');
        $this->assertSame(500000, (int) DB::table('abonos')->where('venta_id', $venta)->sum('importe_cop'));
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
        $uno = $this->avisar(['pedido_id' => $pedido['id'], 'valor' => '50000', 'comprobante' => 'UNO-1']);
        $this->como($this->cuenta)->postJson(self::PORTAL."/pedidos/{$pedido['id']}/cierre")->assertConflict();
        $this->responder($uno, ['respuesta' => 'llego', 'valor' => '50000', 'visto_en_cuenta' => true])->assertOk();
        // El pedido ya es una venta: el siguiente pago entra por ella aunque la pantalla siga abierta.
        $dos = $this->avisar(['pedido_id' => $pedido['id'], 'valor' => '40000', 'comprobante' => 'DOS-2']);
        $this->responder($dos, ['respuesta' => 'llego', 'valor' => '40000', 'visto_en_cuenta' => true])->assertOk();
        $venta = DB::table('ventas')->sole();
        $this->assertSame([null, 'portal', 90000, 'Fotos digitales'], [$venta->vendedor_id, $venta->origen, $venta->precio_cop, $venta->nombre_paquete]);
        $linea = DB::table('lineas_venta')->sole();
        $this->assertSame([10, 0], [$linea->fotos_digitales, $linea->fotos_impresas]);
        $this->como($this->cuenta)->getJson(self::PORTAL.'/compras')->assertJsonPath('data.pedidos', [])->assertJsonPath('data.ventas.0.saldo', '0')->assertJsonCount(2, 'data.ventas.0.abonos');
        // Ya es venta: el mismo paquete no se vuelve a pedir, aunque haya cambiado.
        $this->pedir($paquete->refresh(), 409)->assertJsonPath('codigo', 'ya_lo_tienes');
    }

    public function test_un_pedido_vence_pero_no_mientras_se_verifica_un_pago(): void
    {
        $paquete = $this->paquete(['precio' => 90000, 'vende_portal' => true]);
        $this->como($this->cuenta);
        $viejo = $this->pedir($paquete)->json('data.id');
        $this->travel(6)->days();
        $this->getJson(self::PORTAL.'/compras')->assertJsonPath('data.pedidos', []);
        $this->postJson(self::PORTAL.'/reportes', $this->reporte(['pedido_id' => $viejo, 'valor' => '90000']))->assertConflict();
        $nuevo = $this->pedir($paquete)->json('data.id');
        $this->assertNotSame($viejo, $nuevo);
        $this->assertSame(Pedido::VENCIDO, Pedido::query()->find($viejo)->estado);

        $reporte = $this->avisar(['pedido_id' => $nuevo, 'valor' => '90000']);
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
        $this->abonar($this->vendedor, $normal, 250000, $this->finanzas);
        $paquete = $this->paquete(['precio' => 90000, 'vende_portal' => true]);
        $this->como($this->cuenta);
        $reporte = $this->avisar(['pedido_id' => $this->pedir($paquete)->json('data.id'), 'valor' => '45000']);
        $this->responder($reporte, ['respuesta' => 'llego', 'valor' => '45000', 'visto_en_cuenta' => true])->assertOk();
        $portal = DB::table('ventas')->where('origen', 'portal')->value('id');

        foreach ([$this->admin, $this->finanzas] as $actor) {
            $this->como($actor)->getJson('/api/comercial/ventas?historial=1')->assertOk()->assertJsonPath('total', 2)
                ->assertJsonFragment(['id' => $portal, 'vendedor' => 'Portal'])->assertJsonFragment(['id' => $normal, 'vendedor' => 'NOMBRE-DEL-VENDEDOR']);
            $this->getJson('/api/comercial/ventas?historial=1&vendedor=portal')->assertJsonPath('total', 1)->assertJsonPath('data.0.vendedor', 'Portal')->assertJsonPath('data.0.saldo_cop', '45000');
            $this->getJson("/api/comercial/ventas/{$portal}?historial=1")->assertOk()->assertJsonPath('vendedor', 'Portal')->assertJsonPath('recaudado_cop', '45000');
            $this->getJson('/api/comercial/resumen')->assertJsonPath('operaciones', 2)->assertJsonPath('vendido_cop', '590000')->assertJsonPath('recaudado_cop', '295000')->assertJsonPath('saldo_cop', '295000');
            $this->getJson('/api/comercial/ventas/informe')->assertOk()->assertJsonCount(2, 'filas')->assertJsonPath('totales.recaudado_cop', '295000');
        }
        $this->como($this->admin)->getJson('/api/administracion/reportes/recaudos')->assertOk()->assertJsonFragment(['medio' => 'Transferencia', 'recibos' => 1, 'recaudado_cop' => '45000']);
        $this->como($this->finanzas)->getJson('/api/comercial/recibos')->assertJsonPath('total', 2)->assertJsonFragment(['venta_id' => $portal, 'vendedor' => 'Portal']);
        $this->getJson('/api/comercial/panel-finanzas')->assertOk()->assertJsonPath('hoy_actividad.vendido_cop', '590000')->assertJsonPath('hoy_actividad.recaudado_cop', '295000')->assertJsonPath('cartera.saldo_cop', '295000');
        $this->como($this->vendedor)->getJson('/api/comercial/ventas?propias=1')->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $normal);
        $this->getJson("/api/comercial/ventas/{$portal}?propias=1")->assertNotFound();
        $this->getJson('/api/comercial/resumen')->assertJsonPath('operaciones', 1)->assertJsonPath('saldo_cop', '250000');
        $this->como($this->cuenta);
        $saldos = collect($this->getJson(self::PORTAL.'/compras')->json('data.ventas'))->sum(fn (array $una): int => (int) $una['saldo']);
        $this->assertSame(295000, $saldos);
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
        $this->getJson(self::PORTAL.'/medios-de-pago')->assertExactJson(['data' => ['cuenta' => null, 'enlace' => null, 'whatsapp' => null]]);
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
        return $cambios + ['valor' => '250000', 'imagen' => $this->jpg(), 'medio' => 'transferencia', 'comprobante' => 'M123456', 'quien_pago' => 'Rosa Ríos', 'fecha_pago' => $this->dia(0), 'operation_id' => $this->uuid()];
    }

    /** @param list<string> $valores */
    private function rechazarValor(array $destino, array $valores): void
    {
        foreach ($valores as $valor) {
            $this->como($this->cuenta)->postJson(self::PORTAL.'/reportes', $this->reporte($destino + ['valor' => $valor, 'comprobante' => 'RECHAZO-'.$valor]))->assertUnprocessable()->assertJsonValidationErrors('valor');
        }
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
