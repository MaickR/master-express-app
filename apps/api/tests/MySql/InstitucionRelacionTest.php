<?php

namespace Tests\MySql;

use App\Models\Registro;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\DB;

/** Etapa 5: una sola ceremonia y un solo graduando para todos los roles, y cada quien ve solo lo suyo. */
class InstitucionRelacionTest extends CasoMySql
{
    use EscenarioInstitucion;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(PreventRequestForgery::class);
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
    }

    public function test_lo_que_sube_la_institucion_lo_leen_los_demas_roles_y_un_cambio_de_fecha_llega_a_todos(): void
    {
        $admin = $this->cuenta('administrador');
        [$vendedor, $sinPermiso, $taller, $estudiante] = [$this->cuenta('vendedor', atributos: ['name' => 'VENDEDOR-INTERNO']), $this->cuenta('vendedor'), $this->cuenta('inventario'), $this->cuenta('graduando')];
        $universidad = $this->institucion('Universidad Ficticia', '900123456', tipo: 'universidad');
        $rosa = $this->representante($universidad);
        $evento = $this->programar($admin, $universidad);
        $ceremonia = $evento->ceremonias[0]->id;
        $portal = '/api/mi-institucion/'.$universidad->id.'/';
        $subir = fn (array $filas) => $this->como($rosa)->postJson($portal.'ceremonias/'.$ceremonia.'/listado', ['filas' => $filas, 'autorizacion' => true, 'operation_id' => $this->uuid()])->assertOk();

        // Autorizar antes de que exista el listado alcanza: nadie asigna persona por persona.
        $this->como($admin)->postJson('/api/comercial/asignaciones/ceremonias', ['ceremonia_id' => $ceremonia, 'cambios' => [['vendedor_id' => $vendedor->id, 'asignar' => true]]])->assertOk();
        $this->postJson('/api/administracion/taller/concesiones', ['cuenta_id' => $taller->id, 'ceremonias' => [$ceremonia]])->assertOk();
        $subir([
            ['nombres' => 'María', 'apellidos' => 'Ñáñez', 'tipo_documento' => 'CC', 'numero_documento' => '1001', 'programa' => 'Enfermería', 'correo' => 'privado@example.invalid'],
            ['nombres' => 'Luis', 'apellidos' => 'Peña', 'programa' => 'Derecho'],
        ]);

        // Vendedor: los ve, y puede venderle a quien la institución inscribió sin documento.
        $this->como($vendedor)->getJson('/api/comercial/inscripciones?ceremonia_id='.$ceremonia)->assertOk()->assertJsonPath('total', 2);
        $this->como($sinPermiso)->getJson('/api/comercial/inscripciones?ceremonia_id='.$ceremonia)->assertOk()->assertJsonPath('total', 0);
        $luis = Registro::query()->whereHas('graduando', fn ($filas) => $filas->whereNull('numero_documento'))->sole();
        $paquete = DB::table('paquetes')->insertGetId(['nombre' => 'PAQUETE-INTERNO', 'referencia' => 'REL-01', 'descripcion' => 'Prueba', 'precio' => 100000, 'componentes' => json_encode([['tipo' => 'producto', 'nombre' => 'Retrato', 'cantidad' => 1]]), 'activo' => true, 'revision' => 1, 'creado_por' => $admin->id]);
        $venta = $this->como($vendedor)->postJson('/api/comercial/ventas', ['operation_id' => $this->uuid(), 'registro_id' => $luis->id, 'paquete_id' => $paquete, 'revision_paquete' => 1])->assertCreated()->json('venta_id');
        $this->postJson('/api/comercial/ventas/'.$venta.'/abonos', ['operation_id' => $this->uuid(), 'importe_cop' => '73519', 'serie' => 'RECIBO', 'referencia_fisica' => 'INTERNA-1', 'medio' => 'efectivo'])->assertCreated();
        $this->postJson('/api/comercial/inscripciones/alta-operativa', ['operation_id' => $this->uuid(), 'ceremonia_id' => $ceremonia, 'nombres' => 'Pedro', 'apellidos' => 'Tardío', 'tipo_documento' => 'CC', 'numero_documento' => '1003'])->assertOk();

        // Taller y Administración cuentan a las mismas personas; lo esperado no se suma.
        $deTaller = $this->como($taller)->withHeader('X-ME-Contrato', 'taller')->getJson('/api/taller/ceremonias/'.$ceremonia)->assertOk()->json();
        $this->assertStringContainsString($evento->fecha->toDateString(), json_encode($deTaller));
        $this->como($admin)->getJson('/api/registros?ceremonia_id='.$ceremonia)->assertOk()->assertJsonCount(3, 'data');

        // Graduando: Administración une su cuenta con la ficha que creó la universidad.
        $maria = Registro::query()->whereHas('graduando', fn ($filas) => $filas->where('numero_documento', '1001'))->sole();
        $this->postJson('/api/administracion/vinculos-graduandos', ['graduando_id' => $maria->graduando_id, 'cuenta_id' => $estudiante->id])->assertCreated();
        $this->como($estudiante)->getJson('/api/registros/'.$maria->id)->assertOk()->assertJsonPath('data.programa_academico', 'Enfermería');
        $this->getJson('/api/registros/'.$luis->id)->assertNotFound();

        // La institución sabe quién agregó a cada persona, no quién vendió ni cuánto.
        $filas = $this->como($rosa)->getJson($portal.'graduandos')->assertOk()->assertJsonPath('total', 3)->json('data');
        $this->assertSame(['Luis Peña' => 'institucion', 'María Ñáñez' => 'institucion', 'Pedro Tardío' => 'master_express'], array_column($filas, 'agregado_por', 'nombre'));
        $this->postJson($portal.'graduandos/'.$luis->id.'/retiro')->assertConflict()->assertJsonPath('codigo', 'retiro_por_solicitud');
        $retiro = $this->postJson($portal.'solicitudes', ['tipo' => 'retiro', 'datos' => ['registro_id' => $luis->id, 'mensaje' => 'Aplazó el semestre'], 'operation_id' => $this->uuid()])->assertCreated()->json('data.id');
        $this->assertStringContainsString('ventas', $this->como($admin)->postJson('/api/administracion/peticiones/'.$retiro.'/aprobacion', ['operation_id' => $this->uuid()])->assertConflict()->json('message'));

        // Cambio de fecha: hasta aprobarlo nadie ve la nueva; después la ven todos.
        $lectores = [
            [$rosa, $portal.'graduaciones/'.$evento->id], [$admin, '/api/eventos/'.$evento->id], [$vendedor, '/api/comercial/ceremonias/'.$ceremonia],
            [$taller, '/api/taller/ceremonias/'.$ceremonia], [$estudiante, '/api/registros/'.$maria->id],
        ];
        $nueva = $this->dia(75);
        $cambio = $this->como($rosa)->postJson($portal.'solicitudes', ['tipo' => 'cambio', 'operation_id' => $this->uuid(), 'datos' => ['evento_id' => $evento->id, 'evento_revision' => $evento->revision, 'fecha' => $nueva]])->assertCreated()->json('data');
        foreach (array_slice($lectores, 1) as [$cuenta, $ruta]) {
            $this->assertStringNotContainsString($nueva, $this->como($cuenta)->getJson($ruta)->assertOk()->content(), $ruta);
        }
        $this->como($admin)->getJson('/api/administracion/peticiones/'.$cambio['id'])->assertOk()->assertJsonPath('data.impacto.inscritos', 3)->assertJsonPath('data.impacto.ventas', 1);
        $this->postJson('/api/administracion/peticiones/'.$cambio['id'].'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => [
            'revision' => $evento->revision, 'fecha' => $nueva, 'lugar' => $evento->lugar,
            'ceremonias' => $evento->ceremonias->map(fn ($fila): array => ['id' => $fila->id, 'nombre' => $fila->nombre, 'hora' => substr($fila->hora, 0, 5)])->all(),
        ]])->assertOk();
        foreach ($lectores as [$cuenta, $ruta]) {
            $this->assertStringContainsString($nueva, $this->como($cuenta)->getJson($ruta)->assertOk()->content(), $ruta);
        }

        // Ninguna respuesta a la institución trae notas, dinero, prendas, vendedor ni datos personales completos.
        foreach (['inicio', 'graduaciones', 'graduaciones/'.$evento->id, 'graduandos', 'graduandos/informe', 'solicitudes', 'solicitudes/'.$cambio['id'], 'solicitudes/'.$retiro, 'datos'] as $ruta) {
            $cuerpo = $this->como($rosa)->getJson($portal.$ruta)->assertOk()->content();
            foreach (['RESPONSABLE-INTERNO', 'NOTA-INTERNA', 'VENDEDOR-INTERNO', 'PAQUETE-INTERNO', '73519', 'RECIBO', 'privado@example.invalid', '1003', 'venta', 'saldo', 'abono', 'prenda', 'taller'] as $prohibido) {
                $this->assertStringNotContainsStringIgnoringCase($prohibido, $cuerpo, $ruta.' trae '.$prohibido);
            }
        }

        // Suspender corta el siguiente clic, también la descarga y la escritura.
        $this->como($admin)->postJson('/api/administracion/instituciones/representantes/'.$this->vinculoDe($rosa)->id.'/suspension', ['motivo' => 'Ya no trabaja allí.'])->assertOk();
        foreach (['inicio', 'graduandos', 'graduandos/informe', 'graduaciones/'.$evento->id] as $ruta) {
            $this->como($rosa)->getJson($portal.$ruta)->assertForbidden();
        }
        $this->assertDatabaseHas('registros', ['id' => $maria->id]);
    }
}
