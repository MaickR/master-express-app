<?php

namespace App\Http\Controllers\Institucion;

use App\Actions\GestionarListado;
use App\Http\Controllers\Controller;
use App\Servicios\AmbitoInstitucional;
use App\Servicios\PortalInstitucional;
use App\Servicios\RevisarListado;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Agregar, corregir, quitar, subir y confirmar. El alcance lo decide el vínculo activo, no la dirección. */
class ListadoController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store, private'];

    public function __construct(
        private readonly AmbitoInstitucional $ambito,
        private readonly GestionarListado $listado,
        private readonly PortalInstitucional $portal,
    ) {}

    public function revisar(Request $request, int $institucion, int $ceremonia): JsonResponse
    {
        $vinculo = $this->ambito->vinculo($request->user(), $institucion);
        $analisis = $this->listado->revisar($vinculo, $ceremonia, $this->filas($request));

        return response()->json(['data' => RevisarListado::paraInstitucion($analisis)], headers: self::SIN_CACHE);
    }

    public function guardar(Request $request, int $institucion, int $ceremonia): JsonResponse
    {
        $filas = $this->filas($request);
        $datos = $request->validate(['operation_id' => ['required', 'uuid'], 'autorizacion' => ['required', 'accepted']],
            ['autorizacion.*' => 'Marca que tienes autorización para entregar estos datos.']);

        return response()->json(['data' => $this->listado->guardar($request->user(), $institucion, $ceremonia, $filas, $datos['operation_id'])], headers: self::SIN_CACHE);
    }

    public function corregir(Request $request, int $institucion, int $registro): JsonResponse
    {
        $datos = $request->validate([
            'revision' => ['required', 'string', 'max:64'],
            'nombres' => ['sometimes', 'required', 'string', 'max:150'], 'apellidos' => ['sometimes', 'nullable', 'string', 'max:150'],
            'tipo_documento' => ['nullable', 'string', 'max:2'], 'numero_documento' => ['nullable', 'string', 'max:40'],
            'programa' => ['required', 'string', 'max:255'],
        ], ['nombres.*' => 'Escribe los nombres.', 'programa.*' => 'Escribe el grado o programa.', 'numero_documento.*' => 'Escribe el documento sin puntos.']);
        $fila = $this->listado->corregir($request->user(), $institucion, $registro, $datos);

        return response()->json(['data' => $this->portal->unGraduando($this->ambito->vinculo($request->user(), $institucion), $fila->id)], headers: self::SIN_CACHE);
    }

    public function quitar(Request $request, int $institucion, int $registro): Response
    {
        $this->listado->quitar($request->user(), $institucion, $registro);

        return response()->noContent(204, self::SIN_CACHE);
    }

    public function mover(Request $request, int $institucion, int $registro): JsonResponse
    {
        $datos = $request->validate(['ceremonia_id' => ['required', 'integer', 'min:1']], ['ceremonia_id.*' => 'Elige a qué ceremonia pasa.']);
        $this->listado->mover($request->user(), $institucion, $registro, $datos['ceremonia_id']);

        return response()->json(['data' => $this->portal->unGraduando($this->ambito->vinculo($request->user(), $institucion), $registro)], headers: self::SIN_CACHE);
    }

    public function confirmar(Request $request, int $institucion, int $evento): JsonResponse
    {
        $datos = $request->validate(['operation_id' => ['required', 'uuid'], 'huella' => ['required', 'string', 'size:64']]);
        $this->listado->confirmar($request->user(), $institucion, $evento, $datos['huella'], $datos['operation_id']);

        return response()->json(['data' => $this->portal->graduacion($this->ambito->vinculo($request->user(), $institucion), $evento)], headers: self::SIN_CACHE);
    }

    public function informe(Request $request, int $institucion): JsonResponse
    {
        $vinculo = $this->ambito->vinculo($request->user(), $institucion);

        return response()->json($this->portal->informe($vinculo, $request->validate(PortalController::filtrosDeGraduandos())), headers: self::SIN_CACHE);
    }

    /** Cada fila se revisa después, una por una y con su propio mensaje. @return list<mixed> */
    private function filas(Request $request): array
    {
        return $request->validate(['filas' => ['required', 'array', 'list', 'min:1', 'max:'.RevisarListado::MAXIMO]],
            ['filas.max' => 'Sube hasta '.RevisarListado::MAXIMO.' personas por archivo.', 'filas.*' => 'El archivo no tiene personas.'])['filas'];
    }
}
