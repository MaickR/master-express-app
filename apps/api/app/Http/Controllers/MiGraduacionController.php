<?php

namespace App\Http\Controllers;

use App\Actions\VincularGraduando;
use App\Http\Requests\ReglasDeContacto;
use App\Models\BusquedaGraduacion;
use App\Models\EventoDeCuenta;
use App\Models\User;
use App\Servicios\AutorizacionDeDatos;
use App\Servicios\Celular;
use App\Servicios\ComprasDeGraduando;
use App\Servicios\DocumentoDeIdentidad;
use App\Servicios\PortalGraduando;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Inicio del portal, autorización de datos y búsqueda de la graduación. */
class MiGraduacionController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store'];

    public function __construct(private readonly PortalGraduando $portal) {}

    public function inicio(Request $request): JsonResponse
    {
        $cuenta = $this->portal->exigirCuenta($request->user(), autorizada: false);
        $pendiente = AutorizacionDeDatos::pendiente($cuenta);
        $busqueda = BusquedaGraduacion::query()->where('user_id', $cuenta->id)->first();

        return response()->json(['data' => [
            'autorizacion' => [
                'pendiente' => $pendiente, 'version' => AutorizacionDeDatos::VERSION, 'texto' => AutorizacionDeDatos::TEXTOS[AutorizacionDeDatos::VERSION],
                'falta_documento' => $cuenta->numero_documento === null,
            ],
            'cuenta' => [
                'nombre' => $cuenta->name, 'correo' => $cuenta->email, 'celular' => $cuenta->telefono,
                'tipo_documento' => $cuenta->tipo_documento, 'numero_documento' => $cuenta->numero_documento, 'acudiente' => $cuenta->acudiente_nombre,
            ],
            'union' => $pendiente ? 'sin_unir' : $this->portal->estadoDeUnion($cuenta, $busqueda),
            'busqueda' => $pendiente || $busqueda === null ? null : $busqueda->only(['institucion', 'ciudad', 'programa']) + ['enviada_en' => $busqueda->enviada_en->toISOString()],
            'ceremonias' => $pendiente ? [] : $this->portal->ceremonias($cuenta)->all(),
        ]], headers: self::SIN_CACHE);
    }

    /** Las cuentas anteriores aceptan al entrar, y completan el documento si no lo tenían. */
    public function autorizar(Request $request): JsonResponse
    {
        $actor = $this->portal->exigirCuenta($request->user(), autorizada: false);
        if (is_string($celular = $request->input('acudiente_celular'))) {
            $request->merge(['acudiente_celular' => Celular::normalizar($celular)]);
        }
        $datos = $request->validate(AutorizacionDeDatos::reglas($request->input('mayor_de_edad') === false)
            + ($actor->numero_documento === null ? self::reglasDocumento($request) : []), AutorizacionDeDatos::mensajes() + self::mensajesDocumento());
        $this->portal->escribir($actor, function (User $cuenta) use ($datos): void {
            if ($cuenta->numero_documento === null) {
                $cuenta->forceFill(['tipo_documento' => $datos['tipo_documento'], 'numero_documento' => $datos['numero_documento']]);
            }
            AutorizacionDeDatos::guardar($cuenta, $datos);
            VincularGraduando::intentar($cuenta->id);
        }, autorizada: false);

        return response()->json(['autorizado' => true], headers: self::SIN_CACHE);
    }

    /** Responde siempre lo mismo. Ni un documento, ni una persona, ni una institución se confirman aquí. */
    public function buscar(Request $request): JsonResponse
    {
        $actor = $this->portal->exigirCuenta($request->user());
        $datos = $request->validate([
            'institucion' => ReglasDeContacto::textoInstitucional(200), 'ciudad' => ReglasDeContacto::textoInstitucional(120),
            'programa' => ReglasDeContacto::textoInstitucional(200), ...self::reglasDocumento($request),
        ], [
            'institucion.*' => 'Escribe el nombre de tu colegio o universidad.', 'ciudad.*' => 'Escribe la ciudad donde estudias.',
            'programa.*' => 'Escribe tu grado o programa.',
        ] + self::mensajesDocumento());
        $this->portal->escribir($actor, function (User $cuenta) use ($datos): void {
            abort_if($this->portal->unida($cuenta), 409, 'Tu cuenta ya está unida a tu graduación. Recarga la página para verla.');
            $cuenta->forceFill(['tipo_documento' => $datos['tipo_documento'], 'numero_documento' => $datos['numero_documento']]);
            if ($cuenta->isDirty()) {
                $cuenta->saveOrFail();
                EventoDeCuenta::create(['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'corregir-documento']);
            }
            $busqueda = BusquedaGraduacion::query()->where('user_id', $cuenta->id)->first() ?? (new BusquedaGraduacion)->forceFill(['user_id' => $cuenta->id]);
            $busqueda->forceFill([
                'institucion' => $datos['institucion'], 'ciudad' => $datos['ciudad'], 'programa' => $datos['programa'],
                'estado' => BusquedaGraduacion::ABIERTA, 'enviada_en' => now(),
            ])->saveOrFail();
            VincularGraduando::intentar($cuenta->id);
        });

        return response()->json(['mensaje' => 'Recibimos tus datos. Aquí verás tu graduación cuando esté lista.'], 202, self::SIN_CACHE);
    }

    /** «Entendido» guarda en la cuenta lo que la persona vio. Si volvió a cambiar mientras leía, el aviso sigue. */
    public function entender(Request $request, int $registro): JsonResponse
    {
        $actor = $this->portal->exigirCuenta($request->user());
        $datos = $request->validate(['huella' => ['required', 'string', 'size:64']]);
        $this->portal->escribir($actor, fn (User $cuenta) => $this->portal->entender($cuenta, $registro, $datos['huella']));

        return response()->json(['entendido' => true], headers: self::SIN_CACHE);
    }

    /** El celular de la cuenta. No reemplaza el del listado de la institución. */
    public function celular(Request $request): JsonResponse
    {
        $actor = $this->portal->exigirCuenta($request->user());
        if (is_string($celular = $request->input('celular'))) {
            $request->merge(['celular' => Celular::normalizar($celular)]);
        }
        $datos = $request->validate(['celular' => ReglasDeContacto::telefono()], ['celular.*' => Celular::MENSAJE]);
        $this->portal->escribir($actor, function (User $cuenta) use ($datos): void {
            if ($cuenta->telefono !== $datos['celular']) {
                $cuenta->forceFill(['telefono' => $datos['celular']])->saveOrFail();
                EventoDeCuenta::create(['actor_id' => $cuenta->id, 'cuenta_id' => $cuenta->id, 'accion' => 'cambiar-celular']);
            }
        });

        return response()->json(['celular' => $datos['celular']], headers: self::SIN_CACHE);
    }

    public function compras(Request $request, ComprasDeGraduando $compras): JsonResponse
    {
        $cuenta = $this->portal->exigirCuenta($request->user());

        return response()->json(['data' => $compras->todo($cuenta)], headers: self::SIN_CACHE);
    }

    /** @return array<string, mixed> */
    private static function reglasDocumento(Request $request): array
    {
        $tipo = $request->input('tipo_documento');

        return [
            'tipo_documento' => ['bail', 'required', 'string', Rule::in(array_keys(DocumentoDeIdentidad::DE_CUENTA))],
            'numero_documento' => ['bail', 'required', 'string', DocumentoDeIdentidad::reglaNumero(DocumentoDeIdentidad::codigoDeCuenta(is_string($tipo) ? $tipo : null))],
        ];
    }

    /** @return array<string, string> */
    private static function mensajesDocumento(): array
    {
        return ['tipo_documento.*' => 'Selecciona el tipo de documento.', 'numero_documento.required' => DocumentoDeIdentidad::MENSAJE_NUMERO];
    }
}
