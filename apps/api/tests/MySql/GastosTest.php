<?php

namespace Tests\MySql;

use App\Models\AuditoriaGasto;
use App\Models\Evento;
use App\Models\Gasto;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GastosTest extends CasoMySql
{
    private const RUTA = '/api/administracion/gastos';

    protected array $tablas = ['users', 'roles', 'rol_user', 'gastos', 'auditoria_gastos', 'eventos', 'ceremonias', 'instituciones'];

    protected function setUp(): void
    {
        parent::setUp();
        config(['gastos.habilitados' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
    }

    public function test_guarda_consulta_edita_y_anula_con_auditoria_e_idempotencia(): void
    {
        $actor = $this->autenticar();
        $entrada = $this->entrada(['importe_cop' => '5641654165']);
        $alta = $this->postJson(self::RUTA, $entrada)->assertCreated()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.importe_cop', '5641654165')->assertJsonPath('data.responsable_id', $actor->id)
            ->assertJsonPath('data.estado', 'registrado')->assertJsonPath('data.institucion', null);
        $id = $alta->json('data.id');
        $ruta = self::RUTA.'/'.$id;
        $this->getJson($ruta)->assertOk()->assertJsonPath('data.revision', 1);
        $this->postJson(self::RUTA, $entrada)->assertCreated()->assertJsonPath('data.id', $id);
        $this->postJson(self::RUTA, array_replace($entrada, ['importe_cop' => '1']))->assertConflict();
        $edicion = $this->entrada(['revision' => 1, 'importe_cop' => '57']);
        $this->postJson($ruta, $edicion)->assertOk()->assertJsonPath('data.revision', 2)->assertJsonPath('data.importe_cop', '57');
        $this->postJson($ruta, $edicion)->assertOk()->assertJsonPath('data.revision', 2);
        $this->postJson($ruta, array_replace($edicion, ['operation_id' => (string) Str::uuid()]))->assertConflict();

        $anulacion = ['operation_id' => (string) Str::uuid(), 'motivo' => 'Registro duplicado en el comprobante', 'revision' => 2];
        $this->postJson($ruta.'/anulacion', array_replace($anulacion, ['motivo' => ' ']))->assertUnprocessable();
        $this->postJson($ruta.'/anulacion', $anulacion)->assertOk()->assertJsonPath('data.estado', 'anulado')
            ->assertJsonPath('data.revision', 3);
        $this->postJson($ruta.'/anulacion', $anulacion)->assertOk()->assertJsonPath('data.revision', 3);
        $this->postJson($ruta, array_replace($edicion, ['operation_id' => (string) Str::uuid(), 'revision' => 3]))->assertConflict();
        $this->getJson(self::RUTA.'/total')->assertOk()->assertExactJson(['data' => ['registrados_cop' => '0', 'anulados_cop' => '57']]);
        $this->deleteJson($ruta)->assertMethodNotAllowed();
        $this->assertDatabaseCount('gastos', 1);
        $this->assertDatabaseCount('auditoria_gastos', 3);
        $this->assertDatabaseHas('auditoria_gastos', [
            'gasto_id' => $id, 'accion' => 'anular', 'actor_id' => $actor->id, 'motivo' => $anulacion['motivo'],
        ]);
        $this->assertSame('5641654165', AuditoriaGasto::query()->where('accion', 'crear')->firstOrFail()->resultado['importe_cop']);
    }

    public function test_valida_entradas_y_conserva_exactitud_por_encima_de_bigint_en_la_suma(): void
    {
        $this->autenticar();
        foreach ([-1, '-1', 0, '0', '1e3', '1.0', '1.000', '1,000', ' 1 ', '1 000', 1.5, '9223372036854775808',
            '18446744073709551615', true, [], null, '', '001', '1,5', "1\n"] as $valor) {
            $this->postJson(self::RUTA, $this->entrada(['importe_cop' => $valor]))->assertUnprocessable()
                ->assertJsonValidationErrors('importe_cop');
        }
        foreach (['1e3', '1000.0', '9223372036854775808'] as $literal) {
            $entrada = json_encode($this->entrada(['importe_cop' => 'SUSTITUIR']), JSON_THROW_ON_ERROR);
            $this->call('POST', self::RUTA, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
                str_replace('"SUSTITUIR"', $literal, $entrada))
                ->assertUnprocessable()->assertJsonValidationErrors('importe_cop');
        }
        $this->postJson(self::RUTA, $this->entrada(['valor' => '1', 'moneda' => 'USD']))
            ->assertUnprocessable()->assertJsonValidationErrors(['valor', 'moneda']);
        $this->assertDatabaseCount('gastos', 0);
        $this->postJson(self::RUTA, $this->entrada(['importe_cop' => 1]))->assertCreated();
        $this->postJson(self::RUTA, $this->entrada(['importe_cop' => '9223372036854775807']))->assertCreated();
        $this->getJson(self::RUTA.'/total')->assertOk()->assertJsonPath('data.registrados_cop', '9223372036854775808');

        $this->expectException(QueryException::class);
        DB::table('gastos')->update(['importe_cop' => 0]);
    }

    public function test_los_totales_y_la_exportacion_suman_los_importes_en_cadenas(): void
    {
        $this->autenticar();
        foreach (['5641', '654', '165'] as $importe) {
            $this->postJson(self::RUTA, $this->entrada(['importe_cop' => $importe]))->assertCreated();
        }

        $this->getJson(self::RUTA.'/total')->assertOk()->assertJsonPath('data.registrados_cop', '6460');
        $this->getJson(self::RUTA.'/informe')->assertOk()
            ->assertJsonPath('totales.registrados_cop', '6460')->assertJsonCount(3, 'filas');
    }

    public function test_aplica_permisos_y_cierre_de_transicion(): void
    {
        $this->getJson(self::RUTA.'/total')->assertUnauthorized()->assertHeader('Cache-Control', 'no-store, private');
        $admin = $this->autenticar();
        $id = $this->postJson(self::RUTA, $this->entrada())->assertCreated()->json('data.id');
        foreach (['colaborador', 'institucion', 'graduando', 'finanzas', 'vendedor', 'inventario'] as $rol) {
            $this->autenticar($rol);
            $this->getJson(self::RUTA.'/total')->assertForbidden();
            $this->getJson(self::RUTA.'/'.$id)->assertForbidden();
            $this->postJson(self::RUTA, $this->entrada())->assertForbidden();
            $this->postJson(self::RUTA.'/'.$id.'/anulacion', ['motivo' => 'Cancelado'])->assertForbidden();
        }
        foreach ([['activa' => false], ['cambio_clave_pendiente' => true]] as $atributos) {
            $this->autenticar('administrador', $atributos);
            $this->getJson(self::RUTA)->assertForbidden();
        }
        $this->actingAs($admin);
        config(['gastos.habilitados' => false]);
        $this->getJson(self::RUTA.'/total')->assertServiceUnavailable();
        $this->assertDatabaseCount('gastos', 1);
    }

    public function test_relaciones_filtros_combinados_y_totales_independientes_de_la_pagina(): void
    {
        $admin = $this->autenticar();
        $evento = $this->evento($admin, 'Colegio QA');
        $otro = $this->evento($admin, 'Colegio alterno QA');
        $ceremonia = $evento->ceremonias()->create(['nombre' => 'Jornada QA', 'orden' => 1]);
        $this->postJson(self::RUTA, $this->entrada(['evento_id' => $otro->id, 'ceremonia_id' => $ceremonia->id]))
            ->assertUnprocessable()->assertJsonValidationErrors('ceremonia_id');
        $this->postJson(self::RUTA, $this->entrada(['institucion_id' => $evento->institucion_id]))
            ->assertUnprocessable()->assertJsonValidationErrors('institucion_id');
        $this->getJson(self::RUTA.'/opciones')->assertOk()->assertJsonFragment(['nombre' => $ceremonia->nombre]);
        foreach (range(1, 26) as $indice) {
            $alta = $this->postJson(self::RUTA, $this->entrada(['concepto' => 'Papelería QA '.$indice, 'importe_cop' => '100',
                'evento_id' => $evento->id, 'ceremonia_id' => $ceremonia->id]))->assertCreated()
                ->assertJsonPath('data.evento_id', $evento->id)->assertJsonPath('data.institucion.id', $evento->institucion_id);
        }
        $this->assertNull(Gasto::query()->findOrFail($alta->json('data.id'))->evento_id);
        $this->postJson(self::RUTA, $this->entrada(['importe_cop' => '5', 'evento_id' => $otro->id]))->assertCreated();
        $filtros = http_build_query(['buscar' => 'Papelería', 'desde' => '2026-11-01', 'hasta' => '2026-11-30',
            'institucion_id' => $evento->institucion_id, 'evento_id' => $evento->id, 'ceremonia_id' => $ceremonia->id,
            'categoria' => 'Insumos', 'estado' => 'registrado']);
        $this->getJson(self::RUTA.'?'.$filtros)->assertOk()->assertJsonCount(25, 'data')->assertJsonPath('ultima_pagina', 2);
        $this->getJson(self::RUTA.'?'.$filtros.'&page=2')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('general.registrados_cop', '2605')->assertJsonPath('filtrado.registrados_cop', '2600');
        $this->getJson(self::RUTA.'/total?'.$filtros)->assertOk()->assertJsonPath('data.registrados_cop', '2600');
        $this->getJson(self::RUTA.'?buscar='.$alta->json('data.id'))->assertOk()->assertJsonCount(1, 'data');
        $this->getJson(self::RUTA.'?buscar=%25')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::RUTA.'?desde=2026-11-30&hasta=2026-11-01')->assertUnprocessable();

        $this->expectException(QueryException::class);
        DB::table('gastos')->where('id', $alta->json('data.id'))->update(['evento_id' => $otro->id]);
    }

    private function autenticar(string $codigo = 'administrador', array $atributos = []): User
    {
        $actor = User::factory()->create($atributos);
        $actor->roles()->attach(Rol::query()->where('codigo', $codigo)->firstOrFail());
        $this->actingAs($actor->refresh(), 'web');

        return $actor;
    }

    private function entrada(array $cambios = []): array
    {
        return $cambios + ['operation_id' => (string) Str::uuid(), 'concepto' => 'Impresiones QA',
            'categoria' => 'Insumos', 'fecha' => '2026-11-28', 'importe_cop' => '27'];
    }

    private function evento(User $admin, string $nombre): Evento
    {
        $institucion = Institucion::query()->create(['nombre' => $nombre, 'tipo' => 'colegio']);
        $evento = new Evento(['fecha' => '2026-11-28']);
        $evento->forceFill(['institucion_id' => $institucion->id, 'actor_id' => $admin->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('a', 64)])->saveOrFail();

        return $evento;
    }
}
