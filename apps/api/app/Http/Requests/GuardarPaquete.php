<?php

namespace App\Http\Requests;

use App\Models\Paquete;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class GuardarPaquete extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize($this->routeIs('paquetes.store') ? 'create' : 'update', Paquete::class);

        return true;
    }

    public function rules(): array
    {
        $revision = ['required', 'integer', 'min:1', 'max:'.Paquete::MAXIMO_ENTERO];
        if ($this->routeIs('paquetes.retiro', 'paquetes.restauracion')) {
            return ['revision' => $revision];
        }
        if ($this->routeIs('paquetes.estado')) {
            return ['revision' => $revision, 'activo' => ['required', 'boolean:strict']];
        }

        $alta = $this->routeIs('paquetes.store');

        return [
            'referencia' => $alta
                ? ['required', 'string', 'max:40', 'regex:/\A[A-Za-z0-9][A-Za-z0-9_-]*\z/', 'unique:paquetes,referencia']
                : ['missing'],
            'componentes' => ['sometimes', 'array', 'max:50'],
            'componentes.*' => ['array:tipo,nombre,cantidad'],
            'componentes.*.tipo' => ['required', 'in:producto,servicio'],
            'componentes.*.nombre' => ['required', 'string', 'max:120'],
            'componentes.*.cantidad' => ['required', 'integer:strict', 'between:1,1000000'],
            // Sin enviar se conservan; en nulo quedan «sin definir».
            'fotos_digitales' => ['sometimes', 'nullable', 'integer:strict', 'between:0,5000'],
            'fotos_impresas' => ['sometimes', 'nullable', 'integer:strict', 'between:0,5000'],
            'vende_portal' => ['sometimes', 'boolean:strict'],
            'nombre' => ['required', 'string', 'max:120'],
            'descripcion' => ['nullable', 'string', 'max:1000'],
            'precio' => ['required', function (string $campo, mixed $valor, Closure $rechazar): void {
                if ((! is_int($valor) && ! is_string($valor))
                    || ! preg_match('/\A[0-9]{1,10}\z/', (string) $valor)
                    || (int) $valor > Paquete::MAXIMO_ENTERO) {
                    $rechazar('Ingresa un precio entero entre 0 y 4.294.967.295 COP.');
                }
            }],
            'revision' => $alta ? ['missing'] : $revision,
            'activo' => ['missing'],
        ];
    }

    public function messages(): array
    {
        return [
            'referencia.unique' => 'Ya existe un paquete con esta referencia.',
            'referencia.regex' => 'Usa letras sin tilde, números, guiones o guiones bajos.',
            'referencia.missing' => 'La referencia del paquete es permanente.',
        ];
    }
}
