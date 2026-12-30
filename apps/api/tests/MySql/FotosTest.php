<?php

namespace Tests\MySql;

use App\Jobs\PrepararDescarga;
use App\Jobs\ProcesarFoto;
use App\Models\Foto;
use App\Models\FotoDePersona;
use App\Models\Registro;
use App\Models\User;
use App\Servicios\AlmacenDeFotos;
use App\Servicios\LimpiezaDeFotos;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use ZipArchive;

class FotosTest extends CasoMySql
{
    use EscenarioFotos;

    private User $admin;

    private User $cuenta;

    private Registro $registro;

    protected function setUp(): void
    {
        parent::setUp();
        $this->almacenPropio();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $this->admin = $this->cuenta('administrador');
        ['cuenta' => $this->cuenta, 'registro' => $this->registro] = $this->unida($this->admin, $this->graduacion($this->admin));
        $this->pasada($this->registro->ceremonia->evento);
    }

    public function test_sube_procesa_publica_y_el_graduando_la_ve_y_la_descarga(): void
    {
        $venta = $this->comprar($this->registro, 2);
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->como($this->cuenta)->getJson('/api/mi-graduacion/fotos')->assertOk()->assertJsonPath('data.compras.0.estado', 'en_preparacion')->assertJsonPath('data.compras.0.fotos', []);
        $this->get("/api/mi-graduacion/fotos/{$una}/muestra")->assertNotFound();

        // Compró dos y solo hay una: se pregunta antes.
        $this->publicar($this->admin, $this->registro->id, $venta, [$una])->assertConflict()->assertJsonPath('codigo', 'cantidad_distinta')->assertJsonPath('compradas', 2)->assertJsonPath('quedarian', 1);
        $this->publicar($this->admin, $this->registro->id, $venta, [$una], ['confirmo_cantidad' => true])->assertOk()->assertJsonPath('data.cantidad', 1);
        $respuesta = $this->como($this->cuenta)->getJson('/api/mi-graduacion/fotos')->assertJsonPath('data.compras.0.estado', 'listas')->assertJsonPath('data.compras.0.fotos.0', ['id' => $una, 'ancho' => 400, 'alto' => 300, 'nueva' => true]);
        foreach (['IMG_1', 'carpeta', 'huella', $this->admin->name] as $interno) {
            $this->assertStringNotContainsString($interno, $respuesta->getContent());
        }
        $this->postJson('/api/mi-graduacion/fotos/vistas', ['fotos' => [$una]])->assertOk();
        $this->getJson('/api/mi-graduacion/fotos')->assertJsonPath('data.compras.0.fotos.0.nueva', false);

        $foto = Foto::query()->sole();
        $enlace = $this->getJson("/api/mi-graduacion/fotos/{$una}/descarga")->assertOk()->json('data.url');
        $this->assertSame(Storage::disk('local')->get($foto->ruta('original')), $this->get($enlace)->assertOk()->assertHeader('Content-Disposition', 'attachment; filename=Foto-de-grado-01.jpg')->streamedContent());
        $this->assertNotNull(FotoDePersona::query()->find($una)->descargada_en);
        $this->assertSame(['imagen' => 200], ['imagen' => $this->get($this->get("/api/mi-graduacion/fotos/{$una}/liviana")->assertRedirect()->headers->get('Location'))->getStatusCode()]);
    }

