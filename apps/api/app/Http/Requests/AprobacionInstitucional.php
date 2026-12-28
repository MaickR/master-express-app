<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AprobacionInstitucional extends FormRequest
{
    public function validationData(): array
    {
        return ['aprobacion' => $this->isJson() ? $this->json()->all() : []];
    }

    public function rules(): array
    {
        return [
            'aprobacion' => ['present', 'array:comprobacion,union'],
            // * El dato que vino en la solicitud no sirve como prueba: hay que escribir cómo se comprobó.
            'aprobacion.comprobacion' => ['bail', 'required', 'string', 'min:12', 'max:500', 'regex:/\p{L}/u'],
            'aprobacion.union' => ['sometimes', 'required', 'array:institucion_id,campos,sede_id,nivel,sedes'],
            'aprobacion.union.institucion_id' => ['required_with:aprobacion.union', 'integer', 'min:1'],
            'aprobacion.union.campos' => ['sometimes', 'array:nombre,tipo,ciudad'],
            'aprobacion.union.campos.*' => ['in:guardado,recibido'],
            'aprobacion.union.sede_id' => ['nullable', 'integer', 'min:1'],
            'aprobacion.union.nivel' => ['sometimes', 'required', 'in:principal,apoyo'],
            'aprobacion.union.sedes' => ['sometimes', 'array', 'list', 'max:50'],
            'aprobacion.union.sedes.*' => ['integer', 'min:1', 'distinct'],
        ];
    }

    public function messages(): array
    {
        return [
            'aprobacion.array' => 'La solicitud contiene campos no admitidos.',
            'aprobacion.comprobacion.*' => 'Escribe cómo comprobaste que la persona trabaja ahí. Por ejemplo: llamé al teléfono publicado por el colegio.',
            'aprobacion.union.*' => 'Revisa la institución y los datos elegidos para la unión.',
        ];
    }
}
