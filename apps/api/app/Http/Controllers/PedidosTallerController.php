<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Servicios\BodegaTaller;
use App\Servicios\PedidoDePrendas;
use App\Servicios\PersonasTaller;
use App\Servicios\TableroTaller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Taller visto por Administración: pide prendas, mira cómo van, corrige la bodega y decide qué ve cada cuenta. */
class PedidosTallerController extends Controller
{
    public function __construct(
        private readonly PedidoDePrendas $pedidos,
        private readonly TableroTaller $tablero,
        private readonly BodegaTaller $bodega,
        private readonly PersonasTaller $personas,
    ) {}

    public function listar(Request $request): JsonResponse
    {
        $this->administrador($request);
        $filtros = $request->validate(['vista' => ['required', 'in:falta,taller,sin_prendas'], ...$this->busqueda()]);

        return $this->responder($this->pedidos->listar($filtros['vista'], trim((string) ($filtros['q'] ?? '')), (int) ($filtros['page'] ?? 1)));
    }

    public function detalle(Request $request, int $ceremonia): JsonResponse
    {
        $this->administrador($request);

        return $this->responder($this->pedidos->detalle($ceremonia));
    }

    public function guardar(Request $request, int $ceremonia): JsonResponse
    {
        $actor = $this->administrador($request);

        return $this->responder($this->pedidos->guardar($actor, $ceremonia, $request->validate([
            'intencion' => ['required', 'uuid'],
            'revision' => ['required', 'integer', 'min:0'],
            'prendas' => ['present', 'array', 'list', 'max:60'],
            'prendas.*' => ['array:articulo_id,cantidad,registros'],
            'prendas.*.articulo_id' => ['required', 'integer', 'min:1', 'distinct'],
            'prendas.*.cantidad' => ['required', 'integer', 'between:0,10000'],
            'prendas.*.registros' => ['sometimes', 'array', 'list', 'max:5000'],
            'prendas.*.registros.*' => ['integer', 'min:1'],
        ], ['prendas.*.cantidad' => 'Escribe un número entero entre 0 y 10.000.'])));
    }

    public function produccion(Request $request): JsonResponse
    {
        $this->administrador($request);

        return $this->responder($this->tablero->produccion());
    }

    public function bodega(Request $request): JsonResponse
    {
        $this->administrador($request);

        return $this->responder($this->tablero->bodega());
    }

    public function contar(Request $request): JsonResponse
    {
        $actor = $this->administrador($request);

        return $this->responder($this->bodega->contar($actor, $request->validate(self::reglasDeConteo(), self::MENSAJES), true));
    }

    public function agregarPrenda(Request $request): JsonResponse
    {
        $actor = $this->administrador($request);

        return $this->responder($this->bodega->agregarPrenda($actor, $request->validate([
            'intencion' => ['required', 'uuid'],
            'nombre' => ['required', 'string', 'max:120'],
            'clase' => ['required', Rule::in(array_keys(BodegaTaller::CLASES))],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'tallas' => ['required', 'array', 'list', 'min:1', 'max:30'],
            'tallas.*' => ['array:talla,cantidad'],
            'tallas.*.talla' => ['nullable', 'string', 'max:80'],
            'tallas.*.cantidad' => ['required', 'integer', 'between:0,100000'],
        ], ['nombre.required' => 'Escribe el nombre de la prenda.', 'clase' => 'Elige cómo se maneja la prenda.', 'ubicacion_id' => 'Elige dónde se guarda.',
            'tallas.*.cantidad' => 'Escribe cuántas hay, entre 0 y 100.000.'])));
    }

    public function componentes(Request $request): JsonResponse
    {
        $this->administrador($request);

        return $this->responder($this->pedidos->relaciones());
    }

    public function relacionar(Request $request): JsonResponse
    {
        $actor = $this->administrador($request);

        return $this->responder($this->pedidos->relacionar($actor, $request->validate([
            'intencion' => ['required', 'uuid'],
            'paquete_id' => ['required', 'integer', 'min:1'],
            'componente' => ['required', 'string', 'max:120'],
            'familia' => ['present', 'nullable', 'string', 'size:16'],
        ])));
    }

    public function personas(Request $request): JsonResponse
    {
        $this->administrador($request);

        return $this->responder($this->personas->listar());
    }

    public function ceremoniasParaPersonas(Request $request): JsonResponse
    {
        $this->administrador($request);
        $filtros = $request->validate($this->busqueda());

        return $this->responder($this->personas->ceremonias(trim((string) ($filtros['q'] ?? '')), (int) ($filtros['page'] ?? 1)));
    }

    public function alcance(Request $request, int $cuenta): JsonResponse
    {
        $actor = $this->administrador($request);

        return $this->responder($this->personas->guardar($actor, $cuenta, $request->validate([
            'intencion' => ['required', 'uuid'],
            'limitada' => ['required', 'boolean'],
            'ceremonias' => ['sometimes', 'array', 'list', 'max:200'],
            'ceremonias.*' => ['integer', 'min:1', 'distinct'],
            'huella' => ['required', 'string', 'size:64'],
        ])));
    }

    public const array MENSAJES = ['cantidad' => 'Escribe un número entero entre 0 y 100.000.'];

    /** @return array<string, list<string>> */
    public static function reglasDeConteo(): array
    {
        return [
            'intencion' => ['required', 'uuid'],
            'articulo_id' => ['required', 'integer', 'min:1'],
            'ubicacion_id' => ['required', 'integer', 'min:1'],
            'cantidad' => ['required', 'integer', 'between:0,100000'],
            // Sin revisión solo cuando la prenda todavía no se ha contado en ese lugar.
            'revision' => ['present', 'nullable', 'integer', 'min:1'],
        ];
    }

    /** @return array<string, list<string>> */
    private function busqueda(): array
    {
        return ['q' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']];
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
