<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoGraduando;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\DB;

/** Etapa 4: el listado entra una sola vez, explica cada fila y no cuenta nada de otra institución. */
class InstitucionListadoTest extends CasoMySql
{
    use EscenarioInstitucion;

    private User $admin;

    private Institucion $colegio;

    private User $principal;

    private Evento $evento;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(PreventRequestForgery::class);
        $this->admin = $this->cuenta('administrador');
        $this->colegio = $this->institucion('Colegio Ficticio', '900123456', ['Sede Norte', 'Sede Centro']);
        $this->principal = $this->representante($this->colegio);
        $this->evento = $this->programar($this->admin, $this->colegio, $this->colegio->sedes[0]);
        $this->como($this->principal);
    }

    private function ruta(string $camino, ?Institucion $institucion = null): string
    {
        return '/api/mi-institucion/'.($institucion ?? $this->colegio)->id.'/'.$camino;
    }

    private function ceremonia(int $cual = 0): int
    {
        return $this->evento->ceremonias[$cual]->id;
    }

    private function fila(string $nombres, string $apellidos, ?string $numero = null, string $programa = '11 A', array $mas = []): array
    {
        return $mas + ['nombres' => $nombres, 'apellidos' => $apellidos, 'tipo_documento' => $numero ? 'TI' : null, 'numero_documento' => $numero, 'programa' => $programa];
    }

    private function subir(array $filas, ?string $operacion = null, ?int $ceremonia = null)
    {
        return $this->postJson($this->ruta('ceremonias/'.($ceremonia ?? $this->ceremonia()).'/listado'), ['filas' => $filas, 'autorizacion' => true, 'operation_id' => $operacion ?? $this->uuid()]);
    }

    private function estados(array $filas, ?int $ceremonia = null): array
    {
        return array_column($this->postJson($this->ruta('ceremonias/'.($ceremonia ?? $this->ceremonia()).'/listado/revision'), ['filas' => $filas])->assertOk()->json('data'), 'estado');
    }

    public function test_un_archivo_desordenado_de_120_filas_entra_completo_y_repetirlo_no_duplica(): void
    {
        $filas = [];
        for ($i = 0; $i < 110; $i++) {
            $filas[] = $this->fila('  Ñandú  José '.chr(65 + $i % 26).chr(97 + intdiv($i, 26)), "PEÑA\tMuñoz", $i % 11 === 0 ? null : (string) (1040000000 + $i), $i % 2 ? '11 A' : '11 B');
        }
        $malas = [
            $this->fila('', '', '1050000001'), $this->fila('Ana', 'Ruiz', '10-5X'), $this->fila('Ana', 'Sosa', '1050000003', ''), $this->fila('Ana 3', 'Díaz', '1050000004'),
            $this->fila('Eva', 'Mora', '1050000005', mas: ['tipo_documento' => 'ZZ']), $this->fila('Leo', 'Paz', '1050000006', mas: ['correo' => 'sin-arroba']), $this->fila('Teo', 'Gil', '1050000007', mas: ['telefono' => '12']),
            $this->fila('Otro', 'Nombre', '1040000001'),
        ];
        $repetidas = [$filas[1], $this->fila('Josefa', 'Lara', '1.060.000.001')];
        $estados = $this->estados([...$filas, ...$malas, ...$repetidas]);
        $this->assertSame(['lista' => 111, 'error' => 8, 'inscrita' => 1], array_count_values($estados));

        // Con una fila por resolver no se guarda ninguna.
        $this->subir([...$filas, $malas[0]])->assertConflict()->assertJsonPath('codigo', 'listado_por_resolver')->assertJsonPath('filas.110.estado', 'error');
        $this->assertDatabaseCount('registros', 0)->assertDatabaseCount('graduandos', 0);

        $operacion = $this->uuid();
        $guardar = [...$filas, ...$repetidas];
        $esperado = ['agregados' => 111, 'corregidos' => 0, 'movidos' => 0, 'en_revision' => 0, 'ya_estaban' => 1];
        $this->subir($guardar, $operacion)->assertOk()->assertExactJson(['data' => $esperado]);
        $this->subir($guardar, $operacion)->assertOk()->assertExactJson(['data' => $esperado]);
        $this->subir(array_slice($guardar, 1), $operacion)->assertConflict();
        $this->subir($guardar)->assertOk()->assertExactJson(['data' => ['agregados' => 0, 'corregidos' => 0, 'movidos' => 0, 'en_revision' => 0, 'ya_estaban' => 112]]);
        $this->assertDatabaseCount('registros', 111)->assertDatabaseCount('graduandos', 111);
        $this->assertDatabaseHas('graduandos', ['numero_documento' => '1060000001', 'nombre_completo' => 'Josefa Lara']);
        $this->assertDatabaseHas('graduandos', ['nombres' => 'Ñandú José Ba', 'apellidos' => 'PEÑA Muñoz']);
        $this->assertSame(1, DB::table('movimientos_graduacion')->where('accion', 'listado_agregado')->count());
        $this->assertSame([1, 1], [DB::table('cargas_listado')->min('declaro_autorizacion'), DB::table('registros')->min('comercializable')]);
    }

    public function test_las_dudas_se_preguntan_y_las_correcciones_no_repiten_a_nadie(): void
    {
        $this->subir([$this->fila('Ana', 'Ruiz', '1001'), $this->fila('Luis', 'Peña'), $this->fila('Eva', 'Mora', '1003')])->assertOk();
        $dudas = [
            $this->fila('RUIZ', 'ANA', '1001', '11 B'), $this->fila('Luís', 'Pena'), $this->fila('Luis', 'Peña', '1002'), $this->fila('Luis', 'Peña', null, '11 C'),
        ];
        $this->assertSame(['correccion', 'inscrita', 'correccion', 'confirmar'], $this->estados($dudas));
        $this->assertSame(['lista', 'lista', 'lista', 'lista'], $this->estados([
            $dudas[0] + ['decision' => 'corregir'], $dudas[1] + ['decision' => 'otra'], $dudas[2] + ['decision' => 'corregir'], $dudas[3] + ['decision' => 'otra'],
        ]));
        $this->subir([$dudas[0] + ['decision' => 'corregir'], $dudas[2] + ['decision' => 'corregir']])->assertOk()->assertJsonPath('data.corregidos', 2)->assertJsonPath('data.agregados', 0);
        $this->assertDatabaseCount('graduandos', 3)->assertDatabaseHas('graduandos', ['nombre_completo' => 'Luis Peña', 'numero_documento' => '1002']);
        $this->assertDatabaseHas('registros', ['programa_academico' => '11 B']);

        // La misma persona en otra ceremonia de la institución se pregunta antes.
        $this->assertSame(['confirmar'], $this->estados([$this->fila('Eva', 'Mora', '1003')], $this->ceremonia(1)));
        $this->subir([$this->fila('Eva', 'Mora', '1003', mas: ['decision' => 'dos'])], ceremonia: $this->ceremonia(1))->assertOk()->assertJsonPath('data.agregados', 1);
        $this->assertDatabaseCount('graduandos', 3);
    }

    public function test_quien_esta_en_otra_ceremonia_se_mueve_o_va_en_las_dos(): void
    {
        $otroDia = $this->programar($this->admin, $this->colegio, $this->colegio->sedes[1], ['fecha' => $this->dia(45)]);
        $destino = $otroDia->ceremonias[0]->id;
        $this->como($this->principal)->subir([$this->fila('Ana', 'Ruiz', '1001'), $this->fila('Luis', 'Peña'), $this->fila('Eva', 'Mora', '1003')])->assertOk();
        $revisar = fn (array $filas, int $ceremonia) => $this->postJson($this->ruta('ceremonias/'.$ceremonia.'/listado/revision'), ['filas' => $filas])->assertOk()->json('data');

        // Otra fecha también se avisa, diciendo dónde está. Sin documento puede ser otra persona.
        [$ana, $luis, $nuevo] = $revisar([$this->fila('Ana', 'Ruiz', '1001', '11 B'), $this->fila('Luis', 'Peña'), $this->fila('Leo', 'Paz', '1009')], $destino);
        $this->assertSame([['mover', 'dos'], ['mover', 'dos', 'otra'], 'lista'], [$ana['opciones'], $luis['opciones'], $nuevo['estado']]);
        $this->assertSame(['mover', 'nombre', null], [$ana['en_otra'], $luis['en_otra'], $nuevo['en_otra']]);
        $this->assertStringContainsString('«Ceremonia de la mañana», el ', $ana['mensaje']);
        $this->assertDoesNotMatchRegularExpression('/\d{4}-\d{2}-\d{2}/', $ana['mensaje']);
        $this->subir([$this->fila('Ana', 'Ruiz', '1001')], ceremonia: $destino)->assertConflict()->assertJsonPath('codigo', 'listado_por_resolver');

        $operacion = $this->uuid();
        $filas = [$this->fila('Ana', 'Ruiz', '1001', '11 B', ['decision' => 'mover']), $this->fila('Luis', 'Peña', '1002', mas: ['decision' => 'dos'])];
        $this->subir($filas, $operacion, $destino)->assertOk()->assertJsonPath('data.movidos', 1)->assertJsonPath('data.agregados', 1);
        $this->subir($filas, $operacion, $destino)->assertOk()->assertJsonPath('data.movidos', 1);
        $this->assertDatabaseCount('graduandos', 3)->assertDatabaseHas('graduandos', ['nombre_completo' => 'Luis Peña', 'numero_documento' => '1002']);
        $en = fn (string $numero) => Registro::query()->whereHas('graduando', fn ($persona) => $persona->where('numero_documento', $numero))->orderBy('ceremonia_id')->pluck('ceremonia_id')->all();
        $this->assertSame([[$destino], [$this->ceremonia(), $destino]], [$en('1001'), $en('1002')]);
        $this->assertDatabaseHas('registros', ['ceremonia_id' => $destino, 'programa_academico' => '11 B']);
        $this->assertDatabaseHas('movimientos_graduacion', ['evento_id' => $this->evento->id, 'accion' => 'listado_movido']);

        // Una sola persona, desde su ficha. Repetirlo no hace nada.
        $eva = Registro::query()->whereHas('graduando', fn ($persona) => $persona->where('numero_documento', '1003'))->sole();
        $mover = fn (int $a) => $this->postJson($this->ruta('graduandos/'.$eva->id.'/ceremonia'), ['ceremonia_id' => $a]);
        $mover($destino)->assertOk()->assertJsonPath('data.ceremonia.id', $destino);
        $mover($destino)->assertOk();
        $luisAqui = Registro::query()->where('ceremonia_id', $this->ceremonia())->sole();
        $this->postJson($this->ruta('graduandos/'.$luisAqui->id.'/ceremonia'), ['ceremonia_id' => $destino])->assertConflict();

        // Nadie saca a una persona hacia otra institución ni desde una sede que no ve.
        $ajena = $this->programar($this->admin, $this->institucion('Colegio Ajeno', '800197268'));
        $this->como($this->principal);
        $mover($ajena->ceremonias[0]->id)->assertNotFound();
        $this->como($this->representante($this->colegio, 'apoyo', [$this->colegio->sedes[0]]));
        $mover($this->ceremonia())->assertNotFound();
        [$oculta] = $revisar([$this->fila('Eva', 'Mora', '1003')], $this->ceremonia());
        $this->assertSame([['dos'], 'Ya está en otra graduación de tu institución.', 'sede'], [$oculta['opciones'], $oculta['mensaje'], $oculta['en_otra']]);

        // Las que ya pasaron no cuentan.
        DB::table('eventos')->where('id', $otroDia->id)->update(['fecha' => '2026-01-10']);
        $this->como($this->principal)->assertSame(['lista'], $this->estados([$this->fila('Eva', 'Mora', '1003')]));
    }

    public function test_con_cuenta_venta_o_prendas_mover_se_pide_y_administracion_decide(): void
    {
        $this->subir([$this->fila('Eva', 'Mora', '1003')])->assertOk();
        $eva = Registro::query()->sole();
        $vinculo = (new VinculoGraduando)->forceFill(['user_id' => $this->cuenta('graduando')->id, 'graduando_id' => $eva->graduando_id, 'decidido_por' => $this->admin->id, 'decidida_en' => now(), 'estado' => VinculoGraduando::ACTIVO]);
        $vinculo->save();
        $destino = $this->ceremonia(1);
        $this->postJson($this->ruta('graduandos/'.$eva->id.'/ceremonia'), ['ceremonia_id' => $destino])->assertConflict()->assertJsonPath('codigo', 'traslado_por_solicitud');
        $revision = $this->postJson($this->ruta('ceremonias/'.$destino.'/listado/revision'), ['filas' => [$this->fila('Eva', 'Mora', '1003', mas: ['decision' => 'mover'])]])->assertOk();
        $this->assertSame(['dos'], $revision->json('data.0.opciones'));
        $this->assertSame('comprometida', $revision->json('data.0.en_otra'));
        $this->assertStringContainsString('Ya tiene venta, prendas o cuenta', $revision->json('data.0.mensaje'));
        $this->assertStringNotContainsString('moverla', $revision->json('data.0.mensaje'));
        $this->subir([$this->fila('Eva', 'Mora', '1003', mas: ['decision' => 'mover'])], ceremonia: $destino)->assertConflict()->assertJsonPath('codigo', 'listado_por_resolver');
        $this->assertDatabaseHas('registros', ['id' => $eva->id, 'ceremonia_id' => $this->ceremonia()]);

        $pedir = fn (int $a) => $this->postJson($this->ruta('solicitudes'), ['tipo' => 'traslado', 'datos' => ['registro_id' => $eva->id, 'ceremonia_id' => $a], 'operation_id' => $this->uuid()]);
        $pedir($this->ceremonia())->assertConflict();
        $solicitud = $pedir($destino)->assertCreated()->assertJsonPath('data.datos.graduando', 'Eva Mora')->assertJsonPath('data.datos.destino', 'Ceremonia de la tarde')->json('data.id');
        $pedir($destino)->assertConflict();
        $aprobar = fn () => $this->como($this->admin)->postJson('/api/administracion/peticiones/'.$solicitud.'/aprobacion', ['operation_id' => $this->uuid()]);

        // Las prendas se resuelven antes. La cuenta acompaña a la persona.
        DB::statement('SET FOREIGN_KEY_CHECKS = 0');
        DB::table('cubiertas_preparacion')->insert(['renglon_id' => 1, 'registro_id' => $eva->id, 'cantidad' => 1, 'estado' => 'por_hacer']);
        DB::statement('SET FOREIGN_KEY_CHECKS = 1');
        $this->assertStringContainsString('prendas en Taller', $aprobar()->assertConflict()->json('message'));
        DB::table('cubiertas_preparacion')->delete();
        $aprobar()->assertOk()->assertJsonPath('data.estado', 'aprobada');
        $this->assertDatabaseHas('registros', ['id' => $eva->id, 'ceremonia_id' => $destino])->assertDatabaseHas('vinculos_de_graduandos', ['id' => $vinculo->id, 'estado' => VinculoGraduando::ACTIVO]);
        $this->como($this->principal)->getJson($this->ruta('graduandos'))->assertOk()->assertJsonPath('data.0.ceremonia.id', $destino);
    }

    public function test_dos_colegios_comparten_un_estudiante_y_ninguno_ve_lo_del_otro(): void
    {
        $otro = $this->institucion('Colegio Ajeno', '800197268');
        $deOtro = $this->programar($this->admin, $otro);
        $suyo = $this->representante($otro);
        $this->como($suyo)->postJson($this->ruta('ceremonias/'.$deOtro->ceremonias[0]->id.'/listado'), [])->assertUnprocessable();
        $this->postJson($this->ruta('ceremonias/'.$deOtro->ceremonias[0]->id.'/listado', $otro), ['filas' => [
            $this->fila('María', 'SECRETO-AJENO', '2001', 'PROGRAMA-AJENO'), $this->fila('Pedro', 'Gómez', '2002', 'PROGRAMA-AJENO'),
        ], 'autorizacion' => true, 'operation_id' => $this->uuid()])->assertOk();

        $this->como($this->principal);
        $filas = [$this->fila('Pedro', 'Gomez', '2002'), $this->fila('María', 'Otra', '2001'), $this->fila('Juan', 'Cambio', '2002', mas: ['tipo_documento' => 'CC'])];
        $revision = $this->postJson($this->ruta('ceremonias/'.$this->ceremonia().'/listado/revision'), ['filas' => $filas])->assertOk();
        $this->assertSame(['lista', 'revision', 'revision'], array_column($revision->json('data'), 'estado'));
        $this->subir($filas)->assertOk()->assertJsonPath('data.en_revision', 2)->assertJsonPath('data.agregados', 1);
        $this->subir([$filas[1]])->assertOk();
        $this->assertDatabaseCount('revisiones_listado', 2);
        $cuerpos = $revision->content().$this->getJson($this->ruta('graduaciones/'.$this->evento->id))->assertOk()->assertJsonPath('data.revisiones.0.nombre', 'María Otra')->content()
            .$this->getJson($this->ruta('graduandos'))->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.identidad_editable', false)->content()
            .$this->getJson($this->ruta('graduandos/informe'))->assertOk()->assertJsonCount(1, 'data')->content();
        foreach (['AJENO', '2001', 'graduando_id', 'motivo', 'Colegio Ajeno'] as $prohibido) {
            $this->assertStringNotContainsString($prohibido, $cuerpos);
        }
        $registro = Registro::query()->where('ceremonia_id', $this->ceremonia())->sole();
        $this->postJson($this->ruta('graduandos/'.$registro->id), ['revision' => $this->getJson($this->ruta('graduandos'))->json('data.0.revision'), 'nombres' => 'Pablo', 'apellidos' => 'Gómez', 'programa' => '11 A'])->assertConflict();
        $this->assertDatabaseHas('graduandos', ['numero_documento' => '2002', 'nombre_completo' => 'Pedro Gómez']);

        // Administración ve las dos fichas y decide. La institución no puede decidir.
        $this->getJson('/api/administracion/revisiones-listado')->assertForbidden();
        $this->postJson('/api/administracion/revisiones-listado/1', ['decision' => 'misma'])->assertForbidden();
        [$nombre, $tipo] = $this->como($this->admin)->getJson('/api/administracion/revisiones-listado')->assertOk()->assertJsonPath('conteos.por_decidir', 2)
            ->assertJsonPath('data.0.guardado.nombre', 'María SECRETO-AJENO')->json('data');
        $this->postJson('/api/administracion/revisiones-listado/'.$nombre['id'], ['decision' => 'otra'])->assertConflict();
        $this->postJson('/api/administracion/revisiones-listado/'.$nombre['id'], ['decision' => 'descartar'])->assertUnprocessable();
        $this->postJson('/api/administracion/revisiones-listado/'.$nombre['id'], ['decision' => 'descartar', 'mensaje' => 'Revisen el documento.'])->assertOk();
        $this->postJson('/api/administracion/revisiones-listado/'.$tipo['id'], ['decision' => 'otra'])->assertOk()->assertJsonPath('data.estado', 'agregada');
        $this->postJson('/api/administracion/revisiones-listado/'.$tipo['id'], ['decision' => 'otra'])->assertOk();
        $this->postJson('/api/administracion/revisiones-listado/'.$tipo['id'], ['decision' => 'misma'])->assertOk();
        $this->assertDatabaseHas('graduandos', ['tipo_documento' => 'CC', 'numero_documento' => '2002', 'nombre_completo' => 'Juan Cambio']);
        $this->como($this->principal)->getJson($this->ruta('graduaciones/'.$this->evento->id))->assertOk()->assertJsonCount(1, 'data.revisiones')
            ->assertJsonPath('data.revisiones.0.respuesta', 'Revisen el documento.')->assertJsonPath('data.movimientos.0.quien', 'Master Express');
        $this->getJson($this->ruta('graduandos'))->assertOk()->assertJsonPath('total', 2);
    }

    public function test_corregir_gana_el_primero_y_quitar_respeta_lo_que_ya_esta_en_marcha(): void
    {
        $this->subir([$this->fila('Ana', 'Ruiz', '1001'), $this->fila('Luis', 'Peña'), $this->fila('Eva', 'Mora', '1003')])->assertOk();
        [$ana, $eva, $luis] = $this->getJson($this->ruta('graduandos'))->assertOk()->json('data');
        $cambio = ['revision' => $luis['revision'], 'nombres' => 'Luis Alberto', 'apellidos' => 'Peña', 'tipo_documento' => 'TI', 'numero_documento' => '10.04', 'programa' => '11 C'];
        $this->postJson($this->ruta('graduandos/'.$luis['id']), $cambio)->assertOk()->assertJsonPath('data.nombre', 'Luis Alberto Peña')->assertJsonPath('data.documento.terminacion', '')->assertJsonPath('data.programa', '11 C');
        $this->postJson($this->ruta('graduandos/'.$luis['id']), $cambio)->assertOk();
        $this->postJson($this->ruta('graduandos/'.$luis['id']), ['programa' => '11 D'] + $cambio)->assertConflict()->assertJsonPath('codigo', 'graduando_cambio');
        $this->postJson($this->ruta('graduandos/'.$ana['id']), ['revision' => $ana['revision'], 'nombres' => 'Ana', 'apellidos' => 'Ruiz', 'tipo_documento' => 'TI', 'numero_documento' => '1003', 'programa' => '11 A'])
            ->assertUnprocessable()->assertJsonValidationErrors('numero_documento');

        $this->postJson($this->ruta('graduandos/'.$ana['id'].'/retiro'))->assertNoContent();
        $this->postJson($this->ruta('graduandos/'.$ana['id'].'/retiro'))->assertNotFound();
        $this->assertDatabaseMissing('graduandos', ['numero_documento' => '1001']);

        // Eva ya tiene cuenta: se pide y Administración ve por qué no puede quitarla.
        $persona = Registro::query()->findOrFail($eva['id'])->graduando_id;
        (new VinculoGraduando)->forceFill(['user_id' => $this->cuenta('graduando')->id, 'graduando_id' => $persona, 'decidido_por' => $this->admin->id, 'decidida_en' => now(), 'estado' => VinculoGraduando::ACTIVO])->save();
        $this->postJson($this->ruta('graduandos/'.$eva['id'].'/retiro'))->assertConflict()->assertJsonPath('codigo', 'retiro_por_solicitud');
        $retiro = fn () => $this->postJson($this->ruta('solicitudes'), ['tipo' => 'retiro', 'datos' => ['registro_id' => $eva['id'], 'mensaje' => 'Se cambió de colegio'], 'operation_id' => $this->uuid()]);
        $solicitud = $retiro()->assertCreated()->assertJsonPath('data.datos.graduando', 'Eva Mora')->json('data.id');
        $retiro()->assertConflict();
        $aprobar = fn () => $this->como($this->admin)->postJson('/api/administracion/peticiones/'.$solicitud.'/aprobacion', ['operation_id' => $this->uuid()]);
        $this->assertStringContainsString('una cuenta de graduando', $aprobar()->assertConflict()->json('message'));
        VinculoGraduando::query()->update(['estado' => VinculoGraduando::ANULADO]);
        $aprobar()->assertOk()->assertJsonPath('data.estado', 'aprobada');
        $this->assertDatabaseMissing('registros', ['id' => $eva['id']]);
        $this->assertDatabaseHas('graduandos', ['id' => $persona]);
    }

    public function test_confirmar_queda_escrito_y_un_cambio_pide_confirmar_otra_vez(): void
    {
        $detalle = fn () => $this->getJson($this->ruta('graduaciones/'.$this->evento->id))->assertOk()->json('data.listado');
        $confirmar = fn (string $huella, ?string $operacion = null) => $this->postJson($this->ruta('graduaciones/'.$this->evento->id.'/confirmacion'), ['huella' => $huella, 'operation_id' => $operacion ?? $this->uuid()]);
        $confirmar($detalle()['huella'])->assertConflict();
        $this->subir([$this->fila('Ana', 'Ruiz', '1001'), $this->fila('Luis', 'Peña')])->assertOk();
        $visto = $detalle();
        $this->assertSame(['sin_confirmar', true], [$visto['estado'], $visto['abierto']]);
        $this->subir([$this->fila('Eva', 'Mora')])->assertOk();
        $confirmar($visto['huella'])->assertConflict();
        $operacion = $this->uuid();
        $huella = $detalle()['huella'];
        $confirmar($huella, $operacion)->assertOk()->assertJsonPath('data.listado.estado', 'confirmado')->assertJsonPath('data.listado.cantidad', 3)->assertJsonPath('data.movimientos.0.accion', 'listado_confirmado');
        $confirmar($huella, $operacion)->assertOk();
        $this->assertDatabaseCount('confirmaciones_listado', 1);
        $this->assertSame(['documentos'], array_column($this->getJson($this->ruta('inicio'))->json('data.por_atender'), 'tipo'));

        $luis = Registro::query()->whereHas('graduando', fn ($persona) => $persona->where('nombre_completo', 'Luis Peña'))->sole();
        $this->postJson($this->ruta('graduandos/'.$luis->id.'/retiro'))->assertNoContent();
        $this->assertSame('cambio', $detalle()['estado']);
        $this->assertContains('reconfirmar', array_column($this->getJson($this->ruta('inicio'))->json('data.por_atender'), 'tipo'));
    }

    public function test_otra_sede_otra_institucion_acceso_suspendido_y_listado_cerrado_no_escriben(): void
    {
        $this->subir([$this->fila('Ana', 'Ruiz', '1001')])->assertOk();
        $registro = Registro::query()->sole();
        $ajeno = $this->representante($this->institucion('Colegio Ajeno', '800197268'));
        $apoyo = $this->representante($this->colegio, 'apoyo', [$this->colegio->sedes[1]]);
        $fila = ['filas' => [$this->fila('Eva', 'Mora')], 'autorizacion' => true, 'operation_id' => $this->uuid()];
        $escrituras = [
            'ceremonias/'.$this->ceremonia().'/listado/revision' => $fila, 'ceremonias/'.$this->ceremonia().'/listado' => $fila, 'graduandos/'.$registro->id.'/retiro' => [],
            'graduandos/'.$registro->id.'/ceremonia' => ['ceremonia_id' => $this->ceremonia(1)],
            'graduandos/'.$registro->id => ['revision' => 'x', 'programa' => '11 Z'], 'graduaciones/'.$this->evento->id.'/confirmacion' => ['huella' => str_repeat('a', 64), 'operation_id' => $this->uuid()],
        ];
        foreach ([[$ajeno, 403], [$apoyo, 404]] as [$cuenta, $codigo]) {
            $this->como($cuenta);
            foreach ($escrituras as $camino => $datos) {
                $this->postJson($this->ruta($camino), $datos)->assertStatus($codigo);
            }
        }
        $this->getJson($this->ruta('graduandos/informe'))->assertOk()->assertJsonCount(0, 'data');
        $this->vinculoDe($apoyo)->forceFill(['estado' => 'suspendido'])->save();
        $this->getJson($this->ruta('graduandos/informe'))->assertForbidden();

        $this->como($this->principal)->postJson($this->ruta('ceremonias/'.$this->ceremonia().'/listado'), ['autorizacion' => false] + $fila)->assertUnprocessable()->assertJsonValidationErrors('autorizacion');
        $this->subir(array_fill(0, 2001, $this->fila('Eva', 'Mora')))->assertUnprocessable()->assertJsonValidationErrors('filas');
        $this->subir(['texto', ['nombres' => ['x']], 7])->assertConflict()->assertJsonPath('filas.0.estado', 'error');
        DB::table('eventos')->where('id', $this->evento->id)->update(['fecha' => '2026-01-10']);
        foreach ($escrituras as $camino => $datos) {
            $this->postJson($this->ruta($camino), $datos)->assertConflict();
        }
        $this->assertSame([1, 1], [Registro::query()->count(), Graduando::query()->count()]);
    }
}
