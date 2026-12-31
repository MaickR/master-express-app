<?php

namespace App\Http\Requests;

use App\Models\Graduando;
use App\Servicios\Celular;
use App\Servicios\DocumentoDeIdentidad;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class GuardarGraduando extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('create', Graduando::class);

        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['nombre_completo', 'correo', 'telefono', 'tipo_documento', 'numero_documento'] as $campo) {
            if (is_string($this->input($campo))) {
                $valor = trim($this->input($campo));
                $this->merge([$campo => match ($campo) {
                    'correo' => mb_strtolower($valor), 'telefono' => Celular::normalizar($valor), default => $valor,
                }]);
            }
        }
    }

    public function validationData(): array
    {
        return ['graduando' => $this->isJson() ? $this->json()->all() : $this->request->all()];
    }

    public function rules(): array
    {
        return [
            'graduando' => ['required', 'array:nombre_completo,correo,telefono,tipo_documento,numero_documento,operation_id,revision,confirmar_documento'],
            'graduando.nombre_completo' => ['required', 'string', 'max:255', 'regex:'.ReglasDeContacto::NOMBRE_DE_PERSONA],
            'graduando.correo' => ['nullable', 'string', 'email:rfc', 'max:254'],
            'graduando.telefono' => ReglasDeContacto::telefono(obligatorio: false),
            'graduando.tipo_documento' => ['nullable', 'required_with:graduando.numero_documento', 'in:'.implode(',', DocumentoDeIdentidad::TIPOS)],
            'graduando.numero_documento' => ['nullable', 'required_with:graduando.tipo_documento', 'bail', 'string', DocumentoDeIdentidad::reglaNumero($this->input('tipo_documento'))],
            'graduando.confirmar_documento' => ['sometimes', 'boolean'],
            'graduando.operation_id' => [$this->route('graduando') === null ? 'required' : 'prohibited', 'uuid'],
            'graduando.revision' => [$this->route('graduando') !== null ? 'required' : 'prohibited', 'integer', 'min:1'],
        ];
    }

    public function messages(): array
    {
        return [
            'graduando.array' => 'Envía únicamente los campos del perfil operativo.',
            'graduando.nombre_completo.*' => 'Ingresa un nombre de hasta 255 caracteres.',
            'graduando.correo.*' => 'Ingresa un correo válido.',
            'graduando.telefono.*' => Celular::MENSAJE,
            'graduando.tipo_documento.*' => DocumentoDeIdentidad::MENSAJE_TIPO,
            'graduando.numero_documento.*' => DocumentoDeIdentidad::MENSAJE_NUMERO,
            'graduando.operation_id.*' => 'La operación requiere un identificador válido.',
            'graduando.revision.*' => 'Actualiza el perfil antes de guardar.',
        ];
    }
}
