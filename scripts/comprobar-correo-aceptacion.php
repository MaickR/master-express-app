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
    $sandbox = $transporte->aceptacionSandbox();
    $verificado = $transporte->aceptacionVerificada();
    $destinos = config('mail.transaccional.destinatarios_locales');
    if ((int) $servidor->puerto !== 3328 || $servidor->esquema !== 'masterexpress_control_test'
        || $app->configurationIsCached() || (! $sandbox && ! $verificado)
        || ($sandbox && count($destinos) !== 1) || $destinos === [] || count(array_unique($destinos)) !== count($destinos)
        || config('queue.default') !== 'database' || config('auth.cola_recuperacion') !== 'database'
        || (config('queue.connections.database.connection') ?? DB::getDefaultConnection()) !== DB::getDefaultConnection()
        || config('queue.connections.database.table') !== 'jobs') {
        exit(3);
    }

    if ($verificado && (config('mail.transaccional.dominio_verificado') !== 'notificaciones.masterexpress.com.co'
        || config('mail.from.address') !== 'no-reply@notificaciones.masterexpress.com.co'
        || config('mail.from.name') !== 'MasterExpress Control'
        || config('mail.reply_to.address') !== 'gerencia@masterexpress.com.co'
        || $transporte->permiteDestinatario('gerencia@masterexpress.com.co'))) {
        exit(3);
    }

    foreach ($destinos as $destino) {
        if (! $transporte->habilitar($destino) || app(OrigenPublico::class)->paraCorreo($destino) !== 'http://127.0.0.1:5188') {
            exit(3);
        }
    }

    $colas = ['registro-institucion', 'registro-graduando', 'recuperacion', 'cambio-correo'];
    $nuevas = array_map($transporte->colaPara(...), $colas);
    $trabajos = DB::table('jobs');
    echo json_encode([
        'perfil' => $sandbox ? 'Sandbox' : 'dominio verificado',
        'anteriores' => (clone $trabajos)->whereIn('queue', $colas)->count(),
        'dedicados' => (clone $trabajos)->whereIn('queue', $nuevas)->count(),
        'fallidos_dedicados' => DB::table('failed_jobs')->whereIn('queue', $nuevas)->count(),
        'colas' => implode(',', $nuevas),
    ], JSON_THROW_ON_ERROR), PHP_EOL;
} catch (Throwable) {
    exit(4);
}
