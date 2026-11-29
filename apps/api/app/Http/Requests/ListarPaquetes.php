<?php

namespace App\Http\Requests;

use App\Models\Paquete;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class ListarPaquetes extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('viewAny', Paquete::class);

        return true;
    }

    public function validationData(): array
    {
        return $this->query();
    }

    public function rules(): array
    {
        return [
            'buscar' => ['sometimes', 'required', 'string', 'max:120'],
            'estado' => ['sometimes', 'required', 'in:activo,inactivo'],
            'page' => ['sometimes', 'required', 'integer', 'between:1,2147483647'],
        ];
    }
}
