<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Institucion;
use App\Models\Peticion;
use App\Models\User;
use App\Models\VinculoInstitucional;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

/** Etapa 2: borrador, envío, respuesta, retiro y decisión, desde los dos lados y con los accesos denegados. */
class InstitucionSolicitudesTest extends CasoMySql
{
    use EscenarioInstitucion;

    private const string BANDEJA = '/api/administracion/peticiones';

    private User $admin;

    private Institucion $colegio;

    private User $marta;

    protected function setUp(): void
    {
        parent::setUp();
        config(['queue.connections.database.connection' => 'mysql_pruebas', 'mail.default' => 'array']);
        $this->withoutMiddleware(PreventRequestForgery::class);
        $this->admin = $this->cuenta('administrador');
        $this->colegio = $this->institucion('Colegio San Ficticio', '900123456', ['Sede Centro', 'Sede Norte']);
        $this->marta = $this->representante($this->colegio);
    }

    private function base(?Institucion $institucion = null): string
    {
        return '/api/mi-institucion/'.($institucion ?? $this->colegio)->id.'/solicitudes';
    }

    private function graduacion(array $cambios = []): array
    {
        return $cambios + ['sede_id' => $this->colegio->sedes[1]->id, 'fecha' => $this->dia(60), 'lugar' => 'Auditorio Central',
            'ceremonias' => [['nombre' => 'Mañana', 'hora' => '09:00', 'graduandos_previstos' => 60, 'programas_previstos' => '11 A y 11 B'], ['graduandos_previstos' => 36, 'servicios' => ['fotografia', 'otro'], 'servicio_otro' => 'Pantalla gigante']],
            'servicios' => ['togas', 'otro'], 'servicio_otro' => 'Sonido', 'contacto_nombre' => 'Marta Ficticia', 'contacto_celular' => '300 000 0000'];
    }

    private function pedir(string $tipo, array $datos, ?User $quien = null, array $mas = []): array
    {
        return $this->como($quien ?? $this->marta)->postJson($this->base(), $mas + ['tipo' => $tipo, 'datos' => $datos, 'operation_id' => $this->uuid()])
            ->assertCreated()->json('data');
    }

    private function programa(array $cambios = []): array
    {
        return $cambios + ['sede_id' => $this->colegio->sedes[1]->id, 'fecha' => $this->dia(60), 'lugar' => 'Auditorio Central', 'numero_ceremonias' => 2,
            'ceremonias' => [['nombre' => 'Mañana', 'hora' => '09:00', 'graduandos_previstos' => 60, 'programas_previstos' => '11 A y 11 B', 'responsable' => 'RESPONSABLE-INTERNO', 'observaciones' => 'NOTA-INTERNA'],
                ['nombre' => 'Tarde', 'hora' => '14:00', 'graduandos_previstos' => 36]]];
    }

    private function correo(): ?string
    {
        $transporte = Mail::mailer()->getSymfonyTransport();
        $transporte->flush();
        Artisan::call('queue:work', ['connection' => 'database', '--queue' => 'registro-institucion', '--stop-when-empty' => true]);

        return $transporte->messages()->last()?->getOriginalMessage()->getTextBody();
    }

