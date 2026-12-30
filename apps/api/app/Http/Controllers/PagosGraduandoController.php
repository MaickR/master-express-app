<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReglasDeContacto;
use App\Models\MedioDePago;
use App\Models\Paquete;
use App\Models\Pedido;
use App\Models\User;
use App\Servicios\ArchivosPrivados;
use App\Servicios\ComprasDeGraduando;
use App\Servicios\Comprobante;
use App\Servicios\PagosDelPortal;
use App\Servicios\PortalGraduando;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/** Comprar y avisar pagos desde el portal. Nada de esto mueve un saldo: eso lo hace Finanzas. */
class PagosGraduandoController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store'];

    public function __construct(private readonly PortalGraduando $portal, private readonly PagosDelPortal $pagos) {}

    public function compras(Request $request, ComprasDeGraduando $compras): JsonResponse
    {
        return $this->responder($compras->todo($this->portal->exigirCuenta($request->user())));
    }

    public function paquetes(Request $request): JsonResponse
    {
        $this->abierto($request);

        return $this->responder($this->pagos->paquetes()->map(fn (Paquete $uno): array => [
            'id' => $uno->id, 'revision' => $uno->revision, 'nombre' => $uno->nombre, 'descripcion' => $uno->descripcion, 'precio' => (string) $uno->precio,
        ] + ComprasDeGraduando::contenido($uno->componentes ?? [], $uno->fotos_digitales, $uno->fotos_impresas))->all());
    }

    public function medios(Request $request): JsonResponse
    {
        $this->abierto($request);
        $cuenta = MedioDePago::vigente(MedioDePago::CUENTA);

        return $this->responder([
            'cuenta' => $cuenta === null ? null : $cuenta->only(['banco', 'tipo_cuenta', 'numero', 'titular']) + ['qr' => $cuenta->qr_archivo === null ? null : $cuenta->id],
            'enlace' => MedioDePago::vigente(MedioDePago::ENLACE)?->enlace, 'whatsapp' => MedioDePago::vigente(MedioDePago::WHATSAPP)?->numero,
        ]);
    }

    public function qr(Request $request): StreamedResponse
    {
        $this->abierto($request);

        return ArchivosPrivados::entregar(MedioDePago::vigente(MedioDePago::CUENTA)?->qr_archivo);
    }

    public function pedir(Request $request): JsonResponse
    {
        $actor = $this->abierto($request);
        $datos = $request->validate([
            'registro_id' => ['required', 'integer', 'min:1'], 'paquete_id' => ['required', 'integer', 'min:1'],
            'revision' => ['required', 'integer', 'min:1'], 'operation_id' => ['required', 'uuid'],
        ]);
        $pedido = $this->unaVez(fn (): Pedido => $this->portal->escribir($actor, fn (User $cuenta): Pedido => $this->pagos->pedir($cuenta, $datos)));

        return $this->responder(['id' => $pedido->id, 'folio' => $pedido->folio()], $pedido->wasRecentlyCreated ? 201 : 200);
    }

    public function desistir(Request $request, int $pedido): JsonResponse
    {
        $this->portal->escribir($this->abierto($request), fn (User $cuenta) => $this->pagos->desistir($cuenta, $pedido));

        return $this->responder(['cerrado' => true]);
    }

    public function reportar(Request $request): JsonResponse
    {
        $actor = $this->abierto($request);
        $datos = $this->reporteValido($request, ['venta_id' => ['required_without:pedido_id', 'prohibits:pedido_id', 'uuid'], 'pedido_id' => ['required_without:venta_id', 'integer', 'min:1']]);
        $reporte = $this->conArchivo($datos, fn (?string $archivo) => $this->portal->escribir($actor, fn (User $cuenta) => $this->pagos->reportar($cuenta, $datos, $archivo)));

        return $this->responder(['id' => $reporte->id], 201);
    }

    public function corregir(Request $request, int $reporte): JsonResponse
    {
        $actor = $this->abierto($request);
        $datos = $this->reporteValido($request, []);
        $this->conArchivo($datos, fn (?string $archivo) => $this->portal->escribir($actor, fn (User $cuenta) => $this->pagos->corregir($cuenta, $reporte, $datos, $archivo)));

        return $this->responder(['id' => $reporte]);
    }

    public function entendido(Request $request, int $reporte): JsonResponse
    {
        $this->portal->escribir($this->abierto($request), fn (User $cuenta) => $this->pagos->entendido($cuenta, $reporte));

        return $this->responder(['entendido' => true]);
    }

    public function comprobante(Request $request, int $reporte): StreamedResponse
    {
        return ArchivosPrivados::entregar($this->pagos->reporte($this->abierto($request), $reporte, bloquear: false)->archivo);
    }

    /** La cuenta unida a su graduación, con las ventas encendidas. */
    private function abierto(Request $request): User
    {
        $cuenta = $this->portal->exigirCuenta($request->user());
        abort_unless($this->portal->unida($cuenta), 404, PortalGraduando::NO_DISPONIBLE);
        abort_unless(config('comercial.habilitado'), 503, 'Las compras todavía no están disponibles aquí.');

        return $cuenta;
    }

    /** @return array<string, mixed> */
    private function reporteValido(Request $request, array $destino): array
    {
        if (is_string($comprobante = $request->input('comprobante'))) {
            $request->merge(['comprobante' => trim(preg_replace('/\s+/u', ' ', $comprobante))]);
        }

        return $request->validate($destino + [
            'valor' => ['bail', 'required', 'string', 'regex:/\A[1-9][0-9]{0,9}\z/', fn (string $campo, string $valor, Closure $fallar) => (int) $valor > Paquete::MAXIMO_ENTERO ? $fallar('Escribe el valor que pagaste.') : null],
            'medio' => ['bail', 'required', 'string', Rule::in(array_keys(Comprobante::MEDIOS))],
            'comprobante' => ['bail', 'required', 'string', 'regex:'.Comprobante::PATRON],
            'quien_pago' => ReglasDeContacto::nombre(),
            'fecha_pago' => ['bail', 'required', 'date_format:Y-m-d', 'after:'.now('America/Bogota')->subYear()->toDateString(), 'before_or_equal:'.now('America/Bogota')->toDateString()],
            'imagen' => ['nullable', 'string', 'max:'.(int) ceil(ArchivosPrivados::MAXIMO_BYTES * 4 / 3 + 8)],
            'operation_id' => ['required', 'uuid'],
        ], [
            'valor.*' => 'Escribe el valor que pagaste.', 'medio.*' => 'Elige cómo pagaste.', 'comprobante.*' => 'Escribe el número que da el banco: letras y números, mínimo cuatro.',
            'quien_pago.*' => 'Escribe el nombre de quien pagó.', 'fecha_pago.*' => 'Elige el día en que pagaste. No puede ser después de hoy.', 'imagen.*' => 'El archivo pesa más de 5 MB. Elige uno más liviano.',
        ]);
    }

    /** Guarda la foto antes de la transacción y la quita si el aviso no quedó. */
    private function conArchivo(array $datos, Closure $guardar): mixed
    {
        $archivo = isset($datos['imagen']) ? ArchivosPrivados::guardarComprobante($datos['imagen'], 'comprobantes', 'imagen') : null;
        try {
            return $guardar($archivo);
        } catch (UniqueConstraintViolationException) {
            ArchivosPrivados::borrar($archivo);
            // Dos personas enviaron el mismo comprobante a la vez: queda el primero.
            throw ValidationException::withMessages(['comprobante' => PagosDelPortal::REPETIDO]);
        } catch (Throwable $error) {
            ArchivosPrivados::borrar($archivo);
            throw $error;
        }
    }

    private function unaVez(Closure $guardar): mixed
    {
        try {
            return $guardar();
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Ya tienes un pedido abierto de ese paquete. Míralo en «Mis paquetes».');
        }
    }

    private function responder(array $datos, int $estado = 200): JsonResponse
    {
        return response()->json(['data' => $datos], $estado, self::SIN_CACHE);
    }
}
