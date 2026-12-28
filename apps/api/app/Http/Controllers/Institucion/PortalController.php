<?php

namespace App\Http\Controllers\Institucion;

use App\Http\Controllers\Controller;
use App\Servicios\AmbitoInstitucional;
use App\Servicios\PortalInstitucional;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Consultas del portal. Cada una comprueba el vínculo activo y las sedes antes de leer. */
class PortalController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store, private'];

    public function __construct(private readonly AmbitoInstitucional $ambito, private readonly PortalInstitucional $portal) {}

    public function contextos(Request $request): JsonResponse
    {
        return $this->responder(['data' => $this->portal->contextos($request->user())]);
    }

    public function inicio(Request $request, int $institucion): JsonResponse
    {
        return $this->responder(['data' => $this->portal->inicio($this->ambito->vinculo($request->user(), $institucion))]);
    }

    public function graduaciones(Request $request, int $institucion): JsonResponse
    {
        $vinculo = $this->ambito->vinculo($request->user(), $institucion);

        return $this->responder($this->portal->graduaciones($vinculo, $request->validate([
            'vista' => ['nullable', 'in:proximas,realizadas,canceladas'],
            'buscar' => ['nullable', 'string', 'max:120'],
            'sede_id' => ['nullable', 'integer', 'min:1'],
            'anio' => ['nullable', 'integer', 'between:2000,2200'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ])));
    }

    public function graduacion(Request $request, int $institucion, int $evento): JsonResponse
    {
        return $this->responder(['data' => $this->portal->graduacion($this->ambito->vinculo($request->user(), $institucion), $evento)]);
    }

    public function graduandos(Request $request, int $institucion): JsonResponse
    {
        $vinculo = $this->ambito->vinculo($request->user(), $institucion);

        return $this->responder($this->portal->graduandos($vinculo, $request->validate(self::filtrosDeGraduandos())));
    }

    public function institucion(Request $request, int $institucion): JsonResponse
    {
        return $this->responder(['data' => $this->portal->institucion($this->ambito->vinculo($request->user(), $institucion))]);
    }

    /** @return array<string, list<string>> */
    public static function filtrosDeGraduandos(): array
    {
        return [
            'momento' => ['nullable', 'in:proximas,realizadas'],
            'evento_id' => ['nullable', 'integer', 'min:1'],
            'ceremonia_id' => ['nullable', 'integer', 'min:1'],
            'programa' => ['nullable', 'string', 'max:255'],
            'pendiente' => ['nullable', 'in:documento'],
            'buscar' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ];
    }

    /** @param array<string, mixed> $datos */
    private function responder(array $datos): JsonResponse
    {
        return response()->json($datos, headers: self::SIN_CACHE);
    }
}
