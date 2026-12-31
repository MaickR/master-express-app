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

/**
 * Carreras reales entre procesos PHP sobre MySQL: últimas unidades, doble envío, revocación y suspensión
 * en ambos órdenes. El primer proceso se retiene justo antes de un FOR UPDATE; el segundo avisa cuando pide su bloqueo.
 */
class TallerInventarioConcurrenciaTest extends TestCase
{
    private array $ids = [];

    public function test_carreras_de_inventario_no_duplican_ni_dejan_saldos_negativos(): void
    {
        $conexion = DB::connection('mysql_pruebas');
        $this->assertNotSame(3328, (int) $conexion->getConfig('port'));
        $this->assertSame('masterexpress_control_test', $conexion->selectOne('SELECT DATABASE() AS esquema')->esquema);
        DB::setDefaultConnection('mysql_pruebas');
        config(['taller.habilitado' => true, 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        try {
            $this->escenario();
            ['uno' => $uno, 'dos' => $dos, 'admin' => $admin, 'r1' => $r1, 'r2' => $r2, 'existencia' => $existencia, 'ubicacion' => $ubicacion] = $this->ids;
            $revision = fn () => (int) DB::table('existencias_taller')->where('id', $existencia)->value('revision');

            // Dos ceremonias piden las últimas 8 unidades a la vez: solo una las obtiene.
            $rev = $revision();
            $salidas = $this->competir(
                ['accion' => 'apartar', 'actor' => $uno, 'renglon' => $r1, 'revision' => $rev, 'cantidad' => 8, 'intencion' => (string) Str::uuid()],
                ['accion' => 'apartar', 'actor' => $dos, 'renglon' => $r2, 'revision' => $rev, 'cantidad' => 8, 'intencion' => (string) Str::uuid()],
                'apartados_taller', 'existencias_taller', 'compitiendo');
            $codigos = [$this->http($salidas[0]), $this->http($salidas[1])];
            $this->assertSame(200, $codigos[0], $salidas[0]);
            $this->assertContains($codigos[1], [409, 422], $salidas[1]);
            $fila = DB::table('existencias_taller')->where('id', $existencia)->first();
            $this->assertSame([8, 8], [(int) $fila->aptas, (int) $fila->apartadas]);
            $this->assertSame(1, DB::table('apartados_taller')->count());
            $this->assertSame(1, DB::table('movimientos_inventario')->where('tipo', 'apartado')->count());

            // Doble envío de la misma intención: una sola escritura y la misma constancia.
            $this->reiniciar();
            $misma = (string) Str::uuid();
            $pedido = ['accion' => 'apartar', 'actor' => $uno, 'renglon' => $r1, 'revision' => $revision(), 'cantidad' => 3, 'intencion' => $misma];
            $salidas = $this->competir($pedido, $pedido, 'operaciones_taller', 'users', 'compitiendo');
            $this->assertSame([200, 200], [$this->http($salidas[0]), $this->http($salidas[1])]);
            $this->assertSame(1, (int) str_contains($salidas[0], 'recuperada:1') + (int) str_contains($salidas[1], 'recuperada:1'));
            $this->assertSame(3, (int) DB::table('existencias_taller')->where('id', $existencia)->value('apartadas'));
            $this->assertSame(1, DB::table('apartados_taller')->count());

            // Doble toque en «Entregar»: una sola salida, un solo préstamo y la misma constancia.
            $this->reiniciar();
            $pedido = ['accion' => 'entregas', 'actor' => $uno, 'renglon' => $r1, 'revision' => 1, 'revision_existencia' => $revision(), 'cantidad' => 3, 'intencion' => (string) Str::uuid()];
            $salidas = $this->competir($pedido, $pedido, 'operaciones_taller', 'users', 'compitiendo');
            $this->assertSame([200, 200], [$this->http($salidas[0]), $this->http($salidas[1])], $salidas[0].$salidas[1]);
            $this->assertSame(1, (int) str_contains($salidas[0], 'recuperada:1') + (int) str_contains($salidas[1], 'recuperada:1'));
            $fila = DB::table('existencias_taller')->where('id', $existencia)->first();
            $this->assertSame([5, 0, 3, 1, 1], [(int) $fila->aptas, (int) $fila->apartadas, (int) DB::table('salidas_taller')->where('renglon_id', $r1)->sum('cantidad'),
                DB::table('custodias_taller')->where('renglon_id', $r1)->count(), DB::table('operaciones_taller')->where('renglon_id', $r1)->count()]);

            // Dos ceremonias entregan a la vez las últimas ocho: solo una lo logra.
            $this->reiniciar();
            $rev = $revision();
            $salidas = $this->competir(
                ['accion' => 'entregas', 'actor' => $uno, 'renglon' => $r1, 'revision' => 1, 'revision_existencia' => $rev, 'cantidad' => 8, 'intencion' => (string) Str::uuid()],
                ['accion' => 'entregas', 'actor' => $dos, 'renglon' => $r2, 'revision' => 1, 'revision_existencia' => $rev, 'cantidad' => 8, 'intencion' => (string) Str::uuid()],
                'apartados_taller', 'existencias_taller', 'compitiendo');
            $this->assertSame([200, 409], [$this->http($salidas[0]), $this->http($salidas[1])], $salidas[0].$salidas[1]);
            $this->assertSame([0, 8], [(int) DB::table('existencias_taller')->where('id', $existencia)->value('aptas'), (int) DB::table('salidas_taller')->whereIn('renglon_id', [$r1, $r2])->sum('cantidad')]);

            // Revocación antes del bloqueo de la escritura: la escritura queda rechazada.
            $this->reiniciar();
            $concesion = (int) DB::table('concesiones_ubicacion_taller')->where('cuenta_id', $uno)->value('id');
            $salidas = $this->competir(
                ['accion' => 'apartar', 'actor' => $uno, 'renglon' => $r1, 'revision' => $revision(), 'cantidad' => 2, 'intencion' => (string) Str::uuid()],
                ['accion' => 'revocar', 'actor' => $admin, 'concesion' => $concesion],
                'users', 'concesiones_ubicacion_taller', 'revocada');
            $this->assertSame(404, $this->http($salidas[0]));
            $this->assertSame(0, DB::table('apartados_taller')->count());
            $this->restaurarConcesion($concesion);

            // Revocación mientras la escritura ya tiene la ubicación: espera y la escritura termina completa.
            $this->reiniciar();
            $salidas = $this->competir(
                ['accion' => 'apartar', 'actor' => $uno, 'renglon' => $r1, 'revision' => $revision(), 'cantidad' => 2, 'intencion' => (string) Str::uuid()],
                ['accion' => 'revocar', 'actor' => $admin, 'concesion' => $concesion],
                'existencias_taller', 'concesiones_ubicacion_taller', 'compitiendo');
            $this->assertSame(200, $this->http($salidas[0]));
            $this->assertStringContainsString('revocada', $salidas[1]);
            $this->assertNull(DB::table('concesiones_ubicacion_taller')->where('id', $concesion)->value('marca_vigente'));
            $this->assertSame(2, (int) DB::table('existencias_taller')->where('id', $existencia)->value('apartadas'));
            $this->restaurarConcesion($concesion);

            // Suspensión en ambos órdenes.
            $this->reiniciar();
            $salidas = $this->competir(
                ['accion' => 'apartar', 'actor' => $uno, 'renglon' => $r1, 'revision' => $revision(), 'cantidad' => 2, 'intencion' => (string) Str::uuid()],
                ['accion' => 'suspender', 'actor' => $uno],
                'users', 'users', 'suspendida');
            $this->assertSame(403, $this->http($salidas[0]));
            $this->assertSame(0, DB::table('apartados_taller')->count());
            User::query()->whereKey($uno)->update(['activa' => true]);

            $this->reiniciar();
            $salidas = $this->competir(
                ['accion' => 'apartar', 'actor' => $uno, 'renglon' => $r1, 'revision' => $revision(), 'cantidad' => 2, 'intencion' => (string) Str::uuid()],
                ['accion' => 'suspender', 'actor' => $uno],
                'existencias_taller', 'users', 'compitiendo');
            $this->assertSame(200, $this->http($salidas[0]));
            $this->assertStringContainsString('suspendida', $salidas[1]);
            $this->assertFalse((bool) User::query()->whereKey($uno)->value('activa'));
            User::query()->whereKey($uno)->update(['activa' => true]);

            // Ningún saldo quedó negativo ni con más apartadas que aptas.
            $this->assertSame(0, DB::table('existencias_taller')->whereColumn('apartadas', '>', 'aptas')->count());
        } finally {
            $this->limpiar();
        }
    }

    private function escenario(): void
    {
        $uno = $this->cuenta('inventario');
        $dos = $this->cuenta('inventario');
        $admin = $this->cuenta('administrador');
        $institucion = Institucion::query()->create(['nombre' => 'Instituto carrera inventario', 'tipo' => 'universidad']);
        $ceremonias = [];
        foreach (['2099-04-17', '2099-05-02'] as $indice => $fecha) {
            $evento = (new Evento)->forceFill([
                'institucion_id' => $institucion->id, 'fecha' => $fecha, 'actor_id' => $admin->id,
                'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', (string) Str::uuid()),
            ]);
            $evento->saveOrFail();
            $ceremonia = (new Ceremonia)->forceFill(['evento_id' => $evento->id, 'nombre' => 'Ceremonia carrera '.($indice + 1), 'orden' => 1]);
            $ceremonia->saveOrFail();
            $ceremonias[] = $ceremonia;
        }
        $ahora = now();
        $articulo = DB::table('articulos_taller')->insertGetId([
            'nombre' => 'Toga', 'referencia' => 'TOG-CARRERA', 'referencia_normalizada' => 'tog-carrera', 'variante_normalizada' => '',
            'unidad_base' => 'pieza', 'unidad_normalizada' => 'pieza', 'modalidad' => 'reutilizable', 'reutilizable' => true,
            'campos_especificacion' => '[]', 'activo' => true, 'revision' => 1, 'creado_por' => $uno->id, 'created_at' => $ahora, 'updated_at' => $ahora,
        ]);
        $ubicacion = DB::table('ubicaciones_taller')->insertGetId([
            'nombre' => 'Bodega carrera', 'nombre_normalizado' => 'bodega carrera '.Str::uuid(), 'activa' => true, 'creada_por' => $admin->id,
            'created_at' => $ahora, 'updated_at' => $ahora,
        ]);
        $existencia = DB::table('existencias_taller')->insertGetId([
            'articulo_id' => $articulo, 'ubicacion_id' => $ubicacion, 'conteo_inicial_en' => $ahora, 'conteo_inicial_por' => $uno->id,
            'aptas' => 8, 'created_at' => $ahora, 'updated_at' => $ahora,
        ]);
        $renglones = [];
        foreach ([[$uno, $ceremonias[0]], [$dos, $ceremonias[1]]] as [$cuenta, $ceremonia]) {
            $necesidad = DB::table('necesidades_preparacion')->insertGetId(['ceremonia_id' => $ceremonia->id, 'created_at' => $ahora, 'updated_at' => $ahora]);
            $renglones[] = DB::table('renglones_preparacion')->insertGetId([
                'necesidad_id' => $necesidad, 'articulo_id' => $articulo, 'articulo_clave' => $articulo, 'finalidad' => 'Togas',
                'finalidad_normalizada' => 'togas', 'estado' => 'confirmado', 'cantidad_confirmada' => 10, 'revision' => 1,
                'revision_especificacion' => 1, 'corte_origen' => '{"fecha":"2099-04-17","cancelado":false,"inscritos_efectivos":0,"inscripciones_provisionales":0,"estimacion":null}',
                'colectivo_por_hacer' => 10, 'trabajo_abierto' => 1, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
            DB::table('concesiones_taller')->insert([
                'cuenta_id' => $cuenta->id, 'ceremonia_id' => $ceremonia->id, 'vigente_desde' => $ahora, 'marca_vigente' => 1,
                'concedida_por' => $admin->id, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
            DB::table('concesiones_ubicacion_taller')->insert([
                'cuenta_id' => $cuenta->id, 'ubicacion_id' => $ubicacion, 'vigente_desde' => $ahora, 'marca_vigente' => 1,
                'concedida_por' => $admin->id, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
        }
        $this->ids = [
            'uno' => $uno->id, 'dos' => $dos->id, 'admin' => $admin->id, 'institucion' => $institucion->id,
            'ceremonias' => array_map(fn ($c) => $c->id, $ceremonias), 'eventos' => array_map(fn ($c) => $c->evento_id, $ceremonias),
            'articulo' => $articulo, 'ubicacion' => $ubicacion, 'existencia' => $existencia, 'r1' => $renglones[0], 'r2' => $renglones[1],
        ];
    }

    private function reiniciar(): void
    {
        DB::table('movimientos_inventario')->where('ubicacion_id', $this->ids['ubicacion'])->delete();
        DB::table('salidas_taller')->whereIn('renglon_id', [$this->ids['r1'], $this->ids['r2']])->delete();
        DB::table('custodias_taller')->where('ubicacion_id', $this->ids['ubicacion'])->delete();
        DB::table('apartados_taller')->where('ubicacion_id', $this->ids['ubicacion'])->delete();
        DB::table('operaciones_taller')->where('ubicacion_id', $this->ids['ubicacion'])->delete();
        DB::table('existencias_taller')->where('id', $this->ids['existencia'])->update(['aptas' => 8, 'apartadas' => 0, 'revision' => 1]);
    }

    private function restaurarConcesion(int $concesion): void
    {
        DB::table('concesiones_ubicacion_taller')->where('id', $concesion)->update(['marca_vigente' => 1, 'revocada_en' => null, 'revocada_por' => null]);
    }

    private function limpiar(): void
    {
        if ($this->ids === []) {
            return;
        }
        $this->reiniciar();
        DB::table('concesiones_ubicacion_taller')->where('ubicacion_id', $this->ids['ubicacion'])->delete();
        DB::table('existencias_taller')->where('id', $this->ids['existencia'])->delete();
        DB::table('ubicaciones_taller')->where('id', $this->ids['ubicacion'])->delete();
        DB::table('concesiones_taller')->whereIn('ceremonia_id', $this->ids['ceremonias'])->delete();
        $necesidades = DB::table('renglones_preparacion')->whereIn('id', [$this->ids['r1'], $this->ids['r2']])->pluck('necesidad_id');
        DB::table('renglones_preparacion')->whereIn('id', [$this->ids['r1'], $this->ids['r2']])->delete();
        DB::table('necesidades_preparacion')->whereIn('id', $necesidades)->delete();
        DB::table('articulos_taller')->where('id', $this->ids['articulo'])->delete();
        Ceremonia::query()->whereIn('id', $this->ids['ceremonias'])->delete();
        Evento::query()->whereIn('id', $this->ids['eventos'])->delete();
        Institucion::query()->whereKey($this->ids['institucion'])->delete();
        $cuentas = [$this->ids['uno'], $this->ids['dos'], $this->ids['admin']];
        DB::table('alcances_taller')->whereIn('cuenta_id', $cuentas)->delete();
        DB::table('rol_user')->whereIn('user_id', $cuentas)->delete();
        DB::table('users')->whereIn('id', $cuentas)->delete();
    }

    /** @return array{0: string, 1: string} */
    private function competir(array $primero, array $segundo, string $pausa, string $senal, string $marca): array
    {
        $procesos = [];
        try {
            [$uno, $entrada] = $this->proceso($primero + ['turno' => 'primero', 'pausa' => $pausa, 'senal' => $senal]);
            $procesos[] = $uno;
            $this->assertTrue($uno->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'retenido')), $uno->getErrorOutput().$uno->getOutput());
            $procesos[] = $this->proceso($segundo + ['turno' => 'segundo', 'pausa' => $pausa, 'senal' => $senal])[0];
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
    private function proceso(array $pedido): array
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
                if ($pedido['turno'] === 'primero' && $escribe && str_contains($normal, '`'.$pedido['pausa'].'`') && ! $pausa) {
                    $pausa = true;
                    fwrite(STDOUT, "retenido\n"); fflush(STDOUT);
                    if (trim((string) fgets(STDIN)) !== 'continuar') { throw new RuntimeException('Coordinación interrumpida.'); }
                }
                if ($pedido['turno'] === 'segundo' && $escribe && str_contains($normal, '`'.$pedido['senal'].'`')) {
                    fwrite(STDOUT, "compitiendo\n"); fflush(STDOUT);
                }
            });
            try {
                fwrite(STDOUT, 'accion:'.$pedido['accion'].PHP_EOL);
                if ($pedido['accion'] === 'revocar') {
                    $admin = App\Models\User::query()->findOrFail($pedido['actor']);
                    $app->make(App\Servicios\InventarioTaller::class)->revocarUbicacion($admin, (int) $pedido['concesion']);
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
                    $solicitud = Illuminate\Http\Request::create('/api/taller/renglones/'.$pedido['renglon'].($pedido['accion'] === 'entregas' ? '/entregas' : '/apartados'), 'POST', [
                        'revision_existencia' => (int) ($pedido['revision_existencia'] ?? 0),
                        'intencion' => $pedido['intencion'], 'revision' => (int) $pedido['revision'],
                        'ubicacion_id' => (int) $pedido['ubicacion'], 'cantidad' => (int) $pedido['cantidad'],
                    ]);
                    $solicitud->headers->set('Accept', 'application/json');
                    $respuesta = $kernel->handle($solicitud);
                    $json = json_decode($respuesta->getContent(), true) ?: [];
                    fwrite(STDOUT, 'http:'.$respuesta->getStatusCode().PHP_EOL);
                    fwrite(STDOUT, 'recuperada:'.(($json['recuperada'] ?? false) ? '1' : '0').PHP_EOL);
                    if (isset($json['message'])) fwrite(STDOUT, 'mensaje:'.$json['message'].PHP_EOL);
                }
            } catch (Throwable $error) {
                fwrite(STDOUT, 'error-500 '.$error::class.' '.substr($error->getMessage(), 0, 180).PHP_EOL);
                exit(1);
            }
            PHP;
        $entrada = new InputStream;
        $entrada->write(json_encode($pedido + ['ubicacion' => $this->ids['ubicacion']])."\n");
        if ($pedido['turno'] !== 'primero') {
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