    public function test_pedir_preguntar_responder_y_aprobar_crea_una_sola_graduacion(): void
    {
        // Borrador: lo ve quien lo escribe, y no llega a Administración.
        $borrador = $this->pedir('graduacion', ['fecha' => $this->dia(60)], mas: ['borrador' => true]);
        $this->assertSame('borrador', $borrador['estado']);
        $otra = $this->representante($this->colegio);
        $this->como($otra)->getJson($this->base().'/'.$borrador['id'])->assertNotFound();
        $this->como($this->admin)->getJson(self::BANDEJA.'/'.$borrador['id'])->assertNotFound();
        $ruta = $this->base().'/'.$borrador['id'];
        $this->como($this->marta)->postJson($ruta, ['revision' => 1, 'datos' => ['fecha' => $this->dia(61)]])->assertOk()->assertJsonPath('data.revision', 2);
        $this->postJson($ruta, ['revision' => 1, 'datos' => ['fecha' => $this->dia(62)]])->assertConflict();
        $this->postJson($ruta.'/envio', ['revision' => 2, 'datos' => ['fecha' => $this->dia(61)]])->assertUnprocessable()
            ->assertJsonValidationErrors(['datos.sede_id', 'datos.ceremonias', 'datos.contacto_nombre']);

        foreach ([['fecha_alterna' => $this->dia(67)], ['ceremonias' => [['graduandos_previstos' => -5]]], ['contacto_celular' => '30000000001'],
            ['ceremonias' => [['graduandos_previstos' => 5, 'servicios' => ['drones']]]], ['ceremonias' => [['graduandos_previstos' => 5, 'servicios' => ['togas', 'togas']]]]] as $malo) {
            $this->postJson($ruta.'/envio', ['revision' => 2, 'datos' => $this->graduacion($malo)])->assertUnprocessable();
        }

        // Enviar dos veces lo mismo deja una; otro contenido ya no entra.
        $envio = ['revision' => 2, 'datos' => $this->graduacion()];
        $this->postJson($ruta.'/envio', $envio)->assertOk()->assertJsonPath('data.estado', 'en_revision')->assertJsonPath('data.sede', 'Sede Norte');
        $this->postJson($ruta.'/envio', $envio)->assertOk()->assertJsonPath('data.estado', 'en_revision');
        $this->postJson($ruta.'/envio', ['revision' => 2, 'datos' => $this->graduacion(['lugar' => 'Otro'])])->assertConflict();
        $this->assertSame(1, Peticion::query()->count());
        $this->assertSame(0, Evento::query()->count(), 'Enviar no aparta la fecha.');

        // Administración pregunta; la institución responde.
        $bandeja = self::BANDEJA.'/'.$borrador['id'];
        $this->como($this->admin)->getJson(self::BANDEJA)->assertOk()->assertJsonPath('total', 1)->assertJsonPath('conteos.por_decidir', 1);
        $pregunta = ['texto' => '¿A qué hora es la segunda ceremonia?', 'operation_id' => $this->uuid()];
        $this->postJson($bandeja.'/pregunta', $pregunta)->assertOk()->assertJsonPath('data.estado', 'falta_dato');
        $this->postJson($bandeja.'/pregunta', $pregunta)->assertOk()->assertJsonCount(1, 'data.mensajes');
        $this->assertStringContainsString('segunda ceremonia', $this->correo());
        $vista = $this->como($this->marta)->getJson($ruta)->assertOk()->assertJsonPath('data.mensajes.0.autor', 'Master Express');
        $this->assertStringNotContainsString($this->admin->name, $vista->content());
        $this->getJson($this->base().'?vista=responder')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('conteos.responder', 1);
        $respuesta = ['texto' => 'A las dos de la tarde.', 'operation_id' => $this->uuid()];
        $this->postJson($ruta.'/respuesta', $respuesta)->assertOk()->assertJsonPath('data.estado', 'en_revision');
        $this->postJson($ruta.'/respuesta', $respuesta)->assertOk()->assertJsonCount(2, 'data.mensajes');

        // Aprobar usa ProgramarEvento y repetir la misma decisión no crea otra.
        $decision = ['operation_id' => $this->uuid(), 'mensaje' => 'Nos vemos ese día.', 'evento' => $this->programa()];
        $evento = $this->como($this->admin)->postJson($bandeja.'/aprobacion', $decision)->assertOk()->assertJsonPath('data.estado', 'aprobada')->json('data.evento_id');
        $this->postJson($bandeja.'/aprobacion', $decision)->assertOk()->assertJsonPath('data.evento_id', $evento);
        $this->postJson($bandeja.'/aprobacion', ['operation_id' => $this->uuid()] + $decision)->assertConflict();
        $this->postJson($bandeja.'/rechazo', ['operation_id' => $this->uuid(), 'motivo' => 'Ya no se puede.'])->assertConflict();
        $this->assertSame(1, Evento::query()->count());
        $this->getJson('/api/eventos/'.$evento)->assertOk()->assertJsonPath('data.peticion.id', $borrador['id'])
            ->assertJsonPath('data.ceremonias.0.programas_previstos', '11 A y 11 B')->assertJsonPath('data.ceremonias.1.hora', '14:00:00')
            // Los servicios del día y el cambio de una ceremonia se conservan al aprobar.
            ->assertJsonPath('data.servicios', ['togas', 'otro'])->assertJsonPath('data.servicio_otro', 'Sonido')
            ->assertJsonPath('data.ceremonias.0.servicios', null)->assertJsonPath('data.ceremonias.1.servicios', ['fotografia', 'otro'])->assertJsonPath('data.ceremonias.1.servicio_otro', 'Pantalla gigante');
        $this->assertStringContainsString('Nos vemos ese día.', $this->correo());
        $this->como($this->marta)->getJson(substr($this->base(), 0, -strlen('solicitudes')).'graduaciones/'.$evento)->assertOk()
            ->assertJsonPath('data.servicios', ['togas', 'otro'])->assertJsonPath('data.ceremonias.1.servicio_otro', 'Pantalla gigante');
        $final = $this->como($this->marta)->getJson($ruta)->assertOk()->assertJsonPath('data.respuesta', 'Nos vemos ese día.');
        $this->assertStringNotContainsString('INTERN', $final->content());
        $this->postJson($ruta.'/retiro')->assertConflict();
        $this->postJson($ruta.'/respuesta', ['texto' => 'Gracias', 'operation_id' => $this->uuid()])->assertConflict();
        $this->assertSame(['creada', 'pedida'], DB::table('movimientos_graduacion')->orderBy('id')->pluck('accion')->all());
    }

