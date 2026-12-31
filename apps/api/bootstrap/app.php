<?php

use App\Http\Middleware\CabecerasDeSeguridad;
use App\Http\Middleware\ExigirCambioInicial;
use App\Http\Middleware\LimiteDeEnvio;
use App\Http\Middleware\VigenciaSesionRecordada;
use App\Servicios\AvisosAGraduandos;
use App\Servicios\LimpiezaDeFotos;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\ValidatePostSize;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

$esRecuperacion = fn (Request $request): bool => $request->is('forgot-password', 'reset-password');
$esIdentidad = fn (Request $request): bool => $request->is('api/comercial/*', 'api/taller', 'api/taller/*', 'api/administracion/taller', 'api/administracion/taller/*', 'api/administracion/resumen', 'api/administracion/reportes/*', 'api/administracion/fotos', 'api/administracion/fotos/*', 'api/administracion/envios-de-fotos', 'api/administracion/envios-de-fotos/*', 'api/administracion/mensajes', 'api/administracion/mensajes/*', 'api/almacen/*', 'api/administracion/medios-de-pago', 'api/administracion/medios-de-pago/*', 'api/administracion/comunicaciones', 'api/administracion/comunicaciones/historial', 'api/administracion/paquetes', 'api/administracion/paquetes/*', 'api/graduandos', 'api/graduandos/*', 'api/ceremonias/*/registros', 'api/registros', 'api/registros/*', 'api/mi-perfil', 'api/mi-perfil/*', 'api/mi-graduacion', 'api/mi-graduacion/*', 'api/administracion/vinculos-graduandos', 'api/administracion/vinculos-graduandos/*', 'api/administracion/cuentas', 'api/administracion/cuentas/*');
$esRegistroGraduando = fn (Request $request): bool => $request->is('api/registro-graduando/*');
$esGasto = fn (Request $request): bool => $request->is('api/administracion/gastos', 'api/administracion/gastos/*');
$esRegistroInstitucion = fn (Request $request): bool => $request->is(
    'api/registro-institucion/*',
    'api/administracion/solicitudes-institucionales',
    'api/administracion/solicitudes-institucionales/*',
    'api/administracion/peticiones',
    'api/administracion/peticiones/*',
    'api/administracion/revisiones-listado',
    'api/administracion/revisiones-listado/*',
    'api/mi-institucion',
    'api/mi-institucion/*',
);

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(CabecerasDeSeguridad::class);
        $middleware->statefulApi();
        $middleware->replace(ValidatePostSize::class, LimiteDeEnvio::class);
        $middleware->api(append: [ExigirCambioInicial::class]);
        $middleware->trimStrings(except: ['codigo', 'numero_documento', 'importe_cop']);
        $middleware->web(append: [VigenciaSesionRecordada::class, ExigirCambioInicial::class]);
        $middleware->prependToPriorityList(AuthenticatesRequests::class, VigenciaSesionRecordada::class);
    })
    ->withSchedule(function (Schedule $agenda): void {
        $agenda->call(fn () => DB::table('desafios_de_registro')->where('vence_en', '<=', now()->timestamp)->delete())
            ->name('depurar-desafios-de-registro')->hourly();
        $agenda->call(LimpiezaDeFotos::correr(...))->name('limpiar-fotos')->hourly()->withoutOverlapping();
        $agenda->call(AvisosAGraduandos::recoger(...))->name('recoger-avisos')->everyTenMinutes()->withoutOverlapping();
    })
    ->withExceptions(function (Exceptions $exceptions) use ($esRecuperacion, $esRegistroGraduando, $esRegistroInstitucion, $esIdentidad, $esGasto): void {
        $exceptions->dontFlash(['clave', 'current_password', 'token', 'codigo', 'numero_documento', 'motivo']);
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request): bool => $request->is('api', 'api/*', 'login', 'logout', 'sanctum/csrf-cookie')
                || $esRecuperacion($request) || $request->expectsJson(),
        );
        $exceptions->report(function (Throwable $error) use ($esRecuperacion, $esRegistroGraduando, $esRegistroInstitucion, $esIdentidad, $esGasto): ?bool {
            if (! app()->bound('request')) {
                return null;
            }

            if ($esIdentidad(request())) {
                Log::error('Falló una operación de identidad interna.', ['tipo' => $error::class]);
            } elseif ($esRegistroGraduando(request())) {
                Log::error('Falló una operación de registro de graduando.', ['tipo' => $error::class]);
            } elseif ($esRegistroInstitucion(request())) {
                Log::error('Falló una operación de registro institucional.', ['tipo' => $error::class]);
            } elseif ($esRecuperacion(request())) {
                Log::error('Falló una operación de recuperación.', ['tipo' => $error::class]);
            } elseif ($esGasto(request())) {
                Log::error('Falló una operación de gastos.', ['tipo' => $error::class]);
            } else {
                return null;
            }

            return false;
        });
        $exceptions->respond(function ($respuesta, $error, Request $request) use ($esRecuperacion, $esRegistroGraduando, $esRegistroInstitucion, $esIdentidad, $esGasto) {
            if (! $esRecuperacion($request) && ! $esRegistroGraduando($request) && ! $esRegistroInstitucion($request) && ! $esIdentidad($request) && ! $esGasto($request)) {
                return $respuesta;
            }
            if ($request->routeIs('registro-institucion.solicitar', 'registro-graduando.solicitar', 'perfil.correo.solicitar') && $respuesta->getStatusCode() === 503) {
                $respuesta = response()->json(['message' => 'El envío de códigos no está disponible en este momento.'], 503);
            } elseif ($esGasto($request) && $respuesta->getStatusCode() === 503) {
                $respuesta = response()->json(['message' => 'Los gastos todavía no están disponibles.'], 503);
            } elseif ($request->is('api/administracion/paquetes', 'api/administracion/paquetes/*') && $respuesta->getStatusCode() === 503) {
                $respuesta = response()->json(['message' => 'El catálogo de paquetes todavía no está disponible.'], 503);
            } elseif ($request->is('api/comercial/*') && $respuesta->getStatusCode() === 503) {
                $respuesta = response()->json(['message' => 'La operación comercial todavía no está disponible.'], 503);
            } elseif ($respuesta->getStatusCode() >= 500) {
                $respuesta = response()->json(['message' => 'El servicio no pudo completar la solicitud.'], 500);
            }

            $respuesta->headers->set('Cache-Control', 'no-store');

            return $respuesta;
        });
    })->create();
