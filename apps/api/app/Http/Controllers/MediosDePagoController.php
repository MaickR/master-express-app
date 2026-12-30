<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReglasDeContacto;
use App\Jobs\AvisarMedioDePago;
use App\Models\MedioDePago;
use App\Models\User;
use App\Servicios\ArchivosPrivados;
use App\Servicios\Celular;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/** A dónde paga el graduando. Solo Administración lo cambia, con su contraseña, y cada cambio queda guardado. */
class MediosDePagoController extends Controller
{
    private const array SIN_CACHE = ['Cache-Control' => 'no-store, private'];

    public function index(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        $presentar = fn (?MedioDePago $uno): ?array => $uno === null ? null : [
            'id' => $uno->id, 'tipo' => $uno->tipo, 'activo' => $uno->activo, 'banco' => $uno->banco, 'tipo_cuenta' => $uno->tipo_cuenta, 'numero' => $uno->numero,
            'titular' => $uno->titular, 'con_qr' => $uno->qr_archivo !== null, 'enlace' => $uno->enlace, 'por' => $uno->actor->name, 'en' => $uno->created_at->toISOString(),
        ];

        return response()->json(['data' => [
            'cuenta' => $presentar(MedioDePago::ultimo(MedioDePago::CUENTA)), 'enlace' => $presentar(MedioDePago::ultimo(MedioDePago::ENLACE)),
            'whatsapp' => $presentar(MedioDePago::ultimo(MedioDePago::WHATSAPP)),
            'historial' => MedioDePago::query()->with('actor')->latest('id')->limit(30)->get()->map($presentar)->all(),
        ]], headers: self::SIN_CACHE);
    }

    public function qr(Request $request, int $medio): StreamedResponse
    {
        $this->autorizar($request->user());

        return ArchivosPrivados::entregar(MedioDePago::query()->whereKey($medio)->value('qr_archivo'));
    }

    public function guardar(Request $request): JsonResponse
    {
        $this->autorizar($request->user());
        $esCuenta = $request->input('tipo') === MedioDePago::CUENTA;
        $esWhatsApp = $request->input('tipo') === MedioDePago::WHATSAPP;
        $activo = $request->input('activo') !== false;
        if ($esWhatsApp && is_string($request->input('numero'))) {
            $request->merge(['numero' => Celular::normalizar($request->input('numero'))]);
        }
        $datos = $request->validate([
            'tipo' => ['required', Rule::in([MedioDePago::CUENTA, MedioDePago::ENLACE, MedioDePago::WHATSAPP])], 'activo' => ['required', 'boolean:strict'],
            // Lo que la persona estaba viendo: si otro lo cambió, se detiene.
            'anterior_id' => ['present', 'nullable', 'integer'],
            'current_password' => ['required', 'string', 'max:1024'],
            ...($esCuenta && $activo ? [
                'banco' => ReglasDeContacto::textoInstitucional(80), 'tipo_cuenta' => ['required', Rule::in(['ahorros', 'corriente'])],
                'numero' => ['bail', 'required', 'string', 'regex:/\A(?=(?:[ -]*\d){5})[0-9 -]{5,30}\z/'], 'titular' => ReglasDeContacto::textoInstitucional(150),
                'qr' => ['required', Rule::in(['conservar', 'quitar', 'nuevo'])], 'imagen' => ['required_if:qr,nuevo', 'prohibited_unless:qr,nuevo', 'string', 'max:'.(int) ceil(ArchivosPrivados::MAXIMO_BYTES * 4 / 3 + 8)],
            ] : []),
            ...($esWhatsApp && $activo ? ['numero' => ['bail', 'required', 'string', 'regex:/\A3[0-9]{9}\z/']] : []),
            ...(! $esCuenta && ! $esWhatsApp && $activo ? ['enlace' => ['bail', 'required', 'string', 'max:500', self::enlaceSeguro(...)]] : []),
        ], [
            'banco.*' => 'Escribe el nombre del banco.', 'tipo_cuenta.*' => 'Elige ahorros o corriente.', 'numero.*' => $esWhatsApp ? 'Escribe el celular: diez dígitos que empiezan por 3.' : 'Escribe el número de la cuenta.', 'titular.*' => 'Escribe a nombre de quién está la cuenta.',
            'imagen.*' => 'Elige la imagen del QR en JPG o PNG, de hasta 5 MB.', 'enlace.required' => 'Pega el enlace de pago.', 'current_password.*' => 'Escribe tu contraseña.',
        ]);
        $archivo = isset($datos['imagen']) ? ArchivosPrivados::guardarImagen($datos['imagen'], 'medios-de-pago', 'imagen') : null;
        try {
            $medio = DB::transaction(fn (): MedioDePago => $this->cambiar($request->user(), $datos, $archivo), 3);
        } catch (Throwable $error) {
            ArchivosPrivados::borrar($archivo);
            throw $error;
        }
        AvisarMedioDePago::encolar($medio);

        return response()->json(['data' => ['id' => $medio->id]], 201, self::SIN_CACHE);
    }

