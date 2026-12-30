<?php

namespace App\Http\Controllers\Fotos;

use App\Http\Controllers\Controller;
use App\Models\MensajeDeGraduando;
use App\Models\User;
use App\Servicios\MensajesDeAyuda;
use App\Servicios\PortalGraduando;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Ayuda del portal: escribir, ver las respuestas y seguir la conversación. */
class AyudaController extends Controller
{
    public function __construct(private readonly PortalGraduando $portal, private readonly MensajesDeAyuda $ayuda) {}

    public function index(Request $request): JsonResponse
    {
        $cuenta = $this->portal->exigirCuenta($request->user());

        return $this->entregar(MensajesDeAyuda::presentar(MensajeDeGraduando::query()->with('foto')->where('user_id', $cuenta->id)->latest('id')->limit(100)->get()));
    }

    public function escribir(Request $request): JsonResponse
    {
        $actor = $this->portal->exigirCuenta($request->user());
        $datos = $request->validate([
            'motivo' => ['required', Rule::in(MensajeDeGraduando::MOTIVOS)], 'recibo' => $request->input('motivo') === 'pago' ? ['required', 'string', 'max:64'] : ['prohibited'],
            'foto_id' => $request->input('motivo') === 'fotos' ? ['nullable', 'integer', 'min:1'] : ['prohibited'],
        ] + self::texto(), self::mensajes());
        $mensaje = $this->portal->escribir($actor, fn (User $cuenta): MensajeDeGraduando => $this->ayuda->escribir($cuenta, $datos));

        return $this->entregar(['id' => $mensaje->id, 'numero' => $mensaje->numero()], 201);
    }

    public function responder(Request $request, int $mensaje): JsonResponse
    {
        $actor = $this->portal->exigirCuenta($request->user());
        $datos = $request->validate(self::texto(), self::mensajes());
        $this->portal->escribir($actor, fn (User $cuenta): MensajeDeGraduando => $this->ayuda->continuar($cuenta, $mensaje, $datos));

        return $this->entregar(['id' => $mensaje]);
    }

    public function visto(Request $request, int $mensaje): JsonResponse
    {
        $this->portal->escribir($this->portal->exigirCuenta($request->user()), fn (User $cuenta) => $this->ayuda->visto($cuenta, $mensaje));

        return $this->entregar(['id' => $mensaje]);
    }

    /** @return array<string, mixed> */
    private static function texto(): array
    {
        return ['texto' => ['bail', 'required', 'string', 'min:5', 'max:1000'], 'operation_id' => ['required', 'uuid']];
    }

    /** @return array<string, string> */
    private static function mensajes(): array
    {
        return ['motivo.*' => 'Elige de qué se trata.', 'recibo.*' => 'Escribe el número del recibo o del comprobante.', 'texto.max' => 'Escribe menos de 1.000 letras.', 'texto.*' => 'Cuéntanos qué pasa.'];
    }

    private function entregar(array $datos, int $estado = 200): JsonResponse
    {
        return response()->json(['data' => $datos], $estado, ['Cache-Control' => 'no-store, private']);
    }
}
