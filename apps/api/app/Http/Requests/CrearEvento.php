<?php

namespace App\Http\Requests;

use App\Models\Evento;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class CrearEvento extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('create', Evento::class);

        return true;
    }

    public function validationData(): array
    {
        return ['evento' => $this->isJson() ? $this->json()->all() : $this->request->all()];
    }

    public function rules(): array
    {
        return self::reglas((int) $this->input('numero_ceremonias'));
    }

    /** Las usa también la aprobación de una graduación pedida por la institución. */
    public static function reglas(int $ceremonias): array
    {
        return [
            'evento' => ['required', 'array:institucion_id,sede_id,fecha,lugar,numero_ceremonias,ceremonias,operation_id,confirmar_repetida'],
            'evento.institucion_id' => ['required', 'integer', 'min:1'],
            'evento.sede_id' => ['required', 'integer', 'min:1'],
            'evento.fecha' => ['required', 'date_format:Y-m-d', 'after_or_equal:1000-01-01'],
            'evento.lugar' => ['nullable', 'string', 'max:255'],
            'evento.numero_ceremonias' => ['required', 'integer', 'between:1,6'],
            'evento.ceremonias' => ['sometimes', 'array', 'list', 'size:'.$ceremonias],
            'evento.ceremonias.*' => ['array:nombre,hora,lugar,graduandos_previstos,programas_previstos,responsable,observaciones'],
            'evento.ceremonias.*.nombre' => ['nullable', 'string', 'max:255'],
            'evento.ceremonias.*.lugar' => ['nullable', 'string', 'max:255'],
            'evento.ceremonias.*.graduandos_previstos' => ['nullable', 'integer', 'between:0,4294967295'],
            'evento.ceremonias.*.programas_previstos' => ['nullable', 'string', 'max:255'],
            'evento.ceremonias.*.responsable' => ['nullable', 'string', 'max:120'],
            'evento.ceremonias.*.observaciones' => ['nullable', 'string', 'max:2000'],
            'evento.ceremonias.*.hora' => ['nullable', 'date_format:H:i'],
            'evento.confirmar_repetida' => ['sometimes', 'boolean'],
            'evento.operation_id' => ['required', 'uuid'],
        ];
    }

    public function messages(): array
    {
        return self::mensajes();
    }

    public static function mensajes(): array
    {
        return [
            'evento.required' => 'Envía los datos de programación del evento.',
            'evento.array' => 'Envía únicamente los campos del alta de programación.',
            'evento.institucion_id.*' => 'Selecciona una institución por su identificador.',
            'evento.sede_id.*' => 'Selecciona una sede de la institución elegida.',
            'evento.fecha.*' => 'Ingresa una fecha válida en formato AAAA-MM-DD.',
            'evento.lugar.*' => 'Ingresa un lugar de hasta 255 caracteres.',
            'evento.numero_ceremonias.*' => 'Selecciona entre una y seis ceremonias.',
            'evento.operation_id.*' => 'Envía un identificador de operación UUID.',
        ];
    }
}
