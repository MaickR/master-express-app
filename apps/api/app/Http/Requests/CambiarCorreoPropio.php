<?php

namespace App\Http\Requests;

class CambiarCorreoPropio extends GuardarPerfil
{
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
        ] + ($this->routeIs('perfil.correo.solicitar')
            ? ['current_password' => ['bail', 'required', 'string', 'max:1024', 'current_password:web']]
            : ['codigo' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']]);
    }
}
