<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class GuardarPerfil extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('editarPerfil', User::class);

        return true;
    }

    public function validationData(): array
    {
        return ['perfil' => NombreDeCuenta::entrada($this, $this->json()->all())];
    }

    public function rules(): array
    {
        return [
            'perfil' => ['required', 'array:nombre,nombres,apellidos'],
            ...NombreDeCuenta::reglas('perfil'),
        ];
    }
}
