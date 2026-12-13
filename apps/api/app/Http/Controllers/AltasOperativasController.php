<?php

namespace App\Http\Controllers;

use App\Actions\RegistrarAltaOperativa;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AltasOperativasController extends Controller
{
    public function store(Request $request, RegistrarAltaOperativa $alta): JsonResponse
    {
        $reglas = [
            'operation_id' => ['required', 'uuid'],
            'ceremonia_id' => ['required', 'integer', 'min:1'],
            'nombres' => ['required', 'string', 'max:150', 'regex:/\p{L}/u'],
            'apellidos' => ['required', 'string', 'max:150', 'regex:/\p{L}/u'],
            'tipo_documento' => ['nullable', 'required_with:numero_documento', 'in:CC,TI'],
            'numero_documento' => ['nullable', 'required_with:tipo_documento', 'string', 'regex:/^[0-9]{1,30}$/D'],
            'correo' => ['nullable', 'email', 'max:254'],
        ];
        $datos = $request->validate($reglas);
        abort_if(array_diff_key($request->all(), $reglas) !== [], 422);

        return response()->json($alta->ejecutar($request->user(), $datos), 200, ['Cache-Control' => 'no-store, private']);
    }
}
