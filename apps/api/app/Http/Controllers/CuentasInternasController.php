<?php

namespace App\Http\Controllers;

use App\Actions\Autenticacion\CorreoVigente;
use App\Actions\Autenticacion\DesafioDeCorreo;
use App\Actions\Autenticacion\RevocarSesiones;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Actions\CorreoInterno;
use App\Http\Requests\CrearCuentaInterna;
use App\Http\Requests\OperacionDeCuenta;
use App\Jobs\EnviarEnlaceDeRecuperacion;
use App\Models\EventoDeCuenta;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CuentasInternasController extends Controller
{
    private const array PALABRAS_TEMPORALES = [
        'Ala', 'Alba', 'Alce', 'Alerce', 'Ancla', 'Arco', 'Arena', 'Astro',
        'Bahia', 'Balsa', 'Bambu', 'Barco', 'Bosque', 'Brisa', 'Bruma', 'Cacao',
        'Cala', 'Campo', 'Cedro', 'Cielo', 'Ciruela', 'Cobre', 'Colina', 'Coral',
        'Dalia', 'Delta', 'Duna', 'Faro', 'Fresa', 'Garza', 'Grano', 'Higo',
        'Isla', 'Jade', 'Jazmin', 'Junco', 'Lago', 'Laurel', 'Lince', 'Loto',
        'Luna', 'Mango', 'Marea', 'Menta', 'Monte', 'Nardo', 'Nube', 'Olivo',
        'Onda', 'Palma', 'Panda', 'Perla', 'Pino', 'Pluma', 'Prado', 'Rama',
        'Rio', 'Roble', 'Roca', 'Rosa', 'Senda', 'Sol', 'Vela', 'Zorro',
    ];

    public function index(Request $request): JsonResponse
    {
        Gate::authorize('gestionarCuentas', User::class);

        $filtros = $request->validate([
            'q' => ['nullable', 'string', 'max:255'],
            'rol' => ['nullable', Rule::in(User::ROLES_INTERNOS)],
            'estado' => ['nullable', 'in:activa,suspendida'],
            'acceso' => ['nullable', 'in:disponible,no-disponible'],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $portal = fn ($roles) => $roles->whereIn('codigo', User::rolesHabilitados());
        $busqueda = trim($filtros['q'] ?? '');
        $patron = '%'.strtr($busqueda, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';

        $columnas = ['id', 'name', 'nombres', 'apellidos', 'email', 'activa', 'principal', 'identificador_sin_buzon', 'created_at'];
        $altaDisponible = Schema::hasColumn('users', 'cambio_clave_pendiente');
        if ($altaDisponible) {
            $columnas[] = 'cambio_clave_pendiente';
        }

        $accionesCredencial = ['restablecer-clave', 'cambiar-contrasena', 'restablecer-contrasena',
            ...array_map(fn (string $rol) => 'crear-'.$rol, User::ROLES_INTERNOS),
        ];
        $cuentas = User::query()->select($columnas)
            ->withMax(['eventosDeCuenta as ultima_credencial_en' => fn ($eventos) => $eventos->whereIn('accion', $accionesCredencial)], 'created_at')
            ->withCasts(['ultima_credencial_en' => 'immutable_datetime'])
            ->when($busqueda !== '', fn ($consulta) => $consulta->where(
                fn ($campos) => $campos->whereRaw("name LIKE ? ESCAPE '!'", [$patron])->orWhereRaw("email LIKE ? ESCAPE '!'", [$patron])
            ))
            ->when($filtros['rol'] ?? null, fn ($consulta, $rol) => $consulta->whereHas('roles', fn ($roles) => $roles->where('codigo', $rol)))
            ->when($filtros['estado'] ?? null, fn ($consulta, $estado) => $consulta->where('activa', $estado === 'activa'))
            ->when(($filtros['acceso'] ?? null) === 'disponible', fn ($consulta) => $consulta->where('activa', true)->whereHas('roles', $portal))
            ->when(($filtros['acceso'] ?? null) === 'no-disponible', fn ($consulta) => $consulta->where(
                fn ($estado) => $estado->where('activa', false)->orWhereDoesntHave('roles', $portal)
            ))
            ->when($filtros['desde'] ?? null, fn ($consulta, $desde) => $consulta->where('created_at', '>=', Carbon::parse($desde, 'America/Bogota')->startOfDay()->utc()))
            ->when($filtros['hasta'] ?? null, fn ($consulta, $hasta) => $consulta->where('created_at', '<', Carbon::parse($hasta, 'America/Bogota')->startOfDay()->addDay()->utc()))
            ->whereHas('roles', fn ($roles) => $roles->whereIn('codigo', User::ROLES_INTERNOS))
            ->with('roles:id,codigo')->orderBy('id')->paginate(25);

        return response()->json([
            'data' => $cuentas->getCollection()->map(fn (User $cuenta): array => [
                'id' => $cuenta->id,
                'nombre' => $cuenta->name,
                'nombres' => $cuenta->nombres,
                'apellidos' => $cuenta->apellidos,
                'correo' => $cuenta->email,
                'activa' => $cuenta->activa,
                'principal' => (bool) $cuenta->principal,
                'identificador_sin_buzon' => $cuenta->identificadorSinBuzon(),
                'creada_en' => $cuenta->created_at?->toDateString(),
                'alta_en' => $cuenta->created_at?->toIso8601String(),
                'cambio_clave_pendiente' => (bool) $cuenta->cambio_clave_pendiente,
                'ultima_credencial_en' => $cuenta->ultima_credencial_en?->toIso8601String(),
                'acceso_disponible' => $cuenta->activa && $cuenta->roles->whereIn('codigo', User::rolesHabilitados())->isNotEmpty(),
                'roles' => $cuenta->roles->pluck('codigo'),
            ]),
            'hayMas' => $cuentas->hasMorePages(),
            'total' => $cuentas->total(),
            'desde' => $cuentas->firstItem(),
            'hasta' => $cuentas->lastItem(),
            'alta_disponible' => $altaDisponible,
        ], headers: ['Cache-Control' => 'no-store']);
    }

    public function store(CrearCuentaInterna $request, CorreoInterno $correos): JsonResponse
    {
        $this->exigirSoporteTemporal();
        $datos = $request->validated('cuenta');
        $correo = $datos['correo'];
        $correos->validar($correo);
        $generada = ! isset($datos['password']);
        $clave = $datos['password'] ?? $this->claveTemporal($datos['rol']);
        $hash = Hash::make($clave);
        try {
            $cuenta = DB::transaction(function () use ($request, $datos, $correo, $hash): User {
                Rol::query()->where('codigo', 'administrador')->lockForUpdate()->firstOrFail();
                $actor = User::query()->lockForUpdate()->findOrFail($request->user()->id);
                abort_if($actor->version_sesion !== $request->user()->version_sesion, 401);
                Gate::forUser($actor)->authorize('gestionarCuentas', User::class);
                if (User::query()->where('email', $correo)->exists()) {
                    throw ValidationException::withMessages(['cuenta.correo' => 'Ese correo ya existe.']);
                }
                $rol = Rol::query()->where('codigo', $datos['rol'])->firstOrFail();
                $cuenta = new User(['email' => $correo, 'password' => $hash]);
                $cuenta->asignarNombreInterno($datos, 'cuenta');
                $sinBuzon = filter_var($datos['identificador_sin_buzon'] ?? false, FILTER_VALIDATE_BOOLEAN);
                $cuenta->forceFill([
                    'cambio_clave_pendiente' => true,
                    ...($sinBuzon ? ['identificador_sin_buzon' => true] : []),
                ])->saveOrFail();
                $cuenta->roles()->attach($rol->id);
                EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $cuenta->id, 'accion' => 'crear-'.$datos['rol']]);
                if ($sinBuzon) {
                    EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $cuenta->id, 'accion' => 'clasificar-sin-buzon']);
                }

                return $cuenta;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['cuenta.correo' => 'Ese correo ya existe.']);
        }

        return response()->json(['data' => ['id' => $cuenta->id, 'correo' => $correo,
            ...($generada ? ['password_temporal' => $clave, 'nombre' => $cuenta->name, 'roles' => [$datos['rol']]] : []),
        ]], 201, ['Cache-Control' => 'no-store']);
    }

    public function auditoria(): JsonResponse
    {
        Gate::authorize('gestionarCuentas', User::class);
        $eventos = EventoDeCuenta::query()->orderByDesc('id')->simplePaginate(25,
            ['id', 'actor_id', 'cuenta_id', 'accion', 'created_at']);

        return response()->json(['data' => $eventos->items(), 'hayMas' => $eventos->hasMorePages()],
            headers: ['Cache-Control' => 'no-store']);
    }

    public function actualizar(OperacionDeCuenta $request, string $cuenta, RevocarSesiones $revocar, CorreoVigente $vigente, CorreoInterno $correos, DesafioDeCorreo $desafios): Response|JsonResponse
    {
        $cuentaId = filter_var($cuenta, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        abort_unless($cuentaId, 404, 'La cuenta interna no existe.');

        $actor = $request->user();
        $accion = $request->validated('operacion.accion');

        $resultado = DB::transaction(function () use ($actor, $cuentaId, $accion, $revocar, $request, $vigente, $correos, $desafios): array|bool {
            // Serializa el conteo y los cambios de estado entre administradores.
            $rol = Rol::query()->where('codigo', 'administrador')->lockForUpdate()->first();
            abort_unless($rol, 403, 'Tu cuenta no puede gestionar cuentas internas.');

            $actorVigente = User::query()->lockForUpdate()->findOrFail($actor->id);
            abort_if($actorVigente->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
            Gate::forUser($actorVigente)->authorize('gestionarCuentas', User::class);

            $objetivo = User::query()->lockForUpdate()->find($cuentaId);
            abort_unless($objetivo, 404, 'La cuenta interna no existe.');
            Gate::forUser($actorVigente)->authorize('operarCuenta', $objetivo);

            if ($accion === 'clasificar-identificador') {
                abort_if($objetivo->principal, 409, 'La cuenta principal conserva su clasificación.');
                abort_if($actorVigente->is($objetivo), 409, 'No puedes cambiar la clasificación de tu propia cuenta.');
                $marcar = filter_var($request->validated('operacion.identificador_sin_buzon'), FILTER_VALIDATE_BOOLEAN);
                if ($marcar === $objetivo->identificadorSinBuzon()) {
                    return false;
                }
                Password::broker()->deleteToken($objetivo);
                $desafios->invalidar(DesafioDeCorreo::CAMBIO_CORREO, $objetivo->email);
                $desafios->invalidar(CorreoVigente::PROPOSITO, $objetivo->email);
                $objetivo->forceFill([
                    'identificador_sin_buzon' => $marcar ? true : null,
                    ...($marcar ? ['email_verified_at' => null] : []),
                ]);
                $revocar->ejecutar($objetivo);
                EventoDeCuenta::create([
                    'actor_id' => $actor->id, 'cuenta_id' => $objetivo->id,
                    'accion' => $marcar ? 'clasificar-sin-buzon' : 'retirar-sin-buzon',
                ]);

                return false;
            }

            if ($accion === 'solicitar-cambio-correo') {
                abort_if($objetivo->identificadorSinBuzon(), 409, 'El titular cambia este identificador desde Mi perfil. No hay un buzón para enviar un código.');
                abort_if($objetivo->principal || $actor->is($objetivo), 409, 'Cambia tu correo desde Mi perfil.');
                abort_unless($objetivo->activa && $objetivo->codigosDeAcceso() !== [], 409, 'La cuenta debe tener acceso para confirmar el cambio.');
                abort_if($objetivo->cambio_clave_pendiente, 409, 'El titular debe cambiar primero su contraseña temporal.');
                $correo = $request->validated('operacion.correo');
                $correos->validar($correo, 'operacion.correo');
                if (User::query()->where('email', $correo)->exists()) {
                    throw ValidationException::withMessages(['operacion.correo' => 'Ese correo ya está en uso.']);
                }
                $vigente->solicitar($objetivo, $correo);
                EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $objetivo->id, 'accion' => 'solicitar-cambio-correo']);

                return false;
            }

            if ($accion === 'editar') {
                abort_if($objetivo->principal, 409, 'Edita el nombre de la cuenta principal desde Mi perfil.');
                $objetivo->asignarNombreInterno($request->validated('operacion'), 'operacion');
                if ($objetivo->isDirty(['name', 'nombres', 'apellidos'])) {
                    $objetivo->saveOrFail();
                    EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $objetivo->id, 'accion' => 'editar-cuenta']);
                }

                return false;
            }

            if ($accion === 'restablecer-clave') {
                abort_if($objetivo->principal || $actor->is($objetivo), 409, 'Cambia tu contraseña desde Mi perfil.');
                $this->exigirSoporteTemporal();
                $roles = $objetivo->roles()->orderBy('codigo')->pluck('codigo');
                $rolTemporal = $roles->first(fn (string $codigo) => in_array($codigo, User::ROLES_INTERNOS, true));
                $temporal = $this->claveTemporal($rolTemporal);
                $objetivo->forceFill(['password' => $temporal, 'cambio_clave_pendiente' => true]);
                Password::broker()->deleteToken($objetivo);
                $revocar->ejecutar($objetivo);
                EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $objetivo->id, 'accion' => 'restablecer-clave']);

                return ['password_temporal' => $temporal, 'nombre' => $objetivo->name, 'correo' => $objetivo->email,
                    'roles' => $roles,
                ];
            }

            if ($accion === 'cambiar-rol') {
                abort_if($objetivo->principal, 409, 'La cuenta principal conserva su rol.');
                $nuevoRol = $request->validated('operacion.rol');
                $ultimo = in_array('administrador', $objetivo->codigosDeAcceso(), true)
                    && $objetivo->activa && $nuevoRol !== 'administrador'
                    && ! $rol->usuarios()->where('activa', true)->whereKeyNot($objetivo->id)->exists();
                abort_if($ultimo, 409, 'Debe quedar al menos un administrador activo.');
                // No intervenir identidades externas ni retirar sus vínculos.
                abort_if($objetivo->roles()->whereNotIn('codigo', User::ROLES_INTERNOS)->exists(), 409,
                    'La cuenta tiene roles externos y requiere una revisión específica.');
                $objetivo->roles()->sync([Rol::query()->where('codigo', $nuevoRol)->firstOrFail()->id]);
                $revocar->ejecutar($objetivo);
                EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $objetivo->id, 'accion' => 'rol-'.$nuevoRol]);

                return $actor->is($objetivo);
            }

            abort_if($accion === 'suspender' && $objetivo->principal, 409, 'La cuenta principal no se puede suspender.');
            if ($accion === 'recuperar') {
                abort_if($objetivo->identificadorSinBuzon(), 409, 'Esta cuenta no recupera la contraseña por correo. Genera una contraseña temporal.');
                EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $objetivo->id, 'accion' => 'iniciar-recuperacion']);
                EnviarEnlaceDeRecuperacion::dispatch($objetivo->email)
                    ->onConnection(config('auth.cola_recuperacion'))
                    ->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('recuperacion'))->afterCommit();

                return false;
            }

            if ($accion === 'suspender' && $objetivo->activa) {
                $ultimoAdministrador = in_array('administrador', $objetivo->codigosDeAcceso(), true)
                    && ! $rol->usuarios()->where('activa', true)->whereKeyNot($objetivo->id)->exists();
                abort_if($ultimoAdministrador, 409, 'Debe quedar al menos un administrador activo.');
                $objetivo->activa = false;
            } elseif ($accion === 'reactivar' && ! $objetivo->activa) {
                $objetivo->activa = true;
                $objetivo->saveOrFail();
            } elseif ($accion !== 'revocar-sesiones') {
                return false;
            }

            $revocada = $accion !== 'reactivar';
            if ($revocada) {
                $revocar->ejecutar($objetivo);
            }

            EventoDeCuenta::create(['actor_id' => $actor->id, 'cuenta_id' => $objetivo->id, 'accion' => $accion]);

            return $revocada && $actor->is($objetivo);
        }, 3);

        if (is_array($resultado)) {
            return response()->json(['data' => $resultado], headers: ['Cache-Control' => 'no-store']);
        }

        if ($resultado) {
            Auth::guard('web')->logoutCurrentDevice();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->noContent(headers: ['Cache-Control' => 'no-store']);
    }

    private function claveTemporal(string $rol): string
    {
        $palabras = self::PALABRAS_TEMPORALES;
        $alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
        $clave = '';
        for ($posicion = 0; $posicion < 20; $posicion++) {
            $clave .= $alfabeto[random_int(0, strlen($alfabeto) - 1)];
        }

        $signos = '!#$%';
        $ultimoIndice = count($palabras) - 1;

        return implode('-', [
            ucfirst($rol),
            $palabras[random_int(0, $ultimoIndice)],
            $palabras[random_int(0, $ultimoIndice)],
            ...str_split($clave, 5),
        ]).$signos[random_int(0, strlen($signos) - 1)];
    }

    private function exigirSoporteTemporal(): void
    {
        abort_unless(Schema::hasColumn('users', 'cambio_clave_pendiente'), 503, 'El alta con contraseña temporal todavía no está disponible.');
    }
}