    public function test_con_saldo_solo_ve_la_muestra_y_al_pagar_se_abre_para_siempre(): void
    {
        $vendedor = $this->cuenta('vendedor');
        $finanzas = $this->cuenta('finanzas');
        $venta = $this->vender($vendedor, $this->registro, $this->paquete(['precio' => 100000, 'fotos_digitales' => 1]));
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->publicar($this->admin, $this->registro->id, $venta, [$una])->assertOk();
        $this->abonar($vendedor, $venta, 50000, $finanzas);
        // Registrado no es confirmado: tampoco abre.
        $segundo = $this->abonar($vendedor, $venta, 50000);
        $this->como($this->cuenta)->getJson('/api/mi-graduacion/fotos')->assertJsonPath('data.compras.0.estado', 'esperando_pago')->assertJsonPath('data.compras.0.saldo', '50000');
        $muestra = $this->get("/api/mi-graduacion/fotos/{$una}/muestra")->assertRedirect()->headers->get('Location');
        $this->assertStringContainsString('muestra.jpg', urldecode($muestra));
        $this->getJson("/api/mi-graduacion/fotos/{$una}/liviana")->assertConflict();
        $this->getJson("/api/mi-graduacion/fotos/{$una}/descarga")->assertConflict()->assertJsonMissingPath('url');
        $this->postJson("/api/mi-graduacion/compras/{$venta}/descarga")->assertConflict();
        // Con la firma de la muestra no se llega a la original.
        $this->get(str_replace('muestra.jpg', 'original.jpg', $muestra))->assertForbidden();

        $this->como($finanzas)->postJson("/api/comercial/ventas/{$venta}/abonos/{$segundo}/confirmacion", ['operation_id' => $this->uuid()])->assertOk();
        $this->como($this->cuenta)->getJson('/api/mi-graduacion/fotos')->assertJsonPath('data.compras.0.estado', 'listas')->assertJsonPath('data.compras.0.saldo', '0');
        $this->getJson("/api/mi-graduacion/fotos/{$una}/descarga")->assertOk();
        // Un ajuste posterior no la vuelve a cerrar.
        DB::table('abonos')->where('id', $segundo)->update(['confirmado_en' => null, 'confirmado_por' => null]);
        $this->getJson("/api/mi-graduacion/fotos/{$una}/descarga")->assertOk();
    }

    public function test_el_pago_reportado_en_el_portal_tambien_abre_la_descarga(): void
    {
        $venta = $this->comprar($this->registro, 1, pagada: false);
        DB::table('medios_de_pago')->insert(['tipo' => 'enlace', 'activo' => 1, 'enlace' => 'https://pagos.example.com/x', 'actor_id' => $this->admin->id, 'created_at' => now()]);
        $reporte = $this->como($this->cuenta)->postJson('/api/mi-graduacion/reportes', ['venta_id' => $venta, 'valor' => '100000', 'imagen' => base64_encode($this->foto(9)), 'medio' => 'transferencia', 'comprobante' => 'ABC123', 'quien_pago' => 'Rosa Ríos', 'fecha_pago' => $this->dia(0), 'operation_id' => $this->uuid()])->assertCreated()->json('data.id');
        $this->como($this->cuenta('finanzas'))->postJson("/api/comercial/pagos-reportados/{$reporte}/respuesta", ['respuesta' => 'llego', 'valor' => '100000', 'visto_en_cuenta' => true, 'revision' => 1, 'operation_id' => $this->uuid()])->assertOk();
        $this->assertNotNull(DB::table('ventas')->where('id', $venta)->value('pagada_en'));
    }

    public function test_nadie_ve_las_de_otro_y_solo_administracion_sube(): void
    {
        $venta = $this->comprar($this->registro, 1);
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->publicar($this->admin, $this->registro->id, $venta, [$una])->assertOk();
        ['cuenta' => $otra] = $this->unida($this->admin, $this->registro->ceremonia->evento, '777', 'otra@example.invalid');
        $this->como($otra);
        foreach (['muestra', 'liviana', 'descarga'] as $version) {
            $ajena = $this->getJson("/api/mi-graduacion/fotos/{$una}/{$version}")->assertNotFound()->getContent();
            $this->assertSame($ajena, $this->getJson("/api/mi-graduacion/fotos/999999/{$version}")->assertNotFound()->getContent());
        }
        $this->postJson("/api/mi-graduacion/compras/{$venta}/descarga")->assertNotFound();
        $this->postJson('/api/mi-graduacion/fotos/vistas', ['fotos' => [$una]])->assertOk();
        $this->assertNull(FotoDePersona::query()->find($una)->vista_en);
        $institucion = $this->representante($this->registro->ceremonia->evento->institucion);
        foreach ([$institucion, $this->cuenta('vendedor'), $this->cuenta('finanzas'), $this->cuenta('inventario'), $this->cuenta('colaborador'), $this->cuenta] as $quien) {
            $this->como($quien);
            foreach (['', '/pagaron', '/avisos', "/ceremonias/{$this->registro->ceremonia_id}", "/personas/{$this->registro->id}", "/{$una}/liviana"] as $ruta) {
                $this->getJson('/api/administracion/fotos'.$ruta)->assertForbidden();
            }
            $this->abrir($quien, $this->registro->id, $this->foto(2))->assertForbidden();
            $this->publicar($quien, $this->registro->id, $venta, [$una])->assertForbidden();
            $this->postJson("/api/administracion/fotos/personas/{$this->registro->id}/retiro", ['fotos' => [$una], 'motivo' => 'No es suya', 'operation_id' => $this->uuid()])->assertForbidden();
            $this->getJson('/api/administracion/envios-de-fotos')->assertForbidden();
            $this->getJson('/api/administracion/mensajes')->assertForbidden();
        }
        foreach ([$institucion, $this->cuenta('vendedor')] as $quien) {
            $this->como($quien)->getJson('/api/mi-graduacion/fotos')->assertForbidden();
            $this->getJson("/api/mi-graduacion/fotos/{$una}/muestra")->assertForbidden();
        }
    }

