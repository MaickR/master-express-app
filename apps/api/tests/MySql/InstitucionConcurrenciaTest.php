<?php

namespace Tests\MySql;

use App\Actions\ProgramarEvento;
use App\Models\Rol;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/** Carreras reales del rol Institución: cada actor trabaja en su propio proceso y con su propia conexión. */
class InstitucionConcurrenciaTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        MySqlConcurrente::verificar();
        config(['app.key' => 'base64:'.base64_encode(random_bytes(32))]);
    }

    protected function tearDown(): void
    {
        // * Estas pruebas confirman de verdad: se vacía lo que crearon para no afectar a las demás clases.
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        foreach (DB::select("SELECT TABLE_NAME AS tabla FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'") as $fila) {
            if (! in_array($fila->tabla, ['migrations', 'roles'], true)) {
                DB::table($fila->tabla)->delete();
            }
        }
        DB::statement('SET FOREIGN_KEY_CHECKS=1');
        parent::tearDown();
    }

    public function test_dos_administradores_aprueban_el_mismo_registro_y_solo_decide_uno(): void
    {
        [$uno, $dos] = [$this->cuenta('administrador'), $this->cuenta('administrador')];
        $solicitud = $this->registro('rosa@example.invalid');
        $salidas = $this->competir('insert into `instituciones`',
            'app(App\Actions\DecidirSolicitudInstitucional::class)->aprobar($actor, $datos["solicitud"], ["comprobacion" => "Llamé al teléfono publicado."]);',
            [$uno, ['solicitud' => $solicitud]], [$dos, ['solicitud' => $solicitud]]);
        $this->assertSame(['bien', '409'], $salidas);
        $this->assertSame(1, DB::table('instituciones')->count());
        $this->assertSame(1, DB::table('vinculos_institucionales')->count());
        $this->assertSame($uno->id, (int) SolicitudInstitucional::query()->findOrFail($solicitud)->decidida_por);
    }

    public function test_dos_registros_con_el_mismo_nit_no_crean_dos_instituciones(): void
    {
        [$uno, $dos] = [$this->cuenta('administrador'), $this->cuenta('administrador')];
        $salidas = $this->competir('insert into `instituciones`',
            'app(App\Actions\DecidirSolicitudInstitucional::class)->aprobar($actor, $datos["solicitud"], ["comprobacion" => "Llamé al teléfono publicado."]);',
            [$uno, ['solicitud' => $this->registro('rosa@example.invalid')]], [$dos, ['solicitud' => $this->registro('marta@example.invalid')]]);
        // * MySQL puede deshacer al primero por un bloqueo mutuo; lo que importa es que gane uno solo.
        $this->assertEqualsCanonicalizing(['bien', '409'], $salidas);
        $this->assertSame(1, DB::table('instituciones')->where('nit', '900123456')->count());
        $this->assertSame(1, SolicitudInstitucional::query()->where('estado', 'pendiente')->count());
    }

    public function test_dos_administradores_aprueban_la_misma_graduacion_y_nace_una(): void
    {
        [$uno, $dos] = [$this->cuenta('administrador'), $this->cuenta('administrador')];
        [$institucion, $sede, $marta] = $this->colegio();
        $peticion = $this->peticion($institucion, $sede, $marta);
        $accion = 'app(App\Actions\DecidirPeticion::class)->aprobar($actor, $datos["peticion"], $datos);';
        $datos = fn (): array => ['peticion' => $peticion, 'operation_id' => (string) Str::uuid(), 'confirmar_repetida' => true, 'evento' => [
            'institucion_id' => $institucion, 'sede_id' => $sede, 'fecha' => now('America/Bogota')->addDays(40)->toDateString(), 'numero_ceremonias' => 1, 'operation_id' => (string) Str::uuid(),
        ]];
        $this->assertSame(['bien', '409'], $this->competir('insert into `eventos`', $accion, [$uno, $datos()], [$dos, $datos()]));
        $this->assertSame(1, DB::table('eventos')->count());
        $this->assertSame($uno->id, (int) DB::table('peticiones')->value('decidida_por'));
    }

    public function test_doble_envio_simultaneo_deja_una_sola_solicitud(): void
    {
        [$institucion, , $marta] = $this->colegio();
        $datos = ['institucion' => $institucion, 'operacion' => (string) Str::uuid()];
        $accion = 'app(App\Actions\PedirAMasterExpress::class)->crear($actor, $datos["institucion"], "consulta", ["mensaje" => "¿Hay togas?"], false, $datos["operacion"]);';
        $this->assertSame(['bien', 'bien'], $this->competir('insert into `peticiones`', $accion, [$marta, $datos], [$marta, $datos]));
        $this->assertSame(1, DB::table('peticiones')->count());
    }

    public function test_aprobar_y_retirar_a_la_vez_deja_un_solo_resultado(): void
    {
        [$institucion, $sede, $marta] = $this->colegio();
        $peticion = $this->peticion($institucion, $sede, $marta);
        $accion = 'isset($datos["retira"]) ? app(App\Actions\PedirAMasterExpress::class)->retirar($actor, $datos["institucion"], $datos["peticion"])
            : app(App\Actions\DecidirPeticion::class)->rechazar($actor, $datos["peticion"], ["motivo" => "No se puede.", "operation_id" => $datos["operacion"]]);';
        $datos = ['institucion' => $institucion, 'peticion' => $peticion, 'operacion' => (string) Str::uuid()];
        $this->assertSame(['bien', '409'], $this->competir('update `peticiones`', $accion, [$this->cuenta('administrador'), $datos], [$marta, $datos + ['retira' => true]]));
        $this->assertSame('no_aprobada', DB::table('peticiones')->value('estado'));
    }

    public function test_doble_envio_y_dos_personas_subiendo_el_mismo_listado_no_repiten_a_nadie(): void
    {
        [$institucion, $sede, $marta] = $this->colegio();
        [$uno, $dos] = $this->ceremonias($institucion, $sede, $marta);
        $accion = 'app(App\Actions\GestionarListado::class)->guardar($actor, $datos["institucion"], $datos["ceremonia"], $datos["filas"], $datos["operacion"]);';
        $filas = [['nombres' => 'Ana', 'apellidos' => 'Ruiz', 'tipo_documento' => 'TI', 'numero_documento' => '1001', 'programa' => '11 A']];
        $datos = ['institucion' => $institucion, 'ceremonia' => $uno, 'filas' => $filas, 'operacion' => (string) Str::uuid()];
        $this->assertSame(['bien', 'bien'], $this->competir('insert into `registros`', $accion, [$marta, $datos], [$marta, $datos]));
        $this->assertSame([1, 1, 1], [DB::table('graduandos')->count(), DB::table('registros')->count(), DB::table('cargas_listado')->count()]);

        // Otra carga distinta con la misma persona nueva, a la vez y en dos ceremonias: una sola ficha.
        $filas[0]['numero_documento'] = '1002';
        $filas[0]['nombres'] = 'Eva';
        $carga = fn (int $ceremonia): array => ['ceremonia' => $ceremonia, 'filas' => $filas, 'operacion' => (string) Str::uuid()] + $datos;
        $this->assertContains('bien', $this->competir('insert into `registros`', $accion, [$marta, $carga($uno)], [$marta, $carga($dos)]));
        $this->assertSame(1, DB::table('graduandos')->where('numero_documento', '1002')->count());
    }

    /** @return array<int, int> */
    private function ceremonias(int $institucion, int $sede, User $actor): array
    {
        $evento = app(ProgramarEvento::class)->ejecutar($this->cuenta('administrador'), [
            'institucion_id' => $institucion, 'sede_id' => $sede, 'fecha' => now('America/Bogota')->addDays(40)->toDateString(), 'numero_ceremonias' => 2, 'operation_id' => (string) Str::uuid(),
        ]);

        return DB::table('ceremonias')->where('evento_id', $evento->id)->orderBy('id')->pluck('id')->all();
    }

    /**
     * El primero se detiene justo antes de escribir; el segundo llega mientras tanto. Devuelve «bien» o el código HTTP de cada uno.
     *
     * @param  array{0: User, 1: array<string, mixed>}  $primero
     * @param  array{0: User, 1: array<string, mixed>}  $segundo
     * @return array<int, string>
     */
    private function competir(string $retener, string $accion, array $primero, array $segundo): array
    {
        $procesos = [];
        try {
            [$procesos[0], $entrada] = $this->proceso($accion, $primero, $retener);
            $this->assertTrue($procesos[0]->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'retenido')), $procesos[0]->getErrorOutput().$procesos[0]->getOutput());
            $procesos[1] = $this->proceso($accion, $segundo, '')[0];
            $this->assertTrue($procesos[1]->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'compitiendo')), $procesos[1]->getErrorOutput().$procesos[1]->getOutput());
            usleep(300000);
            $entrada->write("continuar\n");
            $entrada->close();
            $salidas = [];
            foreach ($procesos as $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput().$proceso->getOutput());
                $this->assertSame(1, preg_match('/resultado:(\w+)/', $proceso->getOutput(), $partes), $proceso->getOutput());
                $salidas[] = $partes[1];
            }

            return $salidas;
        } finally {
            foreach ($procesos as $proceso) {
                if ($proceso->isRunning()) {
                    $proceso->stop(0);
                }
            }
        }
    }

    /** @return array{0: Process, 1: InputStream} */
    private function proceso(string $accion, array $turno, string $retener): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $app['db']->setDefaultConnection('mysql_pruebas');
            config(['queue.connections.database.connection' => 'mysql_pruebas', 'auth.guards.sanctum.driver' => 'session']);
            [$cuenta, $datos, $retener] = json_decode(fgets(STDIN), true);
            $actor = App\Models\User::query()->findOrFail($cuenta);
            $app['db']->connection()->beforeExecuting(function (string $sql) use ($retener): void {
                static $avisado = false;
                if ($retener !== '' && ! $avisado && str_contains($sql, $retener)) {
                    $avisado = true;
                    fwrite(STDOUT, "retenido\n"); fflush(STDOUT);
                    if (trim((string) fgets(STDIN)) !== 'continuar') { throw new RuntimeException('Coordinación interrumpida.'); }
                }
                if ($retener === '' && ! $avisado && str_contains($sql, 'for update')) {
                    $avisado = true;
                    fwrite(STDOUT, "compitiendo\n"); fflush(STDOUT);
                }
            });
            try {
                ACCION
                $resultado = 'bien';
            } catch (Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) {
                $resultado = $error->getStatusCode();
            } catch (Illuminate\Http\Exceptions\HttpResponseException $error) {
                $resultado = $error->getResponse()->getStatusCode();
            }
            fwrite(STDOUT, 'resultado:'.$resultado.PHP_EOL);
            PHP;
        $entrada = new InputStream;
        $entrada->write(json_encode([$turno[0]->id, $turno[1], $retener])."\n");
        if ($retener === '') {
            $entrada->close();
        }
        $proceso = new Process([PHP_BINARY, '-r', str_replace('ACCION', $accion, $programa)], base_path(),
            ['CACHE_STORE' => 'array', 'MAIL_MAILER' => 'array'] + MySqlConcurrente::entornoHijo(), $entrada, 40);
        $proceso->start();

        return [$proceso, $entrada];
    }

    private function cuenta(string $rol): User
    {
        $cuenta = User::create(['name' => 'Concurrente '.$rol, 'email' => Str::uuid().'@example.invalid', 'password' => bin2hex(random_bytes(12))]);
        $cuenta->roles()->attach(Rol::where('codigo', $rol)->firstOrFail()->id);

        return $cuenta->refresh();
    }

    /** @return array{0: int, 1: int, 2: User} */
    private function colegio(): array
    {
        $marta = $this->cuenta('institucion');
        $marta->forceFill(['email_verified_at' => now()])->save();
        $institucion = DB::table('instituciones')->insertGetId(['nombre' => 'Colegio Concurrente', 'tipo' => 'colegio', 'nit' => '900123456']);
        $sede = DB::table('sedes')->insertGetId(['institucion_id' => $institucion, 'nombre' => 'Principal']);
        $solicitud = SolicitudInstitucional::query()->findOrFail($this->registro($marta->email));
        $solicitud->forceFill(['estado' => 'aprobada', 'user_id' => $marta->id, 'institucion_id' => $institucion, 'sede_id' => $sede])->save();
        DB::table('vinculos_institucionales')->insert(['user_id' => $marta->id, 'institucion_id' => $institucion, 'sede_id' => $sede, 'solicitud_id' => $solicitud->id, 'estado' => 'activo', 'nivel' => 'principal']);

        return [$institucion, $sede, $marta->refresh()];
    }

    private function peticion(int $institucion, int $sede, User $autor): int
    {
        return DB::table('peticiones')->insertGetId(['institucion_id' => $institucion, 'sede_id' => $sede, 'autor_id' => $autor->id, 'tipo' => 'graduacion', 'estado' => 'en_revision',
            'datos' => json_encode(['fecha' => now()->addDays(40)->toDateString()]), 'operation_id' => (string) Str::uuid(), 'huella' => str_repeat('b', 64), 'enviada_en' => now(), 'created_at' => now(), 'updated_at' => now()]);
    }

    private function registro(string $correo): int
    {
        $solicitud = new SolicitudInstitucional;
        $solicitud->forceFill(['estado' => 'pendiente', 'tipo' => 'colegio', 'razon_social' => 'Colegio Concurrente', 'nit' => '900123456',
            'sede_nombre' => 'Principal', 'representante_nombre' => 'Rosa Ficticia', 'cargo' => 'Secretaria', 'ciudad' => 'Bogotá', 'email' => $correo,
            'telefono' => '3000000000', 'huella_solicitud' => str_repeat('a', 64), 'reserva_correo' => $correo, 'correo_verificado_en' => now(), 'requiere_activacion' => true])->save();

        return $solicitud->id;
    }
}
