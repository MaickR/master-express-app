<?php

namespace App\Actions\Autenticacion;

use App\Models\User;

class CorreoVigente
{
    public const string PROPOSITO = 'autorizar-cambio-correo';

    public function __construct(private DesafioDeCorreo $desafios, private TransporteDeCorreoSeguro $transporte) {}

    public function solicitar(User $cuenta, string $destino): void
    {
        abort_unless($this->transporte->habilitar($cuenta->email), 503);
        $this->desafios->solicitar(self::PROPOSITO, $cuenta->email, $this->contexto($cuenta, $destino), 'cambio-correo');
    }

    public function autorizar(User $cuenta, string $destino, #[\SensitiveParameter] string $codigo, \Closure $alAutorizar): void
    {
        $contexto = $this->contexto($cuenta, $destino);
        $this->desafios->confirmar(self::PROPOSITO, $cuenta->email, $contexto, $codigo);
        $this->desafios->usarVerificacion(self::PROPOSITO, $cuenta->email, $contexto, $alAutorizar, fn () => abort(409));
    }

    private function contexto(User $cuenta, string $destino): string
    {
        return implode('|', [$cuenta->id, $cuenta->version_sesion, $destino]);
    }
}
