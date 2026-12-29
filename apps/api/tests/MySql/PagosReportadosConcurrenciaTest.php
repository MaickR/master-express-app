<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\MedioDePago;
use App\Models\Registro;
use App\Models\User;
use Illuminate\Database\Connection;
use Illuminate\Support\Str;
use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/** Procesos y conexiones independientes que chocan sobre la misma fila. */
class PagosReportadosConcurrenciaTest extends TestCase
{
    use EscenarioGraduando;

    private Connection $db;

    private User $admin;

    private User $vendedor;

    /** @var list<User> */
    private array $finanzas;

    private User $cuenta;

    private Registro $registro;

    protected function setUp(): void
    {
        parent::setUp();
        $this->db = MySqlConcurrente::verificar();
        config(['cache.default' => 'array', 'cache.limiter' => 'array', 'comercial.habilitado' => true, 'catalogo.habilitado' => true]);
        $this->admin = $this->cuenta('administrador');
        $this->vendedor = $this->cuenta('vendedor');
        $this->finanzas = [$this->cuenta('finanzas'), $this->cuenta('finanzas')];
        $numero = (string) random_int(100000000, 999999999);
        $evento = $this->graduacion($this->admin, $this->institucion('Colegio '.$numero, $numero));
        ['cuenta' => $this->cuenta, 'registro' => $this->registro] = $this->unida($this->admin, $evento, $numero, "graduando-{$numero}@example.invalid");
        if (! MedioDePago::hayAlguno()) {
            MedioDePago::query()->forceCreate(['tipo' => 'enlace', 'activo' => true, 'enlace' => 'https://pagos.example.com/x', 'actor_id' => $this->admin->id]);
        }
    }

    public function test_dos_de_finanzas_confirman_a_la_vez_y_queda_un_solo_abono(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $reporte = $this->avisar(['venta_id' => $venta, 'valor' => '200000']);
        $ruta = "/api/comercial/pagos-reportados/{$reporte}/respuesta";
        $estados = $this->chocar('ventas', $venta, [
            [$this->finanzas[0]->id, $ruta, $this->llego('200000')], [$this->finanzas[1]->id, $ruta, $this->llego('200000')],
        ]);
        $this->assertEqualsCanonicalizing([200, 409], $estados);
        $this->assertSame(1, $this->db->table('abonos')->where('venta_id', $venta)->count());
        $this->assertEquals(200000, $this->db->table('abonos')->where('venta_id', $venta)->sum('importe_cop'));
    }

    public function test_finanzas_confirma_mientras_el_vendedor_abona_y_nunca_se_pasa_del_total(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $reporte = $this->avisar(['venta_id' => $venta, 'valor' => '400000']);
        $estados = $this->chocar('ventas', $venta, [
            [$this->finanzas[0]->id, "/api/comercial/pagos-reportados/{$reporte}/respuesta", $this->llego('400000')],
            [$this->vendedor->id, "/api/comercial/ventas/{$venta}/abonos", ['operation_id' => $this->uuid(), 'serie' => 'C', 'referencia_fisica' => substr($this->uuid(), 0, 12), 'medio' => 'Efectivo', 'importe_cop' => '300000']],
        ]);
        $this->assertSame(200, $estados[0]);
        // Si Finanzas entra primero, el abono del vendedor ya no cabe; si entra el vendedor, lo que no cabe queda como excedente.
        $this->assertContains($estados[1], [201, 409, 422]);
        $abonado = (int) $this->db->table('abonos')->where('venta_id', $venta)->sum('importe_cop');
        $excedente = (int) $this->db->table('reportes_de_pago')->where('id', $reporte)->value('excedente_cop');
        $this->assertSame($estados[1] === 201 ? [500000, 200000] : [400000, 0], [$abonado, $excedente]);
    }

    public function test_dos_pagos_del_mismo_pedido_confirmados_a_la_vez_dejan_una_sola_venta(): void
    {
        $paquete = $this->paquete(['vende_portal' => true]);
        $pedido = $this->como($this->cuenta)->postJson('/api/mi-graduacion/pedidos', ['registro_id' => $this->registro->id, 'paquete_id' => $paquete->id, 'revision' => 1, 'operation_id' => $this->uuid()])->assertCreated()->json('data.id');
        $uno = $this->avisar(['pedido_id' => $pedido, 'valor' => '300000']);
        $dos = $this->avisar(['pedido_id' => $pedido, 'valor' => '300000']);
        $estados = $this->chocar('pedidos', $pedido, [
            [$this->finanzas[0]->id, "/api/comercial/pagos-reportados/{$uno}/respuesta", $this->llego('300000')],
            [$this->finanzas[1]->id, "/api/comercial/pagos-reportados/{$dos}/respuesta", $this->llego('300000')],
        ]);
        $this->assertSame([200, 200], $estados);
        $venta = $this->db->table('ventas')->where('registro_id', $this->registro->id)->sole();
        $this->assertSame([200000, 300000], $this->db->table('abonos')->where('venta_id', $venta->id)->orderBy('importe_cop')->pluck('importe_cop')->map(intval(...))->all());
        $this->assertEquals(100000, $this->db->table('reportes_de_pago')->where('pedido_id', $pedido)->sum('excedente_cop'));
    }