    public function test_el_servidor_revisa_lo_que_llego_y_no_lo_que_dijeron(): void
    {
        foreach (['bytes' => 25 * 1024 * 1024 + 1, 'tipo' => 'application/pdf'] as $campo => $valor) {
            $this->abrir($this->admin, $this->registro->id, 'x', [$campo => $valor])->assertUnprocessable()->assertJsonValidationErrors($campo);
        }
        $subida = $this->abrir($this->admin, $this->registro->id, 'x')->json('data');
        $this->postJson("/api/administracion/fotos/subidas/{$subida['id']}/registro")->assertConflict();
        foreach (['<?php echo 1;', str_repeat('x', 25 * 1024 * 1024 + 10)] as $datos) {
            $ruta = DB::table('subidas_de_fotos')->where('id', $subida['id'])->value('ruta');
            Storage::disk('local')->put($ruta, $datos);
            $this->postJson("/api/administracion/fotos/subidas/{$subida['id']}/registro")->assertUnprocessable()->assertJsonValidationErrors('foto');
            $this->assertFalse($this->existe($ruta));
        }
        $this->assertDatabaseCount('fotos', 0);
        // Otra persona de Administración no registra una subida ajena.
        $this->como($this->cuenta('administrador'))->postJson("/api/administracion/fotos/subidas/{$subida['id']}/registro")->assertNotFound();
    }

    public function test_repetir_la_operacion_da_otro_enlace_y_no_otra_subida(): void
    {
        $operacion = ['operation_id' => $this->uuid()];
        $primera = $this->abrir($this->admin, $this->registro->id, 'abc', $operacion)->json('data');
        $this->travel(1)->minutes();
        $segunda = $this->abrir($this->admin, $this->registro->id, 'abc', $operacion)->json('data');
        $this->assertSame($primera['id'], $segunda['id']);
        $this->assertNotSame($primera['enlace']['url'], $segunda['enlace']['url']);
        $this->abrir($this->admin, $this->registro->id, 'abcd', $operacion)->assertConflict();
        $this->assertDatabaseCount('subidas_de_fotos', 1);
    }

    public function test_la_misma_foto_para_varias_personas_se_guarda_una_vez(): void
    {
        ['registro' => $otro] = $this->unida($this->admin, $this->registro->ceremonia->evento, '777', 'otra@example.invalid');
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->subir($this->admin, $otro->id, $this->foto(1));
        $this->assertDatabaseCount('fotos', 1);
        $this->assertDatabaseCount('fotos_de_personas', 2);
        $this->assertCount(3, Storage::disk('local')->allFiles());

        $tercera = $this->subir($this->admin, $this->registro->id, $this->foto(2));
        $this->postJson("/api/administracion/fotos/{$tercera}/personas", ['registros' => [$otro->id]])->assertOk()->assertJsonPath('data.puestas', 1);
        $this->postJson("/api/administracion/fotos/{$tercera}/personas", ['registros' => [$otro->id]])->assertOk()->assertJsonPath('data.puestas', 0);
        $this->assertDatabaseCount('fotos', 2);
        // De otra ceremonia, no.
        $lejos = $this->inscribir($this->graduando(['numero_documento' => '888']), $this->registro->ceremonia->evento->ceremonias[1]->id, $this->admin);
        $this->postJson("/api/administracion/fotos/{$tercera}/personas", ['registros' => [$lejos->id]])->assertConflict();
        $this->getJson("/api/administracion/fotos/personas/{$otro->id}")->assertOk()->assertJsonPath('data.fotos.0.personas', 2)->assertJsonCount(2, 'data.fotos');
        $this->assertSame($una, FotoDePersona::query()->where('registro_id', $this->registro->id)->orderBy('id')->value('id'));
    }

