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

class AltaOperativaConcurrenciaTest extends TestCase
{
    public function test_dos_vendedores_dejan_una_sola_inscripcion(): void
    {
        $conexion = DB::connection('mysql_pruebas');
        $this->assertNotSame(3328, (int) $conexion->getConfig('port'));
        $destino = $conexion->selectOne('SELECT @@port AS puerto, DATABASE() AS esquema, @@datadir AS ruta');
        $this->assertSame('masterexpress_control_test', $destino->esquema);
        $this->assertStringContainsString('mysql-pruebas', str_replace('\\', '/', $destino->ruta));
        DB::setDefaultConnection('mysql_pruebas');
        config(['comercial.habilitado' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $clave = bin2hex(random_bytes(12));
        $admin = $this->cuenta($clave, 'administrador');
        $uno = $this->cuenta($clave, 'vendedor');
        $dos = $this->cuenta($clave, 'vendedor');
        $institucion = Institucion::create(['nombre' => 'Universidad concurrente QA', 'tipo' => 'universidad']);
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => now('America/Bogota')->addDay()->toDateString(),
            'actor_id' => $admin->id, 'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('c', 64),
            'lugar' => 'Auditorio',
        ]);
        $evento->saveOrFail();
        $ceremonia = $evento->ceremonias()->create(['nombre' => 'Ceremonia concurrente QA', 'orden' => 1, 'hora' => '09:00']);
        DB::table('autorizaciones_ceremonia')->insert([
            ['ceremonia_id' => $ceremonia->id, 'vendedor_id' => $uno->id],
            ['ceremonia_id' => $ceremonia->id, 'vendedor_id' => $dos->id],
        ]);
        $ids = [$admin->id, $uno->id, $dos->id];
        try {
            $this->competir($uno->id, $dos->id, $ceremonia->id);
            $this->assertSame(1, DB::table('graduandos')->where('numero_documento', '555900')->count());
            $graduando = (int) DB::table('graduandos')->where('numero_documento', '555900')->value('id');
            $this->assertSame(1, DB::table('registros')->where('graduando_id', $graduando)->where('ceremonia_id', $ceremonia->id)->count());
            $this->assertSame(0, DB::table('ventas')->whereIn('vendedor_id', [$uno->id, $dos->id])->count());
        } finally {
            DB::table('operaciones_altas_operativas')->whereIn('actor_id', [$uno->id, $dos->id])->delete();
            DB::table('revisiones_identidad')->where('ceremonia_id', $ceremonia->id)->delete();
            DB::table('registros')->where('ceremonia_id', $ceremonia->id)->delete();
            DB::table('graduandos')->where('numero_documento', '555900')->delete();
            DB::table('auditoria_autorizaciones_ceremonia')->where('ceremonia_id', $ceremonia->id)->delete();
            DB::table('autorizaciones_ceremonia')->where('ceremonia_id', $ceremonia->id)->delete();
            Ceremonia::query()->whereKey($ceremonia->id)->delete();
            Evento::query()->whereKey($evento->id)->delete();
            Institucion::query()->whereKey($institucion->id)->delete();
            DB::table('rol_user')->whereIn('user_id', $ids)->delete();
            DB::table('users')->whereIn('id', $ids)->delete();
        }
    }

    private function competir(int $uno, int $dos, int $ceremonia): void
    {
        $procesos = [];
        try {
            [$primero, $entrada] = $this->proceso($uno, $ceremonia, 'primero');
            $procesos[] = $primero;
            $this->assertTrue($primero->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'retenido')), $primero->getErrorOutput());
            $procesos[] = $this->proceso($dos, $ceremonia, 'segundo')[0];
            $this->assertTrue($procesos[1]->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'compitiendo')), $procesos[1]->getErrorOutput());
            $entrada->write("continuar\n");
            $entrada->close();
            $registros = [];
            foreach ($procesos as $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput().$proceso->getOutput());
                $this->assertSame(1, preg_match('/registro:(\d+)/', $proceso->getOutput(), $coincidencias));
                $registros[] = (int) $coincidencias[1];
            }
            $this->assertSame($registros[0], $registros[1]);
        } finally {
            foreach ($procesos as $proceso) {
                if ($proceso->isRunning()) {
                    $proceso->stop(0);
                }
            }
        }
    }

    /** @return array{0: Process, 1: InputStream} */
    private function proceso(int $vendedor, int $ceremonia, string $turno): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $app['db']->setDefaultConnection('mysql_pruebas');
            [$vendedor, $ceremonia, $turno] = json_decode(fgets(STDIN), true);
            $app['db']->connection()->beforeExecuting(function (string $sql) use ($turno): void {
                if ($turno === 'primero' && str_contains($sql, 'insert into `registros`')) {
                    fwrite(STDOUT, "retenido\n"); fflush(STDOUT);
                    if (trim((string) fgets(STDIN)) !== 'continuar') { throw new RuntimeException('Coordinación interrumpida.'); }
                }
                if ($turno === 'segundo' && str_contains($sql, 'ceremonias') && str_contains($sql, 'for update')) {
                    fwrite(STDOUT, "compitiendo\n"); fflush(STDOUT);
                }
            });
            $actor = App\Models\User::query()->findOrFail($vendedor);
            $resultado = $app->make(App\Actions\RegistrarAltaOperativa::class)->ejecutar($actor, [
                'operation_id' => (string) Illuminate\Support\Str::uuid(),
                'ceremonia_id' => $ceremonia,
                'nombres' => 'Concurrente',
                'apellidos' => 'QA',
                'tipo_documento' => 'CC',
                'numero_documento' => '555900',
            ]);
            fwrite(STDOUT, 'registro:'.$resultado['registro_id'].PHP_EOL);
            PHP;
        $entrada = new InputStream;
        $entrada->write(json_encode([$vendedor, $ceremonia, $turno])."\n");
        if ($turno === 'segundo') {
            $entrada->close();
        }
        $config = config('database.connections.mysql_pruebas');
        $proceso = new Process([PHP_BINARY, '-r', $programa], base_path(), [
            'APP_ENV' => 'testing', 'DB_CONNECTION' => 'mysql_pruebas', 'APP_KEY' => config('app.key'),
            'ME_COMERCIAL_HABILITADO' => 'true', 'CACHE_STORE' => 'array', 'CACHE_LIMITER' => 'array',
            'ME_MYSQL_TEST_PORT' => (string) $config['port'], 'ME_MYSQL_TEST_USERNAME' => $config['username'],
            'ME_MYSQL_TEST_PASSWORD' => $config['password'], 'LOG_CHANNEL' => 'null',
        ], $entrada, 40);
        $proceso->start();

        return [$proceso, $entrada];
    }

    private function cuenta(string $clave, string $rol): User
    {
        $cuenta = User::create(['name' => 'Concurrente '.$rol, 'email' => Str::uuid().'@example.invalid', 'password' => $clave]);
        $cuenta->roles()->attach(Rol::where('codigo', $rol)->firstOrFail()->id);
        $cuenta->refresh();

        return $cuenta;
    }
}