    public function test_una_graduacion_que_ya_existe_se_une_y_no_se_repite(): void
    {
        $evento = $this->programar($this->admin, $this->colegio, $this->colegio->sedes[1], ['fecha' => $this->dia(60)]);
        $ajena = $this->programar($this->admin, $this->institucion('Colegio Ajeno', '800123456'), cambios: ['fecha' => $this->dia(60)]);
        $id = $this->pedir('graduacion', $this->graduacion())['id'];
        $ruta = self::BANDEJA.'/'.$id;
        $this->como($this->admin)->getJson($ruta)->assertOk()->assertJsonCount(2, 'data.ese_dia')
            ->assertJsonPath('data.ese_dia.0.misma_institucion', true)->assertJsonPath('data.ese_dia.1.misma_institucion', false);
        $this->postJson($ruta.'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => $this->programa()])->assertConflict()->assertJsonPath('codigo', 'graduacion_repetida');
        $this->postJson($ruta.'/aprobacion', ['operation_id' => $this->uuid(), 'unir_a' => $ajena->id])->assertNotFound();
        $this->assertSame('en_revision', Peticion::query()->sole()->estado);
        $this->postJson($ruta.'/aprobacion', ['operation_id' => $this->uuid(), 'unir_a' => $evento->id])->assertOk()->assertJsonPath('data.evento_id', $evento->id);
        $this->assertSame(1, Evento::query()->where('institucion_id', $this->colegio->id)->count());
        $this->assertNull($evento->refresh()->peticion_id, 'La creó Master Express, aunque también la pidieran.');
    }

    public function test_un_cambio_a_la_vez_y_la_aprobacion_se_detiene_si_la_graduacion_cambio(): void
    {
        $evento = $this->programar($this->admin, $this->colegio, $this->colegio->sedes[1], ['fecha' => $this->dia(60)]);
        $cambio = ['evento_id' => $evento->id, 'evento_revision' => 1, 'fecha' => $this->dia(70), 'mensaje' => 'El auditorio está ocupado.'];
        $this->como($this->marta)->postJson($this->base(), ['tipo' => 'cambio', 'operation_id' => $this->uuid(), 'datos' => ['evento_id' => $evento->id, 'evento_revision' => 1]])
            ->assertUnprocessable();
        $peticion = $this->pedir('cambio', $cambio);
        $this->assertSame([$this->dia(60), $this->dia(70)], [$peticion['datos']['cambios'][0]['antes'], $peticion['datos']['cambios'][0]['despues']]);
        $this->assertSame($this->dia(60), $evento->refresh()->fecha->toDateString(), 'La graduación sigue igual hasta que respondan.');
        foreach (['cambio' => $cambio, 'cancelacion' => ['evento_id' => $evento->id, 'mensaje' => 'Ya no va.']] as $tipo => $datos) {
            $this->postJson($this->base(), ['tipo' => $tipo, 'datos' => $datos, 'operation_id' => $this->uuid()])->assertConflict();
        }

        $ceremonias = $evento->ceremonias->map(fn ($fila) => ['id' => $fila->id, 'nombre' => $fila->nombre, 'hora' => '10:00'])->all();
        $this->como($this->admin)->postJson('/api/eventos/'.$evento->id, ['revision' => 1, 'fecha' => $this->dia(60), 'lugar' => 'Coliseo', 'ceremonias' => $ceremonias])->assertOk();
        $ruta = self::BANDEJA.'/'.$peticion['id'];
        $propuesta = ['fecha' => $this->dia(70), 'lugar' => 'Coliseo', 'ceremonias' => $ceremonias];
        $this->postJson($ruta.'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => ['revision' => 1] + $propuesta])->assertConflict()->assertJsonPath('codigo', 'graduacion_cambio');
        $this->getJson($ruta)->assertOk()->assertJsonPath('data.cambio_desde_envio', true)->assertJsonPath('data.actual.lugar', 'Coliseo')->assertJsonPath('data.actual.revision', 2);
        $this->postJson($ruta.'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => ['revision' => 2] + $propuesta])->assertOk()->assertJsonPath('data.actual.fecha', $this->dia(70));

        // Cerrado el cambio, se puede pedir la cancelación. Rechazarla deja la graduación como estaba.
        $id = $this->pedir('cancelacion', ['evento_id' => $evento->id, 'mensaje' => 'Las familias no pueden.'])['id'];
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$id.'/rechazo', ['operation_id' => $this->uuid(), 'motivo' => 'Ya hay prendas listas.'])->assertOk();
        $this->assertNull($evento->refresh()->cancelado_en);
        $id = $this->pedir('cancelacion', ['evento_id' => $evento->id, 'mensaje' => 'Las familias no pueden.'])['id'];
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$id.'/aprobacion', ['operation_id' => $this->uuid(), 'revision' => 3])->assertOk();
        $this->assertNotNull($evento->refresh()->cancelado_en);
    }

    public function test_correccion_consulta_representante_y_retiro(): void
    {
        $id = $this->pedir('correccion', ['nit' => '900.123.457-5', 'ciudad' => 'Bogotá', 'mensaje' => 'El NIT quedó mal.'])['id'];
        $this->como($this->admin)->getJson(self::BANDEJA.'/'.$id)->assertOk()->assertJsonPath('data.antes.nit', '900.123.456-8')
            ->assertJsonPath('data.datos.nit', '900.123.457-5')->assertJsonMissingPath('data.datos.ciudad');
        $this->postJson(self::BANDEJA.'/'.$id.'/aprobacion', ['operation_id' => $this->uuid()])->assertOk();
        $this->assertSame('900123457', $this->colegio->refresh()->nit);

        $id = $this->pedir('consulta', ['mensaje' => '¿Las togas incluyen birrete?'])['id'];
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$id.'/aprobacion', ['operation_id' => $this->uuid()])->assertUnprocessable();
        $this->postJson(self::BANDEJA.'/'.$id.'/aprobacion', ['operation_id' => $this->uuid(), 'mensaje' => 'Sí, siempre.'])->assertOk();

        $propuesta = ['nombre' => 'Rosa Ficticia', 'email' => 'Rosa@example.invalid', 'nivel' => 'apoyo', 'sedes' => [$this->colegio->sedes[0]->id]];
        $id = $this->pedir('representante', $propuesta)['id'];
        $this->como($this->marta)->postJson($this->base(), ['tipo' => 'representante', 'datos' => $propuesta, 'operation_id' => $this->uuid()])->assertUnprocessable();
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$id.'/aprobacion', ['operation_id' => $this->uuid()])->assertUnprocessable();
        $this->postJson(self::BANDEJA.'/'.$id.'/aprobacion', ['operation_id' => $this->uuid(), 'comprobacion' => 'Llamé al teléfono publicado.'])->assertOk();
        $rosa = $this->vinculoDe(User::query()->where('email', 'rosa@example.invalid')->sole());
        $this->assertSame(['pendiente_activacion', 'apoyo'], [$rosa->estado, $rosa->nivel]);
        $this->assertSame('Llamé al teléfono publicado.', $rosa->solicitud->comprobacion);