    public function test_las_carpetas_se_asignan_por_documento_y_lo_demas_se_lista(): void
    {
        foreach (['1.000.555', '1000555'] as $indice => $documento) {
            $this->inscribir($this->graduando(['numero_documento' => $documento, 'tipo_documento' => ['TI', 'CC'][$indice]]), $this->registro->ceremonia_id, $this->admin);
        }
        $this->como($this->admin)->postJson("/api/administracion/fotos/ceremonias/{$this->registro->ceremonia_id}/carpetas", ['nombres' => ['1000000415', '1.000.000.415', '1000555', '42', 'Varios']])->assertOk()
            ->assertJsonPath('data.0.registro_id', $this->registro->id)->assertJsonPath('data.1.registro_id', $this->registro->id)
            ->assertJsonPath('data.2', ['carpeta' => '1000555', 'registro_id' => null, 'nombre' => null, 'motivo' => 'repetido'])
            ->assertJsonPath('data.3.motivo', 'no_esta')->assertJsonPath('data.4.motivo', 'no_esta');
        // Ninguna queda publicada por asignarse.
        $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->assertSame('borrador', FotoDePersona::query()->sole()->estado);
    }

    public function test_solo_publica_en_compras_con_fotos_y_despues_de_la_ceremonia(): void
    {
        $sinFotos = $this->comprar($this->registro, 0);
        $conFotos = $this->comprar($this->registro, 1);
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->publicar($this->admin, $this->registro->id, $sinFotos, [$una])->assertConflict()->assertJsonPath('message', 'Esta compra no incluye fotos digitales. No se pueden publicar.');
        ['registro' => $otro] = $this->unida($this->admin, $this->registro->ceremonia->evento, '777', 'otra@example.invalid');
        $this->publicar($this->admin, $otro->id, $conFotos, [$una])->assertNotFound();
        $this->publicar($this->admin, $otro->id, $this->comprar($otro, 1), [$una])->assertConflict();
        DB::table('eventos')->update(['fecha' => $this->dia(2)]);
        $this->publicar($this->admin, $this->registro->id, $conFotos, [$una])->assertConflict();
        DB::table('eventos')->update(['fecha' => $this->dia(0)]);
        $pendiente = $this->subir($this->admin, $this->registro->id, $this->foto(2), procesar: false);
        $this->publicar($this->admin, $this->registro->id, $conFotos, [$pendiente])->assertConflict();
        $operacion = ['operation_id' => $this->uuid()];
        $this->publicar($this->admin, $this->registro->id, $conFotos, [$una], $operacion)->assertOk();
        $this->publicar($this->admin, $this->registro->id, $conFotos, [$una], $operacion)->assertOk();
        $this->publicar($this->admin, $this->registro->id, $conFotos, [$una])->assertConflict();
        $this->assertDatabaseCount('avisos_a_graduandos', 1);
    }

