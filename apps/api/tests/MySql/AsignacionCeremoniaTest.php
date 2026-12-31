<?php

namespace Tests\MySql;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AsignacionCeremoniaTest extends CasoMySql
{
    protected array $tablas = ['users', 'roles', 'rol_user', 'autorizaciones_ceremonia', 'auditoria_autorizaciones_ceremonia', 'revisiones_identidad', 'operaciones_altas_operativas'];

    public function test_asigna_uno_varios_y_una_ceremonia_vacia_con_incorporacion_posterior(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $ruta = '/api/comercial/asignaciones/ceremonias';
        $this->actingAs($qa['admin'])->getJson($ruta.'?ceremonia_id='.$qa['vacia']->id)
            ->assertOk()->assertJsonPath('ceremonias.data.0.inscripciones', 0);
        $this->postJson($ruta, ['ceremonia_id' => $qa['vacia']->id, 'cambios' => [
            ['vendedor_id' => $qa['a']->id, 'asignar' => true],
        ]])->assertOk()->assertJsonPath('vendedores.0.id', $qa['a']->id);
        $this->assertSame(1, DB::table('autorizaciones_ceremonia')->where('ceremonia_id', $qa['vacia']->id)->count());
        $this->assertSame(1, DB::table('auditoria_autorizaciones_ceremonia')->where('accion', 'asignar')->count());
        $this->actingAs($qa['a'])->getJson('/api/comercial/ceremonias/'.$qa['vacia']->id)
            ->assertOk()->assertJsonPath('inscripciones_asignadas', 0)->assertJsonPath('autorizacion', 'ceremonia');
        $this->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['vacia']->id)->assertOk()->assertJsonPath('total', 0);

