<?php

namespace App\Console\Commands\Concerns;

use App\Actions\VincularGraduando;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\MedioDePago;
use App\Models\User;
use App\Servicios\ArchivosPrivados;
use App\Servicios\AutorizacionDeDatos;
use Illuminate\Support\Facades\DB;

/** Una cuenta de graduando por cada momento del portal, para ver cada pantalla sin tener que prepararla. */
trait MomentosDelGraduando
{
    /** Clave de la cuenta => [nombres, apellidos, documento]. El correo es «graduando-clave». */
    private const array MOMENTOS = [
        'sin-unir' => ['Sara', 'Lozano Ficticia', '1988000001'], 'en-revision' => ['Mateo', 'Barrios Ficticio', '1988000002'], 'por-venir' => ['Valentina', 'Soto Ficticia', '1988000003'],
        'cambio-hora' => ['Samuel', 'Ibarra Ficticio', '1988000004'], 'realizada' => ['Luciana', 'Pardo Ficticia', '1988000005'], 'cancelada' => ['Tomás', 'Vélez Ficticio', '1988000006'],
        'en-verificacion' => ['Mariana', 'Duque Ficticia', '1988000007'], 'falta-dato' => ['Simón', 'Cárdenas Ficticio', '1988000008'], 'pedido-abierto' => ['Juliana', 'Marín Ficticia', '1988000009'],
    ];

    private const string NIT_MOMENTOS = '901000044-2';

    private int $reciboDeMomento = 0;

    private function faltanMomentos(): bool
    {
        return User::query()->where('email', 'graduando-sin-unir@example.invalid')->doesntExist();
    }

