<?php

namespace App\Http\Controllers\Institucion;

use App\Actions\PedirAMasterExpress;
use App\Http\Controllers\Controller;
use App\Http\Requests\GuardarPeticion;
use App\Http\Requests\ReglasDeContacto;
use App\Models\Peticion;
use App\Servicios\AmbitoInstitucional;
use App\Servicios\PresentarPeticion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Solicitudes del portal. El número de institución de la dirección no concede nada: decide el vínculo activo. */
class SolicitudesController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store'];

    private const array VISTAS = [
        'responder' => [Peticion::FALTA_DATO],
        'revision' => [Peticion::EN_REVISION],
        'resueltas' => Peticion::RESUELTAS,
        'borradores' => [Peticion::BORRADOR],
        // * Las graduaciones pedidas que todavía no tienen respuesta.
        'abiertas' => [Peticion::BORRADOR, Peticion::FALTA_DATO, Peticion::EN_REVISION],
    ];

    public function __construct(private readonly AmbitoInstitucional $ambito, private readonly PedirAMasterExpress $pedir) {}

    public function index(Request $request, int $institucion): JsonResponse
    {
        $vinculo = $this->ambito->vinculo($request->user(), $institucion);
        $filtros = $request->validate([
            'vista' => ['nullable', 'in:'.implode(',', array_keys(self::VISTAS))],
            'tipo' => ['nullable', 'in:graduacion'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $base = $this->ambito->peticiones($vinculo)->when($filtros['tipo'] ?? null, fn ($consulta, $tipo) => $consulta->where('tipo', $tipo));
        $conteos = array_map(fn (array $estados): int => (clone $base)->whereIn('estado', $estados)->count(), self::VISTAS);
        $pagina = $base->with(['sede', 'evento'])->whereIn('estado', self::VISTAS[$filtros['vista'] ?? 'revision'])
            ->orderByDesc('updated_at')->orderByDesc('id')->paginate(15)->appends($filtros)
            ->through(PresentarPeticion::resumen(...));

        return response()->json($pagina->toArray() + ['conteos' => $conteos], headers: self::SIN_CACHE);
    }

    public function show(Request $request, int $institucion, int $peticion): JsonResponse
    {
        $fila = $this->ambito->peticiones($this->ambito->vinculo($request->user(), $institucion))->find($peticion);
        abort_unless($fila, 404, AmbitoInstitucional::NO_DISPONIBLE);

        return $this->detalle($fila);
    }

    public function store(GuardarPeticion $request, int $institucion): JsonResponse
    {
        return $this->detalle($this->pedir->crear($request->user(), $institucion, $request->validated('tipo'),
            $request->datos(), $request->esBorrador(), $request->validated('operation_id')), 201);
    }

    public function guardar(GuardarPeticion $request, int $institucion, int $peticion): JsonResponse
    {
        return $this->detalle($this->pedir->guardarBorrador($request->user(), $institucion, $peticion, (int) $request->validated('revision'), $request->datos()));
    }

    public function enviar(GuardarPeticion $request, int $institucion, int $peticion): JsonResponse
    {
        return $this->detalle($this->pedir->enviarBorrador($request->user(), $institucion, $peticion, $request->datos()));
    }

    public function responder(Request $request, int $institucion, int $peticion): JsonResponse
    {
        $datos = $request->validate(['operation_id' => ['required', 'uuid'], 'texto' => ['required', 'string', 'min:1', 'max:1000']],
            ['texto.*' => 'Escribe tu respuesta (hasta 1000 caracteres).']);

        return $this->detalle($this->pedir->responder($request->user(), $institucion, $peticion, $datos['texto'], $datos['operation_id']));
    }

    public function retirar(Request $request, int $institucion, int $peticion): JsonResponse|Response
    {
        $retirada = $this->pedir->retirar($request->user(), $institucion, $peticion);

        return $retirada ? $this->detalle($retirada) : response()->noContent(204, self::SIN_CACHE);
    }

    public function agregarSede(Request $request, int $institucion): JsonResponse
    {
        $datos = $request->validate(['nombre' => ReglasDeContacto::textoInstitucional(150)], ['nombre.*' => 'Escribe el nombre de la sede (hasta 150 caracteres).']);
        $sede = $this->pedir->agregarSede($request->user(), $institucion, $datos['nombre']);

        return response()->json(['data' => $sede->only(['id', 'nombre'])], 201, self::SIN_CACHE);
    }

    public function renombrarSede(Request $request, int $institucion, int $sede): JsonResponse
    {
        $datos = $request->validate(['nombre' => ReglasDeContacto::textoInstitucional(150)], ['nombre.*' => 'Escribe el nombre de la sede (hasta 150 caracteres).']);
        $fila = $this->pedir->renombrarSede($request->user(), $institucion, $sede, $datos['nombre']);

        return response()->json(['data' => $fila->only(['id', 'nombre'])], headers: self::SIN_CACHE);
    }

    private function detalle(Peticion $peticion, int $codigo = 200): JsonResponse
    {
        return response()->json(['data' => PresentarPeticion::paraInstitucion($peticion->refresh())], $codigo, self::SIN_CACHE);
    }
}
