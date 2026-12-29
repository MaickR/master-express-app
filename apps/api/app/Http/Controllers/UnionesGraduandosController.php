<?php

namespace App\Http\Controllers;

use App\Actions\VincularGraduando;
use App\Models\AuditoriaVinculoGraduando;
use App\Models\BusquedaGraduacion;
use App\Models\User;
use App\Models\VinculoGraduando;
use App\Servicios\CoincidenciasDeGraduando;
use App\Servicios\DocumentoDeIdentidad;
use App\Servicios\PorConfirmar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpKernel\Exception\HttpException;

/** Graduandos por unir: lo que escribió cada persona junto a lo que dice el listado. */
class UnionesGraduandosController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store'];

    private const int MAXIMO = 200;

    public function __construct(private readonly CoincidenciasDeGraduando $coincidencias) {}

    public function index(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', VinculoGraduando::class);
        $filtros = $request->validate(['vista' => ['nullable', 'in:por_unir,en_espera'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $consulta = ($filtros['vista'] ?? 'por_unir') === 'por_unir' ? $this->coincidencias->porUnir() : $this->coincidencias->enEspera();
        $pagina = $consulta->orderBy('users.id')->paginate(12)->appends($filtros);
        $busquedas = BusquedaGraduacion::query()->whereIn('user_id', $pagina->getCollection()->pluck('id'))->get()->keyBy('user_id');
        $pagina->through(fn (User $cuenta): array => [
            'cuenta' => [
                'id' => $cuenta->id, 'nombre' => $cuenta->name, 'correo' => $cuenta->email, 'celular' => $cuenta->telefono,
                'tipo_documento' => DocumentoDeIdentidad::codigoDeCuenta($cuenta->tipo_documento), 'numero_documento' => $cuenta->numero_documento,
                'acudiente' => $cuenta->acudiente_nombre, 'creada_en' => $cuenta->created_at?->toISOString(),
            ],
            'busqueda' => ($busqueda = $busquedas->get($cuenta->id)) === null ? null
                : $busqueda->only(['institucion', 'ciudad', 'programa', 'estado']) + ['enviada_en' => $busqueda->enviada_en->toISOString()],
            'posibles' => $this->coincidencias->de($cuenta),
        ]);

        return response()->json($pagina->toArray() + [
            'conteos' => ['por_unir' => $this->coincidencias->porUnir()->count(), 'en_espera' => $this->coincidencias->enEspera()->count()],
            'coinciden' => $this->coincidencias->exactas(self::MAXIMO)->count(),
            'unidas_solas_hoy' => AuditoriaVinculoGraduando::query()->where('accion', AuditoriaVinculoGraduando::AUTOMATICO)
                ->where('created_at', '>=', now('America/Bogota')->startOfDay()->utc())->count(),
            'correos_repetidos' => $this->coincidencias->correosRepetidos(),
        ], headers: self::SIN_CACHE);
    }

    /** Une de una vez las cuentas que coinciden en todo. La cantidad confirmada debe ser la que hay ahora. */
    public function unirCoincidencias(Request $request, VincularGraduando $vincular): JsonResponse
    {
        Gate::authorize('create', VinculoGraduando::class);
        $datos = $request->validate(['cantidad' => ['required', 'integer', 'between:1,'.self::MAXIMO]]);
        $exactas = $this->coincidencias->exactas(self::MAXIMO);
        if ($exactas->count() !== (int) $datos['cantidad']) {
            PorConfirmar::pedir('cantidad_cambio', 'La cantidad cambió mientras la mirabas. Revísala y confirma otra vez.', ['cantidad' => $exactas->count()]);
        }
        $unidas = 0;
        foreach ($exactas as $par) {
            try {
                $vincular->ejecutar($request->user(), (int) $par->graduando_id, (int) $par->cuenta_id);
                $unidas++;
            } catch (HttpException $error) {
                // * Otra persona pudo unirla primero. Las demás siguen.
                throw_unless($error->getStatusCode() === 409, $error);
            }
        }

        return response()->json(['unidas' => $unidas, 'sin_unir' => $exactas->count() - $unidas], headers: self::SIN_CACHE);
    }

    public function descartar(Request $request, VincularGraduando $vincular): JsonResponse
    {
        Gate::authorize('create', VinculoGraduando::class);
        $datos = $request->validate(['graduando_id' => ['required', 'integer', 'min:1'], 'cuenta_id' => ['required', 'integer', 'min:1']]);
        $vincular->descartar($request->user(), (int) $datos['graduando_id'], (int) $datos['cuenta_id']);

        return response()->json(['descartado' => true], headers: self::SIN_CACHE);
    }
}
