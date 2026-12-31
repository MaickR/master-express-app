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

class TallerProduccionConcurrenciaTest extends TestCase
{
    public function test_dos_avances_no_consumen_dos_veces_la_misma_unidad(): void
    {
        $conexion = DB::connection('mysql_pruebas');
        $this->assertNotSame(3328, (int) $conexion->getConfig('port'));
        $this->assertSame('masterexpress_control_test', $conexion->selectOne('SELECT DATABASE() AS esquema')->esquema);
        DB::setDefaultConnection('mysql_pruebas');
        config(['taller.habilitado' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $uno = $this->cuenta('inventario');
        $dos = $this->cuenta('inventario');
        $admin = $this->cuenta('administrador');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto carrera producción', 'tipo' => 'universidad']);
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'fecha' => '2099-04-17', 'actor_id' => $admin->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('e', 64),
        ]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill(['evento_id' => $evento->id, 'nombre' => 'Ceremonia carrera', 'orden' => 1]);
        $ceremonia->saveOrFail();
        $ahora = now();
        $articulo = DB::table('articulos_taller')->insertGetId([
            'nombre' => 'Estola', 'referencia' => 'EST-CARRERA', 'referencia_normalizada' => 'est-carrera',
            'variante_normalizada' => '', 'unidad_base' => 'pieza', 'unidad_normalizada' => 'pieza', 'modalidad' => 'personalizado',
            'personalizado' => true, 'campos_especificacion' => '[]', 'activo' => true, 'revision' => 1, 'creado_por' => $uno->id,
            'created_at' => $ahora, 'updated_at' => $ahora,
        ]);
        $necesidad = DB::table('necesidades_preparacion')->insertGetId(['ceremonia_id' => $ceremonia->id, 'created_at' => $ahora, 'updated_at' => $ahora]);
        $renglon = DB::table('renglones_preparacion')->insertGetId([
            'necesidad_id' => $necesidad, 'articulo_id' => $articulo, 'articulo_clave' => $articulo, 'finalidad' => 'Estolas',
            'finalidad_normalizada' => 'estolas', 'estado' => 'confirmado', 'cantidad_confirmada' => 6, 'revision' => 1,
            'revision_especificacion' => 1, 'corte_origen' => '{"fecha":"2099-04-17","cancelado":false,"inscritos_efectivos":0,"inscripciones_provisionales":0,"estimacion":null}',
            'colectivo_por_hacer' => 0, 'colectivo_en_elaboracion' => 6, 'colectivo_listas' => 0, 'trabajo_abierto' => 1,
            'created_at' => $ahora, 'updated_at' => $ahora,
        ]);
        foreach ([$uno, $dos] as $cuenta) {
            DB::table('concesiones_taller')->insert([
                'cuenta_id' => $cuenta->id, 'ceremonia_id' => $ceremonia->id, 'vigente_desde' => $ahora, 'marca_vigente' => 1,
                'concedida_por' => $admin->id, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
        }
        $concesion = (int) DB::table('concesiones_taller')->where('cuenta_id', $uno->id)->value('id');
        try {
            $salidas = $this->competir('avanzar', 'avanzar', $uno->id, $dos->id, $renglon, 1, (string) Str::uuid(), (string) Str::uuid(), 'concesiones_taller', 'renglones_preparacion');
            $codigos = [$this->http($salidas[0]), $this->http($salidas[1])];
            sort($codigos);
            $this->assertSame([200, 409], $codigos);
            $this->assertStringContainsString('accion:avanzar', $salidas[0]);
            $this->assertStringContainsString('accion:avanzar', $salidas[1]);
            $fila = DB::table('renglones_preparacion')->where('id', $renglon)->first();
            $this->assertSame(4, (int) $fila->colectivo_listas);
            $this->assertSame(2, (int) $fila->colectivo_en_elaboracion);
            $this->assertSame(1, DB::table('movimientos_produccion')->where('renglon_id', $renglon)->count());

            $this->reiniciar($renglon);
            $misma = (string) Str::uuid();
            $salidas = $this->competir('avanzar', 'avanzar', $uno->id, $uno->id, $renglon, 1, $misma, $misma, 'operaciones_taller', 'users');
            $this->assertSame(200, $this->http($salidas[0]));
            $this->assertSame(200, $this->http($salidas[1]));
            $this->assertSame(1, (int) str_contains($salidas[0], 'recuperada:1') + (int) str_contains($salidas[1], 'recuperada:1'));
            $this->assertSame(1, DB::table('movimientos_produccion')->where('renglon_id', $renglon)->count());
            preg_match('/constancia:(\d+)/', $salidas[0], $primera);
            preg_match('/constancia:(\d+)/', $salidas[1], $segunda);
            $this->assertSame($primera[1], $segunda[1]);

            $this->reiniciar($renglon);
            $salidas = $this->competir('avanzar', 'revocar', $uno->id, $admin->id, $renglon, 1, (string) Str::uuid(), (string) $concesion, 'users', 'concesiones_taller');
            $this->assertSame(404, $this->http($salidas[0]));
            $this->assertStringContainsString('accion:revocar', $salidas[1]);
            $this->assertSame(0, (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('colectivo_listas'));
            DB::table('concesiones_taller')->where('id', $concesion)->update(['marca_vigente' => 1, 'revocada_en' => null, 'revocada_por' => null]);

            $this->reiniciar($renglon);
            $salidas = $this->competir('avanzar', 'suspender', $uno->id, $admin->id, $renglon, 1, (string) Str::uuid(), '', 'users', 'users');
            $this->assertSame(403, $this->http($salidas[0]));
            $this->assertStringContainsString('accion:suspender', $salidas[1]);
            $this->assertSame(0, DB::table('movimientos_produccion')->where('renglon_id', $renglon)->count());
        } finally {
            DB::table('movimientos_produccion')->where('renglon_id', $renglon)->delete();
            DB::table('revisiones_preparacion')->where('renglon_id', $renglon)->delete();
            DB::table('operaciones_taller')->where('renglon_id', $renglon)->delete();
            DB::table('concesiones_taller')->where('ceremonia_id', $ceremonia->id)->delete();
            DB::table('renglones_preparacion')->where('id', $renglon)->delete();
            DB::table('necesidades_preparacion')->where('id', $necesidad)->delete();
            DB::table('articulos_taller')->where('id', $articulo)->delete();
            Ceremonia::query()->whereKey($ceremonia->id)->delete();
            Evento::query()->whereKey($evento->id)->delete();
            Institucion::query()->whereKey($institucion->id)->delete();
            $ids = [$uno->id, $dos->id, $admin->id];
            DB::table('alcances_taller')->whereIn('cuenta_id', $ids)->delete();
            DB::table('rol_user')->whereIn('user_id', $ids)->delete();
            DB::table('users')->whereIn('id', $ids)->delete();
        }
    }

    private function reiniciar(int $renglon): void
    {
        DB::table('movimientos_produccion')->where('renglon_id', $renglon)->delete();
        DB::table('operaciones_taller')->where('renglon_id', $renglon)->delete();
        DB::table('renglones_preparacion')->where('id', $renglon)->update([
            'colectivo_por_hacer' => 0, 'colectivo_en_elaboracion' => 6, 'colectivo_listas' => 0, 'revision' => 1,
        ]);
    }

    /** @return array{0: string, 1: string} */
    private function competir(string $accionPrimero, string $accionSegundo, int $primero, int $segundo, int $renglon, int $revision, string $intencionUno, string $intencionDos, string $pausa, string $senal): array
    {
        $procesos = [];
        try {
            [$uno, $entrada] = $this->proceso($accionPrimero, $primero, $renglon, $revision, $intencionUno, 'primero', $pausa, $senal, $segundo);
            $procesos[] = $uno;
            $this->assertTrue($uno->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'retenido')), $uno->getErrorOutput().$uno->getOutput());
            $procesos[] = $this->proceso($accionSegundo, $accionSegundo === 'avanzar' ? $segundo : $primero, $renglon, $revision, $intencionDos, 'segundo', $pausa, $senal, $segundo)[0];
            $marca = match ($accionSegundo) {
                'revocar' => 'revocada',
                'suspender' => 'suspendida',
                default => 'compitiendo',
            };
            $this->assertTrue($procesos[1]->waitUntil(fn ($tipo, $salida) => str_contains($salida, $marca)), $procesos[1]->getErrorOutput().$procesos[1]->getOutput());
            $entrada->write("continuar\n");
            $entrada->close();
            $salidas = [];
            foreach ($procesos as $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput().$proceso->getOutput());
                $this->assertStringNotContainsString('error-500', $proceso->getOutput());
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
    private function proceso(string $accion, int $actor, int $renglon, int $revision, string $intencion, string $turno, string $pausa, string $senal, int $otro): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $app['db']->setDefaultConnection('mysql_pruebas');
            $pedido = json_decode(fgets(STDIN), true);
            $app['db']->connection()->beforeExecuting(function (string $sql) use ($pedido): void {
                static $pausa = false;
                $normal = strtolower($sql);
                $escribe = str_contains($normal, 'for update');
                if ($pedido['turno'] === 'primero' && $escribe && str_contains($normal, $pedido['pausa']) && ! $pausa) {
                    $pausa = true;
                    fwrite(STDOUT, "retenido\n"); fflush(STDOUT);
                    if (trim((string) fgets(STDIN)) !== 'continuar') { throw new RuntimeException('Coordinación interrumpida.'); }
                }
                if ($pedido['turno'] === 'segundo' && $escribe && str_contains($normal, $pedido['senal'])) {
                    fwrite(STDOUT, "compitiendo\n"); fflush(STDOUT);
                }
            });
            try {
                fwrite(STDOUT, 'accion:'.$pedido['accion'].PHP_EOL);
                if ($pedido['accion'] === 'revocar') {
                    $admin = App\Models\User::query()->findOrFail($pedido['otro']);
                    $app->make(App\Servicios\AmbitoTaller::class)->revocar($admin, (int) $pedido['intencion']);
                    fwrite(STDOUT, "revocada\n");
                } elseif ($pedido['accion'] === 'suspender') {
                    Illuminate\Support\Facades\DB::transaction(function () use ($pedido): void {
                        App\Models\User::query()->whereKey($pedido['actor'])->lockForUpdate()->first();
                        App\Models\User::query()->whereKey($pedido['actor'])->update(['activa' => false]);
                    });
                    fwrite(STDOUT, "suspendida\n");
                } else {
                    $cuenta = App\Models\User::query()->findOrFail($pedido['actor']);
                    $app['auth']->guard('web')->setUser($cuenta);
                    $kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
                    $solicitud = Illuminate\Http\Request::create('/api/taller/renglones/'.$pedido['renglon'].'/avances', 'POST', [
                        'intencion' => $pedido['intencion'], 'revision' => (int) $pedido['revision'], 'ambito' => 'colectivo',
                        'origen' => 'en_elaboracion', 'destino' => 'lista', 'cantidad' => 4,
                    ]);
                    $solicitud->headers->set('Accept', 'application/json');
                    $solicitud->headers->set('X-ME-Contrato', 'taller');
                    $respuesta = $kernel->handle($solicitud);
                    $json = json_decode($respuesta->getContent(), true) ?: [];
                    fwrite(STDOUT, 'http:'.$respuesta->getStatusCode().PHP_EOL);
                    fwrite(STDOUT, 'recuperada:'.(($json['recuperada'] ?? false) ? '1' : '0').PHP_EOL);
                    if (isset($json['constancia'])) fwrite(STDOUT, 'constancia:'.$json['constancia'].PHP_EOL);
                }
            } catch (Throwable $error) {
                fwrite(STDOUT, 'error-500 '.$error::class.' '.substr($error->getMessage(), 0, 180).PHP_EOL);
                exit(1);
            }
            PHP;
        $entrada = new InputStream;
        $entrada->write(json_encode([
            'accion' => $accion, 'actor' => $actor, 'renglon' => $renglon, 'revision' => $revision,
            'intencion' => $intencion, 'turno' => $turno, 'pausa' => $pausa, 'senal' => $senal, 'otro' => $otro,
        ])."\n");
        if ($turno !== 'primero') {
            $entrada->close();
        }
        $config = config('database.connections.mysql_pruebas');
        $proceso = new Process([PHP_BINARY, '-r', $programa], base_path(), [
            'APP_ENV' => 'testing', 'DB_CONNECTION' => 'mysql_pruebas', 'APP_KEY' => config('app.key'),
            'ME_TALLER_HABILITADO' => 'true', 'CACHE_STORE' => 'array', 'LOG_CHANNEL' => 'null',
            'ME_MYSQL_TEST_PORT' => (string) $config['port'], 'ME_MYSQL_TEST_USERNAME' => $config['username'],
            'ME_MYSQL_TEST_PASSWORD' => $config['password'], 'ME_MYSQL_TEST_DATABASE' => (string) $config['database'],
        ], $entrada, 40);
        $proceso->start();

        return [$proceso, $entrada];
    }

    private function http(string $salida): int
    {
        $this->assertSame(1, preg_match('/^http:(\d+)\r?$/m', $salida, $coincidencia), $salida);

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
