<?php

namespace App\Console\Commands;

use App\Actions\ActivarRepresentanteInstitucional;
use App\Actions\RegistrarSolicitudInstitucional;
use App\Console\Commands\Concerns\FotosDelGraduando;
use App\Console\Commands\Concerns\MomentosDelGraduando;
use App\Models\AvisoAGraduando;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Servicios\Nit;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Console\Command;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Datos ficticios para que ningún rol se vea vacío en «Probar MasterExpress».
 *
 * Todo pasa por las mismas rutas que usa la aplicación, con sus permisos y validaciones. Lo que ya pasó se registra
 * viajando a esos días. Es todo o nada: si algo falla no queda nada a medias. Una base que ya los tiene solo recibe lo que le falte.
 */
class CargarDatosDePrueba extends Command
{
    use FotosDelGraduando;
    use MomentosDelGraduando;

    protected $signature = 'datos:cargar-ejemplo';

    protected $description = 'Agrega instituciones, graduaciones, ventas e inventario ficticios a la base local de pruebas';

    /** Con este NIT se reconoce lo que ya se cargó. */
    private const string NIT_COLEGIO = '901000011-1';

    private const string NIT_UNIVERSIDAD = '901000022-0';

    private const string NIT_REGISTRO = '901000033-1';

    private const array CUENTAS = ['colegio', 'universidad', 'apoyo', 'graduando', 'colaborador'];

    private const array NOMBRES = ['Valentina', 'Samuel', 'Luciana', 'Mateo', 'Salomé', 'Emiliano', 'Antonia', 'Jerónimo', 'Gabriela', 'Tomás', 'Mariana', 'Simón', 'Sara', 'Martín', 'Juliana', 'Nicolás'];

    private const array APELLIDOS = ['Ruiz Díaz', 'Peña Muñoz', 'Cárdenas Mora', 'Ortiz Vega', 'Salazar Rincón', 'Ríos Castaño', 'Guerra Pardo', 'Molina Suárez', 'Acosta Niño', 'Vargas León', 'Torres Güiza'];

    private CarbonImmutable $hoy;

    /** @var array<string, User> */
    private array $cuentas = [];

    /** @var array<string, array{id: int, revision: int}> */
    private array $paquetes = [];

    private int $documento = 1990000000;

    private int $recibo = 0;

    public function handle(): int
    {
        $conexion = DB::connection();
        if (! app()->environment('local') || $conexion->getDriverName() !== 'mysql' || $conexion->getConfig('host') !== '127.0.0.1'
            || in_array((int) $conexion->getConfig('port'), [3328, 3391], true) || $conexion->getDatabaseName() !== 'masterexpress_control_dev') {
            $this->error('Los datos de ejemplo solo se cargan en la base local de pruebas.');

            return self::FAILURE;
        }
        $sinBase = Institucion::query()->where('nit', 'like', substr(self::NIT_COLEGIO, 0, 9).'%')->doesntExist();
        if (! $sinBase) {
            // * Las bases cargadas antes guardaron el NIT de este registro con guion.
            SolicitudInstitucional::query()->where('nit', self::NIT_REGISTRO)->where('estado', SolicitudInstitucional::PENDIENTE)->update(['nit' => Nit::normalizar(self::NIT_REGISTRO)]);
        }
        if (! $sinBase && ! $this->faltanMomentos() && ! $this->momentosPorActualizar() && ! $this->faltanFotos()) {
            $this->info('Los datos de ejemplo ya estaban.');

            return self::SUCCESS;
        }
        $claves = json_decode((string) stream_get_contents(STDIN, 8192), true);
        $cuentas = [...self::CUENTAS, ...array_keys(self::MOMENTOS), ...array_keys(self::CON_FOTOS)];
        $reglas = ['claves' => ['required', 'array:'.implode(',', $cuentas)]] + array_fill_keys(array_map(fn (string $cuenta) => 'claves.'.$cuenta, $cuentas), ['required', 'string', 'min:12', 'max:72']);
        if (Validator::make(['claves' => $claves], $reglas)->fails()) {
            $this->error('Faltan las claves de las cuentas de ejemplo.');

            return self::FAILURE;
        }

        // * El límite por minuto cuida el servidor de quien entra por la red; esta carga corre en el mismo equipo.
        app()->instance(ThrottleRequests::class, new class
        {
            public function handle(Request $peticion, Closure $seguir): mixed
            {
                return $seguir($peticion);
            }
        });
        $this->hoy = CarbonImmutable::now('America/Bogota')->startOfDay();
        // * Son avisos de otros días sobre personas inventadas: no se encolan, así no llegan a ningún buzón.
        Queue::fake();
        try {
            DB::transaction(function () use ($claves, $sinBase): void {
                $ultimoAviso = (int) AvisoAGraduando::query()->max('id');
                $this->cuentasBase();
                if ($sinBase) {
                    $this->cargar($claves);
                }
                if ($this->faltanMomentos()) {
                    $this->cargarMomentos($claves);
                } elseif ($this->momentosPorActualizar()) {
                    $this->actualizarMomentos($claves);
                }
                if ($this->faltanFotos()) {
                    $this->cargarFotos($claves);
                }
                // Para la agenda serían correos por enviar: quedan como ya enviados, salvo el que muestra «No se pudo avisar».
                AvisoAGraduando::query()->where('id', '>', $ultimoAviso)->where('estado', AvisoAGraduando::PENDIENTE)->update(['estado' => AvisoAGraduando::ENVIADO, 'enviado_en' => DB::raw('sale_en')]);
            });
        } catch (Throwable $error) {
            $this->error('No se cargaron los datos de ejemplo. '.$error->getMessage());

            return self::FAILURE;
        } finally {
            Carbon::setTestNow();
        }
        $this->info('Datos de ejemplo cargados.');

        return self::SUCCESS;
    }