    public function test_retirar_surte_efecto_al_instante_tambien_en_los_enlaces_entregados(): void
    {
        $venta = $this->comprar($this->registro, 1);
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->publicar($this->admin, $this->registro->id, $venta, [$una])->assertOk();
        $enlace = $this->como($this->cuenta)->getJson("/api/mi-graduacion/fotos/{$una}/descarga")->json('data.url');
        $this->postJson("/api/mi-graduacion/compras/{$venta}/descarga")->assertJsonPath('data.estado', 'preparando');
        (new PrepararDescarga(DB::table('descargas_de_fotos')->value('id')))->handle();
        $todas = $this->postJson("/api/mi-graduacion/compras/{$venta}/descarga")->assertJsonPath('data.estado', 'lista')->json('data.url');
        $this->get($todas)->assertOk();

        $ruta = "/api/administracion/fotos/personas/{$this->registro->id}/retiro";
        $this->como($this->admin)->postJson($ruta, ['fotos' => [$una], 'motivo' => '', 'operation_id' => $this->uuid()])->assertUnprocessable()->assertJsonValidationErrors('motivo');
        $this->postJson($ruta, ['fotos' => [$una], 'motivo' => 'Es de otra persona', 'operation_id' => $this->uuid()])->assertOk()->assertJsonPath('data.descargadas', 1);
        $this->get($enlace)->assertNotFound();
        $this->get($todas)->assertNotFound();
        $this->como($this->cuenta)->getJson("/api/mi-graduacion/fotos/{$una}/muestra")->assertNotFound();
        $this->getJson('/api/mi-graduacion/fotos')->assertJsonPath('data.compras.0.estado', 'en_preparacion');
        $this->como($this->admin)->getJson("/api/administracion/fotos/personas/{$this->registro->id}")->assertJsonPath('data.historial.0.accion', 'retirada')->assertJsonPath('data.historial.0.motivo', 'Es de otra persona')->assertJsonPath('data.historial.0.por', $this->admin->name);
        $this->get("/api/administracion/fotos/{$una}/liviana")->assertRedirect();
        $this->assertCount(3, Storage::disk('local')->allFiles('fotos'));
        // Si vuelve a subirla queda por revisar, no publicada.
        $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->assertSame('borrador', FotoDePersona::query()->sole()->estado);
    }

    public function test_descargar_todas_trae_las_originales_en_un_solo_archivo(): void
    {
        $venta = $this->comprar($this->registro, 2);
        $fotos = [$this->subir($this->admin, $this->registro->id, $this->foto(1)), $this->subir($this->admin, $this->registro->id, $this->foto(2))];
        $this->publicar($this->admin, $this->registro->id, $venta, $fotos)->assertOk();
        $this->como($this->cuenta)->postJson("/api/mi-graduacion/compras/{$venta}/descarga")->assertOk();
        $this->postJson("/api/mi-graduacion/compras/{$venta}/descarga")->assertOk();
        $this->assertDatabaseCount('descargas_de_fotos', 1);
        $id = DB::table('descargas_de_fotos')->value('id');
        (new PrepararDescarga($id))->handle();
        $zip = new ZipArchive;
        $this->assertTrue($zip->open(Storage::disk('local')->path(AlmacenDeFotos::DESCARGAS."/{$id}.zip")));
        $this->assertSame(['Foto de grado 01.jpg', 'Foto de grado 02.jpg'], [$zip->getNameIndex(0), $zip->getNameIndex(1)]);
        $this->assertSame(Storage::disk('local')->get(Foto::query()->orderBy('id')->first()->ruta('original')), $zip->getFromIndex(0));
        $zip->close();
    }

    public function test_cambiar_de_ceremonia_conserva_las_fotos_y_no_se_puede_quitar_el_registro(): void
    {
        $venta = $this->comprar($this->registro, 1);
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->publicar($this->admin, $this->registro->id, $venta, [$una])->assertOk();
        $this->registro->forceFill(['ceremonia_id' => $this->registro->ceremonia->evento->ceremonias[1]->id])->save();
        $this->como($this->cuenta)->getJson('/api/mi-graduacion/fotos')->assertJsonPath('data.compras.0.fotos.0.id', $una)->assertJsonPath('data.compras.0.ceremonia.nombre', 'Ceremonia de la tarde');

        // Solo una foto en borrador, sin cuenta ni venta, ya basta para no quitarla.
        $sola = $this->inscribir($this->graduando(['numero_documento' => '888', 'correo' => 'sola@example.invalid']), $this->registro->ceremonia_id, $this->admin);
        $this->assertSame([], $sola->compromisos());
        $this->subir($this->admin, $sola->id, $this->foto(3));
        $this->assertSame(['fotos subidas'], $sola->compromisos());
        $this->assertTrue(Registro::query()->whereKey($sola->id)->comprometidos()->exists());
        $institucion = $this->registro->ceremonia->evento->institucion;
        DB::table('eventos')->update(['fecha' => $this->dia(20)]);
        $this->como($this->representante($institucion))->postJson("/api/mi-institucion/{$institucion->id}/graduandos/{$sola->id}/retiro", ['operation_id' => $this->uuid(), 'motivo' => 'Ya no estudia aquí']);
        $this->assertDatabaseHas('registros', ['id' => $sola->id]);
    }

