<?php

namespace App\Http\Requests;

use App\Models\Gasto;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class ListarGastos extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('viewAny', Gasto::class);

        return true;
    }

    public function rules(): array
    {
        $hasta = ['nullable', 'date_format:Y-m-d'];
        if ($this->filled('desde')) {
            $hasta[] = 'after_or_equal:desde';
        }

        return [
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
            'buscar' => ['nullable', 'string', 'max:160'],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => $hasta,
            'categoria' => ['nullable', 'string', 'max:80'],
            'institucion_id' => ['nullable', 'integer', 'min:1'],
            'evento_id' => ['nullable', 'integer', 'min:1'],
            'ceremonia_id' => ['nullable', 'integer', 'min:1'],
            'estado' => ['nullable', 'in:registrado,anulado'],
        ];
    }
}
