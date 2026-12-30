<?php

namespace Tests\MySql;

use App\Models\Registro;
use App\Models\User;
use Illuminate\Database\Connection;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/** Procesos y conexiones independientes que chocan sobre la misma foto. */
class FotosConcurrenciaTest extends TestCase
{
    use EscenarioFotos;

    private Connection $db;

    /** @var list<User> */
    private array $admins;

    private Registro $registro;

    protected function setUp(): void
    {
        parent::setUp();
        $this->db = MySqlConcurrente::verificar();
        $this->almacenPropio();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $this->admins = [$this->cuenta('administrador'), $this->cuenta('administrador')];
        $numero = (string) random_int(100000000, 999999999);
        $evento = $this->graduacion($this->admins[0], $this->institucion('Colegio '.$numero, $numero));
        ['registro' => $this->registro] = $this->unida($this->admins[0], $evento, $numero, "graduando-{$numero}@example.invalid");
        $this->pasada($evento);
    }

    public function test_dos_personas_registran_la_misma_foto_a_la_vez_y_queda_una(): void
    {
        $datos = $this->foto(random_int(1, 999999));
        $huella = hash('sha256', $datos);
        $rutas = array_map(function (User $admin) use ($datos): string {
            $subida = $this->abrir($admin, $this->registro->id, $datos)->json('data');
            $this->call('PUT', $subida['enlace']['url'], server: ['CONTENT_TYPE' => 'image/jpeg', 'CONTENT_LENGTH' => strlen($datos)], content: $datos)->assertNoContent();

            return "/api/administracion/fotos/subidas/{$subida['id']}/registro";
        }, $this->admins);
        $this->assertSame([200, 200], $this->chocar([[$this->admins[0]->id, $rutas[0], []], [$this->admins[1]->id, $rutas[1], []]]));
        $foto = $this->db->table('fotos')->where('huella', $huella)->get();
        $this->assertCount(1, $foto);
        $this->assertSame(1, $this->db->table('fotos_de_personas')->where('foto_id', $foto[0]->id)->count());
        // Solo queda el archivo de la que ganó, y un solo trabajo para prepararla.
        $this->assertSame([$foto[0]->subida], Storage::disk('local')->allFiles());
        $this->assertSame(1, $this->db->table('eventos_de_fotos')->where('registro_id', $this->registro->id)->where('accion', 'subida')->count());
    }

    public function test_la_misma_foto_para_dos_personas_a_la_vez_se_guarda_una_vez(): void
    {
        $numero = $this->registro->graduando->numero_documento.'9';
        ['registro' => $otro] = $this->unida($this->admins[0], $this->registro->ceremonia->evento, $numero, "graduando-{$numero}@example.invalid");
        $una = $this->subir($this->admins[0], $this->registro->id, $this->foto(random_int(1, 999999)));
        $ruta = "/api/administracion/fotos/{$una}/personas";
        $this->assertSame([200, 200], $this->chocar([[$this->admins[0]->id, $ruta, ['registros' => [$otro->id]]], [$this->admins[1]->id, $ruta, ['registros' => [$otro->id]]]], $otro->id));
        $this->assertSame(1, $this->db->table('fotos_de_personas')->where('registro_id', $otro->id)->count());
    }

    public function test_publicar_dos_veces_a_la_vez_publica_una_y_avisa_una(): void
    {
        $venta = $this->comprar($this->registro, 1);
        $una = $this->subir($this->admins[0], $this->registro->id, $this->foto(random_int(1, 999999)));
        $ruta = "/api/administracion/fotos/personas/{$this->registro->id}/publicacion";
        $cuerpo = fn (): array => ['venta_id' => $venta, 'fotos' => [$una], 'operation_id' => $this->uuid()];
        $this->assertEqualsCanonicalizing([200, 409], $this->chocar([[$this->admins[0]->id, $ruta, $cuerpo()], [$this->admins[1]->id, $ruta, $cuerpo()]]));
        $this->assertSame(1, $this->db->table('avisos_a_graduandos')->where('registro_id', $this->registro->id)->count());
        $this->assertSame(1, $this->db->table('eventos_de_fotos')->where('registro_id', $this->registro->id)->where('accion', 'publicada')->count());

        // El mismo toque repetido devuelve el mismo resultado.
        $otra = $this->subir($this->admins[0], $this->registro->id, $this->foto(random_int(1, 999999)));
        $mismo = ['fotos' => [$otra], 'confirmo_cantidad' => true] + $cuerpo();
        $this->assertSame([200, 200], $this->chocar([[$this->admins[0]->id, $ruta, $mismo], [$this->admins[0]->id, $ruta, $mismo]]));
        $this->assertSame(2, $this->db->table('eventos_de_fotos')->where('registro_id', $this->registro->id)->where('accion', 'publicada')->count());
    }