    public function test_las_listas_dicen_a_quien_le_faltan_fotos_y_hace_cuantos_dias(): void
    {
        $venta = $this->comprar($this->registro, 1);
        ['registro' => $debe] = $this->unida($this->admin, $this->registro->ceremonia->evento, '777', 'otra@example.invalid');
        $this->comprar($debe, 1, pagada: false);
        $this->como($this->admin)->getJson('/api/administracion/fotos?vista=falta_subir')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.dias', 3)->assertJsonPath('data.0.faltan', 2)
            ->assertJsonPath('conteos.falta_subir', 1)->assertJsonPath('conteos.pagaron_sin_fotos', 1);
        $this->getJson('/api/administracion/fotos/pagaron')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.registro_id', $this->registro->id)->assertJsonPath('data.0.dias', 0);
        $this->getJson('/api/administracion/resumen')->assertOk()->assertJsonPath('fotos.pagaron_sin_fotos', 1);
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->getJson("/api/administracion/fotos/ceremonias/{$this->registro->ceremonia_id}?filtro=por_publicar")->assertJsonCount(1, 'data')->assertJsonPath('data.0.borradores', 1)->assertJsonPath('data.0.compras.0.pagada', true);
        $this->getJson("/api/administracion/fotos/ceremonias/{$this->registro->ceremonia_id}?filtro=sin_fotos&buscar=777")->assertJsonCount(1, 'data')->assertJsonPath('data.0.compras.0.saldo', '100000');
        $this->publicar($this->admin, $this->registro->id, $venta, [$una])->assertOk();
        $this->getJson('/api/administracion/fotos/pagaron')->assertJsonCount(0, 'data')->assertJsonPath('conteos.falta_subir', 1);
        // Cancelada: ya no se espera nada.
        DB::table('eventos')->update(['cancelado_en' => now(), 'cancelado_por' => $this->admin->id]);
        $this->getJson('/api/administracion/fotos?vista=falta_subir')->assertJsonCount(0, 'data');
    }

    public function test_quitar_un_borrador_y_la_limpieza_borran_lo_huerfano_y_nada_mas(): void
    {
        $venta = $this->comprar($this->registro, 1);
        $queda = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $sale = $this->subir($this->admin, $this->registro->id, $this->foto(2));
        $this->publicar($this->admin, $this->registro->id, $venta, [$queda])->assertOk();
        $ruta = "/api/administracion/fotos/personas/{$this->registro->id}/descarte";
        $this->postJson($ruta, ['fotos' => [$queda], 'operation_id' => $this->uuid()])->assertConflict();
        $this->postJson($ruta, ['fotos' => [$sale], 'operation_id' => $this->uuid()])->assertOk();
        // Una subida que nunca se registró y un archivo que llegó tarde con un enlace viejo.
        $abandonada = $this->abrir($this->admin, $this->registro->id, 'x')->json('data.id');
        foreach (DB::table('subidas_de_fotos')->pluck('ruta') as $vieja) {
            Storage::disk('local')->put($vieja, 'x');
        }
        $this->assertSame(['subidas' => 0, 'fotos' => 0, 'descargas' => 0], LimpiezaDeFotos::correr());
        $this->travel(25)->hours();
        $this->assertSame(['subidas' => 3, 'fotos' => 1, 'descargas' => 0], LimpiezaDeFotos::correr());
        $this->assertDatabaseMissing('subidas_de_fotos', ['id' => $abandonada]);
        $this->assertCount(3, Storage::disk('local')->allFiles());
        $this->assertSame($queda, FotoDePersona::query()->sole()->id);
    }

    public function test_una_foto_que_no_se_puede_abrir_queda_marcada_y_se_puede_volver_a_subir(): void
    {
        $datos = $this->foto(1);
        $una = $this->subir($this->admin, $this->registro->id, $datos, procesar: false);
        $foto = Foto::query()->sole();
        Storage::disk('local')->put($foto->subida, 'otra cosa');
        (new ProcesarFoto($foto->id))->handle();
        $this->assertSame(Foto::FALLO, $foto->refresh()->estado);
        $this->assertSame($una, $this->subir($this->admin, $this->registro->id, $datos));
        $this->assertSame(Foto::LISTA, $foto->refresh()->estado);
    }
}
