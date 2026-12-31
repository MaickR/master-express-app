<?php

namespace App\Http\Controllers;

use App\Actions\GestionarVentas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GestionVentasController extends Controller
{
    public function __construct(private readonly GestionarVentas $ventas) {}

    public function anular(Request $request, string $venta): JsonResponse
    {
        return $this->responder($this->ventas->anular($request->user(), $venta, $this->conMotivo($request, 'Escribe por qué anulas la venta.')));
    }

    public function novedad(Request $request, string $venta, string $abono): JsonResponse
    {
        return $this->responder($this->ventas->anotarNovedad($request->user(), $venta, $abono, $this->conMotivo($request, 'Escribe qué no coincide.')));
    }

    public function corregirRecibo(Request $request, string $venta, string $abono): JsonResponse
    {
        $datos = $request->validate([
            'operation_id' => ['required', 'uuid'], 'serie' => ['required', 'string', 'max:40'],
            'referencia_fisica' => ['required', 'string', 'max:64'], 'medio' => ['required', 'string', 'max:50'],
            'importe_cop' => ['sometimes', 'string', 'regex:/\A[1-9][0-9]{0,9}\z/'],
        ]);

        return $this->responder($this->ventas->corregirRecibo($request->user(), $venta, $abono, $datos));
    }

    public function confirmarVarios(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'operation_id' => ['required', 'uuid'], 'abonos' => ['required', 'array', 'min:1', 'max:50'], 'abonos.*' => ['required', 'uuid', 'distinct'],
        ], ['abonos.*' => 'Elige entre 1 y 50 recibos.']);

        return $this->responder($this->ventas->confirmarVarios($request->user(), $datos));
    }

    /** @return array{operation_id: string, motivo: string} */
    private function conMotivo(Request $request, string $aviso): array
    {
        return $request->validate(['operation_id' => ['required', 'uuid'], 'motivo' => ['bail', 'required', 'string', 'min:5', 'max:300']], ['motivo.*' => $aviso]);
    }

    private function responder(array $datos): JsonResponse
    {
        return response()->json($datos, headers: ['Cache-Control' => 'no-store, private']);
    }
}
