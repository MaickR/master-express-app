<?php

namespace App\Console\Commands;

use App\Actions\ActivarRepresentanteInstitucional;
use App\Actions\DecidirSolicitudInstitucional;
use App\Actions\RegistrarSolicitudInstitucional;
use App\Console\Commands\Concerns\FechasDeCeremonia;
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
 * viajando a esos días. Es todo o nada: si algo falla no queda nada a medias. Una base que ya los tiene no cambia.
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

    private const string NIT_NO_APROBADO = '901000055';

    /** Clave interna => [nombres, apellidos, correo]. Las cuatro primeras las crea el lanzador. */
    private const array EQUIPO = [
        'administrador' => ['Adriana', 'Restrepo Vélez', 'adriana.restrepo@equipo.masterexpress.com.co'], 'vendedor' => ['Carlos Mario', 'Pineda', 'carlos.pineda@equipo.masterexpress.com.co'],
        'finanzas' => ['Paola', 'Cifuentes Rojas', 'paola.cifuentes@equipo.masterexpress.com.co'], 'taller' => ['Gloria', 'Marulanda Ortiz', 'gloria.marulanda@equipo.masterexpress.com.co'],
    ];

    private const array CUENTAS = [
        'colegio' => ['Marta Lucía', 'Gómez', 'marta.gomez@personas.masterexpress.com.co'], 'universidad' => ['Julián', 'Peña Arrieta', 'julian.pena@personas.masterexpress.com.co'],
        'apoyo' => ['Rosa', 'Medina Polo', 'rosa.medina@personas.masterexpress.com.co'], 'graduando' => ['Tomás', 'Ortiz Vega', 'tomas.ortiz@personas.masterexpress.com.co'],
        'colaborador' => ['Camilo', 'Herrera Zapata', 'camilo.herrera@equipo.masterexpress.com.co'],
    ];

    /** Pidió representar a su colegio y nadie le ha respondido: no puede entrar todavía. */
    private const array ASPIRANTE = ['Camila', 'Duarte Lenis', 'camila.duarte@personas.masterexpress.com.co'];

    private const array NO_APROBADA = ['Ramiro', 'Castaño Ospina', 'ramiro.castano@personas.masterexpress.com.co'];

    private const array NOMBRES = ['Valentina', 'Samuel', 'Luciana', 'Mateo', 'Salomé', 'Emiliano', 'Antonia', 'Jerónimo', 'Gabriela', 'Tomás', 'Mariana', 'Simón', 'Sara', 'Martín', 'Juliana', 'Nicolás'];

    private const array APELLIDOS = ['Ruiz Díaz', 'Peña Muñoz', 'Cárdenas Mora', 'Ortiz Vega', 'Salazar Rincón', 'Ríos Castaño', 'Guerra Pardo', 'Molina Suárez', 'Acosta Niño', 'Vargas León', 'Torres Güiza'];

    private CarbonImmutable $hoy;

    /** @var array<string, User> */
    private array $cuentas = [];

    /** @var array<string, array{id: int, revision: int}> */
    private array $paquetes = [];

    private int $inscritos = 0;

    private int $recibo = 0;

    /** Prenda => talla => identificador en el catálogo. @var array<string, array<string, int>> */
    private array $prendas = [];

    public function handle(): int
    {
        $conexion = DB::connection();
        if (! app()->environment('local') || $conexion->getDriverName() !== 'mysql' || $conexion->getConfig('host') !== '127.0.0.1'
            || in_array((int) $conexion->getConfig('port'), [3328, 3391], true) || $conexion->getDatabaseName() !== 'masterexpress_control_dev') {
            $this->error('Los datos de ejemplo solo se cargan en la base local de pruebas.');

            return self::FAILURE;
        }
        // * Los ejemplos de antes usaban otros nombres y correos: mezclarlos dejaría personas y cuentas repetidas.
        if (User::query()->whereIn('email', ['administrador@example.invalid', 'colegio@example.invalid'])->exists()) {
            $this->error('Esta base tiene los datos de ejemplo anteriores. No se agregó nada. Abre «Probar MasterExpress desde cero.cmd» para ver los nuevos.');

            return self::FAILURE;
        }
        if (Institucion::query()->where('nit', Nit::normalizar(self::NIT_COLEGIO))->exists()) {
            $this->info('Los datos de ejemplo ya estaban.');

            return self::SUCCESS;
        }
        $claves = json_decode((string) stream_get_contents(STDIN, 8192), true);
        $cuentas = [...array_keys(self::CUENTAS), ...array_keys(self::MOMENTOS), ...array_keys(self::CON_FOTOS)];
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
            DB::transaction(function () use ($claves): void {
                $ultimoAviso = (int) AvisoAGraduando::query()->max('id');
                $this->cuentasBase();
                $this->cargar($claves);
                $this->cargarMomentos($claves);
                $this->cargarFotos($claves);
                // Para la agenda serían correos por enviar: quedan como ya enviados, salvo el que muestra «No se pudo avisar».
                AvisoAGraduando::query()->where('id', '>', $ultimoAviso)->where('estado', AvisoAGraduando::PENDIENTE)->update(['estado' => AvisoAGraduando::ENVIADO, 'enviado_en' => DB::raw('sale_en')]);
                SolicitudInstitucional::query()->where('notificacion_estado', SolicitudInstitucional::AVISO_PENDIENTE)->update(['notificacion_estado' => SolicitudInstitucional::AVISO_ENVIADA]);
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
        foreach (self::EQUIPO as $clave => [, , $correo]) {
            $this->cuentas[$clave] = User::query()->where('email', $correo)->first() ?? throw new RuntimeException("Falta la cuenta {$correo}.");
        }
    }

    /** @param array<string, string> $claves */
    private function cargar(#[\SensitiveParameter] array $claves): void
    {
        $this->dia(-75);
        $colegio = $this->institucion('Colegio Monteclaro del Norte', 'colegio', self::NIT_COLEGIO, 'Medellín');
        $this->representante('colegio', $colegio, 'Secretaria académica', $claves['colegio']);
        $universidad = $this->institucion('Fundación Universitaria Brisas del Caribe', 'universidad', self::NIT_UNIVERSIDAD, 'Barranquilla', 'Sede Norte');
        $this->representante('universidad', $universidad, 'Coordinador de grados', $claves['universidad']);
        $this->api('universidad', 'mi-institucion/'.$universidad->id.'/sedes', ['nombre' => 'Sede Centro']);
        ['Sede Norte' => $norte, 'Sede Centro' => $centro] = $universidad->sedes()->pluck('id', 'nombre')->all();
        $this->representante('apoyo', $universidad, 'Apoyo de grados', $claves['apoyo'], [$centro]);
        $principal = (int) $colegio->sedes()->value('id');
        $this->paquetes();

        // Las que ya pasaron.
        $pasadaColegio = $this->graduacion('colegio', $colegio, $principal, -20, 'Auditorio del colegio', [['09:00', 14, '11 A y 11 B']], ['fotografia', 'togas', 'birretes']);
        $this->prendasDeTaller();
        $this->dia(-62);
        $pasadaUniversidad = $this->graduacion('universidad', $universidad, $norte, -8, 'Teatro Brisas del Río', [['10:00', 10, 'Enfermería y Derecho']], ['fotografia', 'togas']);
        $this->dia(-50);
        $this->listado('colegio', $colegio, $pasadaColegio, 0, ['11 A', '11 B'], 14);
        $this->listado('universidad', $universidad, $pasadaUniversidad, 0, ['Enfermería', 'Derecho'], 10);
        $this->pedirPrendas($pasadaColegio, ['Toga negra' => ['Talla S' => 4, 'Talla M' => 7, 'Talla L' => 3], 'Birrete negro' => ['' => 14]]);
        $this->dia(-32);
        $this->ventas($pasadaColegio, 7, saldadas: 5);
        $this->ventas($pasadaUniversidad, 5, saldadas: 3);
        $this->dia(-21);
        $this->gastos($pasadaColegio, [['Transporte del equipo', 'Transporte', '180000'], ['Impresión de retratos', 'Producción', '320000']], pagar: 2);
        $this->entregarPrendas($pasadaColegio, 'Marta Lucía Gómez');
        $this->dia(-19);
        // Volvió todo, con una toga dañada.
        $this->recibirPrendas($pasadaColegio, 'Talla M');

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
        $proximaNorte = $this->graduacion('universidad', $universidad, $norte, 32, 'Teatro Brisas del Río', [['10:00', 24, 'Enfermería y Derecho']], ['fotografia', 'togas']);
        $proximaCentro = $this->graduacion('universidad', $universidad, $centro, 11, 'Auditorio Centro', [['15:00', 9, 'Contaduría']], ['fotografia']);
        $this->dia(-12);
        $this->listado('colegio', $colegio, $proximaColegio, 0, ['11 A', '11 B'], 16);
        $this->listado('colegio', $colegio, $proximaColegio, 1, ['11 C'], 9, sinDocumento: 2, confirmar: false);
        $this->listado('apoyo', $universidad, $proximaCentro, 0, ['Contaduría'], 9);
        $this->listado('universidad', $universidad, $proximaNorte, 0, ['Enfermería', 'Derecho'], 8, confirmar: false);
        // Falta muy poco para esta y el trabajo va atrasado.
        $apurada = $this->graduacion('universidad', $universidad, $norte, 2, 'Auditorio de la sede', [['17:00', 10, 'Psicología']], ['fotografia', 'estolas']);
        $this->listado('universidad', $universidad, $apurada, 0, ['Psicología'], 10);
        $this->pedirPrendas($apurada, ['Estola azul' => ['' => 10], 'Toga vino tinto' => ['' => 3]]);
        $this->terminarPrendas($apurada, ['Estola azul' => 4]);
        // Lista para entregar.
        $this->pedirPrendas($proximaCentro, ['Estola azul' => ['' => 9], 'Birrete negro' => ['' => 9]]);
        $this->terminarPrendas($proximaCentro, ['Estola azul' => 9]);
        // Ya pasó y nadie ha devuelto las togas.
        $this->pedirPrendas($pasadaUniversidad, ['Toga negra' => ['Talla S' => 3, 'Talla M' => 4, 'Talla L' => 3]]);
        $this->dia(-9);
        $this->entregarPrendas($pasadaUniversidad, 'Julián Peña Arrieta');
        $this->dia(-6);
        $this->ventas($proximaColegio, 6, saldadas: 2);
        $this->ventas($proximaCentro, 4, saldadas: 1);
        $this->ventas($proximaNorte, 2, saldadas: 0);
        $this->graduando($proximaColegio, $claves['graduando']);
        $this->dia(-3);
        $this->gastos($proximaColegio, [['Alquiler de sonido', 'Logística', '250000'], ['Refrigerios del equipo', 'Alimentación', '96000']], pagar: 1);
        $this->gastos(null, [['Papelería de oficina', 'Administración', '74000']], pagar: 0);

        // Las solicitudes en cada estado.
        $enero = ['contacto_nombre' => 'Marta Lucía Gómez', 'contacto_celular' => $this->celular('colegio')];
        $rechazada = $this->solicitud('colegio', $colegio, 'graduacion', $this->pedido($principal, 28, 'Club campestre', [['11:00', 30, '11 D']], ['fotografia']));
        $this->api('administrador', 'administracion/peticiones/'.$rechazada.'/rechazo', ['operation_id' => $this->uuid(), 'motivo' => 'Ese día ya tenemos otra graduación. ¿Les sirve la semana siguiente?']);
        $this->dia(-1);
        // Un pedido que Taller todavía no ha visto. De la talla L no alcanzan las guardadas.
        $this->pedirPrendas($proximaColegio, ['Toga negra' => ['Talla S' => 4, 'Talla M' => 5, 'Talla L' => 7], 'Birrete negro' => ['' => 16], 'Estola azul' => ['' => 16]], visto: false);
        $this->solicitud('colegio', $colegio, 'graduacion', $this->pedido($principal, 60, 'Coliseo municipal', [['08:00', 40, '11 A'], ['11:00', 38, '11 B', ['togas', 'birretes']]], ['fotografia', 'togas'], $enero));
        $retirada = $this->solicitud('colegio', $colegio, 'graduacion', $this->pedido($principal, 52, 'Biblioteca del colegio', [['10:00', 15, '11 C']], ['fotografia']));
        $this->api('colegio', "mi-institucion/{$colegio->id}/solicitudes/{$retirada}/retiro", []);
        $falta = $this->solicitud('universidad', $universidad, 'graduacion', $this->pedido($norte, 75, null, [[null, 55, 'Arquitectura']], ['fotografia', 'otro'], ['servicio_otro' => 'Transmisión en vivo']));
        $this->api('administrador', 'administracion/peticiones/'.$falta.'/pregunta', ['operation_id' => $this->uuid(), 'texto' => '¿A qué hora sería la ceremonia?']);
        $this->solicitud('universidad', $universidad, 'graduacion', $this->pedido($centro, 90, null, [[null, 30, null]], []), borrador: true);
        $this->solicitud('colegio', $colegio, 'consulta', ['mensaje' => '¿Las estolas pueden llevar el escudo del colegio?']);
        $detalle = $this->api('universidad', "mi-institucion/{$universidad->id}/graduaciones/{$proximaNorte}")['data'];
        $this->solicitud('universidad', $universidad, 'cambio', ['evento_id' => $proximaNorte, 'evento_revision' => $detalle['revision'], 'fecha' => FechasDeCeremonia::siguiente(FechasDeCeremonia::cerca($this->hoy, 32))->toDateString(), 'mensaje' => 'El teatro solo está libre ese día.']);
        // Un documento conocido con otro nombre lo revisa Master Express.
        $this->subir('colegio', $colegio, $this->ceremonia($proximaColegio, 1), [['posicion' => 1, 'nombres' => 'Andrea', 'apellidos' => 'Quintero Paz', 'tipo_documento' => 'TI', 'numero_documento' => $this->documento(1), 'programa' => '11 C']]);
        $registro = $this->registroDeInstitucion('rechazada', self::NO_APROBADA, $claves['colaborador'], 'Gimnasio Loma Verde', self::NIT_NO_APROBADO, 'Coordinador', 'Pereira');
        app(DecidirSolicitudInstitucional::class)->rechazar($this->cuentas['administrador'], $registro, 'El colegio confirmó por teléfono que otra persona es la encargada de los grados.');
        $this->registroDeInstitucion('aspirante', self::ASPIRANTE, $claves['colaborador'], 'Liceo Aurora del Valle', self::NIT_REGISTRO, 'Rectora', 'Cali');
        $this->cuenta('colaborador', self::CUENTAS['colaborador'], $claves['colaborador'], ['colaborador']);
        // El colaborador ve a los graduandos que registra con su cuenta.
        foreach (['Elena Bedoya Lara', 'Óscar Prieto Mejía', 'Daniela Cano Uribe', 'Felipe Arango Soto', 'Lorena Mesa Gil'] as $indice => $nombre) {
            $this->api('colaborador', 'graduandos', ['operation_id' => $this->uuid(), 'nombre_completo' => $nombre, 'telefono' => $this->celular($nombre), 'tipo_documento' => 'CC', 'numero_documento' => (string) (1995208346 + 7919 * $indice)]);
        }
    }

    /** Una persona pide la cuenta de su institución, como en el registro público. @param array{0: string, 1: string, 2: string} $persona */
    private function registroDeInstitucion(string $clave, array $persona, #[\SensitiveParameter] string $contrasena, string $colegio, string $nit, string $cargo, string $ciudad): int
    {
        return app(RegistrarSolicitudInstitucional::class)->representar($this->cuenta($clave, $persona, $contrasena, []), [
            'tipo' => 'colegio', 'razon_social' => $colegio, 'nit' => Nit::normalizar($nit), 'sede' => 'Principal', 'representante' => $persona[0].' '.$persona[1],
            'telefono' => $this->celular($clave), 'cargo' => $cargo, 'ciudad' => $ciudad,
        ])->id;
    }

    private function dia(int $dias, string $hora = '10:00'): void
    {
        Carbon::setTestNow($this->hoy->addDays($dias)->setTimeFromTimeString($hora));
    }

    private function fecha(int $dias): string
    {
        return $this->hoy->addDays($dias)->toDateString();
    }

    private function diaDeCeremonia(int $dias): string
    {
        return FechasDeCeremonia::cerca($this->hoy, $dias)->toDateString();
    }

    /** Fuera de los números que se han expedido: no es de nadie. */
    private function documento(int $numero): string
    {
        return (string) (1990314207 + 7919 * $numero);
    }

    /** El mismo para la misma persona, con un prefijo que no se ha asignado a ningún operador. */
    private function celular(string $de): string
    {
        return '340'.str_pad((string) (crc32($de) % 10000000), 7, '0', STR_PAD_LEFT);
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

    /** @param array{0: string, 1: string, 2: string} $persona @param list<string> $roles */
    private function cuenta(string $clave, array $persona, #[\SensitiveParameter] string $contrasena, array $roles): User
    {
        [$nombres, $apellidos, $correo] = $persona;
        $usuario = new User(['email' => $correo, 'password' => $contrasena]);
        $usuario->asignarNombreInterno(['nombres' => $nombres, 'apellidos' => $apellidos], 'cuenta');
        $usuario->forceFill(['email_verified_at' => now()])->saveOrFail();
        $usuario->roles()->attach(Rol::query()->whereIn('codigo', $roles)->pluck('id'));

        return $this->cuentas[$clave] = $usuario->refresh();
    }

    private function institucion(string $nombre, string $tipo, string $nit, string $ciudad, string $sede = 'Principal'): Institucion
    {
        $id = $this->api('administrador', 'administracion/instituciones', compact('nombre', 'tipo', 'nit', 'ciudad', 'sede') + ['operation_id' => $this->uuid(), 'contacto_nombre' => 'Secretaría', 'contacto_dato' => $this->celular($nombre)])['data']['id'];

        return Institucion::query()->findOrFail($id);
    }

    /** Invita y activa: la contraseña la pone la persona con el enlace, igual que en la aplicación. @param list<int> $sedes */
    private function representante(string $clave, Institucion $institucion, string $cargo, #[\SensitiveParameter] string $contrasena, array $sedes = []): void
    {
        [$nombres, $apellidos, $correo] = self::CUENTAS[$clave];
        $this->api('administrador', "administracion/instituciones/{$institucion->id}/invitaciones",
            ['representante' => $nombres.' '.$apellidos, 'cargo' => $cargo, 'email' => $correo, 'nivel' => $sedes === [] ? 'principal' : 'apoyo', 'sedes' => $sedes]);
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
            'sede_id' => $sede, 'fecha' => $this->diaDeCeremonia($dias), 'lugar' => $lugar, 'servicios' => $servicios, 'servicio_otro' => null,
            'contacto_nombre' => 'Secretaría de grados', 'contacto_celular' => $this->celular('sede'.$sede), 'observaciones' => null,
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
            'sede_id' => $sede, 'fecha' => $this->diaDeCeremonia($dias), 'lugar' => $lugar, 'numero_ceremonias' => count($ceremonias),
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
            $numero = ++$this->inscritos;
            $filas[] = ['posicion' => $i + 2, 'nombres' => self::NOMBRES[$numero % count(self::NOMBRES)], 'apellidos' => self::APELLIDOS[$numero % count(self::APELLIDOS)], 'programa' => $programas[$i % count($programas)]]
                + ($i < $sinDocumento ? [] : ['tipo_documento' => $institucion->tipo === 'colegio' ? 'TI' : 'CC', 'numero_documento' => $this->documento($numero)]);
        }
        $this->subir($quien, $institucion, $this->ceremonia($evento, $indice), $filas);
        if ($confirmar) {
            $huella = $this->api($quien, "mi-institucion/{$institucion->id}/graduaciones/{$evento}")['data']['listado']['huella'];
            $this->api($quien, "mi-institucion/{$institucion->id}/graduaciones/{$evento}/confirmacion", ['huella' => $huella, 'operation_id' => $this->uuid()]);
        }
    }

    private function paquetes(): void
    {
        foreach (['basico' => ['PQ-BASICO', 'Recuerdo básico', 'Un retrato impreso de la ceremonia.', 120000, ['Retrato impreso']], 'clasico' => ['PQ-CLASICO', 'Clásico con marco', 'El retrato impreso, listo para colgar.', 210000, ['Retrato impreso', 'Marco de madera']],
            'familiar' => ['PQ-FAMILIAR', 'Familiar con álbum', 'El retrato impreso y el álbum para la familia.', 340000, ['Retrato impreso', 'Álbum de la ceremonia']]] as $clave => [$referencia, $nombre, $descripcion, $precio, $productos]) {
            $this->api('administrador', 'administracion/paquetes', ['referencia' => $referencia, 'nombre' => $nombre, 'descripcion' => $descripcion, 'precio' => $precio,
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
                $abono = $this->api('vendedor', "comercial/ventas/{$venta}/abonos", ['operation_id' => $this->uuid(), 'importe_cop' => (string) $importe, 'serie' => 'A',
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

    /** Las prendas y cuántas hay, como las agrega Administración. */
    private function prendasDeTaller(): void
    {
        $bodega = (int) $this->api('administrador', 'administracion/taller/ubicaciones', ['nombre' => 'Bodega principal'])['id'];
        foreach ([['Toga negra', 'presta', ['Talla S' => 12, 'Talla M' => 20, 'Talla L' => 8]], ['Birrete negro', 'presta', ['' => 50]],
            ['Estola azul', 'hace', ['' => 0]], ['Toga vino tinto', 'hace', ['' => 0]]] as [$nombre, $clase, $tallas]) {
            $this->api('administrador', 'administracion/taller/prendas', ['intencion' => $this->uuid(), 'nombre' => $nombre, 'clase' => $clase, 'ubicacion_id' => $bodega,
                'tallas' => array_map(fn (string $talla, int $cantidad): array => ['talla' => $talla === '' ? null : $talla, 'cantidad' => $cantidad], array_keys($tallas), $tallas)]);
            foreach (DB::table('articulos_taller')->where('nombre', $nombre)->get(['id', 'variante']) as $articulo) {
                $this->prendas[$nombre][(string) $articulo->variante] = (int) $articulo->id;
            }
        }
    }

    /** Administración pide las prendas con sus nombres, y Taller mira el pedido. @param array<string, array<string, int>> $pedido */
    private function pedirPrendas(int $evento, array $pedido, bool $visto = true): void
    {
        $ceremonia = $this->ceremonia($evento);
        $detalle = $this->api('administrador', "administracion/taller/pedidos/{$ceremonia}");
        $personas = array_column(array_filter($detalle['personas'], fn (array $persona): bool => $persona['impedimento'] === null), 'registro_id');
        $prendas = [];
        foreach ($pedido as $nombre => $tallas) {
            $quedan = $personas;
            foreach ($tallas as $talla => $cantidad) {
                $prendas[] = ['articulo_id' => $this->prendas[$nombre][$talla], 'cantidad' => $cantidad, 'registros' => array_splice($quedan, 0, $cantidad)];
            }
        }
        $this->api('administrador', "administracion/taller/pedidos/{$ceremonia}", ['intencion' => $this->uuid(), 'revision' => 0, 'prendas' => $prendas]);
        if ($visto) {
            $this->api('taller', "taller/pedidos/{$ceremonia}/visto", ['intencion' => $this->uuid(), 'visto' => $this->enTaller($ceremonia)['aviso']['visto']]);
        }
    }

    /** @param array<string, int> $hechas */
    private function terminarPrendas(int $evento, array $hechas): void
    {
        foreach ($this->enTaller($this->ceremonia($evento))['prendas'] as $prenda) {
            if (isset($hechas[$prenda['nombre']])) {
                $this->api('taller', "taller/pedidos/renglones/{$prenda['renglon_id']}/terminadas", ['intencion' => $this->uuid(), 'revision' => $prenda['revision'], 'hechas' => $hechas[$prenda['nombre']]]);
            }
        }
    }

    private function entregarPrendas(int $evento, string $recibe): void
    {
        $ceremonia = $this->ceremonia($evento);
        $this->api('taller', "taller/pedidos/{$ceremonia}/entrega", ['intencion' => $this->uuid(), 'recibe' => $recibe, 'prendas' => array_map(
            fn (array $prenda): array => ['renglon_id' => $prenda['renglon_id'], 'revision' => $prenda['revision'], 'cantidad' => $prenda['entregables']], $this->enTaller($ceremonia)['prendas'])]);
    }

    /** Vuelven todas: una, de la talla indicada, dañada. */
    private function recibirPrendas(int $evento, string $tallaDanada): void
    {
        $ceremonia = $this->ceremonia($evento);
        $this->api('taller', "taller/pedidos/{$ceremonia}/recepcion", ['intencion' => $this->uuid(), 'prendas' => array_map(function (array $prenda) use ($tallaDanada): array {
            $danadas = $prenda['talla'] === $tallaDanada ? 1 : 0;

            return ['renglon_id' => $prenda['renglon_id'], 'faltaban' => $prenda['por_volver'], 'bien' => $prenda['por_volver'] - $danadas, 'danadas' => $danadas, 'perdidas' => 0];
        }, $this->enTaller($ceremonia)['prendas'])]);
    }

    /** Una ceremonia como la ve Taller, con las cifras del servidor. @return array<string, mixed> */
    private function enTaller(int $ceremonia): array
    {
        return collect($this->api('taller', 'taller/tablero')['data'])->firstWhere('ceremonia_id', $ceremonia) ?? throw new RuntimeException('Taller no ve un pedido de ejemplo.');
    }

    /** Une la cuenta con el primer inscrito de la próxima graduación, que ya tiene una compra. */
    private function graduando(int $evento, #[\SensitiveParameter] string $contrasena): void
    {
        $persona = DB::table('registros')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')->where('ceremonia_id', $this->ceremonia($evento))->orderBy('registros.id')->first(['graduandos.id', 'nombres', 'apellidos']);
        if ([$persona->nombres, $persona->apellidos] !== array_slice(self::CUENTAS['graduando'], 0, 2)) {
            throw new RuntimeException("La cuenta «graduando» es de otra persona: {$persona->nombres} {$persona->apellidos}.");
        }
        $cuenta = $this->cuenta('graduando', self::CUENTAS['graduando'], $contrasena, ['graduando']);
        $this->api('administrador', 'administracion/vinculos-graduandos', ['graduando_id' => $persona->id, 'cuenta_id' => $cuenta->id]);
    }
}
