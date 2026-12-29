<?php

namespace App\Providers;

use App\Actions\Autenticacion\ConexionResend;
use App\Actions\Autenticacion\CorreoPorDestinatario;
use App\Http\Middleware\VerificarSolicitudComercial;
use App\Policies\ConcesionTallerPolicy;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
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
        $this->callAfterResolving('mail.manager', fn (MailManager $correo) => $correo
            ->extend('resend', fn () => app(ConexionResend::class)->transporte())
            ->extend(CorreoPorDestinatario::MAILER, fn () => new CorreoPorDestinatario));
        Gate::define('consultar-taller', [ConcesionTallerPolicy::class, 'consultar']);
        Gate::define('administrar-taller', [ConcesionTallerPolicy::class, 'administrar']);
    }
}