    public function test_el_mismo_comprobante_enviado_dos_veces_a_la_vez_deja_un_solo_reporte(): void
    {
        $venta = $this->vender($this->vendedor, $this->registro);
        $numero = $this->registro->graduando->numero_documento;
        $otra = $this->unida($this->admin, Evento::query()->findOrFail($this->registro->ceremonia->evento_id), $numero.'9', "otra-{$numero}@example.invalid");
        $suya = $this->vender($this->vendedor, $otra['registro']);
        $clave = 'M'.$numero;
        $estados = $this->chocar('ventas', $venta, [
            [$this->cuenta->id, '/api/mi-graduacion/reportes', $this->reporte(['venta_id' => $venta, 'comprobante' => $clave])],
            [$otra['cuenta']->id, '/api/mi-graduacion/reportes', $this->reporte(['venta_id' => $suya, 'comprobante' => 'M '.substr($clave, 1)])],
        ], 'insert into `reportes_de_pago`');
        $this->assertEqualsCanonicalizing([201, 422], $estados);
        $this->assertSame(1, $this->db->table('reportes_de_pago')->where('comprobante_clave', $clave)->count());
    }

    /** @param list<array{int, string, array<string, mixed>}> $peticiones @return list<int> */
    private function chocar(string $tabla, int|string $fila, array $peticiones, ?string $senal = null): array
    {
        $programa = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $db = Tests\MySql\MySqlConcurrente::verificar();
            [$actor, $ruta, $cuerpo, $tabla, $senal] = array_slice($argv, 1);
            $avisado = false;
            $db->beforeExecuting(static function (string $sql) use ($tabla, $senal, &$avisado): void {
                $toca = $senal !== '' ? str_contains($sql, $senal) : str_contains($sql, "`$tabla`") && str_contains($sql, 'for update');
                if (! $avisado && $toca) {
                    $avisado = true;
                    fwrite(STDOUT, "listo\n");
                    fflush(STDOUT);
                    if ($senal !== '') {
                        fgets(STDIN);
                    }
                }
            });
            config(['comercial.habilitado' => true, 'catalogo.habilitado' => true, 'cache.default' => 'array', 'cache.limiter' => 'array']);
            Illuminate\Support\Facades\Auth::guard('web')->setUser(App\Models\User::findOrFail($actor));
            $peticion = Illuminate\Http\Request::create($ruta, 'POST', json_decode($cuerpo, true), server: ['HTTP_ACCEPT' => 'application/json']);
            $respuesta = $app->make(Illuminate\Contracts\Http\Kernel::class)->handle($peticion);
            echo 'http:'.$respuesta->getStatusCode();
            PHP;
        $procesos = $entradas = [];
        $this->db->beginTransaction();
        try {
            if ($senal === null) {
                $this->db->table($tabla)->where('id', $fila)->lockForUpdate()->first();
            }
            foreach ($peticiones as [$actor, $ruta, $cuerpo]) {
                $entradas[] = $entrada = new InputStream;
                $proceso = new Process([PHP_BINARY, '-r', $programa, (string) $actor, $ruta, json_encode($cuerpo, JSON_THROW_ON_ERROR), $tabla, (string) $senal], base_path(), MySqlConcurrente::entornoHijo(), $entrada, 40);
                $procesos[] = $proceso;
                $proceso->start();
            }
            foreach ($procesos as $proceso) {
                $this->assertTrue($proceso->waitUntil(fn ($tipo, $salida) => str_contains($salida, 'listo')), $proceso->getOutput().$proceso->getErrorOutput());
            }
            $this->db->commit();
            foreach ($entradas as $entrada) {
                $entrada->write("seguir\n");
                $entrada->close();
            }
            $estados = [];
            foreach ($procesos as $proceso) {
                $this->assertSame(0, $proceso->wait(), $proceso->getErrorOutput());
                $this->assertSame(1, preg_match('/http:(\d+)/', $proceso->getOutput(), $partes), $proceso->getOutput());
                $estados[] = (int) $partes[1];
            }

            return $estados;
        } finally {
            if ($this->db->transactionLevel()) {
                $this->db->rollBack();
            }
            foreach ($procesos as $proceso) {
                $proceso->stop(0);
            }
        }
    }

    private function avisar(array $cambios): int
    {
        return $this->como($this->cuenta)->postJson('/api/mi-graduacion/reportes', $this->reporte($cambios))->assertCreated()->json('data.id');
    }

    private function reporte(array $cambios): array
    {
        return $cambios + ['valor' => '100000', 'medio' => 'transferencia', 'comprobante' => Str::upper(Str::random(12)), 'quien_pago' => 'Rosa Ríos', 'fecha_pago' => now('America/Bogota')->toDateString(), 'operation_id' => $this->uuid()];
    }

    private function llego(string $valor): array
    {
        return ['respuesta' => 'llego', 'valor' => $valor, 'visto_en_cuenta' => true, 'revision' => 1, 'operation_id' => $this->uuid()];
    }
}
