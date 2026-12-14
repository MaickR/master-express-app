<?php

namespace Tests\MySql;

use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class IdentificadorSinBuzonConcurrenciaTest extends TestCase
{
    public function test_dos_cambios_simultaneos_dejan_un_solo_identificador(): void
    {
        $conexion = DB::connection('mysql_pruebas');
        $this->assertNotSame(3328, (int) $conexion->getConfig('port'));
        $this->assertSame('masterexpress_control_test', $conexion->selectOne('SELECT DATABASE() AS nombre')->nombre);
        DB::setDefaultConnection('mysql_pruebas');
        config(['app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $clave = bin2hex(random_bytes(12));
        $uno = $this->cuenta($clave);
        $dos = $this->cuenta($clave);
        $destino = 'concurrente.'.Str::lower(Str::random(8)).'@example.invalid';
        $ids = [$uno->id, $dos->id];
        try {
            $this->competir($uno->id, $dos->id, $destino);
            $this->assertSame(1, User::where('email', $destino)->count());
            $this->assertTrue(User::findOrFail(User::where('email', $destino)->value('id'))->identificadorSinBuzon());
        } finally {
            DB::table('eventos_de_cuenta')->where(function ($consulta) use ($ids): void {
                $consulta->whereIn('cuenta_id', $ids)->orWhereIn('actor_id', $ids);
            })->delete();
            DB::table('rol_user')->whereIn('user_id', $ids)->delete();
            DB::table('sessions')->whereIn('user_id', $ids)->delete();
            DB::table('users')->whereIn('id', $ids)->delete();
        }
    }

    private function competir(int $uno, int $dos, string $destino): void
    {
        $procesos = [];
        try {
            [$primero, $entrada] = $this->proceso($uno, $destino, 'primero');
            $procesos[] = $primero;
            $this->assertTrue($primero->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'retenido')));
            $procesos[] = $this->proceso($dos, $destino, 'segundo')[0];
            $this->assertTrue($procesos[1]->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'compitiendo')));
            $entrada->write("continuar\n");
            $entrada->close();
            $estados = [];
            foreach ($procesos as $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput().$proceso->getOutput());
                $this->assertSame(1, preg_match('/http:(\d+)/', $proceso->getOutput(), $coincidencias));
                $estados[] = (int) $coincidencias[1];
            }
            sort($estados);
            $this->assertSame([204, 422], $estados);
        } finally {
            foreach ($procesos as $proceso) {
                if ($proceso->isRunning()) {
                    $proceso->stop(0);
                }
            }
        }
    }

    private function proceso(int $id, string $destino, string $turno): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $app['db']->setDefaultConnection('mysql_pruebas');
            [$id, $destino, $turno] = json_decode(fgets(STDIN), true);
            $app['db']->connection()->beforeExecuting(function (string $sql) use ($turno): void {
                if ($turno === 'segundo' && str_contains($sql, 'for update') && str_contains($sql, '`users`')) {
                    fwrite(STDOUT, "compitiendo\n"); fflush(STDOUT);
                }
                if ($turno === 'primero' && str_contains($sql, 'insert into `eventos_de_cuenta`')) {
                    fwrite(STDOUT, "retenido\n"); fflush(STDOUT);
                    if (trim((string) fgets(STDIN)) !== 'continuar') { throw new RuntimeException('Coordinación interrumpida.'); }
                }
            });
            try {
                $app['db']->transaction(function () use ($app, $id, $destino): void {
                    $cuenta = App\Models\User::query()->lockForUpdate()->findOrFail($id);
                    $app->make(App\Actions\Autenticacion\CambiarIdentificadorInterno::class)->ejecutar($cuenta, $destino);
                }, 3);
                $estado = 204;
            } catch (Illuminate\Validation\ValidationException) {
                $estado = 422;
            } catch (Illuminate\Database\UniqueConstraintViolationException) {
                $estado = 422;
            }
            fwrite(STDOUT, 'http:'.$estado.PHP_EOL);
            PHP;
        $entrada = new InputStream;
        $entrada->write(json_encode([$id, $destino, $turno])."\n");
        if ($turno === 'segundo') {
            $entrada->close();
        }
        $config = config('database.connections.mysql_pruebas');
        $proceso = new Process([PHP_BINARY, '-r', $programa], base_path(), [
            'APP_ENV' => 'testing', 'DB_CONNECTION' => 'mysql_pruebas', 'APP_KEY' => config('app.key'),
            'ME_MYSQL_TEST_PORT' => (string) $config['port'], 'ME_MYSQL_TEST_USERNAME' => $config['username'],
            'ME_MYSQL_TEST_PASSWORD' => $config['password'], 'LOG_CHANNEL' => 'null',
        ], $entrada, 120);
        $proceso->start();

        return [$proceso, $entrada];
    }

    private function cuenta(string $clave): User
    {
        $cuenta = User::create(['name' => 'Concurrente QA', 'email' => Str::uuid().'@example.invalid', 'password' => $clave]);
        $cuenta->forceFill(['identificador_sin_buzon' => true])->save();
        $cuenta->roles()->attach(Rol::firstOrCreate(['codigo' => 'vendedor'])->id);

        return $cuenta->fresh();
    }
}
