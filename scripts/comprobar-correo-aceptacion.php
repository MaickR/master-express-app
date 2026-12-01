<?php

use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

if (PHP_SAPI !== 'cli') {
    exit(2);
}

try {
    require __DIR__.'/../apps/api/vendor/autoload.php';
    $app = require __DIR__.'/../apps/api/bootstrap/app.php';
    $app->make(Kernel::class)->bootstrap();
    $servidor = DB::selectOne('SELECT DATABASE() esquema, @@port puerto');
    $transporte = app(TransporteDeCorreoSeguro::class);
    $destinos = config('mail.transaccional.destinatarios_locales');
    if ((int) $servidor->puerto !== 3328 || $servidor->esquema !== 'masterexpress_control_test'
        || $app->configurationIsCached() || ! $transporte->aceptacionSandbox() || count($destinos) !== 1
        || ! $transporte->habilitar($destinos[0]) || app(OrigenPublico::class)->paraCorreo($destinos[0]) !== 'http://127.0.0.1:5188'
        || config('queue.default') !== 'database' || config('auth.cola_recuperacion') !== 'database'
        || (config('queue.connections.database.connection') ?? DB::getDefaultConnection()) !== DB::getDefaultConnection()
        || config('queue.connections.database.table') !== 'jobs') {
        exit(3);
    }

    $colas = ['registro-institucion', 'registro-graduando', 'recuperacion', 'cambio-correo'];
    $nuevas = array_map($transporte->colaPara(...), $colas);
    $trabajos = DB::table('jobs');
    echo json_encode([
        'anteriores' => (clone $trabajos)->whereIn('queue', $colas)->count(),
        'dedicados' => (clone $trabajos)->whereIn('queue', $nuevas)->count(),
        'fallidos_dedicados' => DB::table('failed_jobs')->whereIn('queue', $nuevas)->count(),
        'colas' => implode(',', $nuevas),
    ], JSON_THROW_ON_ERROR), PHP_EOL;
} catch (Throwable) {
    exit(4);
}
