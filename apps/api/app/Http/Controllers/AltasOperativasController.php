<?php

namespace App\Http\Controllers;

use App\Actions\RegistrarAltaOperativa;
use App\Http\Requests\ReglasDeContacto;
use App\Servicios\Celular;
use App\Servicios\DocumentoDeIdentidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AltasOperativasController extends Controller
{
    public function show(Request $request, RegistrarAltaOperativa $alta, string $operacion): JsonResponse
    {
        $datos = $request->validate(['ceremonia_id' => ['required', 'integer', 'min:1']]);
        $resultado = $alta->recuperar($request->user(), (int) $datos['ceremonia_id'], $operacion);

        return response()->json(['alta' => $resultado], headers: ['Cache-Control' => 'no-store, private']);
    }

    public function store(Request $request, RegistrarAltaOperativa $alta): JsonResponse
    {
        $reglas = [
            'operation_id' => ['required', 'uuid'],
            'ceremonia_id' => ['required', 'integer', 'min:1'],
            'nombres' => ['required', 'string', 'max:150', 'regex:'.ReglasDeContacto::NOMBRE_DE_PERSONA],
            'apellidos' => ['required', 'string', 'max:150', 'regex:'.ReglasDeContacto::NOMBRE_DE_PERSONA],
            'tipo_documento' => ['nullable', 'required_with:numero_documento', 'in:'.implode(',', DocumentoDeIdentidad::TIPOS)],
            'numero_documento' => ['nullable', 'required_with:tipo_documento', 'bail', 'string', DocumentoDeIdentidad::reglaNumero($request->input('tipo_documento'))],
            'correo' => ['nullable', 'email', 'max:254'],
            'telefono' => ReglasDeContacto::telefono(false),
            'es_otra_persona' => ['sometimes', 'boolean'],
            'ya_paso' => ['sometimes', 'boolean'],
        ];
        if (is_string($request->input('telefono'))) {
            $request->merge(['telefono' => Celular::normalizar($request->input('telefono')) ?: null]);
        }
        $datos = $request->validate($reglas, ['telefono.*' => Celular::MENSAJE]);
        abort_if(array_diff_key($request->all(), $reglas) !== [], 422);

        return response()->json($alta->ejecutar($request->user(), $datos), 200, ['Cache-Control' => 'no-store, private']);
    }
}
