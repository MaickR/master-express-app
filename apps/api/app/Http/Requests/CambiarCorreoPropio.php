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
        ] + ($this->routeIs('perfil.correo.solicitar', 'perfil.correo.vigente')
            ? ['current_password' => ['bail', 'required', 'string', 'max:1024', 'current_password:web'],
                'codigo_actual' => ['nullable', 'string', 'regex:/\A[0-9]{6}\z/']]
            : ['codigo' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']]);
    }
}
