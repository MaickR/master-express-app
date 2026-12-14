<?php

namespace Tests\MySql;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final class MySqlConcurrente
{
    public static function verificar(): Connection
    {
        $puerto = filter_var(getenv('ME_MYSQL_TEST_PORT'), FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1, 'max_range' => 65535],
        ]);
        $directorio = getenv('ME_REGISTRO_MYSQL_TEMPORAL');
        $ruta = $directorio && is_dir($directorio) ? realpath($directorio) : false;
        if (! app()->environment('testing') || getenv('ME_QA_ACEPTACION_HUMANA') === 'true'
            || $puerto === false || $puerto === 3328 || $ruta === false) {
            throw new RuntimeException('Indica el puerto y datadir de una instancia temporal de QA, separada de aceptación.');
        }

        $conexion = DB::connection('mysql_pruebas');
        if ($conexion->getDriverName() !== 'mysql' || $conexion->getConfig('host') !== '127.0.0.1'
            || (int) $conexion->getConfig('port') !== $puerto
            || $conexion->getConfig('database') !== 'masterexpress_control_test'
            || ! $conexion->getConfig('username')) {
            throw new RuntimeException('La configuración MySQL de pruebas no coincide con el destino autorizado.');
        }

        $destino = $conexion->selectOne('SELECT @@port AS puerto, @@datadir AS ruta,
            DATABASE() AS esquema, @@foreign_key_checks AS claves_activas');
        if ((int) $destino->puerto !== $puerto || realpath($destino->ruta) !== $ruta
            || $destino->esquema !== 'masterexpress_control_test' || (int) $destino->claves_activas !== 1
            || $conexion->table('information_schema.SCHEMATA')->where('SCHEMA_NAME', 'masterexpress_control_dev')->exists()) {
            throw new RuntimeException('La instancia MySQL no coincide con el datadir y el esquema aislados de QA.');
        }

        DB::setDefaultConnection('mysql_pruebas');

        return $conexion;
    }

    public static function entornoHijo(): array
    {
        $config = config('database.connections.mysql_pruebas');

        return [
            'APP_ENV' => 'testing',
            'APP_KEY' => config('app.key'),
            'DB_CONNECTION' => 'mysql_pruebas',
            'ME_MYSQL_TEST_PORT' => (string) $config['port'],
            'ME_MYSQL_TEST_USERNAME' => $config['username'],
            'ME_MYSQL_TEST_PASSWORD' => $config['password'],
            'ME_REGISTRO_MYSQL_TEMPORAL' => getenv('ME_REGISTRO_MYSQL_TEMPORAL'),
            'LOG_CHANNEL' => 'null',
        ];
    }
}
