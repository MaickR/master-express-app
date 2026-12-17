<?php

namespace Tests\MySql;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class ConcesionTallerConcurrenciaTest extends TestCase
{
    public function test_las_carreras_dejan_una_sola_concesion_vigente(): void
    {
        $conexion = DB::connection('mysql_pruebas');
        $this->assertNotSame(3328, (int) $conexion->getConfig('port'));
        $destino = $conexion->selectOne('SELECT @@port AS puerto, DATABASE() AS esquema');
        $this->assertSame('masterexpress_control_test', $destino->esquema);
        DB::setDefaultConnection('mysql_pruebas');
        config(['taller.habilitado' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $admin = $this->cuenta('administrador');
        $taller = $this->cuenta('inventario');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto carrera taller', 'tipo' => 'universidad']);
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => '2099-10-01', 'actor_id' => $admin->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('d', 64),
        ]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill(['evento_id' => $evento->id, 'nombre' => 'Ceremonia carrera', 'orden' => 1]);
        $ceremonia->saveOrFail();
        $ids = [$admin->id, $taller->id];
        try {
            $ambito = [$taller->id, $ceremonia->id];
            $salidas = $this->competir('conceder', null, 'conceder', null, $admin->id, $taller->id, $ceremonia->id);
            $this->assertStringContainsString('accion:conceder', $salidas[0]);
            $this->assertStringContainsString('accion:conceder', $salidas[1]);
            $this->assertSame(1, DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->count());
            $vigente = (int) DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->value('id');
            $salidas = $this->competir('conceder', null, 'revocar', $vigente, $admin->id, $taller->id, $ceremonia->id);
            $this->assertStringContainsString('accion:conceder', $salidas[0]);
            $this->assertStringContainsString('accion:revocar', $salidas[1]);
            $this->assertLessThanOrEqual(1, DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->count());
            $quedan = DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->value('id');
            if ($quedan === null) {
                $salidas = $this->competir('conceder', null, 'conceder', null, $admin->id, $taller->id, $ceremonia->id);
                $this->assertStringContainsString('accion:conceder', $salidas[0]);
                $quedan = DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->value('id');
            }
            $salidas = $this->competir('revocar', (int) $quedan, 'revocar', (int) $quedan, $admin->id, $taller->id, $ceremonia->id);
            $this->assertStringContainsString('accion:revocar', $salidas[0]);
            $this->assertStringContainsString('accion:revocar', $salidas[1]);
            $this->assertSame(0, DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->count());
            $this->assertSame(1, DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('revocada_por', $admin->id)->whereNotNull('revocada_en')->count() > 0 ? 1 : 0);
            $salidas = $this->competir('conceder', null, 'conceder', null, $admin->id, $taller->id, $ceremonia->id, true);
            $this->assertMatchesRegularExpression('/http:(200|409)/', $salidas[0].$salidas[1]);
            $this->assertSame(1, DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->count());
            $taller->forceFill(['activa' => false])->save();
            $rechazo = $this->proceso('conceder', $admin->id, $taller->id, $ceremonia->id, null, 'solo');
            $this->assertSame(0, $rechazo[0]->wait(), $rechazo[0]->getErrorOutput());
            $this->assertStringContainsString('accion:conceder', $rechazo[0]->getOutput());
            $this->assertStringContainsString('rechazada', $rechazo[0]->getOutput());
            $vigentesTrasSuspension = DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->count();
            $this->assertSame(1, $vigentesTrasSuspension);
        } finally {
            DB::table('concesiones_taller')->where('ceremonia_id', $ceremonia->id)->delete();
            Ceremonia::query()->whereKey($ceremonia->id)->delete();
            Evento::query()->whereKey($evento->id)->delete();
            Institucion::query()->whereKey($institucion->id)->delete();
            DB::table('rol_user')->whereIn('user_id', $ids)->delete();
            DB::table('users')->whereIn('id', $ids)->delete();
        }
    }

    /** @return array{0: string, 1: string} */
    private function competir(string $primero, ?int $concesionPrimero, string $segundo, ?int $concesionSegundo, int $admin, int $taller, int $ceremonia, bool $http = false): array
    {
        $procesos = [];
        try {
            [$uno, $entrada] = $this->proceso($primero, $admin, $taller, $ceremonia, $concesionPrimero, 'primero', $http);
            $procesos[] = $uno;
            $this->assertTrue($uno->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'retenido')), $uno->getErrorOutput().$uno->getOutput());
            $procesos[] = $this->proceso($segundo, $admin, $taller, $ceremonia, $concesionSegundo, 'segundo', $http)[0];
            $this->assertTrue($procesos[1]->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'compitiendo')), $procesos[1]->getErrorOutput().$procesos[1]->getOutput());
            $entrada->write("continuar\n");
            $entrada->close();
            $salidas = [];
            foreach ($procesos as $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput().$proceso->getOutput());
                $this->assertStringNotContainsString('error-500', $proceso->getOutput());
                $this->assertStringNotContainsString('accion-invalida', $proceso->getOutput());
                $salidas[] = $proceso->getOutput();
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
    private function proceso(string $accion, int $admin, int $taller, int $ceremonia, ?int $concesion, string $turno, bool $http = false): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $app['db']->setDefaultConnection('mysql_pruebas');
            $pedido = json_decode(fgets(STDIN), true);
            $app['db']->connection()->beforeExecuting(function (string $sql) use ($pedido): void {
                static $pausa = false;
                $escribe = str_contains($sql, 'for update') && str_contains($sql, 'concesiones_taller');
                if ($pedido['turno'] === 'primero' && $escribe && ! $pausa) {
                    $pausa = true;
                    fwrite(STDOUT, "retenido\n"); fflush(STDOUT);
                    if (trim((string) fgets(STDIN)) !== 'continuar') { throw new RuntimeException('Coordinación interrumpida.'); }
                }
                if ($pedido['turno'] === 'segundo' && str_contains($sql, 'for update')) {
                    fwrite(STDOUT, "compitiendo\n"); fflush(STDOUT);
                }
            });
            $actor = App\Models\User::query()->findOrFail($pedido['admin']);
            $cuenta = App\Models\User::query()->findOrFail($pedido['taller']);
            $ambito = $app->make(App\Servicios\AmbitoTaller::class);
            try {
                if (! in_array($pedido['accion'], ['conceder', 'revocar'], true) || ($pedido['accion'] === 'revocar' && ! $pedido['concesion'])) {
                    fwrite(STDOUT, "accion-invalida\n");
                    exit(1);
                }
                fwrite(STDOUT, 'accion:'.$pedido['accion'].PHP_EOL);
                if ($pedido['http']) {
                    $app['auth']->guard('web')->setUser($actor);
                    $kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
                    $ruta = $pedido['accion'] === 'revocar'
                        ? '/api/administracion/taller/concesiones/'.$pedido['concesion'].'/revocacion'
                        : '/api/administracion/taller/concesiones';
                    $cuerpo = $pedido['accion'] === 'revocar' ? [] : ['cuenta_id' => $pedido['taller'], 'ceremonias' => [(int) $pedido['ceremonia']]];
                    $solicitud = Illuminate\Http\Request::create($ruta, 'POST', $cuerpo);
                    $solicitud->headers->set('Accept', 'application/json');
                    $respuesta = $kernel->handle($solicitud);
                    fwrite(STDOUT, 'http:'.$respuesta->getStatusCode().PHP_EOL);
                } elseif ($pedido['accion'] === 'revocar') {
                    $resultado = $ambito->revocar($actor, (int) $pedido['concesion']);
                    fwrite(STDOUT, 'estado:'.$resultado['estado'].PHP_EOL);
                } else {
                    $resultado = $ambito->conceder($actor, $cuenta, [(int) $pedido['ceremonia']]);
                    fwrite(STDOUT, 'concedidas:'.count($resultado['concedidas']).' ya:'.count($resultado['ya_autorizadas']).PHP_EOL);
                }
            } catch (Illuminate\Validation\ValidationException $error) {
                fwrite(STDOUT, "rechazada\n");
            } catch (Illuminate\Database\UniqueConstraintViolationException) {
                $resultado = $ambito->conceder($actor, $cuenta->fresh(), [(int) $pedido['ceremonia']]);
                fwrite(STDOUT, 'concedidas:'.count($resultado['concedidas']).' ya:'.count($resultado['ya_autorizadas']).PHP_EOL);
            } catch (Throwable $error) {
                fwrite(STDOUT, 'error-500 '.$error::class.' '.substr($error->getMessage(), 0, 180).PHP_EOL);
                exit(1);
            }
            PHP;
        $entrada = new InputStream;
        $entrada->write(json_encode([
            'accion' => $accion, 'admin' => $admin, 'taller' => $taller, 'ceremonia' => $ceremonia,
            'concesion' => $concesion, 'turno' => $turno, 'http' => $http,
        ])."\n");
        if ($turno !== 'primero') {
            $entrada->close();
        }
        $config = config('database.connections.mysql_pruebas');
        $proceso = new Process([PHP_BINARY, '-r', $programa], base_path(), [
            'APP_ENV' => 'testing', 'DB_CONNECTION' => 'mysql_pruebas', 'APP_KEY' => config('app.key'),
            'ME_TALLER_HABILITADO' => 'true', 'CACHE_STORE' => 'array', 'LOG_CHANNEL' => 'null',
            'ME_MYSQL_TEST_PORT' => (string) $config['port'], 'ME_MYSQL_TEST_USERNAME' => $config['username'],
            'ME_MYSQL_TEST_PASSWORD' => $config['password'],
            'ME_MYSQL_TEST_DATABASE' => (string) $config['database'],
        ], $entrada, 40);
        $proceso->start();

        return [$proceso, $entrada];
    }

    private function cuenta(string $rol): User
    {
        $cuenta = User::query()->create([
            'name' => 'Carrera '.$rol, 'email' => Str::uuid().'@example.invalid', 'password' => 'Clave-carrera-12',
        ]);
        $cuenta->roles()->attach(Rol::query()->where('codigo', $rol)->firstOrFail()->id);

        return $cuenta->refresh();
    }
}
