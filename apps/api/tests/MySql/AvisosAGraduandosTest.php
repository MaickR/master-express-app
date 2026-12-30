<?php

namespace Tests\MySql;

use App\Jobs\EnviarAvisoAGraduando;
use App\Models\AvisoAGraduando;
use App\Models\Evento;
use App\Models\Registro;
use App\Models\User;
use App\Servicios\AvisosAGraduandos;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mailer\Envelope;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\Exception\UnexpectedResponseException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport;
use Symfony\Component\Mime\RawMessage;
use Throwable;

class AvisosAGraduandosTest extends CasoMySql
{
    use EscenarioFotos;

    private User $admin;

    private User $cuenta;

    private Registro $registro;

    private Evento $evento;

    protected function setUp(): void
    {
        parent::setUp();
        $this->almacenPropio();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'catalogo.habilitado' => true, 'auth.url_spa' => 'http://127.0.0.1:5173']);
        $this->travelTo(now('America/Bogota')->setTime(10, 0)->utc());
        $this->admin = $this->cuenta('administrador');
        $this->evento = $this->graduacion($this->admin);
        ['cuenta' => $this->cuenta, 'registro' => $this->registro] = $this->unida($this->admin, $this->evento);
    }

    public function test_fotos_listas_sale_una_vez_al_dia_y_lo_nuevo_espera_a_manana(): void
    {
        $this->pasada($this->evento);
        $venta = $this->comprar($this->registro, 3);
        $fotos = array_map(fn (int $n): int => $this->subir($this->admin, $this->registro->id, $this->foto($n)), [1, 2, 3]);
        $si = ['confirmo_cantidad' => true];
        $this->publicar($this->admin, $this->registro->id, $venta, [$fotos[0]], $si)->assertOk();
        $this->publicar($this->admin, $this->registro->id, $venta, [$fotos[1]], $si)->assertOk();
        $this->assertSame(1, AvisoAGraduando::query()->count());
        $this->correr();
        $this->assertCount(1, $this->correos());
        $this->assertStringContainsString('Tus fotos están listas', $this->correos()[0]);
        $this->assertStringContainsString('seccion=fotos', $this->correos()[0]);

        $this->publicar($this->admin, $this->registro->id, $venta, [$fotos[2]], $si)->assertOk();
        $this->correr();
        $this->assertCount(1, $this->correos());
        $this->travel(1)->days();
        $this->correr();
        $this->assertCount(2, $this->correos());
    }

    public function test_si_ya_las_vio_no_se_manda(): void
    {
        $this->pasada($this->evento);
        $una = $this->subir($this->admin, $this->registro->id, $this->foto(1));
        $this->publicar($this->admin, $this->registro->id, $this->comprar($this->registro, 1), [$una])->assertOk();
        $this->como($this->cuenta)->postJson('/api/mi-graduacion/fotos/vistas', ['fotos' => [$una]])->assertOk();
        $this->correr();
        $this->assertCount(0, $this->correos());
        $aviso = AvisoAGraduando::query()->sole();
        $this->assertSame('omitido', $aviso->estado);

        // Si había fallado y mientras tanto las vio, volver a avisar tampoco escribe y lo dice.
        $aviso->forceFill(['estado' => 'fallido', 'motivo' => 'rechazado'])->save();
        $this->como($this->admin)->postJson('/api/administracion/fotos/avisos/'.$aviso->id.'/reenvio')->assertOk()->assertJsonPath('data.en_cola', false);
        $this->correr();
        $this->assertCount(0, $this->correos());
        $this->assertSame('omitido', $aviso->refresh()->estado);
    }

    public function test_sin_cuenta_escribe_al_correo_del_listado_y_sin_correo_queda_a_la_vista(): void
    {
        $this->pasada($this->evento);
        foreach (['nueva@example.invalid', null] as $indice => $correo) {
            $fila = $this->inscribir($this->graduando(['numero_documento' => '55'.$indice, 'correo' => $correo]), $this->registro->ceremonia_id, $this->admin);
            $this->publicar($this->admin, $fila->id, $this->comprar($fila, 1), [$this->subir($this->admin, $fila->id, $this->foto($indice))])->assertOk();
        }
        $this->correr();
        $this->assertCount(1, $this->correos());
        $this->assertStringContainsString('/registro/graduando', $this->correos()[0]);
        $lista = $this->como($this->admin)->getJson('/api/administracion/fotos/avisos')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.motivo', 'sin_correo')->assertJsonPath('conteos.sin_avisar', 1);
        $fila->graduando->forceFill(['correo' => 'ahora@example.invalid'])->save();
        $this->postJson('/api/administracion/fotos/avisos/'.$lista->json('data.0.id').'/reenvio')->assertOk();
        $this->correr();
        $this->assertCount(2, $this->correos());
        $this->postJson('/api/administracion/fotos/avisos/'.$lista->json('data.0.id').'/reenvio')->assertConflict();
    }

    public function test_el_limite_diario_espera_y_sale_despues_sin_perderse(): void
    {
        $this->moverHora('10:00');
        $this->fallarCon(new UnexpectedResponseException('daily quota', 450));
        $this->correr();
        $aviso = AvisoAGraduando::query()->sole();
        $this->assertSame(['pendiente', 0], [$aviso->estado, $aviso->intentos]);
        $this->assertTrue($aviso->sale_en->isFuture());
        foreach (range(1, 30) as $hora) {
            $this->travel(90)->minutes();
            $this->correr();
        }
        $this->assertSame('pendiente', $aviso->refresh()->estado);
        $this->funcionar();
        $this->travel(90)->minutes();
        $this->correr();
        $this->assertSame('enviado', $aviso->refresh()->estado);
        $this->assertCount(1, $this->correos());
    }

    public function test_un_rechazo_definitivo_queda_como_no_se_pudo_avisar_y_no_se_repite(): void
    {
        $this->moverHora('10:00');
        $this->fallarCon(new UnexpectedResponseException('no existe', 550));
        $this->correr();
        $this->assertSame(['fallido', 'rechazado'], array_values(AvisoAGraduando::query()->sole()->only(['estado', 'motivo'])));
        $this->assertDatabaseHas('historial_comunicaciones', ['tipo' => 'ceremonia_cambiada', 'estado' => 'fallido']);
        // Un corte a mitad del envío pudo llegar: tampoco se repite solo.
        $this->moverHora('11:00');
        $this->fallarCon(new TransportException('Connection timed out'));
        $this->correr();
        $this->assertSame('sin_confirmar', AvisoAGraduando::query()->latest('id')->first()->motivo);
    }

    public function test_un_cambio_de_hora_avisa_solo_a_su_ceremonia_y_con_antes_y_ahora(): void
    {
        ['cuenta' => $tarde] = $this->enLaTarde();
        $this->moverHora('10:30');
        $this->correr();
        $this->assertCount(1, $this->correos());
        $texto = $this->correos()[0];
        foreach (['valentina@example.invalid', 'Cambió tu ceremonia', '9:00 a. m.', '10:30 a. m.', 'Ceremonia de la mañana'] as $parte) {
            $this->assertStringContainsString($parte, $texto);
        }
        $this->assertStringNotContainsString($tarde->email, $texto);
        $this->assertStringNotContainsString('RESPONSABLE-INTERNO', $texto);

        // La fecha es de todos; una nota interna, de nadie.
        $this->como($this->admin)->postJson("/api/eventos/{$this->evento->id}", ['revision' => $this->evento->refresh()->revision, 'fecha' => $this->dia(40)])->assertOk();
        $this->postJson("/api/eventos/{$this->evento->id}", ['revision' => $this->evento->refresh()->revision, 'observaciones' => 'Nota'])->assertOk();
        $this->correr();
        $this->assertCount(3, $this->correos());
    }

    public function test_si_vuelve_a_cambiar_antes_de_salir_solo_cuenta_lo_ultimo_y_la_cancelacion_avisa_a_todos(): void
    {
        $this->enLaTarde();
        $this->moverHora('10:30');
        $this->moverHora('11:00');
        $this->correr();
        $this->assertCount(1, $this->correos());
        $this->assertStringContainsString('11:00 a. m.', $this->correos()[0]);
        $this->moverHora('12:00');
        $this->como($this->admin)->postJson("/api/eventos/{$this->evento->id}/cancelacion")->assertOk();
        $this->correr();
        $this->assertCount(3, $this->correos());
        $this->assertStringContainsString('Tu ceremonia fue cancelada', $this->correos()[2]);
    }

    public function test_lo_que_se_quedo_sin_trabajador_se_recoge(): void
    {
        $this->moverHora('10:30');
        DB::table('jobs')->delete();
        $this->travel(31)->minutes();
        AvisosAGraduandos::recoger();
        $this->correr();
        $this->assertCount(1, $this->correos());
        AvisoAGraduando::query()->update(['estado' => 'enviando', 'updated_at' => now()->subHour()]);
        AvisosAGraduandos::recoger();
        $this->assertSame(['fallido', 'sin_confirmar'], array_values(AvisoAGraduando::query()->sole()->only(['estado', 'motivo'])));
    }

    /** @return array{cuenta: User, registro: Registro} */
    private function enLaTarde(): array
    {
        $fila = $this->unida($this->admin, $this->evento, '777', 'tarde@example.invalid');
        $fila['registro']->forceFill(['ceremonia_id' => $this->evento->ceremonias[1]->id])->save();

        return $fila;
    }

    private function moverHora(string $hora): void
    {
        $this->como($this->admin)->postJson("/api/eventos/{$this->evento->id}", ['revision' => $this->evento->refresh()->revision, 'ceremonias' => [['id' => $this->evento->ceremonias[0]->id, 'nombre' => $this->evento->ceremonias[0]->nombre, 'hora' => $hora]]])->assertOk();
    }

    /** Lo que haría el trabajador: los trabajos que ya se pueden tomar, una vez cada uno. */
    private function correr(): void
    {
        foreach (DB::table('jobs')->where('available_at', '<=', now()->timestamp)->orderBy('id')->get() as $fila) {
            DB::table('jobs')->where('id', $fila->id)->delete();
            $trabajo = unserialize(json_decode($fila->payload, true)['data']['command']);
            if ($trabajo instanceof EnviarAvisoAGraduando) {
                app()->call([$trabajo, 'handle']);
            }
        }
    }

    /** @return list<string> */
    private function correos(): array
    {
        return Mail::mailer('array')->getSymfonyTransport()->messages()
            ->filter(fn (SentMessage $uno): bool => ! str_contains($uno->getOriginalMessage()->getSubject(), 'graduación'))->map(fn (SentMessage $uno): string => $uno->getOriginalMessage()->getTo()[0]->getAddress().' '.$uno->getOriginalMessage()->getSubject().' '.$uno->getOriginalMessage()->getHtmlBody())
            ->pipe(fn (Collection $todos): array => $todos->values()->all());
    }

    private function fallarCon(Throwable $error): void
    {
        config(['mail.default' => 'smtp', 'mail.mailers.smtp.host' => '127.0.0.1']);
        Mail::mailer('smtp')->setSymfonyTransport(new class($error) extends EsmtpTransport
        {
            public function __construct(private readonly Throwable $error)
            {
                parent::__construct('127.0.0.1', 2525);
            }

            public function send(RawMessage $message, ?Envelope $envelope = null): ?SentMessage
            {
                throw $this->error;
            }
        });
    }

    private function funcionar(): void
    {
        config(['mail.default' => 'array']);
    }
}
