<?php

namespace App\Http\Requests;

use App\Models\SolicitudInstitucional;
use App\Servicios\Celular;
use App\Servicios\Nit;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class GuardarInstitucion extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('decidir', SolicitudInstitucional::class);

        return true;
    }

    public function validationData(): array
    {
        $datos = $this->isJson() ? $this->json()->all() : [];
        if (is_string($datos['contacto_dato'] ?? null)) {
            $datos['contacto_dato'] = Celular::normalizar(trim($datos['contacto_dato']));
        }

        return ['institucion' => $datos];
    }

    public function rules(): array
    {
        $crea = $this->route('institucion') === null;

        return [
            'institucion' => ['required', $crea
                ? 'array:nombre,tipo,nit,ciudad,contacto_nombre,contacto_dato,sede,operation_id,confirmar_parecida'
                : 'array:nombre,tipo,nit,ciudad,contacto_nombre,contacto_dato,revision'],
            'institucion.nombre' => ReglasDeContacto::textoInstitucional(200),
            'institucion.tipo' => ['required', 'in:colegio,universidad'],
            'institucion.nit' => ReglasDeContacto::nit(obligatorio: false),
            'institucion.ciudad' => ReglasDeContacto::textoInstitucional(100),
            'institucion.contacto_nombre' => ReglasDeContacto::nombre(requisito: 'nullable'),
            'institucion.contacto_dato' => ['bail', 'nullable', 'string', 'max:254', function (string $campo, mixed $valor, \Closure $fallar): void {
                if (! Celular::valido((string) $valor) && filter_var($valor, FILTER_VALIDATE_EMAIL) === false) {
                    $fallar('');
                }
            }],
            'institucion.sede' => $crea ? ReglasDeContacto::textoInstitucional(150) : ['prohibited'],
            'institucion.operation_id' => [$crea ? 'required' : 'prohibited', 'uuid'],
            'institucion.confirmar_parecida' => ['sometimes', 'boolean'],
            'institucion.revision' => [$crea ? 'prohibited' : 'required', 'integer', 'min:1'],
        ];
    }

    /** @return array<string, mixed> */
    public function datos(): array
    {
        $datos = $this->validated('institucion');
        $datos['nit'] = isset($datos['nit']) ? Nit::normalizar($datos['nit']) : null;

        return $datos;
    }

    public function messages(): array
    {
        return [
            'institucion.array' => 'La solicitud contiene campos no admitidos.',
            'institucion.nombre.*' => 'Escribe el nombre de la institución (hasta 200 caracteres).',
            'institucion.tipo.*' => 'Selecciona Colegio o Universidad.',
            'institucion.ciudad.*' => 'Escribe la ciudad (hasta 100 caracteres).',
            'institucion.contacto_nombre.*' => 'Escribe el nombre de la persona de contacto.',
            'institucion.contacto_dato.*' => 'Escribe un celular de 10 dígitos o un correo.',
            'institucion.sede.*' => 'Escribe la sede (hasta 150 caracteres).',
            'institucion.revision.*' => 'Abre de nuevo la institución antes de guardar.',
        ];
    }
}
