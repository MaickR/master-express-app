<?php

namespace App\Http\Controllers\Fotos;

use App\Actions\GestionarFotos;
use App\Http\Controllers\Controller;
use App\Models\AvisoAGraduando;
use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Foto;
use App\Models\FotoDePersona;
use App\Models\Registro;
use App\Servicios\AlmacenDeFotos;
use App\Servicios\AvisosAGraduandos;
use App\Servicios\ComprasDeGraduando;
use App\Servicios\FolioVenta;
use App\Servicios\FotosCompradas;
use App\Servicios\PendientesDeFotos;
use App\Servicios\SoloAdministracion;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Administración > Fotos: elegir ceremonia y persona, subir, revisar, publicar y retirar. */
class FotosController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store, private'];

    public function __construct(private readonly GestionarFotos $gestion) {}

    /** Las ceremonias, o solo las que ya pasaron y tienen compras sin fotos. */
    public function ceremonias(Request $request): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $filtros = $request->validate(['vista' => ['nullable', Rule::in(['todas', 'falta_subir'])], 'buscar' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $faltan = PendientesDeFotos::comprasSinFotos()->groupBy('ceremonias.id')->selectRaw('ceremonias.id, COUNT(DISTINCT registros.id) personas');
        $conFotos = fn (string $estado) => DB::table('fotos_de_personas')->join('registros', 'registros.id', '=', 'fotos_de_personas.registro_id')->whereColumn('registros.ceremonia_id', 'ceremonias.id')->where('fotos_de_personas.estado', $estado)->selectRaw('COUNT(DISTINCT registros.id)');
        $soloFaltan = ($filtros['vista'] ?? 'todas') === 'falta_subir';
        $pagina = DB::table('ceremonias')->join('eventos', 'eventos.id', '=', 'ceremonias.evento_id')->join('instituciones', 'instituciones.id', '=', 'eventos.institucion_id')
            ->leftJoinSub($faltan, 'faltan', 'faltan.id', '=', 'ceremonias.id')
            ->when($soloFaltan, fn (Builder $filas) => $filas->whereNotNull('faltan.id')->orderBy('eventos.fecha'), fn (Builder $filas) => $filas->orderByDesc('eventos.fecha'))
            ->when(filled($filtros['buscar'] ?? null), fn (Builder $filas) => $filas->where(function (Builder $alguna) use ($filtros): void {
                $patron = PendientesDeFotos::patron($filtros['buscar']);
                $alguna->whereRaw("ceremonias.nombre LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("instituciones.nombre LIKE ? ESCAPE '!'", [$patron]);
            }))
            ->orderByDesc('ceremonias.id')->select(['ceremonias.id', 'ceremonias.nombre', 'instituciones.nombre as institucion', 'eventos.fecha', 'eventos.cancelado_en', 'faltan.personas as faltan'])
            ->selectSub(DB::table('registros')->whereColumn('registros.ceremonia_id', 'ceremonias.id')->selectRaw('COUNT(*)'), 'personas')
            ->selectSub($conFotos(FotoDePersona::PUBLICADA), 'publicadas')->selectSub($conFotos(FotoDePersona::BORRADOR), 'por_publicar')
            ->paginate(20)->appends($filtros)->through(fn (object $una): array => [
                'id' => (int) $una->id, 'nombre' => $una->nombre, 'institucion' => $una->institucion, 'fecha' => substr($una->fecha, 0, 10), 'cancelada' => $una->cancelado_en !== null,
                'dias' => self::dias(substr($una->fecha, 0, 10)), 'personas' => (int) $una->personas, 'publicadas' => (int) $una->publicadas, 'por_publicar' => (int) $una->por_publicar, 'faltan' => (int) $una->faltan,
            ]);

        return $this->responder($pagina->toArray() + ['conteos' => PendientesDeFotos::conteos()]);
    }

    /** «Pagó y no tiene fotos», primero quien lleva más tiempo esperando. */
    public function pagaron(Request $request): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $filtros = $request->validate(['buscar' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $pagina = $this->buscarPersona(PendientesDeFotos::pagaronSinFotos(), $filtros['buscar'] ?? null)
            ->orderByRaw('GREATEST(DATE(DATE_SUB(ventas.pagada_en, INTERVAL 5 HOUR)), eventos.fecha)')->orderBy('ventas.folio')
            ->select(['ventas.id as venta_id', 'ventas.folio', 'ventas.pagada_en', 'registros.id as registro_id', 'registros.programa_academico as programa', 'graduandos.nombre_completo as nombre', 'graduandos.numero_documento as documento',
                'ceremonias.id as ceremonia_id', 'ceremonias.nombre as ceremonia', 'instituciones.nombre as institucion', 'eventos.fecha', 'incluye.digitales'])
            ->paginate(20)->appends($filtros)->through(fn (object $una): array => [
                'venta_id' => $una->venta_id, 'folio' => FolioVenta::legible((int) $una->folio), 'registro_id' => (int) $una->registro_id, 'nombre' => $una->nombre, 'documento' => $una->documento, 'programa' => $una->programa,
                'ceremonia_id' => (int) $una->ceremonia_id, 'ceremonia' => $una->ceremonia, 'institucion' => $una->institucion, 'digitales' => (int) $una->digitales,
                'dias' => self::dias(max(substr($una->fecha, 0, 10), ComprasDeGraduando::dia($una->pagada_en))),
            ]);

        return $this->responder($pagina->toArray() + ['conteos' => PendientesDeFotos::conteos()]);
    }

    /** Las personas de una ceremonia, con su paquete, su pago y sus fotos. */
    public function personas(Request $request, int $ceremonia): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $filtros = $request->validate(['filtro' => ['nullable', Rule::in(['todas', 'sin_fotos', 'por_publicar', 'publicadas'])], 'buscar' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $una = Ceremonia::query()->with('evento.institucion')->find($ceremonia);
        abort_if($una === null, 404, 'Esa ceremonia ya no existe.');
        $con = fn (string $estado) => fn (Builder $fotos) => $fotos->selectRaw('1')->from('fotos_de_personas')->whereColumn('fotos_de_personas.registro_id', 'registros.id')->where('fotos_de_personas.estado', $estado);
        $base = DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('registros.ceremonia_id', $ceremonia);
        $filas = match ($filtros['filtro'] ?? 'todas') {
            'sin_fotos' => (clone $base)->whereNotExists($con(FotoDePersona::BORRADOR))->whereNotExists($con(FotoDePersona::PUBLICADA)),
            'por_publicar' => (clone $base)->whereExists($con(FotoDePersona::BORRADOR)),
            'publicadas' => (clone $base)->whereExists($con(FotoDePersona::PUBLICADA)),
            default => clone $base,
        };
        $pagina = $this->buscarPersona($filas, $filtros['buscar'] ?? null)->orderBy('graduandos.nombre_completo')->orderBy('registros.id')
            ->select(['registros.id', 'graduandos.nombre_completo as nombre', 'graduandos.numero_documento as documento', 'registros.programa_academico as programa'])->paginate(30)->appends($filtros);
        $ids = $pagina->getCollection()->pluck('id');
        $compras = $this->compras($ids);
        $fotos = DB::table('fotos_de_personas')->whereIn('registro_id', $ids)->groupBy('registro_id', 'estado')->selectRaw('registro_id, estado, COUNT(*) cantidad')->get()->groupBy('registro_id');
        $sinAvisar = AvisoAGraduando::query()->whereIn('registro_id', $ids)->where('estado', AvisoAGraduando::FALLIDO)->pluck('registro_id')->flip();
        $pagina->through(fn (object $fila): array => (array) $fila + [
            'compras' => $compras->get($fila->id, []), 'sin_avisar' => $sinAvisar->has($fila->id),
            'borradores' => (int) ($fotos->get($fila->id)?->firstWhere('estado', FotoDePersona::BORRADOR)->cantidad ?? 0), 'publicadas' => (int) ($fotos->get($fila->id)?->firstWhere('estado', FotoDePersona::PUBLICADA)->cantidad ?? 0),
        ]);

        return $this->responder($pagina->toArray() + ['ceremonia' => self::ceremonia($una)]);
    }

    /** Todo lo que se mira antes de publicar: las fotos junto al nombre, la ceremonia y lo que compró. */
    public function persona(Request $request, int $registro): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $fila = Registro::query()->with(['graduando', 'ceremonia.evento.institucion'])->find($registro);
        abort_if($fila === null, 404, 'Esa persona ya no está en la ceremonia.');
        $fotos = FotoDePersona::query()->with('foto')->where('registro_id', $registro)->orderBy('id')->get();
        $enOtras = DB::table('fotos_de_personas')->whereIn('foto_id', $fotos->pluck('foto_id'))->groupBy('foto_id')->selectRaw('foto_id, COUNT(*) cantidad')->pluck('cantidad', 'foto_id');
        $aviso = AvisoAGraduando::query()->where('registro_id', $registro)->where('tipo', AvisoAGraduando::FOTOS)->latest('id')->first();
        $eventos = DB::table('eventos_de_fotos')->join('users', 'users.id', '=', 'eventos_de_fotos.actor_id')->where('registro_id', $registro)->whereIn('accion', ['publicada', 'retirada', 'quitada'])->orderByDesc('eventos_de_fotos.id')->limit(20)->get(['accion', 'detalle', 'users.name', 'eventos_de_fotos.created_at']);

        return $this->responder(['data' => [
            'id' => $fila->id, 'nombre' => $fila->graduando->nombre_completo, 'documento' => $fila->graduando->numero_documento, 'programa' => $fila->programa_academico,
            'ceremonia' => self::ceremonia($fila->ceremonia), 'compras' => $this->compras(collect([$registro]))->get($registro, []),
            'fotos' => $fotos->map(fn (FotoDePersona $una): array => [
                'id' => $una->id, 'estado' => $una->estado, 'archivo' => $una->foto->estado, 'nombre' => $una->foto->nombre, 'ancho' => $una->foto->ancho, 'alto' => $una->foto->alto,
                'tomada_el' => $una->foto->tomada_el?->toDateString(), 'personas' => (int) $enOtras[$una->foto_id], 'venta_id' => $una->venta_id, 'motivo' => $una->motivo_retiro,
                'vista' => $una->vista_en !== null, 'descargada' => $una->descargada_en !== null,
            ])->all(),
            'aviso' => $aviso === null ? null : ['id' => $aviso->id, 'estado' => $aviso->estado, 'motivo' => $aviso->motivo, 'sale_en' => $aviso->sale_en->toISOString()],
            'historial' => $eventos->map(function (object $uno): array {
                $detalle = json_decode($uno->detalle, true, flags: JSON_THROW_ON_ERROR);

                return ['accion' => $uno->accion, 'cantidad' => $detalle['cantidad'] ?? 1, 'motivo' => $detalle['motivo'] ?? null, 'por' => $uno->name, 'en' => Carbon::parse($uno->created_at, 'UTC')->toISOString()];
            })->all(),
        ]]);
    }

    /** Dice de quién es cada carpeta por su documento. Dos personas con el mismo o ninguna: no se asigna sola. */
    public function carpetas(Request $request, int $ceremonia): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $nombres = $request->validate(['nombres' => ['required', 'array', 'min:1', 'max:500'], 'nombres.*' => ['required', 'string', 'max:255']])['nombres'];
        abort_unless(Ceremonia::query()->whereKey($ceremonia)->exists(), 404, 'Esa ceremonia ya no existe.');
        $documento = fn (?string $texto): string => strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', (string) $texto));
        $personas = DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('registros.ceremonia_id', $ceremonia)->whereNotNull('graduandos.numero_documento')
            ->get(['registros.id', 'graduandos.nombre_completo as nombre', 'graduandos.numero_documento'])->groupBy(fn (object $una): string => $documento($una->numero_documento));

        return $this->responder(['data' => array_map(function (string $nombre) use ($documento, $personas): array {
            $clave = $documento($nombre);
            $halladas = $clave === '' ? collect() : $personas->get($clave, collect());

            return ['carpeta' => $nombre, 'registro_id' => $halladas->count() === 1 ? (int) $halladas[0]->id : null, 'nombre' => $halladas->count() === 1 ? $halladas[0]->nombre : null,
                'motivo' => $halladas->count() === 1 ? null : ($halladas->isEmpty() ? 'no_esta' : 'repetido')];
        }, array_values(array_unique($nombres)))]);
    }

    public function ver(Request $request, int $asignacion, string $version): RedirectResponse
    {
        SoloAdministracion::exigir($request->user());
        $foto = FotoDePersona::query()->with('foto')->find($asignacion)?->foto;
        abort_unless($foto?->estado === Foto::LISTA, 404, 'Esa foto ya no está.');

        // * Dirección relativa: el navegador sigue en el mismo sitio aunque la API esté detrás de otro servidor.
        return redirect()->away(AlmacenDeFotos::enlace($foto->ruta($version)))->withHeaders(self::SIN_CACHE);
    }

    public function abrirSubida(Request $request): JsonResponse
    {
        $actor = SoloAdministracion::exigir($request->user());
        $datos = $request->validate([
            'registro_id' => ['required', 'integer', 'min:1'], 'nombre' => ['required', 'string', 'max:200'], 'tipo' => ['required', Rule::in(['image/jpeg', 'image/png'])],
            'bytes' => ['required', 'integer', 'min:1', 'max:'.AlmacenDeFotos::MAXIMO_BYTES], 'operation_id' => ['required', 'uuid'],
        ], ['tipo.*' => 'No es una foto JPG o PNG.', 'bytes.max' => 'Pesa más de 25 MB. Expórtala más liviana.', 'bytes.*' => 'El archivo está vacío.', 'nombre.*' => 'El nombre del archivo es muy largo.']);

        return $this->responder(['data' => $this->gestion->abrirSubida($actor, $datos)], 201);
    }

    public function registrarSubida(Request $request, string $subida): JsonResponse
    {
        return $this->responder(['data' => $this->gestion->registrarSubida(SoloAdministracion::exigir($request->user()), $subida)]);
    }

    public function compartir(Request $request, int $asignacion): JsonResponse
    {
        $actor = SoloAdministracion::exigir($request->user());
        $datos = $request->validate(['registros' => ['required', 'array', 'min:1', 'max:50'], 'registros.*' => ['integer', 'min:1', 'distinct']], ['registros.*' => 'Elige al menos una persona.']);

        return $this->responder(['data' => $this->gestion->compartir($actor, $asignacion, array_map(intval(...), $datos['registros']))]);
    }

    public function publicar(Request $request, int $registro): JsonResponse
    {
        $actor = SoloAdministracion::exigir($request->user());

        return $this->responder(['data' => $this->gestion->publicar($actor, $registro, $this->elegidas($request, ['venta_id' => ['required', 'uuid'], 'confirmo_cantidad' => ['sometimes', 'boolean:strict']]))]);
    }

    public function retirar(Request $request, int $registro): JsonResponse
    {
        $actor = SoloAdministracion::exigir($request->user());

        return $this->responder(['data' => $this->gestion->retirar($actor, $registro, $this->elegidas($request, ['motivo' => ['bail', 'required', 'string', 'min:5', 'max:300']]))]);
    }

    public function quitar(Request $request, int $registro): JsonResponse
    {
        $actor = SoloAdministracion::exigir($request->user());

        return $this->responder(['data' => $this->gestion->quitar($actor, $registro, $this->elegidas($request, []))]);
    }

    /** «No se pudo avisar»: a quién no le llegó el correo y por qué. */
    public function avisos(Request $request): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $pagina = AvisoAGraduando::query()->with(['graduando', 'registro.ceremonia'])->where('estado', AvisoAGraduando::FALLIDO)->orderByDesc('id')->paginate(20)->through(fn (AvisoAGraduando $uno): array => [
            'id' => $uno->id, 'tipo' => $uno->tipo, 'motivo' => $uno->motivo, 'nombre' => $uno->graduando->nombre_completo, 'documento' => $uno->graduando->numero_documento,
            'registro_id' => $uno->registro_id, 'ceremonia' => $uno->registro->ceremonia->nombre, 'en' => $uno->updated_at->toISOString(),
        ]);

        return $this->responder($pagina->toArray() + ['conteos' => PendientesDeFotos::conteos(), 'en_espera' => AvisoAGraduando::query()->where('estado', AvisoAGraduando::PENDIENTE)->count()]);
    }

    public function reintentarAviso(Request $request, int $aviso): JsonResponse
    {
        $enCola = SoloAdministracion::escribir(SoloAdministracion::exigir($request->user()), fn (): bool => AvisosAGraduandos::reintentar($aviso));

        return $this->responder(['data' => ['en_cola' => $enCola]]);
    }

    /** @return array<string, mixed> */
    private function elegidas(Request $request, array $reglas): array
    {
        $datos = $request->validate(['fotos' => ['required', 'array', 'min:1', 'max:500'], 'fotos.*' => ['integer', 'min:1', 'distinct'], 'operation_id' => ['required', 'uuid']] + $reglas,
            ['fotos.*' => 'Elige al menos una foto.', 'venta_id.*' => 'Elige de qué compra son las fotos.', 'motivo.*' => 'Escribe por qué se retira. Queda guardado.']);

        return ['fotos' => array_map(intval(...), $datos['fotos'])] + $datos;
    }

    /** @param Collection<int, mixed> $registros @return Collection<int, list<array<string, mixed>>> */
    private function compras(Collection $registros): Collection
    {
        $ventas = DB::table('ventas')->whereNull('ventas.anulada_en')->joinSub(FotosCompradas::porVenta(), 'incluye', 'incluye.venta_id', '=', 'ventas.id')->whereIn('registro_id', $registros)->orderBy('folio')
            ->get(['ventas.id', 'folio', 'registro_id', 'precio_cop', 'pagada_en', 'digitales', 'impresas', 'sin_definir']);
        $paquetes = DB::table('lineas_venta')->whereIn('venta_id', $ventas->pluck('id'))->orderBy('posicion')->get(['venta_id', 'nombre_paquete'])->groupBy('venta_id');
        $pagado = DB::table('abonos')->whereIn('venta_id', $ventas->pluck('id'))->whereNotNull('confirmado_en')->groupBy('venta_id')->selectRaw('venta_id, SUM(importe_cop) suma')->pluck('suma', 'venta_id');

        return $ventas->groupBy('registro_id')->map(fn (Collection $suyas): array => $suyas->map(fn (object $una): array => [
            'venta_id' => $una->id, 'folio' => FolioVenta::legible((int) $una->folio), 'paquetes' => $paquetes->get($una->id, collect())->pluck('nombre_paquete')->all(),
            'digitales' => (int) $una->digitales, 'impresas' => (int) $una->impresas, 'sin_definir' => (bool) $una->sin_definir, 'pagada' => $una->pagada_en !== null,
            'saldo' => (string) max(0, $una->precio_cop - (int) $pagado->get($una->id, 0)),
        ])->values()->all());
    }

    private function buscarPersona(Builder $filas, ?string $texto): Builder
    {
        return $filas->when(filled($texto), fn (Builder $personas) => $personas->where(function (Builder $alguna) use ($texto): void {
            $patron = PendientesDeFotos::patron($texto);
            $alguna->whereRaw("graduandos.nombre_completo LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("graduandos.numero_documento LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("registros.programa_academico LIKE ? ESCAPE '!'", [$patron]);
        }));
    }

    /** @return array<string, mixed> */
    private static function ceremonia(Ceremonia $una): array
    {
        $fecha = $una->evento->fecha->toDateString();

        return ['id' => $una->id, 'nombre' => $una->nombre, 'institucion' => $una->evento->institucion->nombre, 'fecha' => $fecha, 'cancelada' => $una->evento->cancelado_en !== null, 'ya_paso' => $fecha <= Evento::fechaOperativa()];
    }

    /** Días que han pasado desde esa fecha, en Colombia. Negativo si no ha llegado. */
    private static function dias(string $desde): int
    {
        return (int) round((strtotime(Evento::fechaOperativa().' UTC') - strtotime($desde.' UTC')) / 86400);
    }

    private function responder(array $datos, int $estado = 200): JsonResponse
    {
        return response()->json($datos, $estado, self::SIN_CACHE);
    }
}
