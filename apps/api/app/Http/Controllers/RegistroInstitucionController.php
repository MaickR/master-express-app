<?php

namespace App\Http\Controllers;

use App\Actions\ActivarRepresentanteInstitucional;
use App\Actions\RegistrarSolicitudInstitucional;
use App\Http\Requests\ActivacionInstitucional;
use App\Http\Requests\SolicitudRegistroInstitucion;
use App\Http\Requests\SolicitudRepresentacionInstitucion;
use App\Models\SolicitudInstitucional;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class RegistroInstitucionController extends Controller
{
    private const string ENLACE_INVALIDO = 'El enlace no es válido. Ábrelo desde el correo que te enviamos.';

    public function solicitar(SolicitudRegistroInstitucion $request, RegistrarSolicitudInstitucional $registro): Response
    {
        $registro->solicitarCodigo($request->validated('email'), $request->session()->getId());

        return response()->noContent(202, ['Cache-Control' => 'no-store']);
    }

    public function confirmar(SolicitudRegistroInstitucion $request, RegistrarSolicitudInstitucional $registro): Response
    {
        $registro->confirmar(
            $request->validated('email'), $request->session()->getId(), $request->validated('codigo'),
        );

        return response()->noContent(204, ['Cache-Control' => 'no-store']);
    }

    public function crear(SolicitudRegistroInstitucion $request, RegistrarSolicitudInstitucional $registro): JsonResponse
    {
        $solicitud = $registro->crear($request->validated(), $request->session()->getId());

        return $this->recibo($solicitud);
    }

    public function representar(SolicitudRepresentacionInstitucion $request, RegistrarSolicitudInstitucional $registro): JsonResponse
    {
        $solicitud = $registro->representar($request->user(), $request->validated());

        return $this->recibo($solicitud);
    }

    /** Consulta desde el enlace del correo. Un número ajeno y uno inexistente responden igual. */
    public function estado(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'solicitud' => ['required', 'integer', 'min:1'],
            'clave' => ['required', 'string', 'size:64', 'alpha_num:ascii'],
        ], ['*' => self::ENLACE_INVALIDO]);
        $solicitud = SolicitudInstitucional::query()->find($datos['solicitud']);
        abort_unless($solicitud && hash_equals($solicitud->claveDeSeguimiento(), $datos['clave']), 404, self::ENLACE_INVALIDO);

        return response()->json(['data' => $solicitud->seguimiento()], headers: ['Cache-Control' => 'no-store']);
    }

    public function invitacion(ActivacionInstitucional $request, ActivarRepresentanteInstitucional $activacion): JsonResponse
    {
        $solicitud = $activacion->datosDeInvitacion($request->validated('email'), $request->validated('token'));
        abort_unless($solicitud, 422, 'El enlace no es válido o venció. Pídele a Master Express uno nuevo.');

        return response()->json(['data' => [
            'invitada' => $solicitud->origen === SolicitudInstitucional::INVITACION,
            'institucion' => $solicitud->institucion->ficha(),
            'sede' => $solicitud->sede->nombre,
            'representante' => $solicitud->representante_nombre,
            'cargo' => $solicitud->cargo,
        ]], headers: ['Cache-Control' => 'no-store']);
    }

    public function activar(ActivacionInstitucional $request, ActivarRepresentanteInstitucional $activacion): JsonResponse|Response
    {
        if (! $activacion->ejecutar($request->validated())) {
            return response()->json([
                'errors' => ['token' => ['El enlace no es válido o venció. Solicita uno nuevo.']],
                'message' => 'El enlace no es válido o venció. Solicita uno nuevo.',
            ], 422, ['Cache-Control' => 'no-store']);
        }

        return response()->noContent(204, ['Cache-Control' => 'no-store']);
    }

    /** La respuesta pública no dice si la institución ya existía. */
    private function recibo(SolicitudInstitucional $solicitud): JsonResponse
    {
        return response()->json(['data' => $solicitud->seguimiento() + ['clave' => $solicitud->claveDeSeguimiento()]],
            201, ['Cache-Control' => 'no-store']);
    }
}
