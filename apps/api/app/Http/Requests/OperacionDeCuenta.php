<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class OperacionDeCuenta extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('gestionarCuentas', User::class);

        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('correo'))) {
            $this->merge(['correo' => mb_strtolower(trim($this->input('correo')))]);
        }
    }

    public function validationData(): array
    {
        return ['operacion' => NombreDeCuenta::entrada($this, $this->isJson() ? $this->json()->all() : $this->request->all())];
    }

    public function rules(): array
    {
        return [
            'operacion' => ['required', 'array:accion,rol,nombre,nombres,apellidos,correo,identificador_sin_buzon'],
            'operacion.rol' => ['exclude_unless:operacion.accion,cambiar-rol', 'required', Rule::in(User::ROLES_INTERNOS)],
            ...NombreDeCuenta::reglas('operacion', ['exclude_unless:operacion.accion,editar']),
            'operacion.correo' => ['required_if:operacion.accion,solicitar-cambio-correo', 'prohibited_unless:operacion.accion,solicitar-cambio-correo', 'string', 'email:rfc', 'max:254'],
            'operacion.identificador_sin_buzon' => ['required_if:operacion.accion,clasificar-identificador', 'prohibited_unless:operacion.accion,clasificar-identificador', 'boolean'],
            'operacion.accion' => ['required', 'string', 'in:suspender,reactivar,revocar-sesiones,recuperar,cambiar-rol,editar,restablecer-clave,solicitar-cambio-correo,clasificar-identificador'],
        ];
    }

    public function messages(): array
    {
        return [
            'operacion.*' => 'Envía únicamente una acción de cuenta.',
            'operacion.accion.*' => 'Selecciona una acción de cuenta válida.',
        ];
    }
}