    private function cambiar(User $actor, array $datos, ?string $archivo): MedioDePago
    {
        // * Bloquear a todos los administradores ordena dos cambios simultáneos.
        $administradores = User::query()->whereHas('roles', fn ($roles) => $roles->where('codigo', 'administrador'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $vigente = $administradores->get($actor->id);
        abort_if($vigente === null || $vigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
        $this->autorizar($vigente);
        if (! Hash::check($datos['current_password'], $vigente->password)) {
            throw ValidationException::withMessages(['current_password' => 'Esa no es tu contraseña.']);
        }
        $anterior = MedioDePago::query()->where('tipo', $datos['tipo'])->latest('id')->lockForUpdate()->first();
        abort_unless($anterior?->id === $datos['anterior_id'], 409, 'Otra persona cambió este medio de pago. Recarga y míralo antes de guardar.');
        abort_if($anterior === null && ! $datos['activo'], 409, 'Este medio ya está apagado.');

        $nuevo = new MedioDePago;
        if (! $datos['activo']) {
            // Apagado conserva los datos para volver a encenderlo.
            $nuevo->forceFill($anterior->only(['banco', 'tipo_cuenta', 'numero', 'titular', 'qr_archivo', 'enlace']));
        } elseif ($datos['tipo'] === MedioDePago::ENLACE) {
            $nuevo->forceFill(['enlace' => $datos['enlace']]);
        } elseif ($datos['tipo'] === MedioDePago::WHATSAPP) {
            $nuevo->forceFill(['numero' => $datos['numero']]);
        } else {
            $qr = match ($datos['qr']) {
                'nuevo' => $archivo, 'conservar' => $anterior?->qr_archivo, 'quitar' => null,
            };
            $solo = fn (?string $numero): string => preg_replace('/\D/', '', (string) $numero);
            if ($datos['qr'] === 'conservar' && $qr !== null && ($solo($anterior->numero) !== $solo($datos['numero']) || $anterior->banco !== $datos['banco'])) {
                throw ValidationException::withMessages(['imagen' => 'Cambiaste la cuenta y el QR es el de antes. Sube el nuevo o quita el anterior.']);
            }
            $nuevo->forceFill(['banco' => $datos['banco'], 'tipo_cuenta' => $datos['tipo_cuenta'], 'numero' => trim($datos['numero']), 'titular' => $datos['titular'], 'qr_archivo' => $qr]);
        }
        $nuevo->forceFill(['tipo' => $datos['tipo'], 'activo' => $datos['activo'], 'actor_id' => $vigente->id])->saveOrFail();

        return $nuevo;
    }

    private static function enlaceSeguro(string $campo, string $valor, Closure $fallar): void
    {
        $partes = filter_var($valor, FILTER_VALIDATE_URL) ? parse_url($valor) : false;
        if (! $partes || ($partes['scheme'] ?? '') !== 'https' || isset($partes['user']) || ! str_contains($partes['host'] ?? '', '.')) {
            $fallar('Pega un enlace completo que empiece por https://');
        }
    }

    private function autorizar(User $actor): void
    {
        abort_unless($actor->activa && ! $actor->cambio_clave_pendiente && in_array('administrador', $actor->codigosDeAcceso(), true), 403);
    }
}
