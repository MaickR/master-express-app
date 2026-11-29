<?php

namespace App\Http\Requests;

use App\Models\Gasto;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Validator;

class GuardarGasto extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize($this->route('gasto') ? 'viewAny' : 'create', Gasto::class);

        return true;
    }

    public function rules(): array
    {
        $operacion = ['operation_id' => ['required', 'uuid']];
        $revision = ['revision' => ['required', 'integer', 'between:1,4294967294']];

        if ($this->routeIs('gastos.anular')) {
            return $operacion + $revision + ['motivo' => ['required', 'string', 'max:500']];
        }

        return $operacion + ($this->route('gasto') ? $revision : []) + [
            'concepto' => ['required', 'string', 'max:160'],
            'categoria' => ['required', 'string', 'max:80'],
            'descripcion' => ['nullable', 'string', 'max:500'],
            'fecha' => ['required', 'date_format:Y-m-d', 'after_or_equal:1000-01-01', 'before_or_equal:9999-12-31'],
            'importe_cop' => ['required', static function ($atributo, $valor, $fallar): void {
                if ((! is_int($valor) && ! is_string($valor)) || ! preg_match('/\A[1-9][0-9]{0,18}\z/', (string) $valor)
                    || (strlen((string) $valor) === 19 && strcmp((string) $valor, '9223372036854775807') > 0)) {
                    $fallar('Ingresa un importe entero positivo en pesos colombianos, sin separadores y dentro del límite permitido.');
                }
            }],
            'evento_id' => ['nullable', 'integer', 'min:1'],
            'ceremonia_id' => ['nullable', 'integer', 'min:1'],
            'institucion_id' => ['missing'],
            'responsable_id' => ['missing'],
            'anulado_en' => ['missing'],
            'estado' => ['missing'],
            'valor' => ['missing'],
            'moneda' => ['missing'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validador): void {
            foreach (array_diff_key($this->all(), $this->rules()) as $campo => $valor) {
                $validador->errors()->add($campo, 'Este campo no se puede enviar en la operación.');
            }
        }];
    }
}
