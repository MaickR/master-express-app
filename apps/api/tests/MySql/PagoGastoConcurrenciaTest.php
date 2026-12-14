<?php

namespace Tests\MySql;

use App\Models\Gasto;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class PagoGastoConcurrenciaTest extends TestCase
{
    public function test_dos_confirmadores_compiten_por_un_solo_pago_auditado(): void
    {
        $db = MySqlConcurrente::verificar();
        $administrador = User::factory()->create();
        $rol = Rol::where('codigo', 'finanzas')->sole();
        $actores = User::factory()->count(2)->create();
        foreach ($actores as $actor) {
            $actor->roles()->attach($rol->id);
        }
        $gasto = new Gasto(['concepto' => 'Pago concurrente QA', 'categoria' => 'Ensayo',
            'fecha' => now('America/Bogota')->toDateString(), 'importe_cop' => '10000']);
        $gasto->forceFill(['responsable_id' => $administrador->id])->saveOrFail();
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $db = Tests\MySql\MySqlConcurrente::verificar();
            $db->beforeExecuting(static function (string $sql): void {
                if (str_contains($sql, 'from `gastos`') && str_contains($sql, 'for update')) {
                    fwrite(STDOUT, "listo\n");
                    fflush(STDOUT);
                }
            });
            config(['comercial.habilitado' => true,'gastos.habilitados' => true]);
            [$cuenta,$gasto,$operacion] = array_slice($argv,1);
            $actor = App\Models\User::findOrFail($cuenta);
            $request = Illuminate\Http\Request::create('/','POST', ['operation_id'=>$operacion, 'revision'=>1,
                'fecha_pago'=>now('America/Bogota')->toDateString()]);
            $request->setUserResolver(fn()=>$actor);
            try {
                $respuesta = app(App\Http\Controllers\PagosGastosController::class)->confirmar($request,$gasto);
                echo $respuesta->getStatusCode();
            } catch (Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) {
                echo $error->getStatusCode();
            }
            PHP;
        $procesos = [];
        $db->beginTransaction();
        try {
            $db->table('gastos')->where('id', $gasto->id)->lockForUpdate()->first();
            foreach ($actores as $actor) {
                $proceso = new Process([PHP_BINARY, '-r', $programa, $actor->id, $gasto->id, (string) Str::uuid()],
                    base_path(), MySqlConcurrente::entornoHijo());
                $proceso->setTimeout(35);
                $procesos[] = $proceso;
                $proceso->start();
            }
            foreach ($procesos as $proceso) {
                $this->assertTrue($proceso->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'listo')));
            }
            $db->commit();
            $estados = [];
            foreach ($procesos as $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput());
                $estados[] = (int) trim(substr($proceso->getOutput(), strlen("listo\n")));
            }
            sort($estados);
            $this->assertSame([200, 409], $estados);
            $this->assertSame(1, $db->table('pagos_gastos')->where('gasto_id', $gasto->id)->count());
            $this->assertSame(1, $db->table('auditoria_gastos')->where('gasto_id', $gasto->id)->where('accion', 'pagar')->count());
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
