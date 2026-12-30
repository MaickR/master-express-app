<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Support\Facades\Gate;

class CambiarContrasenaPropia extends GuardarPerfil
{
    public function authorize(): bool
    {
        Gate::authorize('editarCuentaPropia', User::class);

        return true;
    }

    public function validationData(): array
    {
        return ['clave' => $this->json()->all()];
    }

    public function rules(): array
    {
        return [
            'clave' => ['required', 'array:password,password_confirmation,codigo'],
            'clave.password' => ContrasenaDeCuenta::reglas(),
            'clave.password_confirmation' => ['required', 'string', 'same:clave.password'],
            'clave.codigo' => ['nullable', 'string', 'regex:/\A[0-9]{6}\z/'],
        ];
    }
}
