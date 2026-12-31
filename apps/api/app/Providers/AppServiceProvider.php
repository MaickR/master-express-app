<?php

namespace App\Providers;

use App\Actions\Autenticacion\ConexionResend;
use App\Actions\Autenticacion\CorreoPorDestinatario;
use App\Http\Middleware\VerificarSolicitudComercial;
use App\Policies\ConcesionTallerPolicy;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Mail\MailManager;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(PreventRequestForgery::class, VerificarSolicitudComercial::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Detrás de un proxy, sin esto todas las personas comparten una sola dirección y un solo límite de intentos.
        // El nombre del sitio nunca se toma del proxy: sale de APP_URL.
        TrustProxies::at(config('app.proxies'));
        TrustProxies::withHeaders(Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_PROTO | Request::HEADER_X_FORWARDED_PORT);
        $this->callAfterResolving('mail.manager', fn (MailManager $correo) => $correo
            ->extend('resend', fn () => app(ConexionResend::class)->transporte())
            ->extend(CorreoPorDestinatario::MAILER, fn () => new CorreoPorDestinatario));
        Gate::define('consultar-taller', [ConcesionTallerPolicy::class, 'consultar']);
        Gate::define('administrar-taller', [ConcesionTallerPolicy::class, 'administrar']);
    }
}
