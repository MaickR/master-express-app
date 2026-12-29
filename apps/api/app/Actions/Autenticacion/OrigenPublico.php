<?php

namespace App\Actions\Autenticacion;

class OrigenPublico
{
    public function paraCorreo(string $correo): string
    {
        $real = ! str_ends_with(strtolower($correo), '@example.invalid');
        $transporte = app(TransporteDeCorreoSeguro::class);
        $aceptacion = $transporte->aceptacionSandbox() || $transporte->aceptacionVerificada();
        $origen = rtrim((string) config(
            $real && (app()->environment('local') || $aceptacion)
                ? 'mail.transaccional.origen_recuperacion_local' : 'auth.url_spa',
        ), '/');

        if ($transporte->demostracionInterna($correo) && $transporte->habilitar($correo)
            && preg_match('~\Ahttp://127\.0\.0\.1:[0-9]{1,5}\z~', $origen)) {
            return $origen;
        }

        $origenLocal = $aceptacion ? 'http://127.0.0.1:5188' : 'http://127.0.0.1:5173';
        if ($real && $origen === $origenLocal && ($transporte->sandboxLocalActivo() || $transporte->aceptacionVerificada() || $transporte->pruebaPorDestinatario())
            && $transporte->permiteDestinatario($correo)) {
            return $origen;
        }

        if ($real || app()->isProduction()) {
            $host = (string) parse_url($origen, PHP_URL_HOST);
            $publico = preg_match('~\Ahttps://(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}(?::[0-9]{1,5})?\z~i', $origen)
                && filter_var($origen, FILTER_VALIDATE_URL)
                && (! app()->isProduction() || ! preg_match('~\.(localhost|local|internal|test|invalid|example|onion)\z~i', $host));
            if (! $publico) {
                throw new \LogicException('Configure una URL pública HTTPS para los enlaces de acceso.');
            }
        }

        return $origen;
    }

    /** @param array<string, string> $parametros */
    public function enlace(string $ruta, string $correo, #[\SensitiveParameter] array $parametros): string
    {
        return $this->paraCorreo($correo).$ruta.'#'.http_build_query($parametros, '', '&', PHP_QUERY_RFC3986);
    }
}
