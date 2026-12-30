<?php

namespace Tests\MySql;

use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class FolioConcurrenciaTest extends TestCase
{
    public function test_ventas_simultaneas_reciben_folios_unicos_y_una_intencion_repetida_no_duplica(): void
    {
        $db = MySqlConcurrente::verificar();
        $escenario = EscenarioConsultasVendedor::preparar(Str::random(25), prefijo: 'fc'.Str::lower(Str::random(6)));
        ['a' => $a, 'b' => $b] = $escenario['cuentas'];
        $paquete = $escenario['paquetes'][0];
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $db = Tests\MySql\MySqlConcurrente::verificar();
            $db->beforeExecuting(static function (string $sql): void {
                if (str_contains($sql, 'from `users`') && str_contains($sql, 'for update')) {
                    fwrite(STDOUT, "listo\n");
                    fflush(STDOUT);
                }
            });
            config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
            [$actor, $registro, $paquete, $operacion] = array_slice($argv, 1);
            Illuminate\Support\Facades\Auth::guard('web')->setUser(App\Models\User::findOrFail($actor));
            $peticion = Illuminate\Http\Request::create('/api/comercial/ventas', 'POST', ['operation_id' => $operacion,
                'registro_id' => (int) $registro, 'paquete_id' => (int) $paquete, 'revision_paquete' => 2],
                server: ['HTTP_ACCEPT' => 'application/json']);
            $respuesta = $app->make(Illuminate\Contracts\Http\Kernel::class)->handle($peticion);
            echo $respuesta->getStatusCode().' '.(json_decode($respuesta->getContent(), true)['venta_id'] ?? '-');
            PHP;
        $repetida = (string) Str::uuid();
        $intenciones = [
            'a1' => [$a, $escenario['asignada']->id, $repetida, $paquete],
            'a1-bis' => [$a, $escenario['asignada']->id, $repetida, $paquete],
            'a2' => [$a, $escenario['asignada']->id, (string) Str::uuid(), $escenario['paquetes'][1]],
            'b1' => [$b, $escenario['registroB']->id, (string) Str::uuid(), $paquete],
        ];
        $procesos = $salidas = [];
        $db->beginTransaction();
        try {
            // Retener la secuencia obliga a las ventas a esperar juntas el mismo número.
            $db->table('secuencias')->where('nombre', 'venta')->lockForUpdate()->first();
            $antes = (int) $db->table('ventas')->max('folio');
            foreach ($intenciones as $clave => [$actor, $registro, $operacion, $unPaquete]) {
                $procesos[$clave] = new Process([PHP_BINARY, '-r', $programa, $actor->id, $registro, $unPaquete, $operacion],
                    base_path(), MySqlConcurrente::entornoHijo(), timeout: 45);
                $procesos[$clave]->start();
            }
            foreach ($procesos as $proceso) {
                $this->assertTrue($proceso->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'listo')));
            }
            usleep(300000);
            $db->commit();
            foreach ($procesos as $clave => $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput());
                $salidas[$clave] = explode(' ', trim(str_replace('listo', '', $proceso->getOutput())));
            }
            foreach ($salidas as $clave => [$estado]) {
                $this->assertSame('201', $estado, $clave);
            }
            $this->assertSame($salidas['a1'][1], $salidas['a1-bis'][1]);
            $ids = array_values(array_unique(array_column($salidas, 1)));
            $this->assertCount(3, $ids);
            $folios = $db->table('ventas')->whereIn('id', $ids)->pluck('folio')->map(fn ($f) => (int) $f)->sort()->values()->all();
            $this->assertSame([$antes + 1, $antes + 2, $antes + 3], $folios);
            $this->assertSame($antes + 3, (int) $db->table('secuencias')->where('nombre', 'venta')->value('valor'));
            $this->assertSame(1, $db->table('operaciones_comerciales')->where('operation_id', $repetida)->count());
            $this->assertSame(0, (int) $db->table('ventas')->selectRaw('COUNT(*) - COUNT(DISTINCT folio) d')->value('d'));

            // La misma intención recuperada después, como una cola sin conexión, conserva venta y folio.
            config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
            $folio = $db->table('ventas')->where('id', $salidas['a1'][1])->value('folio');
            $this->actingAs($a)->postJson('/api/comercial/ventas', ['operation_id' => $repetida,
                'registro_id' => $escenario['asignada']->id, 'paquete_id' => $paquete, 'revision_paquete' => 2])
                ->assertCreated()->assertJsonPath('venta_id', $salidas['a1'][1]);
            $this->postJson('/api/comercial/ventas', ['operation_id' => $repetida,
                'registro_id' => $escenario['asignada']->id, 'paquete_id' => $escenario['paquetes'][1], 'revision_paquete' => 2])
                ->assertStatus(409);
            $this->assertSame($folio, $db->table('ventas')->where('id', $salidas['a1'][1])->value('folio'));
            $this->assertSame($antes + 3, (int) $db->table('secuencias')->where('nombre', 'venta')->value('valor'));
        } finally {
            if ($db->transactionLevel()) {
                $db->rollBack();
            }
            foreach ($procesos as $proceso) {
                if ($proceso->isRunning()) {
                    $proceso->stop(0);
                }
            }
        }
    }
}
