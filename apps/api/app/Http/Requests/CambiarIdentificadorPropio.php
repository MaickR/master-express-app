<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class CambiarIdentificadorPropio extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('editarPerfil', User::class);

        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => mb_strtolower(trim($this->input('email')))]);
        }
    }

    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email:rfc', 'max:254'],
            'current_password' => ['sometimes', 'nullable', 'string'],
            'identificador_sin_buzon' => ['prohibited'],
        ];
    }

    public function messages(): array
    {
        return [
            'identificador_sin_buzon.prohibited' => 'No puedes cambiar la clasificación de tu cuenta.',
        ];
    }
}
