<?php

namespace App\Http\Controllers;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Paquete;
use App\Models\Peticion;
use App\Models\Registro;
use App\Models\RevisionListado;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Servicios\CoincidenciasDeGraduando;
use App\Servicios\PendientesDeFotos;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ResumenOperativoController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        Gate::authorize('gestionarCuentas', User::class);
        abort_if($request->user()->cambio_clave_pendiente, 403);

        return DB::transaction(function (): JsonResponse {
            $fecha = Evento::fechaOperativa();
            $colaboradores = User::whereHas('roles', fn ($roles) => $roles->where('codigo', 'colaborador'));
            $datos = [
                'fecha' => $fecha,
                'colaboradores' => [
                    'total' => (clone $colaboradores)->count(),
                    'activos' => (clone $colaboradores)->where('activa', true)->count(),
                    'suspendidos' => (clone $colaboradores)->where('activa', false)->count(),
                ],
                'graduandos' => null, 'eventos' => null, 'paquetes' => null, 'instituciones' => null,
                'solicitudes_pendientes' => null, 'peticiones_por_decidir' => null,
            ];

            if (Gate::allows('viewAny', Graduando::class)) {
                $datos['graduandos'] = [
                    'total' => Graduando::count(),
                    'sin_vinculo' => Graduando::whereDoesntHave('vinculos', fn ($q) => $q->where('estado', 'activo'))->count(),
                    'por_unir' => app(CoincidenciasDeGraduando::class)->porUnir()->count(),
                    'inscripciones' => Gate::allows('viewAny', Registro::class) ? Registro::count() : null,
                ];
            }
            if (Gate::allows('viewAny', Evento::class)) {
                $vigentes = Evento::whereNull('cancelado_en');
                $datos['eventos'] = [
                    'total' => Evento::count(),
                    'proximos' => (clone $vigentes)->where('fecha', '>', $fecha)->count(),
                    'en_ejecucion' => (clone $vigentes)->where('fecha', $fecha)->count(),
                    'finalizados' => (clone $vigentes)->where('fecha', '<', $fecha)->count(),
                    'cancelados' => Evento::whereNotNull('cancelado_en')->count(),
                    'ceremonias' => Ceremonia::count(),
                ];
                $datos['instituciones'] = Institucion::count();
            }
            if (Gate::allows('viewAny', Paquete::class)) {
                $datos['paquetes'] = Paquete::count();
            }
            if (Gate::allows('viewAny', SolicitudInstitucional::class)) {
                $datos['solicitudes_pendientes'] = SolicitudInstitucional::where('estado', SolicitudInstitucional::PENDIENTE)->count();
                $datos['peticiones_por_decidir'] = Peticion::where('estado', Peticion::EN_REVISION)->count()
                    + RevisionListado::where('estado', RevisionListado::PENDIENTE)->count();
            }

            $datos['fotos'] = config('comercial.habilitado') ? PendientesDeFotos::conteos() : null;

            return response()->json($datos, headers: ['Cache-Control' => 'no-store, private']);
        });
    }
}
