<?php

namespace Tests\MySql;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PDOException;
use Tests\TestCase;

abstract class CasoMySql extends TestCase
{
    use DatabaseTransactions {
        beginDatabaseTransaction as private iniciarTransaccion;
    }

    protected array $connectionsToTransact = ['mysql_pruebas'];

    protected array $tablas = ['users', 'roles', 'rol_user'];

    public function beginDatabaseTransaction(): void
    {
        $this->assertTrue(app()->environment('testing'));
        $this->assertNotSame(3328, (int) config('database.connections.mysql_pruebas.port'),
            'MySQL 3328 está reservado para aceptación humana. Usa una instancia automatizada aislada.');
        $this->assertNotSame('true', getenv('ME_QA_ACEPTACION_HUMANA'), 'No se ejecuta PHPUnit sobre aceptación humana.');
        $this->assertNotEmpty(config('database.connections.mysql_pruebas.username'), 'Configure la cuenta local de pruebas.');
        $conexion = DB::connection('mysql_pruebas');

        try {
            $identidad = $conexion->selectOne('SELECT DATABASE() AS nombre, @@foreign_key_checks AS claves_activas');
        } catch (PDOException) {
            $this->fail('No se pudo abrir la base MySQL local de pruebas con la cuenta configurada.');
        }

        $this->assertSame('masterexpress_control_test', $identidad->nombre);
        $this->assertSame(1, (int) $identidad->claves_activas);
        $this->assertFalse($conexion->table('information_schema.SCHEMATA')
            ->where('SCHEMA_NAME', 'masterexpress_control_dev')->exists(), 'La cuenta de pruebas tiene visibilidad sobre desarrollo.');
        $motores = $conexion->table('information_schema.TABLES')
            ->where('TABLE_SCHEMA', $identidad->nombre)
            ->whereIn('TABLE_NAME', $this->tablas)
            ->pluck('ENGINE')->all();
        $this->assertSame(array_fill(0, count($this->tablas), 'InnoDB'), $motores, 'Las tablas deben existir y ser transaccionales.');

        DB::setDefaultConnection('mysql_pruebas');
        $this->iniciarTransaccion();
    }

    /** Un paquete no se repite por persona y ceremonia: los listados largos venden copias con otra referencia. */
    protected function paqueteIgual(int $id): int
    {
        $paquete = (array) DB::table('paquetes')->where('id', $id)->first();
        unset($paquete['id']);

        return DB::table('paquetes')->insertGetId(['referencia' => 'C-'.bin2hex(random_bytes(5))] + $paquete);
    }

    /** Recibo anterior a la regla de la mitad o el saldo: la API ya no lo admite, pero sigue contando. */
    protected function reciboDeAntes(string $venta, int $cuenta, int $importe, string $serie, string $numero): string
    {
        $id = (string) Str::uuid();
        DB::table('abonos')->insert(['id' => $id, 'venta_id' => $venta, 'registrado_por' => $cuenta, 'serie' => $serie,
            'referencia_fisica' => $numero, 'importe_cop' => $importe, 'medio' => 'Efectivo', 'created_at' => now()]);

        return $id;
    }
}
