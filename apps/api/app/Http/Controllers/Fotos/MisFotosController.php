<?php

namespace App\Http\Controllers\Fotos;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReglasDeContacto;
use App\Models\User;
use App\Servicios\Celular;
use App\Servicios\EnviosDeFotos;
use App\Servicios\FotosDeGraduando;
use App\Servicios\PortalGraduando;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Mis fotos y el envío de las impresas. Cada archivo se pide por aquí y el permiso se revisa cada vez. */
class MisFotosController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store, private'];

    public function __construct(private readonly PortalGraduando $portal, private readonly FotosDeGraduando $fotos) {}

    public function index(Request $request): JsonResponse
    {
        return $this->responder($this->fotos->todo($this->portal->exigirCuenta($request->user())));
    }

    public function ver(Request $request, int $foto, string $version): RedirectResponse
    {
        // * Dirección relativa: el navegador sigue en el mismo sitio aunque la API esté detrás de otro servidor.
        return redirect()->away($this->fotos->enlace($this->unida($request), $foto, $version))->withHeaders(self::SIN_CACHE);
    }

    public function descargar(Request $request, int $foto): JsonResponse
    {
        return $this->responder(['url' => $this->fotos->enlace($this->unida($request), $foto, 'original')]);
    }

    public function descargarTodas(Request $request, string $venta): JsonResponse
    {
        return $this->responder($this->fotos->descargarTodas($this->unida($request), $venta));
    }

    public function vistas(Request $request): JsonResponse
    {
        $cuenta = $this->unida($request);
        $datos = $request->validate(['fotos' => ['required', 'array', 'min:1', 'max:500'], 'fotos.*' => ['integer', 'min:1']]);
        $this->fotos->vistas($cuenta, $datos['fotos']);

        return $this->responder(['vistas' => true]);
    }

    public function envio(Request $request, string $venta, EnviosDeFotos $envios): JsonResponse
    {
        $actor = $this->unida($request);
        if (is_string($celular = $request->input('celular'))) {
            $request->merge(['celular' => Celular::normalizar($celular)]);
        }
        $aDireccion = $request->input('modo') === EnviosDeFotos::DIRECCION;
        $datos = $request->validate([
            'modo' => ['required', Rule::in([EnviosDeFotos::DIRECCION, EnviosDeFotos::RECOGE])], 'revision' => ['required', 'integer', 'min:0'], 'operation_id' => ['required', 'uuid'],
            ...($aDireccion ? [
                'departamento' => ReglasDeContacto::textoInstitucional(80), 'ciudad' => ReglasDeContacto::textoInstitucional(120), 'direccion' => ['bail', 'required', 'string', 'max:200', 'regex:/\A[^\p{C}<>]*[\p{L}\p{N}][^\p{C}<>]*\z/u'],
                'barrio' => ReglasDeContacto::textoInstitucional(120), 'indicaciones' => ['nullable', 'string', 'max:300'],
                'recibe' => ReglasDeContacto::textoInstitucional(150), 'celular' => ['bail', 'required', 'string', 'regex:/\A3[0-9]{9}\z/'],
            ] : []),
        ], [
            'modo.*' => 'Elige cómo quieres recibirlas.', 'departamento.*' => 'Escribe el departamento.', 'ciudad.*' => 'Escribe la ciudad o el municipio.', 'direccion.*' => 'Escribe la dirección.',
            'barrio.*' => 'Escribe el barrio.', 'indicaciones.*' => 'Escribe las indicaciones en menos de 300 letras.', 'recibe.*' => 'Escribe quién recibe.', 'celular.*' => 'Escribe el celular: diez dígitos que empiezan por 3.',
        ]);

        return $this->responder(['envio' => $this->portal->escribir($actor, fn (User $cuenta): array => $envios->pedir($cuenta, $this->fotos->compra($cuenta, $venta, bloquear: true), $datos))]);
    }

    private function unida(Request $request): User
    {
        $cuenta = $this->portal->exigirCuenta($request->user());
        abort_unless($this->portal->unida($cuenta), 404, PortalGraduando::NO_DISPONIBLE);
        abort_unless(config('comercial.habilitado'), 503, 'Las fotos todavía no están disponibles aquí.');

        return $cuenta;
    }

    private function responder(array $datos): JsonResponse
    {
        return response()->json(['data' => $datos], headers: self::SIN_CACHE);
    }
}
