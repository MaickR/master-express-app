<?php

namespace App\Http\Requests;

class CambiarContrasenaPropia extends GuardarPerfil
{
    public function validationData(): array
    {
        return ['clave' => $this->json()->all()];
    }

    public function rules(): array
    {
        $inicial = $this->routeIs('perfil.contrasena-inicial');

        return [
            'clave' => ['required', $inicial ? 'array:password,password_confirmation' : 'array:current_password,password,password_confirmation'],
            ...($inicial ? [] : ['clave.current_password' => ['bail', 'required', 'string', 'max:1024', 'current_password:web']]),
            'clave.password' => ContrasenaDeCuenta::reglas(),
            'clave.password_confirmation' => ['required', 'string', 'same:clave.password'],
        ];
    }
}