    /** @param array<string, string> $claves */
    private function cargarMomentos(#[\SensitiveParameter] array $claves): void
    {
        $this->dia(-40);
        $robles = $this->institucion('Colegio Los Robles', 'colegio', self::NIT_MOMENTOS, 'Barranquilla');
        ['completo' => $completo, 'fotos' => $fotos] = $this->paquetesDelPortal();
        $porVenir = $this->ceremoniaDe($robles, 21, 'Auditorio Central');
        $conCambio = $this->ceremoniaDe($robles, 28, 'Teatro del colegio');
        $realizada = $this->ceremoniaDe($robles, -15, 'Auditorio Central');
        $cancelada = $this->ceremoniaDe($robles, 35, 'Salón Múltiple');

        $this->dia(-30);
        $registros = [];
        foreach (['por-venir' => $porVenir, 'en-verificacion' => $porVenir, 'falta-dato' => $porVenir, 'pedido-abierto' => $porVenir, 'cambio-hora' => $conCambio, 'realizada' => $realizada, 'cancelada' => $cancelada] as $momento => $evento) {
            $registros[$momento] = $this->inscribirMomento($momento, $evento);
        }
        // En el listado tiene otro correo: por eso no se une sola y Administración la compara.
        $this->inscribirMomento('en-revision', $porVenir, 'correo.anterior@example.invalid');
        foreach ([$porVenir, $conCambio, $realizada, $cancelada] as $evento) {
            $this->api('administrador', 'comercial/asignaciones/ceremonias', ['ceremonia_id' => $evento->ceremonias[0]->id, 'cambios' => [['vendedor_id' => $this->cuentas['vendedor']->id, 'asignar' => true]]]);
        }
        foreach (array_keys(self::MOMENTOS) as $momento) {
            $this->cuentaDeMomento($momento, $claves[$momento]);
        }

        $this->dia(-24);
        $ventas = [];
        foreach (['por-venir' => [100000, 60000], 'cambio-hora' => [240000], 'realizada' => [120000, 120000], 'cancelada' => [100000], 'en-verificacion' => [80000], 'falta-dato' => [60000]] as $momento => $abonos) {
            $ventas[$momento] = $this->venderMomento($registros[$momento], $completo, $abonos);
        }

        $this->dia(-3);
        $this->api('momento-cambio-hora', 'mi-graduacion'); // La vio con la hora de antes.
        $this->api('administrador', 'eventos/'.$conCambio->id, ['revision' => $this->revision($conCambio->id), 'ceremonias' => [['id' => $conCambio->ceremonias[0]->id, 'nombre' => $conCambio->ceremonias[0]->nombre, 'hora' => '11:00']]]);
        $this->api('administrador', 'eventos/'.$cancelada->id.'/cancelacion', ['revision' => $this->revision($cancelada->id), 'operation_id' => $this->uuid()]);

        $this->medioDePagoDeEjemplo();
        $this->api('momento-en-revision', 'mi-graduacion/busqueda', ['institucion' => 'Los Robles', 'ciudad' => 'Barranquilla', 'programa' => '11 B', 'tipo_documento' => 'tarjeta_identidad', 'numero_documento' => self::MOMENTOS['en-revision'][2]]);
        $this->dia(-1);
        $this->avisarPago('en-verificacion', $ventas['en-verificacion'], '160000', 'EJ 7001 2288', 'transferencia');
        $falta = $this->avisarPago('falta-dato', $ventas['falta-dato'], '90000', 'EJ 7001 2299', 'consignacion');
        $this->api('finanzas', "comercial/pagos-reportados/{$falta}/respuesta", ['respuesta' => 'falta_dato', 'revision' => 1, 'operation_id' => $this->uuid(), 'motivo' => 'El número del comprobante no aparece en el banco. Revísalo y escríbelo otra vez.']);
        $this->api('momento-pedido-abierto', 'mi-graduacion/pedidos', ['registro_id' => $registros['pedido-abierto'], 'operation_id' => $this->uuid()] + $fotos);
    }

    /** @return array{completo: array{paquete_id: int, revision: int}, fotos: array{paquete_id: int, revision: int}} */
    private function paquetesDelPortal(): array
    {
        $creados = [];
        foreach ([
            'completo' => ['EJ-COMPLETO', 'Recuerdo completo', 240000, 10, 2, false, [['Toga', 1], ['Estola', 1]]], 'fotos' => ['EJ-FOTOS', 'Diez fotos digitales', 120000, 10, 0, true, []],
            'retrato' => ['EJ-RETRATO', 'Retrato impreso', 60000, 0, 2, true, []], 'album' => ['EJ-ALBUM', 'Álbum familiar', 180000, 20, 5, true, [['Álbum de la ceremonia', 1]]],
        ] as $clave => [$referencia, $nombre, $precio, $digitales, $impresas, $portal, $productos]) {
            $fila = $this->api('administrador', 'administracion/paquetes', ['referencia' => $referencia, 'nombre' => $nombre, 'descripcion' => null, 'precio' => $precio, 'fotos_digitales' => $digitales, 'fotos_impresas' => $impresas, 'vende_portal' => $portal,
                'componentes' => array_map(fn (array $uno): array => ['tipo' => 'producto', 'nombre' => $uno[0], 'cantidad' => $uno[1]], $productos)])['data'];
            $creados[$clave] = ['paquete_id' => (int) $fila['id'], 'revision' => (int) $fila['revision']];
        }

        return $creados;
    }

    private function ceremoniaDe(Institucion $institucion, int $dias, string $lugar): Evento
    {
        $id = $this->api('administrador', 'eventos', ['institucion_id' => $institucion->id, 'sede_id' => $institucion->sedes()->value('id'), 'fecha' => $this->fecha($dias), 'lugar' => $lugar, 'numero_ceremonias' => 1, 'operation_id' => $this->uuid(),
            'ceremonias' => [['nombre' => 'Promoción '.substr($this->fecha($dias), 0, 4).', once B', 'hora' => '09:00', 'graduandos_previstos' => 30, 'programas_previstos' => '11 B', 'responsable' => 'Equipo de ceremonias']]])['data']['id'];

        return Evento::query()->with('ceremonias')->findOrFail($id);
    }

    private function inscribirMomento(string $momento, Evento $evento, ?string $correo = null): int
    {
        [$nombres, $apellidos, $documento] = self::MOMENTOS[$momento];
        $persona = $this->api('administrador', 'graduandos', ['operation_id' => $this->uuid(), 'nombre_completo' => $nombres.' '.$apellidos, 'tipo_documento' => 'TI', 'numero_documento' => $documento,
            'correo' => $correo ?? 'graduando-'.$momento.'@example.invalid', 'telefono' => '30055503'.substr($documento, -2)])['data']['id'];

        return (int) $this->api('administrador', 'ceremonias/'.$evento->ceremonias[0]->id.'/registros', ['operation_id' => $this->uuid(), 'evento_id' => $evento->id, 'graduando_id' => $persona, 'programa_academico' => '11 B'])['data']['id'];
    }

    /** La cuenta nace como en el registro. Al autorizar se une sola si coinciden documento y correo. */
    private function cuentaDeMomento(string $momento, #[\SensitiveParameter] string $contrasena): void
    {
        [$nombres, $apellidos, $documento] = self::MOMENTOS[$momento];
        $cuenta = $this->cuenta('graduando-'.$momento, $nombres, $apellidos, $contrasena, ['graduando']);
        $cuenta->forceFill(['telefono' => '30055503'.substr($documento, -2), 'tipo_documento' => 'tarjeta_identidad', 'numero_documento' => $documento])->saveOrFail();
        $this->cuentas['momento-'.$momento] = $cuenta;
        $this->api('momento-'.$momento, 'mi-graduacion/autorizacion', ['mayor_de_edad' => false, 'acudiente_nombre' => 'Rosa '.$apellidos, 'acudiente_celular' => '3005550399', 'autoriza_datos' => true, 'version_autorizacion' => AutorizacionDeDatos::VERSION]);
        // * La aplicación la une al confirmarse la transacción, y aquí toda la carga es una sola.
        app(VincularGraduando::class)->automatica($cuenta->id);
    }

    /** @param array{paquete_id: int, revision: int} $paquete @param list<int> $abonos */
    private function venderMomento(int $registro, array $paquete, array $abonos): string
    {
        $venta = $this->api('vendedor', 'comercial/ventas', ['operation_id' => $this->uuid(), 'registro_id' => $registro, 'paquete_id' => $paquete['paquete_id'], 'revision_paquete' => $paquete['revision']])['venta_id'];
        foreach ($abonos as $indice => $importe) {
            $abono = $this->api('vendedor', "comercial/ventas/{$venta}/abonos", ['operation_id' => $this->uuid(), 'importe_cop' => (string) $importe, 'serie' => 'MOMENTOS',
                'referencia_fisica' => str_pad((string) ++$this->reciboDeMomento, 5, '0', STR_PAD_LEFT), 'medio' => ['Efectivo', 'Transferencia'][$indice % 2]])['abono_id'];
            $this->api('finanzas', "comercial/ventas/{$venta}/abonos/{$abono}/confirmacion", ['operation_id' => $this->uuid()]);
        }

        return $venta;
    }

    private function avisarPago(string $momento, string $venta, string $valor, string $comprobante, string $medio): int
    {
        return (int) $this->api('momento-'.$momento, 'mi-graduacion/reportes', ['venta_id' => $venta, 'valor' => $valor, 'medio' => $medio, 'comprobante' => $comprobante, 'quien_pago' => 'Rosa '.self::MOMENTOS[$momento][1],
            'fecha_pago' => $this->fecha(-1), 'operation_id' => $this->uuid()])['data']['id'];
    }

    /** Solo si nadie ha puesto uno. Una cuenta inventada y un dibujo que lo dice: no reciben dinero. */
    private function medioDePagoDeEjemplo(): void
    {
        if (MedioDePago::query()->exists()) {
            return;
        }
        $imagen = imagecreatetruecolor(420, 420);
        [$blanco, $negro] = [imagecolorallocate($imagen, 255, 255, 255), imagecolorallocate($imagen, 22, 24, 29)];
        imagefill($imagen, 0, 0, $blanco);
        mt_srand(7);
        for ($fila = 0; $fila < 25; $fila++) {
            for ($columna = 0; $columna < 25; $columna++) {
                if (mt_rand(0, 1) === 1 && abs($fila - 12) > 2) {
                    imagefilledrectangle($imagen, 22 + $columna * 15, 22 + $fila * 15, 36 + $columna * 15, 36 + $fila * 15, $negro);
                }
            }
        }
        mt_srand();
        imagestring($imagen, 5, 78, 202, 'EJEMPLO. NO RECIBE DINERO', $negro);
        ob_start();
        imagepng($imagen);
        $archivo = ArchivosPrivados::guardarImagen(base64_encode((string) ob_get_clean()), 'medios-de-pago', 'imagen');
        DB::afterRollBack(fn () => ArchivosPrivados::borrar($archivo));
        (new MedioDePago)->forceFill(['tipo' => MedioDePago::CUENTA, 'activo' => true, 'banco' => 'Banco de Ejemplo', 'tipo_cuenta' => 'ahorros', 'numero' => '000-000000-00', 'titular' => 'Master Express (ejemplo)',
            'qr_archivo' => $archivo, 'actor_id' => $this->cuentas['administrador']->id])->saveOrFail();
    }
}