    private function cuentasBase(): void
    {
        foreach (['administrador' => 'administrador', 'vendedor' => 'vendedor', 'finanzas' => 'finanzas', 'taller' => 'inventario'] as $correo => $rol) {
            $this->cuentas[$correo] = User::query()->where('email', $correo.'@example.invalid')->first()
                ?? throw new RuntimeException("Falta la cuenta {$correo}@example.invalid.");
        }
    }

    /** @param array<string, string> $claves */
    private function cargar(#[\SensitiveParameter] array $claves): void
    {
        $this->dia(-75);
        $colegio = $this->institucion('Colegio Los Almendros', 'colegio', self::NIT_COLEGIO, 'Medellín');
        $this->representante('colegio', $colegio, 'Marta Gómez Ficticia', 'Secretaria académica', $claves['colegio']);
        $universidad = $this->institucion('Universidad del Litoral', 'universidad', self::NIT_UNIVERSIDAD, 'Barranquilla', 'Sede Norte');
        $this->representante('universidad', $universidad, 'Julián Peña Ficticio', 'Coordinador de grados', $claves['universidad']);
        $this->api('universidad', 'mi-institucion/'.$universidad->id.'/sedes', ['nombre' => 'Sede Centro']);
        ['Sede Norte' => $norte, 'Sede Centro' => $centro] = $universidad->sedes()->pluck('id', 'nombre')->all();
        $this->representante('apoyo', $universidad, 'Rosa Medina Ficticia', 'Apoyo de grados', $claves['apoyo'], [$centro]);
        $principal = (int) $colegio->sedes()->value('id');
        $this->paquetes();

        // Las que ya pasaron.
        $pasadaColegio = $this->graduacion('colegio', $colegio, $principal, -20, 'Auditorio del colegio', [['09:00', 14, '11 A y 11 B']], ['fotografia', 'togas', 'birretes']);
        $togas = $this->inventario($pasadaColegio);
        $this->dia(-62);
        $pasadaUniversidad = $this->graduacion('universidad', $universidad, $norte, -8, 'Teatro José Consuegra', [['10:00', 10, 'Enfermería y Derecho']], ['fotografia', 'togas']);
        $this->dia(-50);
        $this->listado('colegio', $colegio, $pasadaColegio, 0, ['11 A', '11 B'], 14);
        $this->listado('universidad', $universidad, $pasadaUniversidad, 0, ['Enfermería', 'Derecho'], 10);
        $this->operacionDeTaller($pasadaColegio, $togas, 14);
        $this->dia(-32);
        $this->ventas($pasadaColegio, 7, saldadas: 5);
        $this->ventas($pasadaUniversidad, 5, saldadas: 3);
        $this->dia(-21);
        $this->gastos($pasadaColegio, [['Transporte del equipo', 'Transporte', '180000'], ['Impresión de retratos', 'Producción', '320000']], pagar: 2);
        $this->dia(-19);
        $this->devolverTogas($pasadaColegio, 13, 1);

        // Las canceladas: una la pidió la institución y otra la canceló Master Express.
        $this->dia(-30);
        $cancelada = $this->graduacion('universidad', $universidad, $centro, 45, 'Salón Múltiple', [['16:00', 20, 'Contaduría']], ['fotografia']);
        $pedido = $this->solicitud('universidad', $universidad, 'cancelacion', ['evento_id' => $cancelada, 'mensaje' => 'La facultad la une con la de mitad de año.']);
        $this->aprobar($pedido, ['revision' => $this->revision($cancelada), 'mensaje' => 'Queda cancelada. Nos vemos en la siguiente.']);
        $otra = $this->graduacion('colegio', $colegio, $principal, 40, 'Patio central', [['08:00', 12, '11 C']], ['togas']);
        $this->api('administrador', 'eventos/'.$otra.'/cancelacion', ['revision' => $this->revision($otra), 'operation_id' => $this->uuid()]);

        // Las que vienen.
        $proximaColegio = $this->graduacion('colegio', $colegio, $principal, 18, 'Auditorio del colegio', [
            ['09:00', 16, '11 A y 11 B', ['fotografia', 'togas', 'birretes', 'estolas']], ['14:00', 12, '11 C'],
        ], ['fotografia', 'togas', 'birretes']);
        $proximaNorte = $this->graduacion('universidad', $universidad, $norte, 32, 'Teatro José Consuegra', [['10:00', 24, 'Enfermería y Derecho']], ['fotografia', 'togas']);
        $proximaCentro = $this->graduacion('universidad', $universidad, $centro, 11, 'Auditorio Centro', [['15:00', 9, 'Contaduría']], ['fotografia']);
        $this->dia(-12);
        $this->listado('colegio', $colegio, $proximaColegio, 0, ['11 A', '11 B'], 16);
        $this->listado('colegio', $colegio, $proximaColegio, 1, ['11 C'], 9, sinDocumento: 2, confirmar: false);
        $this->listado('apoyo', $universidad, $proximaCentro, 0, ['Contaduría'], 9);
        $this->listado('universidad', $universidad, $proximaNorte, 0, ['Enfermería', 'Derecho'], 8, confirmar: false);
        $this->operacionDeTaller($proximaColegio, $togas, 10);
        $this->operacionDeTaller($proximaCentro, $togas, 9, salir: false);
        $this->dia(-6);
        $this->ventas($proximaColegio, 6, saldadas: 2);
        $this->ventas($proximaCentro, 4, saldadas: 1);
        $this->ventas($proximaNorte, 2, saldadas: 0);
        $this->graduando($proximaColegio, $claves['graduando']);
        $this->dia(-3);
        $this->gastos($proximaColegio, [['Alquiler de sonido', 'Logística', '250000'], ['Refrigerios del equipo', 'Alimentación', '96000']], pagar: 1);
        $this->gastos(null, [['Papelería de oficina', 'Administración', '74000']], pagar: 0);

        // Las solicitudes en cada estado.
        $enero = ['contacto_nombre' => 'Marta Gómez', 'contacto_celular' => '3005550101'];
        $rechazada = $this->solicitud('colegio', $colegio, 'graduacion', $this->pedido($principal, 25, 'Club campestre', [['11:00', 30, '11 D']], ['fotografia']));
        $this->api('administrador', 'administracion/peticiones/'.$rechazada.'/rechazo', ['operation_id' => $this->uuid(), 'motivo' => 'Ese día ya tenemos otra graduación. ¿Les sirve la semana siguiente?']);
        $this->dia(-1);
        $this->solicitud('colegio', $colegio, 'graduacion', $this->pedido($principal, 60, 'Coliseo municipal', [['08:00', 40, '11 A'], ['11:00', 38, '11 B', ['togas', 'birretes']]], ['fotografia', 'togas'], $enero));
        $falta = $this->solicitud('universidad', $universidad, 'graduacion', $this->pedido($norte, 75, null, [[null, 55, 'Arquitectura']], ['fotografia', 'otro'], ['servicio_otro' => 'Transmisión en vivo']));
        $this->api('administrador', 'administracion/peticiones/'.$falta.'/pregunta', ['operation_id' => $this->uuid(), 'texto' => '¿A qué hora sería la ceremonia?']);
        $this->solicitud('universidad', $universidad, 'graduacion', $this->pedido($centro, 90, null, [[null, 30, null]], []), borrador: true);
        $this->solicitud('colegio', $colegio, 'consulta', ['mensaje' => '¿Las estolas pueden llevar el escudo del colegio?']);
        $detalle = $this->api('universidad', "mi-institucion/{$universidad->id}/graduaciones/{$proximaNorte}")['data'];
        $this->solicitud('universidad', $universidad, 'cambio', ['evento_id' => $proximaNorte, 'evento_revision' => $detalle['revision'], 'fecha' => $this->fecha(33), 'mensaje' => 'El teatro solo está libre ese día.']);
        // Un documento conocido con otro nombre lo revisa Master Express.
        $this->subir('colegio', $colegio, $this->ceremonia($proximaColegio, 1), [['posicion' => 1, 'nombres' => 'Andrea', 'apellidos' => 'Quintero Paz', 'tipo_documento' => 'TI', 'numero_documento' => '1990000001', 'programa' => '11 C']]);
        $aspirante = $this->cuenta('aspirante', 'Camila', 'Aspirante Ficticia', $claves['colaborador'], []);
        app(RegistrarSolicitudInstitucional::class)->representar($aspirante, [
            'tipo' => 'colegio', 'razon_social' => 'Colegio Mirador del Valle', 'nit' => Nit::normalizar(self::NIT_REGISTRO), 'sede' => 'Principal', 'representante' => 'Camila Aspirante Ficticia',
            'telefono' => '3005550199', 'cargo' => 'Rectora', 'ciudad' => 'Cali',
        ]);
        $this->cuenta('colaborador', 'Camilo', 'Colaborador Ficticio', $claves['colaborador'], ['colaborador']);
        // El colaborador ve a los graduandos que registra con su cuenta.
        foreach (['Elena Bedoya Lara', 'Óscar Prieto Mejía', 'Daniela Cano Uribe', 'Felipe Arango Soto', 'Lorena Mesa Gil'] as $indice => $nombre) {
            $this->api('colaborador', 'graduandos', ['operation_id' => $this->uuid(), 'nombre_completo' => $nombre, 'telefono' => '300555020'.$indice, 'tipo_documento' => 'CC', 'numero_documento' => '199500000'.$indice]);
        }
    }

    private function dia(int $dias, string $hora = '10:00'): void
    {
        Carbon::setTestNow($this->hoy->addDays($dias)->setTimeFromTimeString($hora));
    }

    private function fecha(int $dias): string
    {
        return $this->hoy->addDays($dias)->toDateString();
    }

    private function uuid(): string
    {
        return (string) Str::uuid();
    }

    /** Una petición como la que haría la pantalla con esa cuenta. @param array<string, mixed>|null $datos @return array<string, mixed> */
    private function api(string $quien, string $ruta, ?array $datos = null): array
    {
        Auth::forgetGuards();
        Auth::guard('web')->setUser(User::query()->findOrFail($this->cuentas[$quien]->id));
        $peticion = Request::create('/api/'.$ruta, $datos === null ? 'GET' : 'POST', server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'REMOTE_ADDR' => '127.0.0.1'],
            content: $datos === null ? null : json_encode($datos, JSON_THROW_ON_ERROR));
        $respuesta = app(Kernel::class)->handle($peticion);
        $contenido = json_decode((string) $respuesta->getContent(), true) ?? [];
        if (! $respuesta->isSuccessful()) {
            throw new RuntimeException("«{$ruta}» respondió {$respuesta->getStatusCode()}: ".($contenido['message'] ?? 'sin mensaje').' '.json_encode($contenido['errors'] ?? [], JSON_UNESCAPED_UNICODE));
        }

        return $contenido;
    }

