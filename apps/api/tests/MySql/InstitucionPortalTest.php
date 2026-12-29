<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Institucion;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\DB;

/** Etapa 3: qué ve la institución, qué no viaja nunca y hasta dónde llega cada representante. */
class InstitucionPortalTest extends CasoMySql
{
    use EscenarioInstitucion;

    private User $admin;

    private Institucion $universidad;

    private User $principal;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(PreventRequestForgery::class);
        $this->admin = $this->cuenta('administrador', atributos: ['name' => 'PERSONA-INTERNA']);
        $this->universidad = $this->institucion('Universidad Ficticia', '900123456', ['Sede Centro', 'Sede Norte'], 'universidad');
        $this->principal = $this->representante($this->universidad);
    }

    private function portal(string $ruta, ?Institucion $institucion = null): string
    {
        return '/api/mi-institucion/'.($institucion ?? $this->universidad)->id.'/'.$ruta;
    }

    private function inscribir(Evento $evento, int $ceremonia, array $datos): int
    {
        $persona = $this->como($this->admin)->postJson('/api/graduandos', $datos + ['nombre_completo' => 'Ana Ñáñez', 'correo' => 'correo-privado@example.invalid', 'telefono' => '3009998877', 'operation_id' => $this->uuid()])
            ->assertCreated()->json('data.id');

        return $this->postJson('/api/ceremonias/'.$evento->ceremonias[$ceremonia]->id.'/registros', ['evento_id' => $evento->id, 'graduando_id' => $persona, 'programa_academico' => 'Enfermería', 'operation_id' => $this->uuid()])
            ->assertCreated()->json('data.id');
    }

    public function test_inicio_dice_que_viene_que_falta_y_quien_debe_hacerlo(): void
    {
        $this->como($this->principal)->getJson($this->portal('inicio'))->assertOk()
            ->assertJsonPath('data.primera_vez', true)->assertJsonPath('data.proxima', null)->assertJsonPath('data.por_atender', []);
        [$centro, $norte] = $this->universidad->sedes->all();
        $cercana = $this->programar($this->admin, $this->universidad, $norte, ['fecha' => $this->dia(20)]);
        $this->programar($this->admin, $this->universidad, $centro, ['fecha' => $this->dia(40)]);
        $this->inscribir($cercana, 0, ['tipo_documento' => 'CC', 'numero_documento' => '1000200300']);
        $this->inscribir($cercana, 0, ['nombre_completo' => 'Luis Peña']);
        SolicitudInstitucional::query()->forceCreate(['estado' => 'pendiente', 'tipo' => 'universidad', 'razon_social' => 'La U', 'nit' => '900123456', 'sede_nombre' => 'X',
            'representante_nombre' => 'Otra Persona', 'email' => 'otra@example.invalid', 'telefono' => '3000000000', 'huella_solicitud' => str_repeat('a', 64)]);

        $inicio = $this->como($this->principal)->getJson($this->portal('inicio'))->assertOk()->json('data');
        $this->assertSame([$cercana->id, 2, 96, 1, ['09:00', '15:00']], [$inicio['proxima']['id'], $inicio['proxima']['inscritos'], $inicio['proxima']['esperados'], $inicio['proxima']['sin_documento'], $inicio['proxima']['horas']]);
        $this->assertSame(['ceremonias' => 4, 'graduandos' => 2, 'en_revision' => 0, 'por_atender' => 6], $inicio['cifras']);
        $this->assertSame(['subir', 'subir', 'documentos', 'subir', 'subir', 'representante'], array_column($inicio['por_atender'], 'tipo'));
        $this->assertFalse($inicio['primera_vez']);

        // El Apoyo del Centro ve solo lo del Centro y no recibe el aviso del registro nuevo.
        $apoyo = $this->representante($this->universidad, 'apoyo', [$centro]);
        $suyo = $this->como($apoyo)->getJson($this->portal('inicio'))->assertOk()->json('data');
        $this->assertSame([2, 0, ['subir', 'subir']], [$suyo['cifras']['ceremonias'], $suyo['cifras']['graduandos'], array_column($suyo['por_atender'], 'tipo')]);
    }

    public function test_graduaciones_por_vista_sede_ano_y_busqueda(): void
    {
        [$centro, $norte] = $this->universidad->sedes->all();
        $proxima = $this->programar($this->admin, $this->universidad, $norte, ['fecha' => $this->dia(20)]);
        $cancelada = $this->programar($this->admin, $this->universidad, $centro, ['fecha' => $this->dia(30), 'lugar' => 'Coliseo']);
        $this->postJson('/api/eventos/'.$cancelada->id.'/cancelacion')->assertOk();
        $pasada = $this->programar($this->admin, $this->universidad, $centro, ['fecha' => $this->dia(35)]);
        DB::table('eventos')->where('id', $pasada->id)->update(['fecha' => '2025-06-01']);

        $this->como($this->principal)->getJson($this->portal('graduaciones'))->assertOk()->assertJsonPath('data.0.id', $proxima->id)
            ->assertJsonPath('conteos', ['proximas' => 1, 'realizadas' => 1, 'canceladas' => 1])->assertJsonFragment(['anios' => [(int) substr($this->dia(20), 0, 4), 2025]]);
        $this->getJson($this->portal('graduaciones?vista=realizadas'))->assertOk()->assertJsonPath('data.0.id', $pasada->id)->assertJsonPath('data.0.estado', 'finalizado');
        $this->getJson($this->portal('graduaciones?vista=canceladas&buscar=coliseo'))->assertOk()->assertJsonPath('data.0.id', $cancelada->id);
        $this->getJson($this->portal('graduaciones?sede_id='.$centro->id))->assertOk()->assertJsonPath('total', 0);
        $this->getJson($this->portal('graduaciones?vista=realizadas&anio=2024'))->assertOk()->assertJsonPath('total', 0);
        $detalle = $this->getJson($this->portal('graduaciones/'.$cancelada->id))->assertOk()->json('data');
        $this->assertSame(['cancelada', 'creada'], array_column($detalle['movimientos'], 'accion'));
        $this->assertSame(['Master Express'], array_values(array_unique(array_column($detalle['movimientos'], 'quien'))));
    }

    public function test_ninguna_respuesta_trae_notas_internas_contacto_ventas_ni_prendas(): void
    {
        $evento = $this->programar($this->admin, $this->universidad);
        $registro = $this->inscribir($evento, 0, ['tipo_documento' => 'CC', 'numero_documento' => '1000200300']);
        $this->postJson('/api/eventos/'.$evento->id, ['revision' => 1, 'fecha' => $this->dia(33), 'lugar' => 'Teatro', 'responsable' => 'RESPONSABLE-INTERNO', 'observaciones' => 'NOTA-INTERNA'])->assertOk();
        $peticion = $this->como($this->principal)->postJson($this->portal('solicitudes'), ['tipo' => 'cambio', 'operation_id' => $this->uuid(),
            'datos' => ['evento_id' => $evento->id, 'evento_revision' => 2, 'lugar' => 'Auditorio']])->assertCreated()->json('data.id');
        foreach (['inicio', 'graduaciones', 'graduaciones/'.$evento->id, 'graduandos', 'datos', 'solicitudes', 'solicitudes/'.$peticion] as $ruta) {
            $cuerpo = $this->getJson($this->portal($ruta))->assertOk()->assertHeader('Cache-Control', 'no-store, private')->content();
            foreach (['INTERN', 'responsable', '"observaciones":"', 'correo-privado', '3009998877', '1000200300', 'venta', 'abono', 'pago', 'saldo', 'prenda', 'paquete', 'actor_id', 'operation_id', $this->admin->email] as $prohibido) {
                $this->assertStringNotContainsStringIgnoringCase($prohibido, $cuerpo, $ruta.' trae '.$prohibido);
            }
        }
        $this->getJson($this->portal('graduandos'))->assertOk()->assertJsonPath('data.0.id', $registro)->assertJsonPath('data.0.documento', ['tipo' => 'CC', 'terminacion' => '0300'])
            ->assertJsonPath('data.0.agregado_por', 'master_express')->assertJsonPath('data.0.programa', 'Enfermería');
        $this->getJson($this->portal('graduaciones/'.$evento->id))->assertOk()->assertJsonPath('data.cambio_abierto.id', $peticion)
            ->assertJsonPath('data.movimientos.0.accion', 'cambio_pedida')->assertJsonPath('data.movimientos.1.detalle.0.campo', 'fecha');
        // Buscar por el documento completo o el correo no revela a quién pertenece.
        foreach (['1000200300', 'correo-privado'] as $dato) {
            $this->getJson($this->portal('graduandos?buscar='.$dato))->assertOk()->assertJsonPath('total', 0);
        }
        $this->getJson($this->portal('graduandos?pendiente=documento'))->assertOk()->assertJsonPath('total', 0)->assertJsonPath('conteos.todos', 1);
        $this->getJson($this->portal('graduandos?programa=Enfermer%C3%ADa&evento_id='.$evento->id))->assertOk()->assertJsonPath('total', 1);
    }

    public function test_cada_sede_dice_que_viene_y_quien_la_lleva_y_solo_el_principal_la_renombra(): void
    {
        [$centro, $norte] = $this->universidad->sedes->all();
        $evento = $this->programar($this->admin, $this->universidad, $norte, ['fecha' => $this->dia(20)]);
        $this->programar($this->admin, $this->universidad, $norte, ['fecha' => $this->dia(50)]);
        $this->inscribir($evento, 0, ['tipo_documento' => 'CC', 'numero_documento' => '1000200300']);
        $apoyo = $this->representante($this->universidad, 'apoyo', [$norte]);
        $sedes = fn (): array => array_column($this->como($this->principal)->getJson($this->portal('datos'))->assertOk()->json('data.sedes'), null, 'id');
        $this->assertEquals(['id' => $norte->id, 'nombre' => 'Sede Norte', 'graduaciones' => 2, 'graduandos' => 1, 'proxima' => $this->dia(20), 'encargados' => [$apoyo->name]], $sedes()[$norte->id]);
        $this->assertSame([0, 0, null, [$this->principal->name]], array_values(array_slice($sedes()[$centro->id], 2)));

        $this->postJson($this->portal('sedes/'.$norte->id), ['nombre' => 'Sede Los Álamos'])->assertOk()->assertJsonPath('data.nombre', 'Sede Los Álamos');
        $this->postJson($this->portal('sedes/'.$norte->id), ['nombre' => 'SEDE CENTRO'])->assertConflict();
        $ajena = $this->institucion('Colegio Ajeno', '800197268')->sedes()->first();
        $this->postJson($this->portal('sedes/'.$ajena->id), ['nombre' => 'Mía'])->assertNotFound();
        $this->como($apoyo)->postJson($this->portal('sedes/'.$norte->id), ['nombre' => 'Otra'])->assertForbidden();

        $administrar = '/api/administracion/instituciones/'.$this->universidad->id.'/sedes/';
        $this->postJson($administrar.$centro->id, ['nombre' => 'Otra'])->assertForbidden();
        $this->como($this->admin)->postJson($administrar.$centro->id, ['nombre' => 'Sede Principal'])->assertOk()->assertJsonFragment(['nombre' => 'Sede Principal']);
        $this->postJson($administrar.$ajena->id, ['nombre' => 'Otra'])->assertNotFound();
        $this->getJson('/api/eventos/'.$evento->id)->assertOk()->assertJsonPath('data.sede.nombre', 'Sede Los Álamos');
    }

    public function test_cambiar_el_numero_en_la_direccion_no_abre_otra_institucion_ni_otra_sede(): void
    {
        [$centro, $norte] = $this->universidad->sedes->all();
        $delNorte = $this->programar($this->admin, $this->universidad, $norte);
        $ajena = $this->institucion('Colegio Ajeno', '800197268');
        $deOtra = $this->programar($this->admin, $ajena);
        $this->inscribir($delNorte, 0, ['tipo_documento' => 'CC', 'numero_documento' => '1000200300']);
        $apoyo = $this->representante($this->universidad, 'apoyo', [$centro]);

        $this->como($this->principal);
        foreach (['inicio', 'graduaciones', 'graduaciones/'.$deOtra->id, 'graduandos', 'datos', 'solicitudes'] as $ruta) {
            $this->getJson($this->portal($ruta, $ajena))->assertForbidden();
        }
        $inexistente = $this->getJson($this->portal('graduaciones/999999'))->assertNotFound()->content();
        $this->assertSame($inexistente, $this->getJson($this->portal('graduaciones/'.$deOtra->id))->assertNotFound()->content(), 'Lo ajeno y lo inexistente se responden igual.');
        $this->getJson($this->portal('graduandos?evento_id='.$deOtra->id))->assertOk()->assertJsonPath('total', 0);

        $this->como($apoyo)->getJson($this->portal('graduaciones'))->assertOk()->assertJsonPath('total', 0);
        $this->getJson($this->portal('graduaciones/'.$delNorte->id))->assertNotFound();
        $this->getJson($this->portal('graduaciones?sede_id='.$norte->id))->assertOk()->assertJsonPath('total', 0);
        $this->getJson($this->portal('graduandos?ceremonia_id='.$delNorte->ceremonias[0]->id))->assertOk()->assertJsonPath('total', 0);
        $this->getJson($this->portal('datos'))->assertOk()->assertJsonCount(1, 'data.sedes')->assertJsonPath('data.sedes.0.nombre', 'Sede Centro');
        $this->postJson($this->portal('sedes/'.$centro->id), ['nombre' => 'Sede Mía'])->assertForbidden();
        $this->getJson('/api/mi-institucion')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.nit', '900.123.456-8')->assertJsonPath('data.0.whatsapp', null);
    }
}
