<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Servicios\InventarioTaller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Inventario físico de Taller. Escrituras solo para cuentas Taller con concesión de la ubicación. */
class InventarioTallerController extends Controller
{
    private const ENTERO = ['required', 'integer', 'min:1', 'max:100000'];

    private const ENTERO_CERO = ['nullable', 'integer', 'min:0', 'max:100000'];

    public function __construct(private readonly InventarioTaller $inventario) {}

    public function ubicaciones(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->ubicaciones($this->cuenta($request)));
    }

    public function existencias(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->existencias($this->cuenta($request), $request->validate([
            'ubicacion' => ['nullable', 'integer', 'min:1'],
            'articulo' => ['nullable', 'integer', 'min:1'],
            'q' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ])));
    }

    public function movimientos(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->movimientos($this->cuenta($request), $this->filtrosMovimiento($request)));
    }

    public function movimiento(Request $request, int $movimiento): JsonResponse
    {
        return $this->responder($this->inventario->movimiento($this->cuenta($request), $movimiento));
    }

    public function custodias(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->custodias($this->cuenta($request), $request->validate([
            'ubicacion' => ['nullable', 'integer', 'min:1'],
        ])));
    }

    public function incidencias(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->incidencias($this->cuenta($request), $request->validate([
            'ubicacion' => ['nullable', 'integer', 'min:1'],
        ])));
    }

    public function ceremonia(Request $request, int $ceremonia): JsonResponse
    {
        return $this->responder($this->inventario->ceremonia($this->cuenta($request), $ceremonia));
    }

    public function contar(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->contarInicial($this->cuenta($request), $request->validate([
            'intencion' => ['required', 'uuid'],
            'articulo_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'aptas' => self::ENTERO_CERO,
            'danadas' => self::ENTERO_CERO,
            'por_inspeccionar' => self::ENTERO_CERO,
        ])));
    }

    public function entrada(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->registrarEntrada($this->cuenta($request), $request->validate([
            'intencion' => ['required', 'uuid'],
            'tipo' => ['required', 'in:material,prendas'],
            'articulo_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
            'motivo' => ['required', 'string', 'max:180'],
        ])));
    }

    public function ingreso(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->inventario->ingresarProduccion($this->cuenta($request), $renglon, $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
        ])));
    }

    /** Guardar lo que falte, separar y entregar o prestar, en una sola operación. */
    public function entrega(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->inventario->entregar($this->cuenta($request), $renglon, $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'revision_existencia' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
            'registro_id' => ['nullable', 'integer', 'min:1'],
        ])));
    }

    public function consumo(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->consumir($this->cuenta($request), $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'articulo_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
            'motivo' => ['required', 'string', 'max:180'],
        ])));
    }

    public function dano(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->reportarDano($this->cuenta($request), $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'articulo_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
            'motivo' => ['required', 'string', 'max:180'],
        ])));
    }

    public function inspeccion(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->inspeccionar($this->cuenta($request), $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'articulo_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'aptas' => self::ENTERO_CERO,
            'danadas' => self::ENTERO_CERO,
        ])));
    }

    public function diferencia(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->reportarDiferencia($this->cuenta($request), $request->validate([
            'intencion' => ['required', 'uuid'],
            'articulo_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
            'descripcion' => ['required', 'string', 'max:240'],
        ])));
    }

    public function apartar(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->inventario->apartar($this->cuenta($request), $renglon, $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
        ])));
    }

    public function liberar(Request $request, int $apartado): JsonResponse
    {
        return $this->responder($this->inventario->liberar($this->cuenta($request), $apartado, $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
            'motivo' => ['required', 'string', 'max:180'],
        ])));
    }

    public function salida(Request $request, int $apartado): JsonResponse
    {
        return $this->responder($this->inventario->despachar($this->cuenta($request), $apartado, $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'cantidad' => self::ENTERO,
            'registro_id' => ['nullable', 'integer', 'min:1'],
        ])));
    }

    public function devolucion(Request $request, int $custodia): JsonResponse
    {
        return $this->responder($this->inventario->devolver($this->cuenta($request), $custodia, $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:1'],
            'aptas' => self::ENTERO_CERO,
            'danadas' => self::ENTERO_CERO,
            'por_inspeccionar' => self::ENTERO_CERO,
        ])));
    }

    // ---------------------------------------------------------------- Administración

    public function listarUbicaciones(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->listarUbicaciones($this->administrador($request)));
    }

    public function crearUbicacion(Request $request): JsonResponse
    {
        return $this->responder($this->inventario->crearUbicacion($this->administrador($request), $request->validate([
            'nombre' => ['required', 'string', 'max:80'],
            'descripcion' => ['nullable', 'string', 'max:160'],
        ])));
    }

    public function editarUbicacion(Request $request, int $ubicacion): JsonResponse
    {
        return $this->responder($this->inventario->editarUbicacion($this->administrador($request), $ubicacion, $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'nombre' => ['sometimes', 'string', 'max:80'],
            'descripcion' => ['sometimes', 'nullable', 'string', 'max:160'],
            'activa' => ['sometimes', 'boolean'],
        ])));
    }

    public function concederUbicacion(Request $request): JsonResponse
    {
        $actor = $this->administrador($request);
        $datos = $request->validate([
            'cuenta_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
        ]);
        $cuenta = User::query()->find($datos['cuenta_id']);
        abort_if($cuenta === null || ! $cuenta->roles()->where('codigo', 'inventario')->exists(), 404);

        return $this->responder($this->inventario->concederUbicacion($actor, $cuenta, (int) $datos['ubicacion_id']));
    }

    public function revocarUbicacion(Request $request, int $concesion): JsonResponse
    {
        return $this->responder($this->inventario->revocarUbicacion($this->administrador($request), $concesion));
    }

    public function supervisionExistencias(Request $request): JsonResponse
    {
        $this->administrador($request);

        return $this->responder($this->inventario->supervisionExistencias($request->validate([
            'ubicacion' => ['nullable', 'integer', 'min:1'],
            'q' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ])));
    }

    public function supervisionMovimientos(Request $request): JsonResponse
    {
        $this->administrador($request);

        return $this->responder($this->inventario->supervisionMovimientos($this->filtrosMovimiento($request)));
    }

    private function filtrosMovimiento(Request $request): array
    {
        return $request->validate([
            'ubicacion' => ['nullable', 'integer', 'min:1'],
            'ceremonia' => ['nullable', 'integer', 'min:1'],
            'articulo' => ['nullable', 'integer', 'min:1'],
            'tipo' => ['nullable', 'in:conteo_inicial,entrada_material,entrada_prendas,entrada_produccion,consumo,apartado,liberacion,entrega,prestamo,devolucion,dano,inspeccion,ajuste,arreglo,baja,perdida'],
            'q' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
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

    private function responder(array $datos): JsonResponse
    {
        return response()->json($datos, headers: ['Cache-Control' => 'no-store, private']);
    }
}