    /** @param list<string> $roles */
    private function cuenta(string $clave, string $nombres, string $apellidos, #[\SensitiveParameter] string $contrasena, array $roles): User
    {
        $usuario = new User(['email' => $clave.'@example.invalid', 'password' => $contrasena]);
        $usuario->asignarNombreInterno(['nombres' => $nombres, 'apellidos' => $apellidos], 'cuenta');
        $usuario->forceFill(['email_verified_at' => now()])->saveOrFail();
        $usuario->roles()->attach(Rol::query()->whereIn('codigo', $roles)->pluck('id'));

        return $this->cuentas[$clave] = $usuario->refresh();
    }

    private function institucion(string $nombre, string $tipo, string $nit, string $ciudad, string $sede = 'Principal'): Institucion
    {
        $id = $this->api('administrador', 'administracion/instituciones', compact('nombre', 'tipo', 'nit', 'ciudad', 'sede') + ['operation_id' => $this->uuid(), 'contacto_nombre' => 'Secretaría', 'contacto_dato' => '3005550100'])['data']['id'];

        return Institucion::query()->findOrFail($id);
    }

    /** Invita y activa: la contraseña la pone la persona con el enlace, igual que en la aplicación. @param list<int> $sedes */
    private function representante(string $clave, Institucion $institucion, string $nombre, string $cargo, #[\SensitiveParameter] string $contrasena, array $sedes = []): void
    {
        $correo = $clave.'@example.invalid';
        $this->api('administrador', "administracion/instituciones/{$institucion->id}/invitaciones",
            ['representante' => $nombre, 'cargo' => $cargo, 'email' => $correo, 'nivel' => $sedes === [] ? 'principal' : 'apoyo', 'sedes' => $sedes]);
        $usuario = User::query()->where('email', $correo)->sole();
        $datos = ['email' => $correo, 'token' => Password::broker('representantes')->createToken($usuario), 'password' => $contrasena, 'password_confirmation' => $contrasena];
        if (! app(ActivarRepresentanteInstitucional::class)->ejecutar($datos)) {
            throw new RuntimeException("No se activó la cuenta {$correo}.");
        }
        $this->cuentas[$clave] = $usuario->refresh();
    }

    /** @param list<array{0: ?string, 1: int, 2: ?string, 3?: list<string>}> $ceremonias @param list<string> $servicios @param array<string, mixed> $mas @return array<string, mixed> */
    private function pedido(int $sede, int $dias, ?string $lugar, array $ceremonias, array $servicios, array $mas = []): array
    {
        return $mas + [
            'sede_id' => $sede, 'fecha' => $this->fecha($dias), 'lugar' => $lugar, 'servicios' => $servicios, 'servicio_otro' => null,
            'contacto_nombre' => 'Secretaría de grados', 'contacto_celular' => '3005550100', 'observaciones' => null,
            'ceremonias' => array_map(fn (array $fila): array => ['nombre' => null, 'hora' => $fila[0], 'graduandos_previstos' => $fila[1], 'programas_previstos' => $fila[2]]
                + (isset($fila[3]) ? ['servicios' => $fila[3], 'servicio_otro' => null] : []), $ceremonias),
        ];
    }

    /** @param array<string, mixed> $datos */
    private function solicitud(string $quien, Institucion $institucion, string $tipo, array $datos, bool $borrador = false): int
    {
        return $this->api($quien, "mi-institucion/{$institucion->id}/solicitudes", ['operation_id' => $this->uuid(), 'tipo' => $tipo, 'datos' => $datos] + ($borrador ? ['borrador' => true] : []))['data']['id'];
    }

    /** @param array<string, mixed> $decision @return array<string, mixed> */
    private function aprobar(int $solicitud, array $decision): array
    {
        return $this->api('administrador', "administracion/peticiones/{$solicitud}/aprobacion", ['operation_id' => $this->uuid()] + $decision)['data'];
    }

    /** La institución la pide y Master Express la aprueba. @param list<array{0: ?string, 1: int, 2: ?string, 3?: list<string>}> $ceremonias @param list<string> $servicios */
    private function graduacion(string $quien, Institucion $institucion, int $sede, int $dias, string $lugar, array $ceremonias, array $servicios): int
    {
        $solicitud = $this->solicitud($quien, $institucion, 'graduacion', $this->pedido($sede, $dias, $lugar, $ceremonias, $servicios));

        return $this->aprobar($solicitud, ['evento' => [
            'sede_id' => $sede, 'fecha' => $this->fecha($dias), 'lugar' => $lugar, 'numero_ceremonias' => count($ceremonias),
            'ceremonias' => array_map(fn (array $fila): array => ['nombre' => $fila[0] < '12:00' ? 'Ceremonia de la mañana' : 'Ceremonia de la tarde', 'hora' => $fila[0], 'graduandos_previstos' => $fila[1],
                'programas_previstos' => $fila[2], 'responsable' => 'Equipo de ceremonias'], $ceremonias),
        ]])['evento_id'];
    }

    private function revision(int $evento): int
    {
        return (int) DB::table('eventos')->where('id', $evento)->value('revision');
    }

    private function ceremonia(int $evento, int $indice = 0): int
    {
        return (int) DB::table('ceremonias')->where('evento_id', $evento)->orderBy('orden')->skip($indice)->value('id');
    }

    /** @param list<array<string, mixed>> $filas */
    private function subir(string $quien, Institucion $institucion, int $ceremonia, array $filas): void
    {
        $this->api($quien, "mi-institucion/{$institucion->id}/ceremonias/{$ceremonia}/listado", ['operation_id' => $this->uuid(), 'autorizacion' => true, 'filas' => $filas]);
    }

    /** @param list<string> $programas */
    private function listado(string $quien, Institucion $institucion, int $evento, int $indice, array $programas, int $cuantos, int $sinDocumento = 0, bool $confirmar = true): void
    {
        $filas = [];
        for ($i = 0; $i < $cuantos; $i++) {
            $numero = ++$this->documento - 1990000000;
            $filas[] = ['posicion' => $i + 2, 'nombres' => self::NOMBRES[$numero % count(self::NOMBRES)], 'apellidos' => self::APELLIDOS[$numero % count(self::APELLIDOS)], 'programa' => $programas[$i % count($programas)]]
                + ($i < $sinDocumento ? [] : ['tipo_documento' => $institucion->tipo === 'colegio' ? 'TI' : 'CC', 'numero_documento' => (string) $this->documento]);
        }
        $this->subir($quien, $institucion, $this->ceremonia($evento, $indice), $filas);
        if ($confirmar) {
            $huella = $this->api($quien, "mi-institucion/{$institucion->id}/graduaciones/{$evento}")['data']['listado']['huella'];
            $this->api($quien, "mi-institucion/{$institucion->id}/graduaciones/{$evento}/confirmacion", ['huella' => $huella, 'operation_id' => $this->uuid()]);
        }
    }

    private function paquetes(): void
    {
        foreach (['basico' => ['EJ-BASICO', 'Recuerdo básico', 120000, ['Retrato impreso']], 'clasico' => ['EJ-CLASICO', 'Clásico con marco', 210000, ['Retrato impreso', 'Marco de madera']],
            'familiar' => ['EJ-FAMILIAR', 'Familiar con álbum', 340000, ['Retrato impreso', 'Álbum de la ceremonia']]] as $clave => [$referencia, $nombre, $precio, $productos]) {
            $this->api('administrador', 'administracion/paquetes', ['referencia' => $referencia, 'nombre' => $nombre, 'descripcion' => 'Paquete ficticio para probar.', 'precio' => $precio,
                'componentes' => array_map(fn (string $producto): array => ['tipo' => 'producto', 'nombre' => $producto, 'cantidad' => 1], $productos)]);
            $fila = DB::table('paquetes')->where('referencia', $referencia)->first(['id', 'revision']);
            $this->paquetes[$clave] = ['id' => (int) $fila->id, 'revision' => (int) $fila->revision];
        }
    }

    /** El vendedor atiende el evento, vende y registra recibos. Finanzas confirma casi todos: siempre queda alguno por confirmar. */
    private function ventas(int $evento, int $cuantas, int $saldadas): void
    {
        $ceremonia = $this->ceremonia($evento);
        $this->api('administrador', 'comercial/asignaciones/ceremonias', ['ceremonia_id' => $ceremonia, 'cambios' => [['vendedor_id' => $this->cuentas['vendedor']->id, 'asignar' => true]]]);
        $claves = array_keys($this->paquetes);
        foreach (DB::table('registros')->where('ceremonia_id', $ceremonia)->orderBy('id')->limit($cuantas)->pluck('id') as $indice => $registro) {
            $paquete = $this->paquetes[$claves[$indice % 3]];
            $venta = $this->api('vendedor', 'comercial/ventas', ['operation_id' => $this->uuid(), 'registro_id' => $registro, 'paquete_id' => $paquete['id'], 'revision_paquete' => $paquete['revision']])['venta_id'];
            $precio = (int) DB::table('ventas')->where('id', $venta)->value('precio_cop');
            $partes = $indice < $saldadas ? [intdiv($precio, 2), $precio - intdiv($precio, 2)] : ($indice === $cuantas - 1 ? [] : [intdiv($precio, 2)]);
            foreach ($partes as $parte => $importe) {
                $abono = $this->api('vendedor', "comercial/ventas/{$venta}/abonos", ['operation_id' => $this->uuid(), 'importe_cop' => (string) $importe, 'serie' => 'EJEMPLO',
                    'referencia_fisica' => str_pad((string) ++$this->recibo, 5, '0', STR_PAD_LEFT), 'medio' => ['Efectivo', 'Transferencia'][$parte]])['abono_id'];
                if ($indice !== $saldadas) {
                    $this->api('finanzas', "comercial/ventas/{$venta}/abonos/{$abono}/confirmacion", ['operation_id' => $this->uuid()]);
                }
            }
        }
    }

    /** @param list<array{0: string, 1: string, 2: string}> $gastos */
    private function gastos(?int $evento, array $gastos, int $pagar): void
    {
        $fecha = Carbon::now('America/Bogota')->toDateString();
        foreach ($gastos as $indice => [$concepto, $categoria, $importe]) {
            $gasto = $this->api('administrador', 'administracion/gastos', ['operation_id' => $this->uuid(), 'concepto' => $concepto, 'categoria' => $categoria, 'fecha' => $fecha, 'importe_cop' => $importe]
                + ($evento === null ? [] : ['evento_id' => $evento]))['data'];
            if ($indice < $pagar) {
                $this->api('finanzas', "comercial/gastos/{$gasto['id']}/pago", ['operation_id' => $this->uuid(), 'revision' => $gasto['revision'] ?? 1, 'fecha_pago' => $fecha, 'medio' => 'Transferencia']);
            }
        }
    }

    /** @return array{bodega: int, toga: int, estola: int} */
    private function inventario(int $evento): array
    {
        $this->atender($this->ceremonia($evento));
        $bodega = (int) $this->api('administrador', 'administracion/taller/ubicaciones', ['nombre' => 'Bodega de ejemplo'])['id'];
        $this->api('administrador', 'administracion/taller/ubicaciones/concesiones', ['cuenta_id' => $this->cuentas['taller']->id, 'ubicacion_id' => $bodega]);
        $articulos = [];
        foreach (['toga' => ['Toga', 'EJ-TOGA', 'Negra', 60], 'birrete' => ['Birrete', 'EJ-BIRRETE', 'Negro', 55], 'estola' => ['Estola', 'EJ-ESTOLA', 'Azul', 12]] as $clave => [$nombre, $referencia, $variante, $cantidad]) {
            $articulos[$clave] = (int) $this->api('taller', 'taller/articulos', ['intencion' => $this->uuid(), 'nombre' => $nombre, 'referencia' => $referencia, 'variante' => $variante, 'unidad_base' => 'pieza',
                'modalidad' => $clave === 'estola' ? 'elaborado' : 'reutilizable', 'campos' => [], 'reutilizable' => $clave !== 'estola', 'personalizado' => false])['articulo']['id'];
            $this->api('taller', 'taller/inventario/conteos', ['intencion' => $this->uuid(), 'articulo_id' => $articulos[$clave], 'ubicacion_id' => $bodega, 'aptas' => $cantidad, 'danadas' => $clave === 'toga' ? 2 : 0, 'por_inspeccionar' => 0]);
        }

        return ['bodega' => $bodega, 'toga' => $articulos['toga'], 'estola' => $articulos['estola']];
    }

    /** @param array{bodega: int, toga: int, estola: int} $taller */
    private function operacionDeTaller(int $evento, array $taller, int $togas, bool $salir = true): void
    {
        $ceremonia = $this->ceremonia($evento);
        $this->atender($ceremonia);
        $renglon = $this->necesidad($ceremonia, $taller['toga'], 'Togas de la ceremonia', $togas);
        $existencia = (int) DB::table('existencias_taller')->where('ubicacion_id', $taller['bodega'])->where('articulo_id', $taller['toga'])->value('revision');
        $this->api('taller', "taller/renglones/{$renglon}/apartados", ['intencion' => $this->uuid(), 'revision' => $existencia, 'ubicacion_id' => $taller['bodega'], 'cantidad' => $togas]);
        if ($salir) {
            $apartado = DB::table('apartados_taller')->where('renglon_id', $renglon)->first(['id', 'revision']);
            $this->api('taller', "taller/apartados/{$apartado->id}/salidas", ['intencion' => $this->uuid(), 'revision' => (int) $apartado->revision, 'cantidad' => $togas]);
        } else {
            $estolas = $this->necesidad($ceremonia, $taller['estola'], 'Estolas por preparar', 9);
            $revision = (int) DB::table('renglones_preparacion')->where('id', $estolas)->value('revision');
            $this->api('taller', "taller/renglones/{$estolas}/avances", ['intencion' => $this->uuid(), 'revision' => $revision, 'ambito' => 'colectivo', 'origen' => 'por_hacer', 'destino' => 'en_elaboracion', 'cantidad' => 4]);
        }
    }

    /** Taller solo trabaja en las ceremonias que le autorizan. */
    private function atender(int $ceremonia): void
    {
        $this->api('administrador', 'administracion/taller/concesiones', ['cuenta_id' => $this->cuentas['taller']->id, 'ceremonias' => [$ceremonia]]);
    }

    private function necesidad(int $ceremonia, int $articulo, string $finalidad, int $cantidad): int
    {
        return (int) $this->api('taller', "taller/ceremonias/{$ceremonia}/necesidades", ['intencion' => $this->uuid(), 'finalidad' => $finalidad, 'articulo_id' => $articulo, 'estado' => 'confirmado', 'cantidad' => $cantidad])['trabajo']['id'];
    }

    private function devolverTogas(int $evento, int $aptas, int $danadas): void
    {
        $custodia = collect($this->api('taller', 'taller/ceremonias/'.$this->ceremonia($evento).'/inventario')['data'])->flatMap(fn (array $fila) => $fila['custodias'])->first();
        $this->api('taller', "taller/custodias/{$custodia['id']}/devoluciones", ['intencion' => $this->uuid(), 'revision' => $custodia['revision'], 'aptas' => $aptas, 'danadas' => $danadas, 'por_inspeccionar' => 0]);
    }

    /** Une la cuenta con el primer inscrito de la próxima graduación, que ya tiene una compra. */
    private function graduando(int $evento, #[\SensitiveParameter] string $contrasena): void
    {
        $persona = DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('ceremonia_id', $this->ceremonia($evento))->orderBy('registros.id')->first(['graduandos.id', 'nombres', 'apellidos']);
        $cuenta = $this->cuenta('graduando', $persona->nombres, $persona->apellidos, $contrasena, ['graduando']);
        $this->api('administrador', 'administracion/vinculos-graduandos', ['graduando_id' => $persona->id, 'cuenta_id' => $cuenta->id]);
    }
}
