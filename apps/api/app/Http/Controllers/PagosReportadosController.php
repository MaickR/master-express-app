<?php

namespace App\Http\Controllers;

use App\Actions\ResponderPagoReportado;
use App\Models\Paquete;
use App\Models\ReporteDePago;
use App\Models\User;
use App\Servicios\ArchivosPrivados;
use App\Servicios\CelularDeGraduando;
use App\Servicios\ComprasDeGraduando;
use App\Servicios\Comprobante;
use App\Servicios\FolioVenta;
use App\Servicios\ReglaDePago;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Finanzas, «Pagos por verificar». Administración los ve en «Pagos avisados», sin responder. */
class PagosReportadosController extends Controller
{
    private const array VISTAS = [
        'por_verificar' => [ReporteDePago::EN_VERIFICACION], 'falta_dato' => [ReporteDePago::FALTA_DATO], 'resueltos' => [ReporteDePago::CONFIRMADO, ReporteDePago::NO_LLEGO],
    ];

    public function index(Request $request): JsonResponse
    {
        $this->autorizar($request->user(), ['finanzas', 'administrador']);
        $filtros = $request->validate(['vista' => ['nullable', Rule::in(array_keys(self::VISTAS))], 'buscar' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'between:1,100000']]);
        $vista = $filtros['vista'] ?? 'por_verificar';
        $pagina = $this->conDatos()->whereIn('estado', self::VISTAS[$vista])
            ->when(filled($filtros['buscar'] ?? null), fn (Builder $reportes) => $this->buscar($reportes, trim($filtros['buscar'])))
            // Primero quien lleva más tiempo esperando.
            ->when($vista === 'resueltos', fn (Builder $filas) => $filas->orderByDesc('resuelto_en')->orderByDesc('id'), fn (Builder $filas) => $filas->orderBy('created_at')->orderBy('id'))
            ->paginate(25)->appends($filtros)->through(fn (ReporteDePago $uno): array => $this->resumen($uno));
        $hoy = now('America/Bogota')->startOfDay()->utc();