    public function test_publicar_y_quitar_a_la_vez_deja_un_solo_resultado(): void
    {
        $venta = $this->comprar($this->registro, 1);
        $una = $this->subir($this->admins[0], $this->registro->id, $this->foto(random_int(1, 999999)));
        $base = "/api/administracion/fotos/personas/{$this->registro->id}";
        $estados = $this->chocar([[$this->admins[0]->id, $base.'/publicacion', ['venta_id' => $venta, 'fotos' => [$una], 'operation_id' => $this->uuid()]], [$this->admins[1]->id, $base.'/descarte', ['fotos' => [$una], 'operation_id' => $this->uuid()]]]);
        $this->assertEqualsCanonicalizing([200, 409], $estados);
        $this->assertSame($estados[0] === 200 ? 'publicada' : null, $this->db->table('fotos_de_personas')->where('id', $una)->value('estado'));
    }

    /** Retiene la inscripción hasta que los dos procesos la esperan. @param list<array{int, string, array<string, mixed>}> $peticiones @return list<int> */
    private function chocar(array $peticiones, ?int $registro = null): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $db = Tests\MySql\MySqlConcurrente::verificar();
            [$actor, $ruta, $cuerpo, $carpeta] = array_slice($argv, 1);
            $db->beforeExecuting(static function (string $sql): void {
                static $avisado = false;
                if (! $avisado && str_contains($sql, 'for update')) {
                    $avisado = true;
                    fwrite(STDOUT, "listo\n");
                    fflush(STDOUT);
                }
            });
            config(['comercial.habilitado' => true, 'catalogo.habilitado' => true, 'cache.default' => 'array', 'cache.limiter' => 'array', 'portal.disco' => 'local', 'filesystems.disks.local.root' => $carpeta]);
            Illuminate\Support\Facades\Auth::guard('web')->setUser(App\Models\User::findOrFail($actor));
            $peticion = Illuminate\Http\Request::create($ruta, 'POST', json_decode($cuerpo, true), server: ['HTTP_ACCEPT' => 'application/json']);
            $respuesta = $app->make(Illuminate\Contracts\Http\Kernel::class)->handle($peticion);
            echo 'http:'.$respuesta->getStatusCode();
            PHP;
        $procesos = [];
        $this->db->beginTransaction();
        try {
            $this->db->table('registros')->where('id', $registro ?? $this->registro->id)->lockForUpdate()->first();
            foreach ($peticiones as [$actor, $ruta, $cuerpo]) {
                $procesos[] = $proceso = new Process([PHP_BINARY, '-r', $programa, (string) $actor, $ruta, json_encode($cuerpo, JSON_THROW_ON_ERROR), Storage::disk('local')->path('')], base_path(), MySqlConcurrente::entornoHijo(), timeout: 40);
                $proceso->start();
            }
            foreach ($procesos as $proceso) {
                $this->assertTrue($proceso->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'listo')), $proceso->getOutput().$proceso->getErrorOutput());
            }
            usleep(400000);
            $this->db->commit();

            return array_map(function (Process $proceso): int {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput());
                $this->assertSame(1, preg_match('/http:(\d+)/', $proceso->getOutput(), $partes), $proceso->getOutput());

                return (int) $partes[1];
            }, $procesos);
        } finally {
            if ($this->db->transactionLevel()) {
                $this->db->rollBack();
            }
            foreach ($procesos as $proceso) {
                $proceso->stop(0);
            }
        }
    }
}
