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
            $revocada = DB::table('concesiones_taller')->where('id', (int) $quedan)->first();
            $this->assertNotNull($revocada);
            $this->assertNull($revocada->marca_vigente);
            $this->assertSame($admin->id, (int) $revocada->concedida_por);
            $this->assertSame($admin->id, (int) $revocada->revocada_por);
            $this->assertNotNull($revocada->revocada_en);
            $salidas = $this->competir('conceder', null, 'conceder', null, $admin->id, $taller->id, $ceremonia->id, true, true);
            $this->afirmarHttp($salidas[0], 200);
            $this->afirmarHttp($salidas[1], 200);
            $this->assertSame(1, $this->contar($salidas[0], 'concedidas') + $this->contar($salidas[1], 'concedidas'));
            $this->assertSame(1, $this->contar($salidas[0], 'ya') + $this->contar($salidas[1], 'ya'));
            $vigenteHttp = DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->first();
            $this->assertNotNull($vigenteHttp);
            $this->assertSame($admin->id, (int) $vigenteHttp->concedida_por);
            $this->assertNull($vigenteHttp->revocada_por);
            $vigentesAntes = 1;
            $salidas = $this->competir('suspender', null, 'conceder', null, $admin->id, $taller->id, $ceremonia->id, false, true);
            $this->assertStringContainsString('accion:suspender', $salidas[0]);
            $this->assertStringContainsString('suspendida', $salidas[0]);
            $this->assertStringContainsString('accion:conceder', $salidas[1]);
            $this->afirmarHttp($salidas[1], 422);
            $this->assertStringContainsString('rechazada', $salidas[1]);
            $this->assertStringNotContainsString('concedidas:', $salidas[1]);
            $this->assertSame($vigentesAntes, DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->count());
            DB::table('users')->where('id', $taller->id)->update(['activa' => true]);
            $salidas = $this->competir('retirar-rol', null, 'conceder', null, $admin->id, $taller->id, $ceremonia->id, false, true);
            $this->assertStringContainsString('accion:retirar-rol', $salidas[0]);
            $this->assertStringContainsString('rol-retirado', $salidas[0]);
            $this->assertStringContainsString('accion:conceder', $salidas[1]);
            $this->afirmarHttp($salidas[1], 422);
            $this->assertStringContainsString('rechazada', $salidas[1]);
            $this->assertStringNotContainsString('concedidas:', $salidas[1]);
            $conservada = DB::table('concesiones_taller')->where('cuenta_id', $ambito[0])->where('ceremonia_id', $ambito[1])->where('marca_vigente', 1)->first();
            $this->assertNotNull($conservada);
            $this->assertSame($admin->id, (int) $conservada->concedida_por);
        } finally {
            DB::table('concesiones_taller')->where('ceremonia_id', $ceremonia->id)->delete();
            Ceremonia::query()->whereKey($ceremonia->id)->delete();
            Evento::query()->whereKey($evento->id)->delete();
            Institucion::query()->whereKey($institucion->id)->delete();
            DB::table('alcances_taller')->whereIn('cuenta_id', $ids)->delete();
            DB::table('rol_user')->whereIn('user_id', $ids)->delete();
            DB::table('users')->whereIn('id', $ids)->delete();
        }
    }

    /** @return array{0: string, 1: string} */
    private function competir(string $primero, ?int $concesionPrimero, string $segundo, ?int $concesionSegundo, int $admin, int $taller, int $ceremonia, bool $httpPrimero = false, bool $httpSegundo = false): array
    {
        $procesos = [];
        try {
            [$uno, $entrada] = $this->proceso($primero, $admin, $taller, $ceremonia, $concesionPrimero, 'primero', $httpPrimero);
            $procesos[] = $uno;
            $this->assertTrue($uno->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'retenido')), $uno->getErrorOutput().$uno->getOutput());
            $procesos[] = $this->proceso($segundo, $admin, $taller, $ceremonia, $concesionSegundo, 'segundo', $httpSegundo)[0];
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
                static $vistos = 0;
                $normal = strtolower($sql);
                $esperaCuenta = in_array($pedido['accion'], ['suspender', 'retirar-rol'], true);
                $tabla = $esperaCuenta ? 'users' : 'concesiones_taller';
                $escribe = str_contains($normal, 'for update') && str_contains($normal, $tabla);
                if ($pedido['turno'] === 'primero' && $escribe) {
                    $vistos++;
                    if ($vistos === ($esperaCuenta ? 2 : 1) && ! $pausa) {
                        $pausa = true;
                        fwrite(STDOUT, "retenido\n"); fflush(STDOUT);
                        if (trim((string) fgets(STDIN)) !== 'continuar') { throw new RuntimeException('Coordinación interrumpida.'); }
                    }
                }
                if ($pedido['turno'] === 'segundo' && str_contains($normal, 'for update')) {
                    fwrite(STDOUT, "compitiendo\n"); fflush(STDOUT);
                }
            });
            $actor = App\Models\User::query()->findOrFail($pedido['admin']);
            $cuenta = App\Models\User::query()->findOrFail($pedido['taller']);
            $ambito = $app->make(App\Servicios\AmbitoTaller::class);
            $informarConcesion = function (array $resultado): void {
                fwrite(STDOUT, 'concedidas:'.count($resultado['concedidas']).PHP_EOL);
                fwrite(STDOUT, 'ya:'.count($resultado['ya_autorizadas']).PHP_EOL);
            };
            try {
                $permitidas = ['conceder', 'revocar', 'suspender', 'retirar-rol'];
                if (! in_array($pedido['accion'], $permitidas, true) || ($pedido['accion'] === 'revocar' && ! $pedido['concesion'])) {
                    fwrite(STDOUT, "accion-invalida\n");
                    exit(1);
                }
                fwrite(STDOUT, 'accion:'.$pedido['accion'].PHP_EOL);
                if ($pedido['accion'] === 'suspender') {
                    Illuminate\Support\Facades\DB::transaction(function () use ($cuenta): void {
                        App\Models\User::query()->whereKey($cuenta->id)->lockForUpdate()->first();
                        Illuminate\Support\Facades\DB::select('select id from users where id = ? for update', [$cuenta->id]);
                        $cuenta->forceFill(['activa' => false])->save();
                    });
                    fwrite(STDOUT, "suspendida\n");
                } elseif ($pedido['accion'] === 'retirar-rol') {
                    Illuminate\Support\Facades\DB::transaction(function () use ($cuenta): void {
                        App\Models\User::query()->whereKey($cuenta->id)->lockForUpdate()->first();
                        Illuminate\Support\Facades\DB::select('select id from users where id = ? for update', [$cuenta->id]);
                        $rol = App\Models\Rol::query()->where('codigo', 'inventario')->firstOrFail();
                        $cuenta->roles()->detach($rol->id);
                    });
                    fwrite(STDOUT, "rol-retirado\n");
                } elseif ($pedido['http']) {
                    $app['auth']->guard('web')->setUser($actor);
                    $kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
                    $ruta = $pedido['accion'] === 'revocar'
                        ? '/api/administracion/taller/concesiones/'.$pedido['concesion'].'/revocacion'
                        : '/api/administracion/taller/concesiones';
                    $cuerpo = $pedido['accion'] === 'revocar' ? [] : ['cuenta_id' => $pedido['taller'], 'ceremonias' => [(int) $pedido['ceremonia']]];
                    $solicitud = Illuminate\Http\Request::create($ruta, 'POST', $cuerpo);
                    $solicitud->headers->set('Accept', 'application/json');
                    $respuesta = $kernel->handle($solicitud);
                    $codigo = $respuesta->getStatusCode();
                    fwrite(STDOUT, 'http:'.$codigo.PHP_EOL);
                    if ($codigo === 422) {
                        fwrite(STDOUT, "rechazada\n");
                    } elseif ($pedido['accion'] === 'conceder' && $codigo === 200) {
                        $json = json_decode($respuesta->getContent(), true) ?: [];
                        $informarConcesion(['concedidas' => $json['concedidas'] ?? [], 'ya_autorizadas' => $json['ya_autorizadas'] ?? []]);
                    } elseif ($pedido['accion'] === 'revocar' && $codigo === 200) {
                        fwrite(STDOUT, "revocada\n");
                    }
                } elseif ($pedido['accion'] === 'revocar') {
                    $resultado = $ambito->revocar($actor, (int) $pedido['concesion']);
                    fwrite(STDOUT, 'estado:'.$resultado['estado'].PHP_EOL);
                } else {
                    $informarConcesion($ambito->conceder($actor, $cuenta, [(int) $pedido['ceremonia']]));
                }
            } catch (Illuminate\Validation\ValidationException $error) {
                fwrite(STDOUT, "rechazada\n");
            } catch (Illuminate\Database\UniqueConstraintViolationException) {
                if ($pedido['accion'] !== 'conceder' || $pedido['http']) {
                    fwrite(STDOUT, 'error-unicidad accion:'.$pedido['accion'].PHP_EOL);
                    exit(1);
                }
                $informarConcesion($ambito->conceder($actor, $cuenta->fresh(), [(int) $pedido['ceremonia']]));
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

    private function afirmarHttp(string $salida, int $codigo): void
    {
        preg_match_all('/^http:(\d+)\r?$/m', $salida, $codigos);
        $this->assertSame([(string) $codigo], $codigos[1], $salida);
    }

    private function contar(string $salida, string $clave): int
    {
        $this->assertSame(1, preg_match('/^'.$clave.':(\d+)\r?$/m', $salida, $coincidencia), $salida);

        return (int) $coincidencia[1];
    }

    private function cuenta(string $rol): User
    {
        $cuenta = User::query()->create([
            'name' => 'Carrera '.$rol, 'email' => Str::uuid().'@example.invalid', 'password' => 'Clave-carrera-12',
        ]);
        $cuenta->roles()->attach(Rol::query()->where('codigo', $rol)->firstOrFail()->id);
        if ($rol === 'inventario') {
            DB::table('alcances_taller')->insert(['cuenta_id' => $cuenta->id, 'limitada_por' => $cuenta->id]);
        }

        return $cuenta->refresh();
    }
}