        return $this->responder($pagina->toArray() + [
            'conteos' => array_map(fn (array $estados): int => ReporteDePago::query()->whereIn('estado', $estados)->count(), self::VISTAS),
            'suman_cop' => (string) ReporteDePago::query()->where('estado', ReporteDePago::EN_VERIFICACION)->sum('importe_cop'),
            'resueltos_hoy' => ReporteDePago::query()->whereIn('estado', self::VISTAS['resueltos'])->where('resuelto_en', '>=', $hoy)->count(),
        ]);
    }

    public function show(Request $request, int $reporte): JsonResponse
    {
        $this->autorizar($request->user(), ['finanzas', 'administrador']);
        $fila = $this->conDatos()->find($reporte);
        abort_unless($fila !== null, 404, 'Ese pago no existe.');
        $venta = $fila->venta_id === null ? null : DB::table('ventas')->where('id', $fila->venta_id)->first();
        // En un pedido se miran las compras que esa persona ya tiene: el vendedor pudo haberle vendido lo mismo.
        $ventas = DB::table('ventas')->whereNull('anulada_en')->when($venta !== null, fn ($filas) => $filas->where('id', $venta->id), fn ($filas) => $filas->where('registro_id', $fila->registro_id))->get()->keyBy('id');
        $abonos = DB::table('abonos')->leftJoin('users', 'users.id', '=', 'abonos.registrado_por')->whereIn('venta_id', $ventas->keys())->orderBy('abonos.created_at')->orderBy('abonos.id')
            ->get(['abonos.id', 'venta_id', 'serie', 'referencia_fisica', 'medio', 'importe_cop', 'abonos.created_at', 'confirmado_en', 'users.name']);
        $unidos = ReporteDePago::query()->whereIn('abono_id', $abonos->pluck('id'))->pluck('abono_id')->flip();
        $evento = $fila->registro->ceremonia->evento;

        return $this->responder(['data' => $this->resumen($fila) + [
            'celular' => DB::table('graduandos')->where('id', $fila->registro->graduando_id)->selectRaw(CelularDeGraduando::sql().' as celular')->value('celular'),
            'quien_pago' => $fila->quien_pago, 'fecha_pago' => $fila->fecha_pago->toDateString(), 'con_foto' => $fila->archivo !== null, 'es_pdf' => ArchivosPrivados::esPdf($fila->archivo), 'revision' => $fila->revision,
            'motivo' => $fila->motivo, 'importe_visto_cop' => $fila->importe_visto_cop === null ? null : (string) $fila->importe_visto_cop,
            'ceremonia' => ['nombre' => $fila->registro->ceremonia->nombre, 'institucion' => $evento->institucion->nombre, 'fecha' => $evento->fecha->toDateString(), 'cancelada' => $evento->cancelado_en !== null],
            'compra' => $venta === null ? ['es_pedido' => true, 'paquetes' => [$fila->pedido->nombre_paquete], 'total_cop' => (string) $fila->pedido->precio_cop, 'pagado_cop' => '0', 'saldo_cop' => (string) $fila->pedido->precio_cop, 'maximo_cop' => (string) $fila->pedido->precio_cop, 'minimo_cop' => (string) (new ReglaDePago($fila->pedido->precio_cop, 0))->minimo, 'falta_cop' => '0', 'origen' => 'portal']
                : $this->compra($venta, $abonos->where('venta_id', $venta->id)),
            'abonos' => $abonos->map(fn (object $abono): array => [
                'id' => $abono->id, 'folio' => FolioVenta::legible((int) $ventas[$abono->venta_id]->folio), 'fecha' => ComprasDeGraduando::dia($abono->created_at), 'importe_cop' => (string) $abono->importe_cop,
                'medio' => $abono->medio, 'recibo' => str_starts_with($abono->serie, 'PORTAL-') ? $abono->referencia_fisica : $abono->serie.' · '.$abono->referencia_fisica,
                'confirmado' => $abono->confirmado_en !== null, 'registro' => str_starts_with($abono->serie, 'PORTAL-') ? 'Portal' : $abono->name, 'unido' => $unidos->has($abono->id),
            ])->values()->all(),
            'parecidos' => $this->parecidos($fila),
        ]]);
    }

    public function comprobante(Request $request, int $reporte): StreamedResponse
    {
        $this->autorizar($request->user(), ['finanzas', 'administrador']);

        return ArchivosPrivados::entregar(ReporteDePago::query()->whereKey($reporte)->value('archivo'));
    }

    public function resolver(Request $request, int $reporte, ResponderPagoReportado $responder): JsonResponse
    {
        $this->autorizar($request->user());
        $llego = $request->input('respuesta') === ResponderPagoReportado::LLEGO;
        $conMotivo = in_array($request->input('respuesta'), [ReporteDePago::FALTA_DATO, ReporteDePago::NO_LLEGO], true);
        $datos = $request->validate([
            'respuesta' => ['required', Rule::in([ResponderPagoReportado::LLEGO, ResponderPagoReportado::YA_REGISTRADO, ReporteDePago::FALTA_DATO, ReporteDePago::NO_LLEGO])],
            'revision' => ['required', 'integer', 'min:1'], 'operation_id' => ['required', 'uuid'],
            'valor' => $llego ? ['bail', 'required', 'string', 'regex:/\A[1-9][0-9]{0,9}\z/', fn (string $campo, string $valor, Closure $fallar) => (int) $valor > Paquete::MAXIMO_ENTERO ? $fallar('Escribe el valor que ves en el banco.') : null] : ['prohibited'],
            'visto_en_cuenta' => $llego ? ['required', 'boolean:strict', 'accepted'] : ['prohibited'],
            'todo_excedente' => $llego ? ['sometimes', 'boolean:strict'] : ['prohibited'],
            'abono_id' => $request->input('respuesta') === ResponderPagoReportado::YA_REGISTRADO ? ['required', 'uuid'] : ['prohibited'],
            'motivo' => $conMotivo ? ['bail', 'required', 'string', 'min:5', 'max:300'] : ['prohibited'],
        ], [
            'valor.*' => 'Escribe el valor que ves en el banco.', 'visto_en_cuenta.*' => 'Marca que lo viste en la cuenta de Master Express.',
            'abono_id.*' => 'Elige el abono que ya estaba registrado.', 'motivo.*' => 'Escribe qué falta o por qué, para que el graduando lo entienda.',
        ]);

        return $this->responder(['data' => $responder->ejecutar($request->user(), $reporte, $datos)]);
    }

    /** @return Builder<ReporteDePago> */
    private function conDatos(): Builder
    {
        return ReporteDePago::query()->with(['pedido', 'registro.graduando', 'registro.ceremonia.evento.institucion'])
            ->select('reportes_de_pago.*')->selectSub(DB::table('ventas')->select('folio')->whereColumn('ventas.id', 'reportes_de_pago.venta_id'), 'folio_venta');
    }

    /** Por persona, folio o número del comprobante. */
    private function buscar(Builder $reportes, string $texto): void
    {
        $patron = '%'.strtr($texto, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $reportes->where(function (Builder $alguno) use ($texto, $patron): void {
            $alguno->whereHas('registro.graduando', fn (Builder $personas) => $personas->whereRaw("nombre_completo LIKE ? ESCAPE '!'", [$patron]))
                ->orWhere('comprobante_clave', Comprobante::clave($texto));
            if (preg_match('/\AP-?(\d{1,10})\z/i', $texto, $partes) === 1) {
                $alguno->orWhere('pedido_id', (int) $partes[1]);
            } elseif (($folio = FolioVenta::interpretar($texto)) !== null) {
                $alguno->orWhereIn('venta_id', DB::table('ventas')->where('folio', $folio)->select('id'));
            }
        });
    }

    /** @return array<string, mixed> */
    private function resumen(ReporteDePago $uno): array
    {
        return [
            'id' => $uno->id, 'valor_cop' => (string) $uno->importe_cop, 'graduando' => $uno->registro->graduando->nombre_completo,
            'folio' => $uno->folio_venta === null ? $uno->pedido->folio() : FolioVenta::legible((int) $uno->folio_venta),
            'medio' => $uno->medio, 'comprobante' => $uno->comprobante, 'estado' => $uno->estado, 'resolucion' => $uno->resolucion,
            'excedente_cop' => (string) $uno->excedente_cop, 'enviado_en' => $uno->created_at->toISOString(), 'resuelto_en' => $uno->resuelto_en?->toISOString(),
        ];
    }

    /** @return array<string, mixed> */
    private function compra(object $venta, $abonos): array
    {
        $pagado = (int) $abonos->whereNotNull('confirmado_en')->sum('importe_cop');
        $regla = new ReglaDePago((int) $venta->precio_cop, (int) $abonos->sum('importe_cop'));

        return [
            'es_pedido' => false, 'paquetes' => DB::table('lineas_venta')->where('venta_id', $venta->id)->orderBy('posicion')->pluck('nombre_paquete')->all() ?: [$venta->nombre_paquete],
            'total_cop' => (string) $venta->precio_cop, 'pagado_cop' => (string) $pagado, 'saldo_cop' => (string) ($venta->precio_cop - $pagado),
            'maximo_cop' => (string) $regla->maximo, 'minimo_cop' => (string) $regla->minimo, 'falta_cop' => (string) $regla->falta, 'origen' => $venta->origen,
        ];
    }

    /** El mismo número en otro medio u otra compra. No lo impide, pero hay que mirarlo. @return list<array<string, string|null>> */
    private function parecidos(ReporteDePago $fila): array
    {
        $abonos = Comprobante::abonos($fila->comprobante_clave)->join('ventas', 'ventas.id', '=', 'abonos.venta_id')
            ->when($fila->abono_id !== null, fn ($filas) => $filas->where('abonos.id', '!=', $fila->abono_id))->limit(5)->get(['ventas.folio', 'abonos.medio', 'abonos.importe_cop'])
            ->map(fn (object $uno): array => ['folio' => FolioVenta::legible((int) $uno->folio), 'medio' => $uno->medio, 'valor_cop' => (string) $uno->importe_cop, 'es' => 'abono']);
        $reportes = $this->conDatos()->where('comprobante_clave', $fila->comprobante_clave)->whereKeyNot($fila->id)->limit(5)->get()
            ->map(fn (ReporteDePago $uno): array => ['folio' => $this->resumen($uno)['folio'], 'medio' => Comprobante::MEDIOS[$uno->medio], 'valor_cop' => (string) $uno->importe_cop, 'es' => 'aviso']);

        return [...$abonos, ...$reportes];
    }

    /** @param list<string> $roles */
    private function autorizar(User $actor, array $roles = ['finanzas']): void
    {
        abort_unless($actor->activa && ! $actor->cambio_clave_pendiente && array_intersect($roles, $actor->codigosDeAcceso()) !== [], 403);
        abort_unless(config('comercial.habilitado'), 503, 'La operación comercial aún no está disponible.');
    }

    private function responder(array $datos): JsonResponse
    {
        return response()->json($datos, headers: ['Cache-Control' => 'no-store, private']);
    }
}
