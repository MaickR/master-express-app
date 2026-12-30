<?php

namespace App\Http\Controllers\Fotos;

use App\Http\Controllers\Controller;
use App\Models\MensajeDeGraduando;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoGraduando;
use App\Servicios\MensajesDeAyuda;
use App\Servicios\PendientesDeFotos;
use App\Servicios\SoloAdministracion;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Administración > Mensajes: lo que escriben los graduandos desde Ayuda. */
class MensajesController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store, private'];

    private const array ESTADOS = [MensajeDeGraduando::ENVIADA, MensajeDeGraduando::RESPONDIDA, MensajeDeGraduando::RESUELTA];

    public function index(Request $request): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $filtros = $request->validate(['estado' => ['nullable', Rule::in(self::ESTADOS)], 'motivo' => ['nullable', Rule::in(MensajeDeGraduando::MOTIVOS)], 'buscar' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $estado = $filtros['estado'] ?? MensajeDeGraduando::ENVIADA;
        $pagina = MensajeDeGraduando::query()->with('cuenta')->where('estado', $estado)->when(filled($filtros['motivo'] ?? null), fn (Builder $filas) => $filas->where('motivo', $filtros['motivo']))
            ->when(filled($filtros['buscar'] ?? null), fn (Builder $filas) => $filas->where(function (Builder $alguno) use ($filtros): void {
                $patron = PendientesDeFotos::patron($filtros['buscar']);
                $alguno->whereHas('cuenta', fn (Builder $cuentas) => $cuentas->whereRaw("name LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("numero_documento LIKE ? ESCAPE '!'", [$patron]))->orWhereRaw("recibo LIKE ? ESCAPE '!'", [$patron])
                    ->when(ctype_digit(trim($filtros['buscar'])) && strlen(trim($filtros['buscar'])) < 10, fn (Builder $numero) => $numero->orWhere('id', (int) trim($filtros['buscar'])));
            }))
            // Primero quien lleva más tiempo esperando.
            ->orderBy('updated_at', $estado === MensajeDeGraduando::ENVIADA ? 'asc' : 'desc')->orderByDesc('id')->paginate(20)->appends($filtros);
        $presentados = collect(MensajesDeAyuda::presentar($pagina->getCollection()->load('foto'), conNombres: true))->keyBy('id');
        $pagina->through(fn (MensajeDeGraduando $uno): array => ['nombre' => $uno->cuenta->name, 'documento' => $uno->cuenta->numero_documento, 'desde' => $uno->updated_at->toISOString()]
            + collect($presentados[$uno->id])->only(['id', 'numero', 'motivo', 'estado', 'en'])->all() + ['texto' => collect($presentados[$uno->id]['lineas'])->whereNotNull('texto')->last()['texto'] ?? '']);

        return response()->json($pagina->toArray() + ['conteos' => array_combine(self::ESTADOS, array_map(fn (string $una): int => MensajeDeGraduando::query()->where('estado', $una)->count(), self::ESTADOS))], headers: self::SIN_CACHE);
    }

    public function show(Request $request, int $mensaje): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $uno = MensajeDeGraduando::query()->with(['cuenta', 'foto'])->find($mensaje);
        abort_if($uno === null, 404, 'Ese mensaje no existe.');
        $registros = Registro::query()->with(['graduando', 'ceremonia.evento.institucion'])->whereIn('graduando_id', VinculoGraduando::query()->where('user_id', $uno->user_id)->where('estado', VinculoGraduando::ACTIVO)->select('graduando_id'))->orderByDesc('id')->get();

        return response()->json(['data' => MensajesDeAyuda::presentar(collect([$uno]), conNombres: true)[0] + [
            'revision' => $uno->revision, 'nombre' => $uno->cuenta->name, 'documento' => $uno->cuenta->numero_documento, 'correo' => $uno->cuenta->email, 'celular' => $uno->cuenta->telefono,
            'foto' => $uno->foto === null ? null : ['id' => $uno->foto->id, 'registro_id' => $uno->foto->registro_id, 'estado' => $uno->foto->estado],
            'ceremonias' => $registros->map(fn (Registro $fila): array => ['registro_id' => $fila->id, 'graduando_id' => $fila->graduando_id, 'nombre' => $fila->graduando->nombre_completo, 'documento' => $fila->graduando->numero_documento, 'ceremonia' => $fila->ceremonia->nombre, 'institucion' => $fila->ceremonia->evento->institucion->nombre])->all(),
        ]], headers: self::SIN_CACHE);
    }

    public function atender(Request $request, int $mensaje, MensajesDeAyuda $ayuda): JsonResponse
    {
        $actor = SoloAdministracion::exigir($request->user());
        $datos = $request->validate([
            'resuelto' => ['required', 'boolean:strict'], 'texto' => [$request->input('resuelto') === true ? 'nullable' : 'required', 'string', 'min:2', 'max:1000'],
            'revision' => ['required', 'integer', 'min:1'], 'operation_id' => ['required', 'uuid'],
        ], ['texto.max' => 'Escribe menos de 1.000 letras.', 'texto.*' => 'Escribe la respuesta.']);
        $uno = SoloAdministracion::escribir($actor, fn (User $admin): MensajeDeGraduando => $ayuda->atender($admin, $mensaje, $datos));

        return response()->json(['data' => ['id' => $uno->id, 'estado' => $uno->estado]], headers: self::SIN_CACHE);
    }
}