        $this->actingAs($qa['admin'])->postJson($ruta, ['ceremonia_id' => $qa['principal']->id, 'cambios' => [
            ['vendedor_id' => $qa['a']->id, 'asignar' => true],
            ['vendedor_id' => $qa['b']->id, 'asignar' => true],
        ]])->assertOk();
        $this->assertSame(0, DB::table('asignaciones_comerciales')->whereIn('vendedor_id', [$qa['a']->id, $qa['b']->id])->count());
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['principal']->id)
            ->assertOk()->assertJsonPath('total', 3);
        $this->actingAs($qa['b'])->getJson('/api/comercial/ceremonias/'.$qa['principal']->id)->assertOk();

        $nuevo = $this->inscribir($qa['principal'], 'Incorporación posterior QA', $qa['admin']->id);
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones/'.$nuevo->id)->assertOk()->assertJsonPath('nombre', 'Incorporación posterior QA');
        $this->actingAs($qa['b'])->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['principal']->id)->assertOk()->assertJsonPath('total', 4);
        $this->assertSame(0, DB::table('asignaciones_comerciales')->where('registro_id', $nuevo->id)->count());
        $this->assertSame(0, DB::table('ventas')->count());
    }

    public function test_doscientas_cincuenta_inscripciones_no_crean_asignaciones_individuales(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        for ($i = 1; $i <= 247; $i++) {
            $this->inscribir($qa['principal'], 'Graduando de volumen QA '.str_pad((string) $i, 3, '0', STR_PAD_LEFT), $qa['admin']->id);
        }
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [
                ['vendedor_id' => $qa['a']->id, 'asignar' => true],
                ['vendedor_id' => $qa['b']->id, 'asignar' => true],
            ],
        ])->assertOk();
        $this->assertSame(2, DB::table('autorizaciones_ceremonia')->where('ceremonia_id', $qa['principal']->id)->count());
        $this->assertSame(1, DB::table('asignaciones_comerciales')->count());
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['principal']->id.'&page=2')
            ->assertOk()->assertJsonPath('total', 250)->assertJsonPath('from', 26)->assertJsonCount(25, 'data');
        $this->actingAs($qa['b'])->getJson('/api/comercial/ceremonias?page=1')->assertOk()->assertJsonPath('total', 1);
    }

    public function test_la_asignacion_individual_no_amplia_la_ceremonia(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['independiente'])->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['principal']->id)
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $qa['individual']->id);
        $this->getJson('/api/comercial/inscripciones/'.$qa['resto'][0]->id)->assertNotFound();
        $this->getJson('/api/comercial/ceremonias/'.$qa['principal']->id)
            ->assertOk()->assertJsonPath('autorizacion', 'individual')->assertJsonPath('inscripciones_asignadas', 1);
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]],
        ])->assertOk();
        $this->actingAs($qa['independiente'])->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['principal']->id)
            ->assertOk()->assertJsonPath('total', 1);
        $this->postJson('/api/comercial/inscripciones/alta-operativa', $this->alta($qa['principal']->id, 'Nuevo', 'Operativo', 'CC', '555001'))
            ->assertNotFound();
    }

    public function test_rechaza_ceremonia_ajena_y_operaciones_administrativas_del_vendedor(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]],
        ])->assertOk();
        $this->actingAs($qa['a']);
        $this->getJson('/api/comercial/ceremonias/'.$qa['ajena']->id)->assertNotFound();
        $this->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['ajena']->id)->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/comercial/inscripciones/'.$qa['ajenaRegistro']->id)->assertNotFound();
        $this->getJson('/api/comercial/ceremonias?institucion_id='.$qa['otra']->id)->assertOk()->assertJsonPath('total', 0);
        $this->postJson('/api/comercial/inscripciones/alta-operativa', $this->alta($qa['ajena']->id, 'Intruso', 'Ajeno', 'CC', '9001'))
            ->assertNotFound();
        $this->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['b']->id, 'asignar' => true]],
        ])->assertForbidden();
        $this->getJson('/api/comercial/asignaciones/revisiones')->assertForbidden();
        $this->postJson('/api/comercial/asignaciones', [
            'registro_id' => $qa['resto'][0]->id, 'vendedor_id' => $qa['b']->id, 'asignar' => true,
        ])->assertForbidden();
        $this->actingAs($qa['vacio'])->getJson('/api/comercial/ceremonias')->assertOk()->assertJsonPath('total', 0);
    }

    public function test_el_retiro_conserva_la_asignacion_individual_y_la_auditoria(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [
                ['vendedor_id' => $qa['a']->id, 'asignar' => true],
                ['vendedor_id' => $qa['independiente']->id, 'asignar' => true],
            ],
        ])->assertOk();
        $this->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['independiente']->id, 'asignar' => false]],
        ])->assertOk();
        $this->actingAs($qa['independiente'])->getJson('/api/comercial/inscripciones/'.$qa['individual']->id)->assertOk();
        $this->getJson('/api/comercial/inscripciones/'.$qa['resto'][0]->id)->assertNotFound();
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones?ceremonia_id='.$qa['principal']->id)->assertOk()->assertJsonPath('total', 3);
        $this->assertSame(1, DB::table('asignaciones_comerciales')->where('registro_id', $qa['individual']->id)->count());
        $this->assertTrue(DB::table('auditoria_autorizaciones_ceremonia')->where('vendedor_id', $qa['independiente']->id)->where('accion', 'retirar')->exists());
        $this->actingAs($qa['admin'])->getJson('/api/administracion/actividad?modulo=asignaciones&cuenta='.$qa['independiente']->id)
            ->assertOk()->assertJsonFragment(['accion' => 'retirar']);
    }

    public function test_suspension_rol_y_ceremonia_cancelada_conservan_el_historico(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]],
        ])->assertOk();
        $qa['a']->forceFill(['activa' => false])->save();
        $this->actingAs($qa['a'])->getJson('/api/comercial/ceremonias')->assertForbidden();
        $qa['a']->forceFill(['activa' => true])->save();
        $this->getJson('/api/comercial/ceremonias')->assertOk()->assertJsonPath('total', 1);
        $qa['a']->roles()->detach();
        $this->getJson('/api/comercial/ceremonias')->assertForbidden();
        $qa['a']->roles()->attach(Rol::where('codigo', 'vendedor')->firstOrFail()->id);
        $this->getJson('/api/comercial/ceremonias')->assertOk();
        $qa['evento']->forceFill(['cancelado_en' => now(), 'cancelado_por' => $qa['admin']->id])->save();
        $this->getJson('/api/comercial/ceremonias')->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/comercial/ceremonias?programacion=historica')->assertOk()->assertJsonPath('data.0.estado', 'cancelado');
        $this->getJson('/api/comercial/inscripciones/'.$qa['resto'][0]->id)->assertNotFound();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['b']->id, 'asignar' => true]],
        ])->assertStatus(409);
        $this->assertSame(1, DB::table('autorizaciones_ceremonia')->where('ceremonia_id', $qa['principal']->id)->count());
    }

    public function test_atendido_es_quien_tiene_vendedor_propio_o_de_su_ceremonia(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $ruta = '/api/comercial/asignaciones?ceremonia_id='.$qa['principal']->id;
        // Solo la asignación individual.
        $antes = $this->actingAs($qa['admin'])->getJson($ruta)->assertOk()->json('totales');
        $this->assertSame([3, 1, 2], array_values($antes));
        $cambio = fn (bool $asignar): array => ['ceremonia_id' => $qa['principal']->id, 'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => $asignar]]];
        $this->postJson('/api/comercial/asignaciones/ceremonias', $cambio(true))->assertOk();
        $this->assertSame([3, 3, 0], array_values($this->getJson($ruta)->json('totales')));
        // Retirar la autorización devuelve la cuenta anterior, y la de una ceremonia no cubre a otra.
        $this->postJson('/api/comercial/asignaciones/ceremonias', $cambio(false))->assertOk();
        $this->assertSame($antes, $this->getJson($ruta)->json('totales'));
        $this->actingAs($qa['a'])->getJson($ruta)->assertForbidden();
    }

    public function test_la_misma_asignacion_no_se_duplica(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $cuerpo = ['ceremonia_id' => $qa['principal']->id, 'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]]];
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', $cuerpo)->assertOk();
        $this->postJson('/api/comercial/asignaciones/ceremonias', $cuerpo)->assertOk();
        $this->assertSame(1, DB::table('autorizaciones_ceremonia')->count());
        $this->assertSame(1, DB::table('auditoria_autorizaciones_ceremonia')->count());
    }

    public function test_la_consulta_y_el_alta_no_crean_una_venta(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]],
        ])->assertOk();
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones/'.$qa['resto'][0]->id)->assertOk();
        $alta = $this->alta($qa['principal']->id, 'Laura', 'Quintero', 'CC', '555010');
        $this->postJson('/api/comercial/inscripciones/alta-operativa', $alta)->assertOk()
            ->assertJsonPath('resultado', 'inscrito')->assertJsonPath('comercializable', true);
        $this->assertSame(0, DB::table('ventas')->count());
        $this->assertSame(0, User::query()->where('email', 'like', '%quintero%')->count());
        $registro = DB::table('registros')->where('id', DB::table('registros')->max('id'))->first();
        $this->assertSame('provisional', $registro->origen_operativo);
        $this->assertSame('pendiente', $registro->revision_operativa);
        $this->assertNull(DB::table('graduandos')->where('numero_documento', '555010')->value('telefono'));
    }

    public function test_documento_homonimos_reintento_y_falta_de_identificacion(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [
                ['vendedor_id' => $qa['a']->id, 'asignar' => true],
                ['vendedor_id' => $qa['b']->id, 'asignar' => true],
            ],
        ])->assertOk();
        $operacion = (string) Str::uuid();
        $alta = $this->alta($qa['principal']->id, 'Laura', 'Quintero', 'CC', '555010', $operacion);
        $recuperar = '/api/comercial/inscripciones/alta-operativa/'.$operacion.'?ceremonia_id='.$qa['principal']->id;
        $this->actingAs($qa['a'])->getJson($recuperar)->assertOk()->assertJsonPath('alta', null);
        $this->actingAs($qa['a'])->postJson('/api/comercial/inscripciones/alta-operativa', $alta)->assertOk()->assertJsonPath('resultado', 'inscrito');
        $primero = DB::table('registros')->where('ceremonia_id', $qa['principal']->id)->orderByDesc('id')->value('id');
        $this->getJson($recuperar)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('alta.registro_id', $primero)->assertJsonPath('alta.comercializable', true)
            ->assertJsonMissingPath('alta.numero_documento')->assertJsonMissingPath('alta.nombres')->assertJsonMissingPath('alta.correo');
        $this->actingAs($qa['b'])->getJson($recuperar)->assertOk()->assertJsonPath('alta', null);
        $this->actingAs($qa['admin'])->getJson($recuperar)->assertForbidden();
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones/alta-operativa/'.$operacion.'?ceremonia_id='.$qa['ajena']->id)->assertNotFound();
        $this->postJson('/api/comercial/inscripciones/alta-operativa', $alta)->assertOk()
            ->assertJsonPath('resultado', 'inscrito')->assertJsonPath('registro_id', $primero);
        $this->assertSame(1, DB::table('graduandos')->where('numero_documento', '555010')->count());
        $alta['nombres'] = 'Laura María';
        $this->postJson('/api/comercial/inscripciones/alta-operativa', $alta)->assertStatus(409);
        $this->assertSame(1, DB::table('operaciones_altas_operativas')->where('operation_id', $operacion)->count());

        $this->postJson('/api/comercial/inscripciones/alta-operativa', $this->alta($qa['principal']->id, 'Laura', 'Quintero', 'CC', '555011'))
            ->assertConflict()->assertJsonPath('codigo', 'persona_parecida')->assertJsonPath('personas.0.registro_id', $primero)->assertJsonPath('personas.0.documento_final', '010');
        $this->assertSame(1, DB::table('graduandos')->where('nombre_completo', 'like', 'Laura%Quintero')->count());
        $this->postJson('/api/comercial/inscripciones/alta-operativa', $this->alta($qa['principal']->id, 'Laura', 'Quintero', 'CC', '555011') + ['es_otra_persona' => true])
            ->assertOk()->assertJsonPath('resultado', 'inscrito');
        $this->assertSame(2, DB::table('graduandos')->where('nombre_completo', 'like', 'Laura%Quintero')->count());
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones?buscar=555010')
            ->assertOk()->assertJsonPath('total', 1)->assertJsonMissingPath('data.0.numero_documento');
        $this->postJson('/api/comercial/inscripciones/alta-operativa', [
            'operation_id' => (string) Str::uuid(), 'ceremonia_id' => $qa['principal']->id,
            'nombres' => 'Sin', 'apellidos' => 'Documento', 'numero_documento' => 'ABC',
        ])->assertUnprocessable();

        $this->actingAs($qa['b'])->postJson('/api/comercial/inscripciones/alta-operativa', $this->alta($qa['principal']->id, 'Laura', 'Quintero', 'CC', '555010'))
            ->assertOk()->assertJsonPath('resultado', 'existente')->assertJsonPath('registro_id', $primero);
        $this->assertSame(1, DB::table('registros')->where('ceremonia_id', $qa['principal']->id)->whereIn('graduando_id', DB::table('graduandos')->where('numero_documento', '555010')->select('id'))->count());

        $antes = User::query()->count();
        $this->actingAs($qa['a'])->postJson('/api/comercial/inscripciones/alta-operativa', [
            'operation_id' => (string) Str::uuid(), 'ceremonia_id' => $qa['principal']->id,
            'nombres' => 'Sin', 'apellidos' => 'Documento',
        ])->assertUnprocessable()->assertJsonValidationErrors('telefono');
        // Sin documento se vende con nombre y celular. Administración completa el documento después.
        $this->postJson('/api/comercial/inscripciones/alta-operativa', [
            'operation_id' => (string) Str::uuid(), 'ceremonia_id' => $qa['principal']->id,
            'nombres' => 'Sin', 'apellidos' => 'Documento', 'telefono' => '+57 300 111 2233',
        ])->assertOk()->assertJsonPath('resultado', 'inscrito')->assertJsonPath('comercializable', true);
        $pendiente = (int) DB::table('registros')->orderByDesc('id')->value('id');
        $this->assertSame($antes, User::query()->count());
        $paquete = $this->paquete($qa['admin']->id);
        $this->postJson('/api/comercial/ventas', [
            'operation_id' => (string) Str::uuid(), 'registro_id' => $pendiente, 'paquete_id' => $paquete, 'revision_paquete' => 1,
        ])->assertCreated();
        $this->assertSame('3001112233', DB::table('graduandos')->join('registros', 'registros.graduando_id', '=', 'graduandos.id')->where('registros.id', $pendiente)->value('telefono'));
        $this->assertDatabaseHas('revisiones_identidad', ['registro_id' => $pendiente, 'motivo' => 'sin_identificacion', 'estado' => 'pendiente']);
    }

    public function test_la_coincidencia_fuera_del_ambito_se_vende_sin_revelar_datos(): void
    {
        config(['comercial.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]],
        ])->assertOk();
        $respuesta = $this->actingAs($qa['a'])->postJson('/api/comercial/inscripciones/alta-operativa', $this->alta($qa['principal']->id, 'Nombre', 'Distinto', 'CC', '9001'))
            ->assertOk()->assertJsonPath('resultado', 'inscrito')->assertJsonPath('comercializable', true);
        $registro = $respuesta->json('registro_id');
        $this->getJson('/api/comercial/inscripciones/'.$registro)->assertOk()->assertJsonPath('nombre', 'Nombre Distinto');
        $this->assertStringNotContainsString('Persona fuera del ambito QA', $respuesta->getContent());
        $this->assertStringNotContainsString('fuera.ambito.qa@example.invalid', $respuesta->getContent());
        $this->assertSame(0, DB::table('registros')->where('ceremonia_id', $qa['principal']->id)->where('graduando_id', $qa['ajenaRegistro']->graduando_id)->count());
        $this->actingAs($qa['admin'])->getJson('/api/comercial/asignaciones/revisiones')
            ->assertOk()->assertJsonPath('data.0.motivo', 'fuera_ambito')
            ->assertJsonPath('data.0.coincidente_nombre', 'Persona fuera del ambito QA');
        $revision = DB::table('revisiones_identidad')->value('id');
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/revisiones/'.$revision, [
            'accion' => 'corresponder', 'graduando_id' => $qa['ajenaRegistro']->graduando_id,
        ])->assertOk();
        $this->assertSame(1, DB::table('graduandos')->where('numero_documento', '9001')->count());
        $this->assertNotNull(DB::table('revisiones_identidad')->where('id', $revision)->value('graduando_correspondiente_id'));
        // La venta sigue en la misma inscripción, ahora a nombre de la ficha correcta.
        $this->assertSame($qa['ajenaRegistro']->graduando_id, (int) DB::table('registros')->where('id', $registro)->value('graduando_id'));
        $this->assertSame('9001', DB::table('graduandos')->where('id', $qa['ajenaRegistro']->graduando_id)->value('numero_documento'));
    }

    public function test_la_revision_habilita_sin_cuenta_publica_y_conserva_la_referencia(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = $this->escenario();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]],
        ])->assertOk();
        $this->actingAs($qa['a'])->postJson('/api/comercial/inscripciones/alta-operativa', $this->alta($qa['principal']->id, 'Marta', 'Rojas', 'CC', '555777'))
            ->assertOk();
        $registro = (int) DB::table('registros')->orderByDesc('id')->value('id');
        $graduando = (int) DB::table('registros')->where('id', $registro)->value('graduando_id');
        $oficial = $this->inscribir($qa['principal'], 'Listado oficial posterior QA', $qa['admin']->id);
        $this->actingAs($qa['a'])->getJson('/api/comercial/inscripciones?buscar=Listado+oficial')->assertOk()->assertJsonPath('total', 1);
        $revision = DB::table('revisiones_identidad')->where('registro_id', $registro)->value('id');
        $cuentas = User::query()->count();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/revisiones/'.$revision, ['accion' => 'confirmar'])->assertOk();
        $this->assertSame($cuentas, User::query()->count());
        $fila = DB::table('registros')->where('id', $registro)->first();
        $this->assertSame($graduando, (int) $fila->graduando_id);
        $this->assertSame('provisional', $fila->origen_operativo);
        $this->assertSame('resuelta', $fila->revision_operativa);
        $this->assertSame(1, (int) $fila->comercializable);
        $this->assertNotSame($registro, $oficial->id);
        $this->assertSame(1, DB::table('registros')->where('graduando_id', $graduando)->where('ceremonia_id', $qa['principal']->id)->count());
    }

    public function test_la_copia_incluye_la_ceremonia_vacia_y_el_retiro_la_saca_del_ambito(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = $this->escenario();
        $this->paquete($qa['admin']->id);
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['vacia']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => true]],
        ])->assertOk();
        $this->actingAs($qa['a'])->getJson('/api/comercial/copia-vendedor')->assertOk()
            ->assertJsonPath('ceremonias.0.id', $qa['vacia']->id)
            ->assertJsonPath('ceremonias.0.inscripciones_asignadas', 0)
            ->assertJsonCount(0, 'inscripciones');
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['vacia']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => false]],
        ])->assertOk();
        $this->actingAs($qa['a'])->getJson('/api/comercial/copia-vendedor')->assertOk()->assertJsonCount(0, 'ceremonias');
        $qa['a']->forceFill(['activa' => false])->save();
        $this->actingAs($qa['a'])->getJson('/api/comercial/copia-vendedor')->assertForbidden();
    }

    public function test_la_venta_conserva_autor_importe_y_confirmacion(): void
    {
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $qa = $this->escenario();
        $paquete = $this->paquete($qa['admin']->id);
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [
                ['vendedor_id' => $qa['a']->id, 'asignar' => true],
                ['vendedor_id' => $qa['b']->id, 'asignar' => true],
            ],
        ])->assertOk();
        $venta = $this->actingAs($qa['a'])->postJson('/api/comercial/ventas', [
            'operation_id' => (string) Str::uuid(), 'registro_id' => $qa['resto'][0]->id, 'paquete_id' => $paquete, 'revision_paquete' => 1,
        ])->assertCreated()->json('venta_id');
        $abono = $this->postJson('/api/comercial/ventas/'.$venta.'/abonos', [
            'operation_id' => (string) Str::uuid(), 'importe_cop' => '50000', 'serie' => 'QA08B', 'referencia_fisica' => 'B23-1', 'medio' => 'efectivo',
        ])->assertCreated()->json('abono_id');
        $this->actingAs($qa['finanzas'])->postJson('/api/comercial/ventas/'.$venta.'/abonos/'.$abono.'/confirmacion', [
            'operation_id' => (string) Str::uuid(),
        ])->assertOk();
        $this->actingAs($qa['b'])->getJson('/api/comercial/ventas/'.$venta.'?propias=1')->assertNotFound();
        $this->actingAs($qa['admin'])->postJson('/api/comercial/asignaciones/ceremonias', [
            'ceremonia_id' => $qa['principal']->id,
            'cambios' => [['vendedor_id' => $qa['a']->id, 'asignar' => false]],
        ])->assertOk();
        $this->actingAs($qa['a'])->getJson('/api/comercial/ventas/'.$venta.'?propias=1')->assertNotFound();
        $fila = DB::table('ventas')->where('id', $venta)->first();
        $recibo = DB::table('abonos')->where('id', $abono)->first();
        $this->assertSame($qa['a']->id, (int) $fila->vendedor_id);
        $this->assertSame(100000, (int) $fila->precio_cop);
        $this->assertSame($qa['a']->id, (int) $recibo->registrado_por);
        $this->assertSame($qa['finanzas']->id, (int) $recibo->confirmado_por);
        $this->assertNotNull($recibo->confirmado_en);
        $this->actingAs($qa['admin'])->getJson('/api/comercial/ventas?historial=1&vendedor_id='.$qa['a']->id)
            ->assertOk()->assertJsonPath('data.0.id', $venta);
    }

    /** @return array<string, mixed> */
    private function escenario(): array
    {
        $cuentas = [];
        foreach (['admin' => 'administrador', 'a' => 'vendedor', 'b' => 'vendedor', 'independiente' => 'vendedor', 'vacio' => 'vendedor', 'finanzas' => 'finanzas'] as $perfil => $rol) {
            $cuentas[$perfil] = User::create([
                'name' => 'Cuenta '.$perfil.' QA',
                'email' => 'ven08b-'.$perfil.'-'.Str::lower(Str::random(6)).'@example.invalid',
                'password' => 'Clave-ficticia-solo-QA',
            ]);
            $cuentas[$perfil]->roles()->attach(Rol::where('codigo', $rol)->firstOrFail()->id);
            $cuentas[$perfil]->refresh();
        }
        $institucion = Institucion::create(['nombre' => 'Universidad Central QA', 'tipo' => 'universidad']);
        $otra = Institucion::create(['nombre' => 'Instituto Ajeno QA', 'tipo' => 'universidad']);
        $evento = $this->evento($institucion->id, $cuentas['admin']->id, now('America/Bogota')->addDays(3)->toDateString());
        $eventoAjeno = $this->evento($otra->id, $cuentas['admin']->id, now('America/Bogota')->addDays(4)->toDateString());
        $principal = $evento->ceremonias()->create(['nombre' => 'Ceremonia principal QA', 'orden' => 1, 'hora' => '09:00', 'lugar' => 'Auditorio Norte']);
        $vacia = $evento->ceremonias()->create(['nombre' => 'Ceremonia sin inscripciones QA', 'orden' => 2, 'hora' => '11:00']);
        $ajena = $eventoAjeno->ceremonias()->create(['nombre' => 'Ceremonia ajena QA', 'orden' => 1, 'hora' => '10:00']);
        $individual = $this->inscribir($principal, 'Asignado individual QA', $cuentas['admin']->id, $cuentas['independiente']->id);
        $resto = [
            $this->inscribir($principal, 'Compartido uno QA', $cuentas['admin']->id),
            $this->inscribir($principal, 'Compartido dos QA', $cuentas['admin']->id),
        ];
        $ajenaPersona = new Graduando;
        $ajenaPersona->forceFill([
            'nombre_completo' => 'Persona fuera del ambito QA',
            'nombres' => 'Persona',
            'apellidos' => 'Ajena',
            'tipo_documento' => 'CC',
            'numero_documento' => '9001',
            'correo' => 'fuera.ambito.qa@example.invalid',
        ])->save();
        $ajenaRegistro = $this->inscribir($ajena, 'Persona fuera del ambito QA', $cuentas['admin']->id, null, $ajenaPersona->id);

        return [
            'admin' => $cuentas['admin'], 'a' => $cuentas['a'], 'b' => $cuentas['b'],
            'independiente' => $cuentas['independiente'], 'vacio' => $cuentas['vacio'], 'finanzas' => $cuentas['finanzas'],
            'institucion' => $institucion, 'otra' => $otra, 'evento' => $evento,
            'principal' => $principal, 'vacia' => $vacia, 'ajena' => $ajena,
            'individual' => $individual, 'resto' => $resto, 'ajenaRegistro' => $ajenaRegistro,
        ];
    }

    private function evento(int $institucion, int $admin, string $fecha): Evento
    {
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion, 'fecha' => $fecha, 'actor_id' => $admin,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('a', 64), 'lugar' => 'Salón principal',
        ]);
        $evento->saveOrFail();

        return $evento;
    }

    private function inscribir(Ceremonia $ceremonia, string $nombre, int $admin, ?int $vendedor = null, ?int $graduando = null): Registro
    {
        $registro = (new Registro)->forceFill([
            'graduando_id' => $graduando ?? Graduando::create(['nombre_completo' => $nombre])->id,
            'ceremonia_id' => $ceremonia->id, 'actor_id' => $admin,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('b', 64),
            'programa_academico' => 'Programa QA',
        ]);
        $registro->saveOrFail();
        if ($vendedor !== null) {
            DB::table('asignaciones_comerciales')->insert(['registro_id' => $registro->id, 'vendedor_id' => $vendedor]);
        }

        return $registro;
    }

    /** @return array<string, mixed> */
    private function alta(int $ceremonia, string $nombres, string $apellidos, ?string $tipo = null, ?string $numero = null, ?string $operacion = null): array
    {
        return array_filter([
            'operation_id' => $operacion ?? (string) Str::uuid(),
            'ceremonia_id' => $ceremonia,
            'nombres' => $nombres,
            'apellidos' => $apellidos,
            'tipo_documento' => $tipo,
            'numero_documento' => $numero,
        ], fn (mixed $valor): bool => $valor !== null);
    }

    private function paquete(int $admin): int
    {
        return DB::table('paquetes')->insertGetId([
            'referencia' => 'VEN08B-'.Str::upper(Str::random(6)),
            'nombre' => 'Paquete QA 08B',
            'precio' => 100000,
            'componentes' => json_encode([['tipo' => 'producto', 'nombre' => 'Retrato', 'cantidad' => 1]], JSON_THROW_ON_ERROR),
            'activo' => true,
            'revision' => 1,
            'creado_por' => $admin,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
