<?php

namespace Tests\MySql;

use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;

/** Dos personas a la vez, en procesos distintos. La base es temporal y solo de esta clase: no hay nada que restaurar. */
class TallerPedidosConcurrenciaTest extends CasoMySql
{
    protected array $connectionsToTransact = [];

    public function test_dos_personas_a_la_vez_no_se_pisan_y_la_migracion_se_puede_retroceder(): void
    {
        config(['taller.habilitado' => true]);
        [$admin, $otro, $taller, $ayudante] = [$this->cuenta('administrador'), $this->cuenta('administrador'), $this->cuenta('inventario'), $this->cuenta('inventario')];
        $bodega = DB::table('ubicaciones_taller')->insertGetId(['nombre' => 'Bodega', 'nombre_normalizado' => 'bodega', 'creada_por' => $admin->id, 'created_at' => now(), 'updated_at' => now()]);
        $toga = DB::table('articulos_taller')->insertGetId(['nombre' => 'Toga', 'referencia' => 'T', 'referencia_normalizada' => 't', 'unidad_base' => 'pieza', 'unidad_normalizada' => 'pieza', 'modalidad' => 'reutilizable',
            'reutilizable' => true, 'campos_especificacion' => '[]', 'creado_por' => $admin->id, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('existencias_taller')->insert(['articulo_id' => $toga, 'ubicacion_id' => $bodega, 'aptas' => 10, 'conteo_inicial_en' => now(), 'created_at' => now(), 'updated_at' => now()]);
        [$una, $dos] = [$this->ceremonia($admin, 5), $this->ceremonia($admin, 60)];
        $pedido = fn (int $cantidad, int $revision, ?string $intencion = null): array => ['intencion' => $intencion ?? (string) Str::uuid(), 'revision' => $revision, 'prendas' => [['articulo_id' => $toga, 'cantidad' => $cantidad]]];
        $ruta = '/api/administracion/taller/pedidos/';

        // El primer pedido de la ceremonia, armado por dos administradores a la vez.
        $this->assertSame([200, 409], $this->competir([$admin, $ruta.$una, $pedido(6, 0)], [$otro, $ruta.$una, $pedido(9, 0)], 'insert into `necesidades_preparacion`', '`ceremonias`'));
        $this->assertSame([1, 6, 1], [DB::table('necesidades_preparacion')->count(), (int) DB::table('renglones_preparacion')->value('cantidad_confirmada'), (int) DB::table('necesidades_preparacion')->value('revision')]);
        // Un cambio a la vez que otro.
        $this->assertSame([200, 409], $this->competir([$otro, $ruta.$una, $pedido(8, 1)], [$admin, $ruta.$una, $pedido(3, 1)], 'update `renglones_preparacion`', '`ceremonias`'));
        $this->assertSame(8, (int) DB::table('renglones_preparacion')->value('cantidad_confirmada'));
        // Doble clic: la misma operación llega dos veces y se guarda una.
        $doble = $pedido(7, 0, (string) Str::uuid());
        $this->assertSame([200, 200], $this->competir([$admin, $ruta.$dos, $doble], [$admin, $ruta.$dos, $doble], 'insert into `necesidades_preparacion`', '`users`'));
        $this->assertSame([2, 1], [DB::table('necesidades_preparacion')->count(), DB::table('operaciones_taller')->where('ceremonia_id', $dos)->count()]);

        // Hay 10 y se piden 8 y 7: dos personas entregan a la vez y nunca salen más de las que hay.
        $renglones = DB::table('renglones_preparacion')->orderBy('id')->get(['id', 'revision', 'cantidad_confirmada']);
        $entrega = fn (int $cual): array => ['intencion' => (string) Str::uuid(), 'recibe' => 'Persona de prueba', 'prendas' => [['renglon_id' => $renglones[$cual]->id, 'revision' => $renglones[$cual]->revision, 'cantidad' => $renglones[$cual]->cantidad_confirmada]]];
        $this->assertSame([200, 422], $this->competir([$taller, "/api/taller/pedidos/{$una}/entrega", $entrega(0)], [$ayudante, "/api/taller/pedidos/{$dos}/entrega", $entrega(1)], 'update `existencias_taller`', '`existencias_taller`'));
        $this->assertSame([2, 8, 1], [(int) DB::table('existencias_taller')->value('aptas'), (int) DB::table('salidas_taller')->sum('cantidad'), DB::table('custodias_taller')->count()]);
        // Dos personas reciben lo mismo.
        $recibir = fn (): array => ['intencion' => (string) Str::uuid(), 'prendas' => [['renglon_id' => $renglones[0]->id, 'faltaban' => 8, 'bien' => 7, 'perdidas' => 1]]];
        $this->assertSame([200, 409], $this->competir([$taller, "/api/taller/pedidos/{$una}/recepcion", $recibir()], [$ayudante, "/api/taller/pedidos/{$una}/recepcion", $recibir()], 'update `existencias_taller`', '`renglones_preparacion`'));
        $this->assertSame([9, 1], [(int) DB::table('existencias_taller')->value('aptas'), (int) DB::table('custodias_taller')->value('perdidas')]);
        // Limitar una cuenta mientras entrega: quien llega después encuentra el permiso nuevo.
        $limitar = ['intencion' => (string) Str::uuid(), 'limitada' => true, 'ceremonias' => [$una], 'huella' => hash('sha256', json_encode([false, []]))];
        $this->assertSame([200, 404], $this->competir([$admin, "/api/administracion/taller/personas/{$taller->id}/alcance", $limitar], [$taller, "/api/taller/pedidos/{$dos}/entrega", $entrega(1)], 'insert into `alcances_taller`', '`users`'));

        // Con una pérdida anotada, la migración no retrocede: no la sabría guardar.
        $migracion = require database_path('migrations/2026_12_31_000038_crear_pedidos_de_prendas.php');
        try {
            $migracion->down();
            $this->fail('La migración no debe retroceder con pérdidas anotadas.');
        } catch (RuntimeException $error) {
            $this->assertStringContainsString('no se cambió nada', $error->getMessage());
        }
        $this->assertTrue(DB::getSchemaBuilder()->hasTable('alcances_taller'));
        DB::table('movimientos_inventario')->where('tipo', 'perdida')->delete();
        DB::table('incidencias_taller')->where('tipo', 'perdida')->delete();
        DB::table('custodias_taller')->update(['perdidas' => 0]);
        $migracion->down();
        $this->assertFalse(DB::getSchemaBuilder()->hasTable('alcances_taller'));
        $this->assertFalse(DB::getSchemaBuilder()->hasColumn('necesidades_preparacion', 'revision'));
        $migracion->up();
        // Lo que ya existía queda visto y conserva su turno.
        $fila = DB::table('necesidades_preparacion')->first();
        $this->assertSame([true, true, 0], [$fila->enviado_en !== null, $fila->programacion_vista !== null, (int) $fila->revision]);
        $this->assertSame(0, Artisan::call('migrate:status'));
    }

    private function cuenta(string $rol): User
    {
        $cuenta = User::query()->create(['name' => 'Carrera '.$rol, 'email' => Str::uuid().'@example.invalid', 'password' => 'Clave-carrera-12']);
        $cuenta->roles()->attach(Rol::query()->where('codigo', $rol)->firstOrFail()->id);

        return $cuenta;
    }

    private function ceremonia(User $admin, int $dias): int
    {
        $institucion = DB::table('instituciones')->insertGetId(['nombre' => 'Institución '.$dias, 'tipo' => 'colegio', 'created_at' => now(), 'updated_at' => now()]);
        $evento = DB::table('eventos')->insertGetId(['institucion_id' => $institucion, 'fecha' => now('America/Bogota')->addDays($dias)->toDateString(), 'actor_id' => $admin->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', (string) $dias), 'created_at' => now(), 'updated_at' => now()]);

        return DB::table('ceremonias')->insertGetId(['evento_id' => $evento, 'nombre' => 'Ceremonia '.$dias, 'orden' => 1, 'created_at' => now(), 'updated_at' => now()]);
    }

    /**
     * El primero se detiene justo antes de $pausa. El segundo empieza y, cuando va a esperar en $senal, el primero sigue.
     *
     * @param  array{0: User, 1: string, 2: array<string, mixed>}  $primero
     * @param  array{0: User, 1: string, 2: array<string, mixed>}  $segundo
     * @return list<int> respuestas
     */
    private function competir(array $primero, array $segundo, string $pausa, string $senal): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $app['db']->setDefaultConnection('mysql_pruebas');
            $pedido = json_decode(fgets(STDIN), true);
            $app['db']->connection()->beforeExecuting(function (string $sql) use ($pedido): void {
                static $hecho = false;
                if ($hecho || ! str_contains(strtolower($sql), $pedido['marca']) || (! $pedido['espera'] && ! str_contains($sql, 'for update'))) { return; }
                $hecho = true;
                fwrite(STDOUT, "en-la-marca\n"); fflush(STDOUT);
                if ($pedido['espera'] && trim((string) fgets(STDIN)) !== 'continuar') { exit(1); }
            });
            $app['auth']->guard('web')->setUser(App\Models\User::query()->findOrFail($pedido['actor']));
            $solicitud = Illuminate\Http\Request::create($pedido['ruta'], 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($pedido['datos']));
            $solicitud->headers->set('Accept', 'application/json');
            $solicitud->headers->set('X-ME-Contrato', 'taller');
            fwrite(STDOUT, 'http:'.$app->make(Illuminate\Contracts\Http\Kernel::class)->handle($solicitud)->getStatusCode()."\n");
            PHP;
        $config = config('database.connections.mysql_pruebas');
        $abrir = function (array $quien, string $marca, bool $espera) use ($programa, $config): array {
            $entrada = new InputStream;
            $entrada->write(json_encode(['actor' => $quien[0]->id, 'ruta' => $quien[1], 'datos' => $quien[2], 'marca' => $marca, 'espera' => $espera])."\n");
            $proceso = new Process([PHP_BINARY, '-r', $programa], base_path(), [
                'APP_ENV' => 'testing', 'DB_CONNECTION' => 'mysql_pruebas', 'APP_KEY' => config('app.key'), 'ME_TALLER_HABILITADO' => 'true', 'CACHE_STORE' => 'array', 'LOG_CHANNEL' => 'null',
                'ME_MYSQL_TEST_PORT' => (string) $config['port'], 'ME_MYSQL_TEST_USERNAME' => $config['username'], 'ME_MYSQL_TEST_PASSWORD' => $config['password'], 'ME_MYSQL_TEST_DATABASE' => (string) $config['database'],
            ], $entrada, 40);
            $proceso->start();
            $this->assertTrue($proceso->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'en-la-marca')), $proceso->getOutput().$proceso->getErrorOutput());

            return [$proceso, $entrada];
        };
        [$uno, $entradaUno] = $abrir($primero, $pausa, true);
        [$dos, $entradaDos] = $abrir($segundo, $senal, false);
        $entradaDos->close();
        usleep(150_000);
        $entradaUno->write("continuar\n");
        $entradaUno->close();

        return array_map(function (Process $proceso): int {
            $proceso->wait();
            $this->assertSame(1, preg_match('/http:(\d+)/', $proceso->getOutput(), $codigo), $proceso->getOutput().$proceso->getErrorOutput());

            return (int) $codigo[1];
        }, [$uno, $dos]);
    }
}
