<?php

namespace App\Providers;

use App\Http\Middleware\VerificarSolicitudComercial;
use App\Policies\ConcesionTallerPolicy;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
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
        Gate::define('consultar-taller', [ConcesionTallerPolicy::class, 'consultar']);
        Gate::define('administrar-taller', [ConcesionTallerPolicy::class, 'administrar']);
    }
}
