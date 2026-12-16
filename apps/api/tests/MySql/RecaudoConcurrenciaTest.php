<?php

namespace Tests\MySql;

use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class RecaudoConcurrenciaTest extends TestCase
{
    public function test_dos_procesos_confirman_una_sola_vez(): void
    {
        $db = MySqlConcurrente::verificar();
        $serie = 'F2C'.Str::lower(Str::random(6));
        $escenario = EscenarioConsultasVendedor::preparar(Str::random(25), prefijo: strtolower($serie));
        $registrador = $escenario['cuentas']['a'];
        $finanzas = $escenario['cuentas']['finanzas'];
        $otro = User::factory()->create();
        $otro->roles()->attach(Rol::where('codigo', 'finanzas')->sole()->id);
        config(['comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $base = '/api/comercial/ventas';
        $venta = $this->actingAs($registrador)->postJson($base, [
            'operation_id' => (string) Str::uuid(), 'registro_id' => $escenario['asignada']->id,
            'paquete_id' => $escenario['paquetes'][0], 'revision_paquete' => 2,
        ])->assertCreated()->json('venta_id');
        $abono = $this->postJson("$base/$venta/abonos", [
            'operation_id' => (string) Str::uuid(), 'importe_cop' => '80000',
            'serie' => $serie, 'referencia_fisica' => '0001', 'medio' => 'Efectivo',
        ])->assertCreated()->json('abono_id');
        $ruta = "$base/$venta/abonos/$abono/confirmacion";
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $db = Tests\MySql\MySqlConcurrente::verificar();
            $db->beforeExecuting(static function (string $sql): void {
                if (str_contains($sql, 'from `ventas`') && str_contains($sql, 'for update')) {
                    fwrite(STDOUT, "listo\n");
                    fflush(STDOUT);
                }
            });
            config(['comercial.habilitado' => true]);
            [$actor, $ruta, $operacion] = array_slice($argv, 1);
            Illuminate\Support\Facades\Auth::guard('web')->setUser(App\Models\User::findOrFail($actor));
            $peticion = Illuminate\Http\Request::create($ruta, 'POST', ['operation_id' => $operacion],
                server: ['HTTP_ACCEPT' => 'application/json']);
            $respuesta = $app->make(Illuminate\Contracts\Http\Kernel::class)->handle($peticion);
            echo $respuesta->getStatusCode();
            PHP;
        $procesos = $operaciones = $estados = [];
        $db->beginTransaction();
        try {
            $db->table('ventas')->where('id', $venta)->lockForUpdate()->first();
            foreach ([$finanzas, $otro] as $actor) {
                $operaciones[$actor->id] = (string) Str::uuid();
                $proceso = new Process([PHP_BINARY, '-r', $programa, $actor->id, $ruta, $operaciones[$actor->id]],
                    base_path(), MySqlConcurrente::entornoHijo(), timeout: 35);
                $procesos[$actor->id] = $proceso;
                $proceso->start();
            }
            foreach ($procesos as $proceso) {
                $this->assertTrue($proceso->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'listo')));
            }
            $db->commit();
            foreach ($procesos as $id => $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput());
                $estados[$id] = (int) trim(substr($proceso->getOutput(), strlen("listo\n")));
            }
            $this->assertEqualsCanonicalizing([200, 409], array_values($estados));
            $ganador = array_search(200, $estados, true);
            $perdedor = array_search(409, $estados, true);
            $oficial = $db->table('abonos')->where('id', $abono)->first();
            $this->assertSame($ganador, $oficial->confirmado_por);
            $this->assertNotNull($oficial->confirmado_en);
            $this->assertEquals(80000, $oficial->importe_cop);
            $auditoria = $db->table('operaciones_comerciales')->where('abono_id', $abono)->where('accion', 'confirmar')->sole();
            $this->assertSame($ganador, $auditoria->actor_id);
            $this->assertSame($operaciones[$ganador], $auditoria->operation_id);
            $this->actingAs(User::findOrFail($ganador))->postJson($ruta, ['operation_id' => $auditoria->operation_id])
                ->assertOk()->assertExactJson(json_decode($auditoria->resultado, true, flags: JSON_THROW_ON_ERROR));
            $this->actingAs(User::findOrFail($perdedor))->getJson("$base/$venta?historial=1&abono_id=$abono")
                ->assertOk()->assertJsonPath('recibos.data.0.confirmado_por', $ganador)->assertJsonPath('recaudado_cop', '80000');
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
