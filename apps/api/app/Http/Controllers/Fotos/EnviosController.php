<?php

namespace App\Http\Controllers\Fotos;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReglasDeContacto;
use App\Models\User;
use App\Servicios\EnviosDeFotos;
use App\Servicios\FolioVenta;
use App\Servicios\FotosDeGraduando;
use App\Servicios\PendientesDeFotos;
use App\Servicios\SoloAdministracion;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

/** Administración > Envíos: las fotos impresas de compras pagadas. */
class EnviosController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store, private'];

    private const array VISTAS = [EnviosDeFotos::PREPARANDO, EnviosDeFotos::ENVIADO, EnviosDeFotos::DEVUELTO, EnviosDeFotos::ENTREGADO, 'sin_datos'];

    public function index(Request $request): JsonResponse
    {
        SoloAdministracion::exigir($request->user());
        $filtros = $request->validate(['vista' => ['nullable', Rule::in(self::VISTAS)], 'buscar' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $vista = $filtros['vista'] ?? EnviosDeFotos::PREPARANDO;
        $de = fn (string $una): Builder => $una === 'sin_datos' ? PendientesDeFotos::comprasConImpresas()->whereNull('envios_de_fotos.id') : PendientesDeFotos::comprasConImpresas()->where('envios_de_fotos.estado', $una);
        $pagina = $de($vista)->when(filled($filtros['buscar'] ?? null), fn (Builder $filas) => $filas->where(function (Builder $alguna) use ($filtros): void {
            $patron = PendientesDeFotos::patron($filtros['buscar']);
            foreach (['graduandos.nombre_completo', 'graduandos.numero_documento', 'envios_de_fotos.guia', 'envios_de_fotos.ciudad'] as $campo) {
                $alguna->orWhereRaw("{$campo} LIKE ? ESCAPE '!'", [$patron]);
            }
        }))->when($vista === EnviosDeFotos::ENTREGADO, fn (Builder $filas) => $filas->orderByDesc('envios_de_fotos.updated_at'), fn (Builder $filas) => $filas->orderByRaw('COALESCE(envios_de_fotos.updated_at, ventas.pagada_en)'))
            ->orderBy('ventas.folio')->select(['envios_de_fotos.*', 'ventas.id as venta', 'ventas.folio', 'ventas.pagada_en', 'registros.id as registro_id', 'incluye.impresas', 'graduandos.nombre_completo as nombre', 'graduandos.numero_documento as documento', 'graduandos.telefono', 'ceremonias.nombre as ceremonia', 'instituciones.nombre as institucion'])
            ->paginate(20)->appends($filtros)->through(fn (object $una): array => [
                'id' => $una->id === null ? null : (int) $una->id, 'venta_id' => $una->venta, 'folio' => FolioVenta::legible((int) $una->folio), 'nombre' => $una->nombre, 'documento' => $una->documento, 'impresas' => (int) $una->impresas,
                'ceremonia' => $una->ceremonia, 'institucion' => $una->institucion, 'desde' => Carbon::parse($una->updated_at ?? $una->pagada_en, 'UTC')->toISOString(), 'envio' => FotosDeGraduando::envio($una->id === null ? null : $una),
            ]);

        return response()->json($pagina->toArray() + ['conteos' => array_combine(self::VISTAS, array_map(fn (string $una): int => $de($una)->count(), self::VISTAS))], headers: self::SIN_CACHE);
    }

    public function mover(Request $request, int $envio, EnviosDeFotos $envios): JsonResponse
    {
        $actor = SoloAdministracion::exigir($request->user());
        $datos = $request->validate([
            'estado' => ['required', Rule::in([EnviosDeFotos::ENVIADO, EnviosDeFotos::ENTREGADO, EnviosDeFotos::DEVUELTO])], 'revision' => ['required', 'integer', 'min:1'], 'operation_id' => ['required', 'uuid'],
            ...match ($request->input('estado')) {
                EnviosDeFotos::ENVIADO => ['transportadora' => ReglasDeContacto::textoInstitucional(80), 'guia' => ReglasDeContacto::textoInstitucional(60)],
                EnviosDeFotos::ENTREGADO => ['entregado_a' => ReglasDeContacto::textoInstitucional(150)],
                EnviosDeFotos::DEVUELTO => ['motivo' => ['bail', 'required', 'string', 'min:5', 'max:300']],
                default => [],
            },
        ], ['transportadora.*' => 'Escribe la transportadora.', 'guia.*' => 'Escribe el número de guía.', 'entregado_a.*' => 'Escribe quién recibió.', 'motivo.*' => 'Escribe por qué se devolvió, para que el graduando lo corrija.']);

        return response()->json(['data' => SoloAdministracion::escribir($actor, fn (User $admin): array => $envios->mover($admin, $envio, $datos))], headers: self::SIN_CACHE);
    }
}
