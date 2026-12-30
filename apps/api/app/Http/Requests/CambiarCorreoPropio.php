<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Support\Facades\Gate;

class CambiarCorreoPropio extends GuardarPerfil
{
    public function authorize(): bool
    {
        Gate::authorize('editarCuentaPropia', User::class);

        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => mb_strtolower(trim($this->input('email')))]);
        }
    }

    public function validationData(): array
    {
        return $this->json()->all();
    }

    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email:rfc', 'max:254'],
        ] + match (true) {
            $this->routeIs('perfil.correo.vigente') => [],
            $this->routeIs('perfil.correo.solicitar') => ['codigo_actual' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']],
            default => ['codigo' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']],
        };
    }
}
