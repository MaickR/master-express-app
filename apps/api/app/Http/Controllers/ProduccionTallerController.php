<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Servicios\ProduccionTaller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class ProduccionTallerController extends Controller
{
    public function __construct(private readonly ProduccionTaller $produccion) {}

    public function articulos(Request $request): JsonResponse
    {
        return $this->responder($this->produccion->listarArticulos($this->cuenta($request), $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'estado' => ['nullable', 'in:activos,inactivos,todos'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ])));
    }

    public function crearArticulo(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'nombre' => ['required', 'string', 'max:120'],
            'referencia' => ['required', 'string', 'max:40'],
            'variante' => ['nullable', 'string', 'max:80'],
            'unidad_base' => ['required', 'string', 'max:24'],
            'modalidad' => ['required', 'in:reutilizable,elaborado,personalizado,consumible,terminado'],
            'reutilizable' => ['nullable', 'boolean'],
            'elaborado' => ['nullable', 'boolean'],
            'personalizado' => ['nullable', 'boolean'],
            'materia_prima' => ['nullable', 'boolean'],
            'campos' => ['nullable', 'array', 'max:5'],
            'campos.*' => ['in:color,talla,medida_prenda,bordado,texto'],
        ]);

        return $this->responder($this->produccion->crearArticulo($this->cuenta($request), $datos['intencion'], $datos));
    }

    public function estadoArticulo(Request $request, int $articulo): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'activo' => ['required', 'boolean'],
        ]);

        return $this->responder($this->produccion->cambiarArticulo($this->cuenta($request), $articulo, $datos['intencion'], (int) $datos['revision'], (bool) $datos['activo']));
    }

    public function capacidades(Request $request): JsonResponse
    {
        return $this->responder($this->produccion->listarCapacidades($this->cuenta($request)));
    }

    public function produccion(Request $request): JsonResponse
    {
        return $this->responder($this->produccion->listar($this->cuenta($request), $this->filtros($request)));
    }

    public function trabajo(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->produccion->detalle($this->cuenta($request), $renglon));
    }

    public function historial(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->produccion->historial($this->cuenta($request), $renglon));
    }

    public function constancia(Request $request, string $intencion): JsonResponse
    {
        return $this->responder($this->produccion->constancia($this->cuenta($request), $intencion));
    }

    public function necesidades(Request $request, int $ceremonia): JsonResponse
    {
        return $this->responder($this->produccion->necesidades($this->cuenta($request), $ceremonia));
    }

    public function responsables(Request $request, int $ceremonia): JsonResponse
    {
        return $this->responder($this->produccion->responsables($this->cuenta($request), $ceremonia));
    }

    public function preparacion(Request $request, int $ceremonia, int $registro): JsonResponse
    {
        return $this->responder($this->produccion->preparacionDeInscrito($this->cuenta($request), $ceremonia, $registro));
    }

    public function crearNecesidad(Request $request, int $ceremonia): JsonResponse
    {
        $datos = $this->validarNecesidad($request);

        return $this->responder($this->produccion->crearNecesidad($this->cuenta($request), $ceremonia, $datos['intencion'], $datos));
    }

    public function actualizarNecesidad(Request $request, int $renglon): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'estado' => ['nullable', 'in:por_definir,no_requerido,confirmado'],
            'articulo_id' => ['nullable', 'integer', 'min:1'],
            'cantidad' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'plazo' => ['nullable', 'date_format:Y-m-d'],
            'responsable_id' => ['nullable', 'integer', 'min:1'],
            'causa' => ['nullable', 'string', 'max:180'],
            'especificacion' => ['nullable', 'array'],
            'especificacion.color' => ['nullable', 'string', 'max:120'],
            'especificacion.talla' => ['nullable', 'string', 'max:120'],
            'especificacion.medida_prenda' => ['nullable', 'string', 'max:120'],
            'especificacion.bordado' => ['nullable', 'string', 'max:120'],
            'especificacion.texto' => ['nullable', 'string', 'max:120'],
        ]);

        return $this->responder($this->produccion->actualizarNecesidad($this->cuenta($request), $renglon, $datos['intencion'], $datos));
    }

    public function asignar(Request $request, int $renglon): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'cantidad' => ['required', 'integer', 'min:1', 'max:100000'],
            'registros' => ['required', 'array', 'min:1', 'max:100'],
            'registros.*' => ['integer', 'min:1'],
            'especificacion' => ['nullable', 'array'],
            'especificacion.color' => ['nullable', 'string', 'max:120'],
            'especificacion.talla' => ['nullable', 'string', 'max:120'],
            'especificacion.medida_prenda' => ['nullable', 'string', 'max:120'],
            'especificacion.bordado' => ['nullable', 'string', 'max:120'],
            'especificacion.texto' => ['nullable', 'string', 'max:120'],
        ]);

        return $this->responder($this->produccion->asignar($this->cuenta($request), $renglon, $datos['intencion'], $datos));
    }

    public function corregirAsignacion(Request $request, int $renglon, int $registro): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'accion' => ['required', 'in:especificacion,quitar'],
            'causa' => ['required', 'string', 'max:120'],
            'especificacion' => ['nullable', 'array'],
            'especificacion.color' => ['nullable', 'string', 'max:120'],
            'especificacion.talla' => ['nullable', 'string', 'max:120'],
            'especificacion.medida_prenda' => ['nullable', 'string', 'max:120'],
            'especificacion.bordado' => ['nullable', 'string', 'max:120'],
            'especificacion.texto' => ['nullable', 'string', 'max:120'],
        ]);

        return $this->responder($this->produccion->corregirAsignacion($this->cuenta($request), $renglon, $registro, $datos['intencion'], $datos));
    }

    public function avanzar(Request $request, int $renglon): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'ambito' => ['required', 'in:colectivo,individual'],
            'origen' => ['required', 'in:por_hacer,en_elaboracion,lista'],
            'destino' => ['required', 'in:por_hacer,en_elaboracion,lista'],
            'cantidad' => ['required', 'integer', 'min:1', 'max:100000'],
            'registros' => ['nullable', 'array', 'max:100'],
            'registros.*' => ['integer', 'min:1'],
            'causa' => ['nullable', 'in:retrabajo,reposicion'],
        ]);

        return $this->responder($this->produccion->avanzar($this->cuenta($request), $renglon, $datos['intencion'], $datos));
    }

    public function aviso(Request $request, int $renglon): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'texto' => ['required', 'string', 'max:240'],
        ]);

        return $this->responder($this->produccion->aviso($this->cuenta($request), $renglon, $datos['intencion'], (int) $datos['revision'], $datos['texto']));
    }

    public function cerrarAviso(Request $request, int $renglon, int $aviso): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
        ]);

        return $this->responder($this->produccion->cerrarAviso($this->cuenta($request), $renglon, $aviso, $datos['intencion'], (int) $datos['revision']));
    }

    public function capacidad(Request $request, int $renglon): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'capacidad_id' => ['nullable', 'integer', 'min:1'],
            'nombre' => ['required_without:capacidad_id', 'string', 'max:80'],
            'unidades_por_jornada' => ['required_without:capacidad_id', 'integer', 'min:1', 'max:100000'],
            'jornadas' => ['required_without:capacidad_id', 'array', 'min:1', 'max:366'],
            'jornadas.*' => ['date_format:Y-m-d'],
        ]);

        return $this->responder($this->produccion->capacidad($this->cuenta($request), $renglon, $datos['intencion'], $datos));
    }

    public function reconocer(Request $request, int $renglon): JsonResponse
    {
        $datos = $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
        ]);

        return $this->responder($this->produccion->reconocer($this->cuenta($request), $renglon, $datos['intencion'], (int) $datos['revision']));
    }

    public function supervision(Request $request): JsonResponse
    {
        return $this->responder($this->produccion->listar($this->administrador($request), $this->filtros($request), true));
    }

    public function trabajoDeEvento(Request $request, int $evento): JsonResponse
    {
        return $this->responder($this->produccion->trabajoDeEvento($this->administrador($request), $evento));
    }

    public function supervisionDetalle(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->produccion->detalle($this->administrador($request), $renglon, true));
    }

    private function cuenta(Request $request): User
    {
        $cuenta = $request->user();
        Gate::forUser($cuenta)->authorize('consultar-taller');

        return $cuenta;
    }

    private function administrador(Request $request): User
    {
        $cuenta = $request->user();
        Gate::forUser($cuenta)->authorize('administrar-taller');

        return $cuenta;
    }

    /** @return array<string, mixed> */
    private function filtros(Request $request): array
    {
        return $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'vista' => ['nullable', 'in:pendiente,listas,revision,riesgo,sin_estimacion,cerrados'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
    }

    /** @return array<string, mixed> */
    private function validarNecesidad(Request $request): array
    {
        return $request->validate([
            'intencion' => ['required', 'uuid'],
            'finalidad' => ['required', 'string', 'max:120'],
            'articulo_id' => ['nullable', 'integer', 'min:1'],
            'estado' => ['required', 'in:por_definir,no_requerido,confirmado'],
            'cantidad' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'plazo' => ['nullable', 'date_format:Y-m-d'],
            'responsable_id' => ['nullable', 'integer', 'min:1'],
            'especificacion' => ['nullable', 'array'],
            'especificacion.color' => ['nullable', 'string', 'max:120'],
            'especificacion.talla' => ['nullable', 'string', 'max:120'],
            'especificacion.medida_prenda' => ['nullable', 'string', 'max:120'],
            'especificacion.bordado' => ['nullable', 'string', 'max:120'],
            'especificacion.texto' => ['nullable', 'string', 'max:120'],
        ]);
    }

    /** @param array<string, mixed> $datos */
    private function responder(array $datos): JsonResponse
    {
        return response()->json($datos, headers: ['Cache-Control' => 'no-store, private']);
    }
}
