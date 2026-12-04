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
        return ['operacion' => $this->isJson() ? $this->json()->all() : $this->request->all()];
    }

    public function rules(): array
    {
        return [
            'operacion' => ['required', 'array:accion,rol,nombre,correo'],
            'operacion.rol' => ['exclude_unless:operacion.accion,cambiar-rol', 'required', Rule::in(User::ROLES_INTERNOS)],
            'operacion.nombre' => ['exclude_unless:operacion.accion,editar', 'required', 'string', 'max:255'],
            'operacion.correo' => ['required_if:operacion.accion,solicitar-cambio-correo', 'prohibited_unless:operacion.accion,solicitar-cambio-correo', 'string', 'email:rfc', 'max:254'],
            'operacion.accion' => ['required', 'string', 'in:suspender,reactivar,revocar-sesiones,recuperar,cambiar-rol,editar,restablecer-clave,solicitar-cambio-correo'],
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
