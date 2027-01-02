<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Servicios\BodegaTaller;
use App\Servicios\PreparacionTaller;
use App\Servicios\TableroTaller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Lo que hace una cuenta de Taller con los pedidos de prendas. Cada operación vuelve a comprobar qué ceremonias y lugares ve. */
class PreparacionTallerController extends Controller
{
    private const array CANTIDAD = ['required', 'integer', 'between:1,100000'];

    private const array CANTIDAD_O_CERO = ['nullable', 'integer', 'between:0,100000'];

    public function __construct(
        private readonly TableroTaller $tablero,
        private readonly PreparacionTaller $preparacion,
        private readonly BodegaTaller $bodega,
    ) {}

    public function tablero(Request $request): JsonResponse
    {
        $cuenta = $this->cuenta($request);
        $filtros = $request->validate(['vista' => ['nullable', 'in:proximas,pasadas'], 'page' => ['nullable', 'integer', 'between:1,100000']]);

        return $this->responder($this->tablero->deTaller($cuenta, $filtros['vista'] ?? 'proximas', (int) ($filtros['page'] ?? 1)));
    }

    public function pedido(Request $request, int $ceremonia): JsonResponse
    {
        $cuenta = $this->cuenta($request);
        $filtros = $request->validate(['ver' => ['nullable', 'in:todos,por_hacer,por_entregar'], 'page' => ['nullable', 'integer', 'between:1,100000']]);

        return $this->responder($this->tablero->pedido($cuenta, $ceremonia, $filtros['ver'] ?? 'todos', (int) ($filtros['page'] ?? 1)));
    }

    public function bodega(Request $request): JsonResponse
    {
        return $this->responder($this->tablero->bodega($this->tablero->lugares($this->cuenta($request)->id)));
    }

    public function visto(Request $request, int $ceremonia): JsonResponse
    {
        return $this->responder($this->preparacion->marcarVisto($this->cuenta($request), $ceremonia, $request->validate([
            'intencion' => ['required', 'uuid'], 'visto' => ['required', 'string', 'size:64'],
        ])));
    }

    public function terminadas(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->preparacion->terminar($this->cuenta($request), $renglon, $request->validate([
            'intencion' => ['required', 'uuid'], 'revision' => ['required', 'integer', 'min:1'],
            'hechas' => self::CANTIDAD_O_CERO, 'de_bodega' => self::CANTIDAD_O_CERO,
        ])));
    }

    public function correccion(Request $request, int $renglon): JsonResponse
    {
        return $this->responder($this->preparacion->corregir($this->cuenta($request), $renglon, $request->validate([
            'intencion' => ['required', 'uuid'], 'revision' => ['required', 'integer', 'min:1'], 'terminadas' => ['required', 'integer', 'between:0,100000'],
        ])));
    }

    public function entrega(Request $request, int $ceremonia): JsonResponse
    {
        return $this->responder($this->preparacion->entregar($this->cuenta($request), $ceremonia, $request->validate([
            'intencion' => ['required', 'uuid'],
            'recibe' => ['required', 'string', 'min:3', 'max:120'],
            'prendas' => ['required', 'array', 'list', 'min:1', 'max:60'],
            'prendas.*' => ['array:renglon_id,revision,cantidad'],
            'prendas.*.renglon_id' => ['required', 'integer', 'min:1', 'distinct'],
            'prendas.*.revision' => ['required', 'integer', 'min:1'],
            'prendas.*.cantidad' => self::CANTIDAD,
        ], ['recibe' => 'Escribe quién recibe las prendas.', 'prendas' => 'Marca al menos una prenda.'])));
    }

    public function recepcion(Request $request, int $ceremonia): JsonResponse
    {
        return $this->responder($this->preparacion->recibir($this->cuenta($request), $ceremonia, $request->validate([
            'intencion' => ['required', 'uuid'],
            'prendas' => ['required', 'array', 'list', 'min:1', 'max:60'],
            'prendas.*' => ['array:renglon_id,faltaban,bien,danadas,perdidas'],
            'prendas.*.renglon_id' => ['required', 'integer', 'min:1', 'distinct'],
            'prendas.*.faltaban' => ['required', 'integer', 'min:0'],
            'prendas.*.bien' => self::CANTIDAD_O_CERO,
            'prendas.*.danadas' => self::CANTIDAD_O_CERO,
            'prendas.*.perdidas' => self::CANTIDAD_O_CERO,
        ])));
    }

    public function faltante(Request $request, int $ceremonia): JsonResponse
    {
        return $this->responder($this->bodega->resolverFaltante($this->cuenta($request), $ceremonia, $request->validate([
            'intencion' => ['required', 'uuid'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'prendas' => ['required', 'array', 'list', 'min:1', 'max:60'],
            'prendas.*' => ['array:renglon_id,cantidad'],
            'prendas.*.renglon_id' => ['required', 'integer', 'min:1', 'distinct'],
            'prendas.*.cantidad' => self::CANTIDAD,
        ])));
    }

    public function contar(Request $request): JsonResponse
    {
        return $this->responder($this->bodega->contar($this->cuenta($request), $request->validate(PedidosTallerController::reglasDeConteo(), PedidosTallerController::MENSAJES), false));
    }

    public function arreglo(Request $request): JsonResponse
    {
        return $this->responder($this->bodega->arreglar($this->cuenta($request), $request->validate($this->danadas())));
    }

    public function baja(Request $request): JsonResponse
    {
        return $this->responder($this->bodega->darDeBaja($this->cuenta($request), $request->validate($this->danadas())));
    }

    /** @return array<string, list<string>> */
    private function danadas(): array
    {
        return ['intencion' => ['required', 'uuid'], 'articulo_id' => ['required', 'integer', 'min:1'], 'ubicacion_id' => ['required', 'integer', 'min:1'],
            'revision' => ['required', 'integer', 'min:1'], 'cantidad' => self::CANTIDAD];
    }

    private function cuenta(Request $request): User
    {
        $cuenta = $request->user();
        Gate::forUser($cuenta)->authorize('consultar-taller');

        return $cuenta;
    }

    private function responder(array $datos): JsonResponse
    {
        return response()->json($datos, headers: ['Cache-Control' => 'no-store, private']);
    }
}