        $ruta = $this->base().'/'.$this->pedir('graduacion', $this->graduacion())['id'];
        $this->postJson($ruta.'/retiro')->assertOk()->assertJsonPath('data.estado', 'retirada');
        $this->postJson($ruta.'/retiro')->assertOk();
        $borrador = $this->pedir('graduacion', ['lugar' => 'Patio'], mas: ['borrador' => true])['id'];
        $this->postJson($this->base().'/'.$borrador.'/retiro')->assertNoContent();
        $this->assertNull(Peticion::query()->find($borrador));
        $this->como($this->admin)->getJson('/api/administracion/actividad?modulo=instituciones')->assertOk()->assertJsonFragment(['accion' => 'peticion-aprobada']);
    }

    public function test_otra_institucion_otra_sede_apoyo_y_acceso_suspendido(): void
    {
        [$centro, $norte] = $this->colegio->sedes->all();
        $evento = $this->programar($this->admin, $this->colegio, $norte, ['fecha' => $this->dia(60)]);
        $peticion = $this->pedir('graduacion', $this->graduacion());
        $ajeno = $this->institucion('Universidad Ajena', '800123456', tipo: 'universidad');
        $intrusa = $this->representante($ajeno);
        $apoyo = $this->representante($this->colegio, 'apoyo', [$centro]);

        // Con el número de la otra institución en la dirección, o con la propia y una solicitud ajena.
        $this->como($intrusa)->getJson($this->base())->assertForbidden();
        $this->getJson($this->base().'/'.$peticion['id'])->assertForbidden();
        $this->getJson($this->base($ajeno).'/'.$peticion['id'])->assertNotFound();
        foreach (['respuesta' => ['texto' => 'Hola', 'operation_id' => $this->uuid()], 'retiro' => []] as $accion => $cuerpo) {
            $this->postJson($this->base($ajeno).'/'.$peticion['id'].'/'.$accion, $cuerpo)->assertNotFound();
        }
        $cancelar = ['tipo' => 'cancelacion', 'datos' => ['evento_id' => $evento->id, 'mensaje' => 'Ya no va.'], 'operation_id' => $this->uuid()];
        $this->postJson($this->base($ajeno), $cancelar)->assertNotFound();
        $this->postJson($this->base($ajeno), ['tipo' => 'graduacion', 'datos' => $this->graduacion(), 'operation_id' => $this->uuid()])->assertUnprocessable();
        $this->getJson(self::BANDEJA)->assertForbidden();
        $this->postJson(self::BANDEJA.'/'.$peticion['id'].'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => $this->programa()])->assertForbidden();

        // El Apoyo de Centro no ve lo de Norte, no pide cancelaciones ni agrega sedes o representantes.
        $this->como($apoyo)->getJson($this->base().'/'.$peticion['id'])->assertNotFound();
        $this->getJson($this->base())->assertOk()->assertJsonPath('total', 0);
        $this->postJson($this->base(), ['tipo' => 'graduacion', 'datos' => $this->graduacion(), 'operation_id' => $this->uuid()])->assertUnprocessable();
        $this->pedir('graduacion', $this->graduacion(['sede_id' => $centro->id]), $apoyo);
        $deCentro = $this->programar($this->admin, $this->colegio, $centro, ['fecha' => $this->dia(80)]);
        $this->como($apoyo)->postJson($this->base(), ['datos' => ['evento_id' => $deCentro->id, 'mensaje' => 'Ya no va.']] + $cancelar)->assertForbidden();
        $this->postJson('/api/mi-institucion/'.$this->colegio->id.'/sedes', ['nombre' => 'Sede Sur'])->assertForbidden();
        $this->como($this->marta)->postJson('/api/mi-institucion/'.$this->colegio->id.'/sedes', ['nombre' => 'Sede Sur'])->assertCreated();
        $this->postJson('/api/mi-institucion/'.$this->colegio->id.'/sedes', ['nombre' => 'SEDE SUR'])->assertConflict();

        // Suspendida: el siguiente clic ya no abre ni escribe.
        $vinculo = VinculoInstitucional::query()->where('user_id', $this->marta->id)->sole();
        $this->como($this->admin)->postJson('/api/administracion/instituciones/representantes/'.$vinculo->id.'/suspension', ['motivo' => 'Dejó el colegio.'])->assertOk();
        $this->como($this->marta)->getJson($this->base())->assertForbidden();
        $this->postJson($this->base().'/'.$peticion['id'].'/retiro')->assertForbidden();
        $this->postJson($this->base(), ['tipo' => 'consulta', 'datos' => ['mensaje' => 'Hola otra vez'], 'operation_id' => $this->uuid()])->assertForbidden();
    }

    /** @return list<string> «a quién: asunto», en orden */
    private function enviados(): array
    {
        $this->correo();

        return Mail::mailer()->getSymfonyTransport()->messages()
            ->map(fn ($enviado) => $enviado->getOriginalMessage()->getTo()[0]->getAddress().': '.$enviado->getOriginalMessage()->getSubject())->values()->all();
    }

    public function test_solo_salen_los_correos_acordados(): void
    {
        config(['instituciones.correo_avisos' => 'avisos@example.invalid']);
        $marta = $this->marta->email;
        $this->pedir('graduacion', ['lugar' => 'Patio'], mas: ['borrador' => true]);
        $this->pedir('consulta', ['mensaje' => '¿Las togas incluyen birrete?']);
        $this->assertSame([], $this->enviados(), 'Ni borradores ni consultas.');

        $nueva = $this->pedir('graduacion', $this->graduacion());
        $this->assertSame(['avisos@example.invalid: Graduación nueva por aprobar | MasterExpress', $marta.': Recibimos tu solicitud '.$nueva['numero'].' | MasterExpress'], $this->enviados());
        $texto = Mail::mailer()->getSymfonyTransport()->messages()->first()->getOriginalMessage()->getTextBody();
        $this->assertStringContainsString('Colegio San Ficticio', $texto);
        $this->assertDoesNotMatchRegularExpression('/\d{4}-\d{2}-\d{2}/', $texto);
        $this->assertStringContainsString(Evento::fechaLarga($this->dia(60)), $texto);
        $this->assertStringNotContainsString('300 000', $texto, 'El contacto se ve al entrar, no en el correo.');
        $this->assertSame([], $this->enviados(), 'Repetir la cola no los vuelve a enviar.');

        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$nueva['id'].'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => $this->programa()])->assertOk();
        $this->assertSame([$marta.': Aprobamos tu solicitud '.$nueva['numero'].' | MasterExpress'], $this->enviados());
        $evento = Evento::query()->sole();

        // Un cambio que no toca la fecha no avisa a Administración por correo. Uno de fecha y una cancelación, sí.
        $cambio = fn (array $datos): array => $this->pedir('cambio', $datos + ['evento_id' => $evento->id, 'evento_revision' => $evento->refresh()->revision, 'mensaje' => 'Por favor.']);
        $lugar = $cambio(['lugar' => 'Coliseo']);
        $this->assertSame([$marta.': Recibimos tu solicitud '.$lugar['numero'].' | MasterExpress'], $this->enviados());
        $this->postJson($this->base().'/'.$lugar['id'].'/retiro')->assertOk();
        $fecha = $cambio(['fecha' => $this->dia(65)]);
        $this->assertSame('avisos@example.invalid: Piden cambiar la fecha de una graduación | MasterExpress', $this->enviados()[0]);
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$fecha['id'].'/rechazo', ['operation_id' => $this->uuid(), 'motivo' => 'Ese día no podemos.'])->assertOk();
        $this->assertSame([$marta.': No aprobamos tu solicitud '.$fecha['numero'].' | MasterExpress'], $this->enviados());
        $this->pedir('cancelacion', ['evento_id' => $evento->id, 'mensaje' => 'Ya no va.']);
        $this->assertSame('avisos@example.invalid: Piden cancelar una graduación | MasterExpress', $this->enviados()[0]);

        // Las respuestas a consultas se leen en el portal.
        $consulta = Peticion::query()->where('tipo', 'consulta')->sole();
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$consulta->id.'/aprobacion', ['operation_id' => $this->uuid(), 'mensaje' => 'Sí, siempre.'])->assertOk()->assertJsonPath('data.aviso', null);
        $this->assertSame([], $this->enviados());
    }

    public function test_un_cambio_directo_de_administracion_avisa_una_vez_a_quien_corresponde(): void
    {
        [$centro, $norte] = $this->colegio->sedes->all();
        $evento = $this->programar($this->admin, $this->colegio, $norte, ['fecha' => $this->dia(60)]);
        $deNorte = $this->representante($this->colegio, 'apoyo', [$norte]);
        $this->representante($this->colegio, 'apoyo', [$centro]);
        $this->representante($this->institucion('Colegio Ajeno', '800123456'));
        $suspendida = $this->representante($this->colegio);
        VinculoInstitucional::query()->where('user_id', $suspendida->id)->update(['estado' => VinculoInstitucional::SUSPENDIDO]);
        $avisados = fn (string $asunto): array => collect([$this->marta->email, $deNorte->email])->map(fn (string $correo): string => $correo.': '.$asunto.' | MasterExpress')->sort()->values()->all();
        $enviados = fn (): array => collect($this->enviados())->sort()->values()->all();
        $texto = fn (): string => Mail::mailer()->getSymfonyTransport()->messages()->last()->getOriginalMessage()->getTextBody();
        $antes = $evento->programacion();
        $cambiar = function (array $cambios, array $deLaPrimera = []) use ($evento) {
            $ceremonias = $evento->refresh()->ceremonias()->get()->map(fn ($fila, int $indice) => ($indice === 0 ? $deLaPrimera : []) + ['id' => $fila->id, 'nombre' => $fila->nombre, 'hora' => $fila->hora === null ? null : substr($fila->hora, 0, 5)])->all();

            return $this->como($this->admin)->postJson('/api/eventos/'.$evento->id, $cambios + ['revision' => $evento->revision, 'fecha' => $evento->fecha->toDateString(), 'lugar' => $evento->lugar, 'ceremonias' => $ceremonias]);
        };

        // Nombre, cantidad, programas y notas no avisan.
        $cambiar(['observaciones' => 'NOTA-INTERNA', 'responsable' => 'RESPONSABLE-INTERNO'], ['nombre' => 'Primera', 'graduandos_previstos' => 45, 'programas_previstos' => '11 Z'])->assertOk();
        $this->assertSame([], $enviados());

        // Fecha, hora y lugar a la vez: un correo por persona, con lo de antes y lo de ahora.
        $cambiar(['fecha' => $this->dia(62), 'lugar' => 'Coliseo Nuevo'], ['hora' => '14:30'])->assertOk();
        $this->assertSame($avisados('Cambió una graduación'), $enviados());
        $cuerpo = $texto();
        foreach (['Fecha, antes: '.Evento::fechaLarga($this->dia(60)), 'Fecha, ahora: '.Evento::fechaLarga($this->dia(62)), 'Lugar, antes: '.($antes['lugar'] ?? 'Por definir'), 'Lugar, ahora: Coliseo Nuevo', 'Hora de «Primera», ahora: 2:30 p. m.'] as $esperado) {
            $this->assertStringContainsString($esperado, $cuerpo);
        }
        $this->assertDoesNotMatchRegularExpression('/\d{4}-\d{2}-\d{2}|INTERN|11 Z/', $cuerpo);
        $this->assertSame([], $enviados(), 'Repetir la cola no los vuelve a enviar.');
        $cambiar([])->assertOk();
        $cambiar(['fecha' => $this->dia(63), 'revision' => 1])->assertConflict();
        $this->como($this->marta)->postJson('/api/eventos/'.$evento->id.'/cancelacion')->assertForbidden();
        $this->assertSame([], $enviados(), 'Guardar igual, un choque o quien no tiene permiso no avisan.');

        // Lo que viene de una solicitud solo lleva su respuesta.
        $evento->refresh();
        $pedida = $this->pedir('cambio', ['evento_id' => $evento->id, 'evento_revision' => $evento->revision, 'fecha' => $this->dia(70), 'mensaje' => 'Por favor.']);
        $this->enviados();
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$pedida['id'].'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => ['revision' => $evento->revision, 'fecha' => $this->dia(70), 'lugar' => $evento->lugar,
            'ceremonias' => $evento->ceremonias()->get()->map(fn ($fila) => ['id' => $fila->id, 'nombre' => $fila->nombre, 'hora' => substr((string) $fila->hora, 0, 5) ?: null])->all()]])->assertOk();
        $this->assertSame([$this->marta->email.': Aprobamos tu solicitud '.$pedida['numero'].' | MasterExpress'], $enviados());

        // Cancelar directamente avisa una vez; repetirlo, no. Al perder el acceso ya no le llega.
        VinculoInstitucional::query()->where('user_id', $deNorte->id)->update(['estado' => VinculoInstitucional::SUSPENDIDO]);
        $this->como($this->admin)->postJson('/api/eventos/'.$evento->id.'/cancelacion')->assertOk();
        $this->assertSame([$this->marta->email.': Cancelamos una graduación | MasterExpress'], $enviados());
        $this->assertStringContainsString('Antes: Programada para el '.Evento::fechaLarga($this->dia(70)), $texto());
        $this->assertStringContainsString('Ahora: Cancelada', $texto());
        $this->postJson('/api/eventos/'.$evento->id.'/cancelacion')->assertOk();
        $this->assertSame([], $enviados());

        // Si la cancelación venía de una solicitud, tampoco se duplica.
        $otra = $this->programar($this->admin, $this->colegio, $norte, ['fecha' => $this->dia(80)]);
        $pedida = $this->pedir('cancelacion', ['evento_id' => $otra->id, 'mensaje' => 'Ya no va.']);
        $this->enviados();
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$pedida['id'].'/aprobacion', ['operation_id' => $this->uuid(), 'revision' => $otra->revision])->assertOk();
        $this->assertSame([$this->marta->email.': Aprobamos tu solicitud '.$pedida['numero'].' | MasterExpress'], $enviados());
    }

    public function test_una_ceremonia_guarda_servicios_propios_solo_si_son_distintos(): void
    {
        $id = $this->pedir('graduacion', $this->graduacion(['ceremonias' => [
            ['nombre' => 'Mañana', 'graduandos_previstos' => 60, 'servicios' => ['otro', 'togas'], 'servicio_otro' => ' sonido '],
            ['nombre' => 'Tarde', 'graduandos_previstos' => 36, 'servicios' => ['fotografia']],
        ]]))['id'];
        $guardadas = Peticion::query()->findOrFail($id)->datos['ceremonias'];
        $this->assertArrayNotHasKey('servicios', $guardadas[0], 'Lo mismo del día en otro orden no es algo distinto.');
        $this->assertArrayNotHasKey('servicio_otro', $guardadas[0]);
        $this->assertSame(['fotografia'], $guardadas[1]['servicios']);
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$id.'/aprobacion', ['operation_id' => $this->uuid(), 'evento' => $this->programa()])->assertOk();
        $this->assertSame([null, ['fotografia']], Evento::query()->sole()->ceremonias()->get()->pluck('servicios')->all());
    }

    public function test_la_decision_queda_aunque_el_correo_falle(): void
    {
        $id = $this->pedir('graduacion', $this->graduacion())['id'];
        $this->como($this->admin)->postJson(self::BANDEJA.'/'.$id.'/rechazo', ['operation_id' => $this->uuid(), 'motivo' => 'No manejamos eso.'])->assertOk();
        config(['mail.default' => 'smtp', 'mail.mailers.smtp.host' => 'inexistente.invalid']);
        Mail::purge();
        Artisan::call('queue:work', ['connection' => 'database', '--queue' => 'registro-institucion', '--stop-when-empty' => true]);
        $this->getJson(self::BANDEJA.'/'.$id)->assertOk()->assertJsonPath('data.aviso', 'fallido');
        $this->como($this->marta)->getJson($this->base().'/'.$id)->assertOk()->assertJsonPath('data.estado', 'no_aprobada')->assertJsonPath('data.respuesta', 'No manejamos eso.');
    }
}
