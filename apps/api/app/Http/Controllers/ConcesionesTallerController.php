<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Servicios\AmbitoTaller;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ConcesionesTallerController extends Controller
{
    public function __construct(private readonly AmbitoTaller $ambito) {}

    public function cuentas(Request $request): JsonResponse
    {
        $this->autorizar($request);
        $filtros = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $consulta = User::query()->whereHas('roles', fn ($roles) => $roles->where('codigo', 'inventario'))
            ->with('roles:id,codigo');
        if (mb_strlen(trim($filtros['q'] ?? '')) >= 2) {
            $patron = $this->patron($filtros['q']);
            $consulta->where(fn ($cuentas) => $cuentas
                ->whereRaw("name LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("email LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("nombres LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("apellidos LIKE ? ESCAPE '!'", [$patron]));
        } else {
            $consulta->whereRaw('1 = 0');
        }
        $pagina = $consulta->orderBy('name')->orderBy('id')->paginate(config('taller.pagina'));
        $pagina->through(fn (User $cuenta) => [
            'id' => $cuenta->id,
            'nombre' => $cuenta->name,
            'correo' => $cuenta->email,
            'activa' => $cuenta->activa,
            'disponible' => $cuenta->activa && $cuenta->roles->contains('codigo', 'inventario'),
        ]);

        return response()->json([
            'indicar_busqueda' => mb_strlen(trim($filtros['q'] ?? '')) < 2,
            'data' => $pagina->items(),
            'current_page' => $pagina->currentPage(),
            'last_page' => $pagina->lastPage(),
            'total' => $pagina->total(),
            'from' => $pagina->firstItem(),
            'to' => $pagina->lastItem(),
        ], headers: ['Cache-Control' => 'no-store, private']);
    }

    public function ceremonias(Request $request): JsonResponse
    {
        $this->autorizar($request);
        $filtros = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        $consulta = DB::table('ceremonias as ceremonia')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->leftJoin('sedes as sede', 'sede.id', '=', 'evento.sede_id');
        if (mb_strlen(trim($filtros['q'] ?? '')) >= 2) {
            $patron = $this->patron($filtros['q']);
            $consulta->where(fn (Builder $busqueda) => $busqueda
                ->whereRaw("ceremonia.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("institucion.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("sede.nombre LIKE ? ESCAPE '!'", [$patron])
                ->orWhereRaw("evento.lugar LIKE ? ESCAPE '!'", [$patron]));
        } else {
            $consulta->whereRaw('1 = 0');
        }
        $hoy = $this->ambito->fechaOperativa();
        $pagina = $consulta->orderByDesc('evento.fecha')->orderBy('institucion.nombre')->orderBy('ceremonia.orden')->orderBy('ceremonia.id')
            ->paginate(config('taller.pagina'), [
                'ceremonia.id', 'ceremonia.nombre', 'ceremonia.hora', 'ceremonia.lugar', 'evento.fecha',
                'evento.cancelado_en', 'evento.lugar as lugar_evento', 'institucion.nombre as institucion', 'sede.nombre as sede',
            ]);
        $pagina->through(fn ($fila) => [
            'id' => (int) $fila->id,
            'nombre' => $fila->nombre,
            'fecha' => $fila->fecha,
            'hora' => $fila->hora,
            'lugar' => $fila->lugar,
            'lugar_evento' => $fila->lugar_evento,
            'sede' => $fila->sede,
            'institucion' => $fila->institucion,
            'estado' => $this->ambito->estado($fila->cancelado_en, (string) $fila->fecha, $hoy),
        ]);

        return response()->json([
            'indicar_busqueda' => mb_strlen(trim($filtros['q'] ?? '')) < 2,
            'data' => $pagina->items(),
            'current_page' => $pagina->currentPage(),
            'last_page' => $pagina->lastPage(),
            'total' => $pagina->total(),
            'from' => $pagina->firstItem(),
            'to' => $pagina->lastItem(),
        ], headers: ['Cache-Control' => 'no-store, private']);
    }

    public function index(Request $request): JsonResponse
    {
        $this->autorizar($request);
        $filtros = $request->validate([
            'cuenta_id' => ['required', 'integer', 'min:1'],
            'page' => ['nullable', 'integer', 'between:1,100000'],
        ]);
        abort_unless(User::query()->whereKey($filtros['cuenta_id'])->whereHas('roles', fn ($roles) => $roles->where('codigo', 'inventario'))->exists(), 404);
        $pagina = DB::table('concesiones_taller as concesion')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'concesion.ceremonia_id')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->leftJoin('sedes as sede', 'sede.id', '=', 'evento.sede_id')
            ->join('users as autor', 'autor.id', '=', 'concesion.concedida_por')
            ->leftJoin('users as revisor', 'revisor.id', '=', 'concesion.revocada_por')
            ->where('concesion.cuenta_id', $filtros['cuenta_id'])
            ->orderByRaw('concesion.marca_vigente is null')->orderByDesc('concesion.id')
            ->paginate(config('taller.pagina'), [
                'concesion.id', 'concesion.vigente_desde', 'concesion.vigente_hasta', 'concesion.marca_vigente',
                'concesion.revocada_en', 'ceremonia.nombre', 'evento.fecha', 'institucion.nombre as institucion',
                'sede.nombre as sede', 'autor.name as concedida_por', 'revisor.name as revocada_por',
            ]);
        $pagina->through(fn ($fila) => [
            'id' => (int) $fila->id,
            'nombre' => $fila->nombre,
            'fecha' => $fila->fecha,
            'institucion' => $fila->institucion,
            'sede' => $fila->sede,
            'vigente' => $fila->marca_vigente !== null,
            'vigente_desde' => $fila->vigente_desde,
            'vigente_hasta' => $fila->vigente_hasta,
            'revocada_en' => $fila->revocada_en,
            'concedida_por' => $fila->concedida_por,
            'revocada_por' => $fila->revocada_por,
        ]);

        return response()->json([
            'data' => $pagina->items(),
            'current_page' => $pagina->currentPage(),
            'last_page' => $pagina->lastPage(),
            'total' => $pagina->total(),
            'from' => $pagina->firstItem(),
            'to' => $pagina->lastItem(),
        ], headers: ['Cache-Control' => 'no-store, private']);
    }

    public function store(Request $request): JsonResponse
    {
        $actor = $this->autorizar($request);
        $datos = $request->validate([
            'cuenta_id' => ['required', 'integer', 'min:1'],
            'ceremonias' => ['required', 'array', 'min:1', 'max:20'],
            'ceremonias.*' => ['integer', 'min:1', 'distinct'],
        ]);
        $cuenta = User::query()->find($datos['cuenta_id']);
        if ($cuenta === null || ! $cuenta->roles()->where('codigo', 'inventario')->exists()) {
            abort(404);
        }
        try {
            $resultado = $this->ambito->conceder($actor, $cuenta, array_map('intval', $datos['ceremonias']));
        } catch (UniqueConstraintViolationException) {
            $resultado = $this->ambito->conceder($actor, $cuenta, array_map('intval', $datos['ceremonias']));
        }

        return response()->json($resultado, headers: ['Cache-Control' => 'no-store, private']);
    }

    public function revocar(Request $request, int $concesion): JsonResponse
    {
        $actor = $this->autorizar($request);
        $resultado = $this->ambito->revocar($actor, $concesion);
        abort_if($resultado['estado'] === 'ausente', 404);
        abort_if($resultado['estado'] === 'ya_revocada', 409, 'La autorización ya no está vigente.');

        return response()->json([
            'id' => (int) $resultado['fila']->id,
            'revocada_en' => $resultado['fila']->revocada_en,
        ], headers: ['Cache-Control' => 'no-store, private']);
    }

    private function autorizar(Request $request): User
    {
        $actor = $request->user();
        Gate::forUser($actor)->authorize('administrar-taller');

        return $actor;
    }

    private function patron(string $texto): string
    {
        return '%'.strtr(trim($texto), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }
}
