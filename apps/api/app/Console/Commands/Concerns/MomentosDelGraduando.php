<?php

namespace App\Console\Commands\Concerns;

use App\Actions\VincularGraduando;
use App\Models\Evento;
use App\Models\Institucion;
use App\Models\MedioDePago;
use App\Servicios\ArchivosPrivados;
use App\Servicios\AutorizacionDeDatos;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Una cuenta de graduando por cada momento del portal, para ver cada pantalla sin tener que prepararla. */
trait MomentosDelGraduando
{
    /** Clave de la cuenta => [nombres, apellidos, documento, correo, acudiente]. */
    private const array MOMENTOS = [
        'sin-unir' => ['Sara', 'Lozano Barrera', '1988214307', 'sara.lozano@personas.masterexpress.com.co', 'Claudia Barrera Ruiz'],
        'en-revision' => ['Mateo', 'Barrios Consuegra', '1988230145', 'mateo.barrios@personas.masterexpress.com.co', 'Liliana Consuegra Díaz'],
        'por-venir' => ['Valentina', 'Soto Mercado', '1988246813', 'valentina.soto@personas.masterexpress.com.co', 'Diana Mercado Payares'],
        'cambio-hora' => ['Samuel', 'Ibarra Cantillo', '1988251962', 'samuel.ibarra@personas.masterexpress.com.co', 'Jorge Ibarra Meza'],
        'realizada' => ['Luciana', 'Pardo Escorcia', '1988263478', 'luciana.pardo@personas.masterexpress.com.co', 'Martha Escorcia León'],
        'cancelada' => ['Tomás', 'Vélez Orozco', '1988277031', 'tomas.velez@personas.masterexpress.com.co', 'Andrés Vélez Parra'],
        'en-verificacion' => ['Mariana', 'Duque Ariza', '1988285694', 'mariana.duque@personas.masterexpress.com.co', 'Sandra Ariza Niebles'],
        'falta-dato' => ['Simón', 'Cárdenas Pacheco', '1988291350', 'simon.cardenas@personas.masterexpress.com.co', 'Hernán Cárdenas Gil'],
        'pedido-abierto' => ['Juliana', 'Marín Insignares', '1988304726', 'juliana.marin@personas.masterexpress.com.co', 'Beatriz Insignares Roa'],
        'falta-mitad' => ['Emilio', 'Rincón Donado', '1988318259', 'emilio.rincon@personas.masterexpress.com.co', 'Patricia Donado Vega'],
    ];

    private const string NIT_MOMENTOS = '901000044-2';

    private int $reciboDeMomento = 0;

    private string $serieDeMomento = 'B';

    /** @return array{0: string, 1: string, 2: string, 3: string, 4: string} */
    private function persona(string $momento): array
    {
        return (self::MOMENTOS + self::CON_FOTOS)[$momento];
    }

    /** Pidió un paquete en el portal y al banco llegó menos de la mitad: el siguiente pago parte de lo que falta. */
    private function pagoAMedias(int $registro, array $paquete): void
    {
        $pedido = $this->api('momento-falta-mitad', 'mi-graduacion/pedidos', ['registro_id' => $registro, 'operation_id' => $this->uuid()] + $paquete)['data']['id'];
        $reporte = $this->avisarPago('falta-mitad', ['pedido_id' => $pedido], '90000', '7001 2266', 'transferencia');
        $this->api('finanzas', "comercial/pagos-reportados/{$reporte}/respuesta", ['respuesta' => 'llego', 'revision' => 1, 'operation_id' => $this->uuid(), 'valor' => '60000', 'visto_en_cuenta' => true]);
    }

    /** @param array<string, string> $claves */
    private function cargarMomentos(#[\SensitiveParameter] array $claves): void
    {
        $this->dia(-40);
        $campestre = $this->institucion('Colegio Campestre Altos de Miraflores', 'colegio', self::NIT_MOMENTOS, 'Barranquilla');
        ['completo' => $completo, 'fotos' => $fotos, 'album' => $album] = $this->paquetesDelPortal();
        $porVenir = $this->ceremoniaDe($campestre, 21, 'Auditorio Central');
        $conCambio = $this->ceremoniaDe($campestre, 28, 'Teatro del colegio');
        $realizada = $this->ceremoniaDe($campestre, -15, 'Auditorio Central');
        $cancelada = $this->ceremoniaDe($campestre, 35, 'Salón Múltiple');

        $this->dia(-30);
        $registros = [];
        foreach (['por-venir' => $porVenir, 'en-verificacion' => $porVenir, 'falta-dato' => $porVenir, 'pedido-abierto' => $porVenir, 'falta-mitad' => $porVenir, 'cambio-hora' => $conCambio, 'realizada' => $realizada, 'cancelada' => $cancelada] as $momento => $evento) {
            $registros[$momento] = $this->inscribirMomento($momento, $evento);
        }
        // En el listado tiene otro correo: por eso no se une sola y Administración la compara.
        $this->inscribirMomento('en-revision', $porVenir, 'mateo.barrios.colegio@personas.masterexpress.com.co');
        foreach ([$porVenir, $conCambio, $realizada, $cancelada] as $evento) {
            $this->api('administrador', 'comercial/asignaciones/ceremonias', ['ceremonia_id' => $evento->ceremonias[0]->id, 'cambios' => [['vendedor_id' => $this->cuentas['vendedor']->id, 'asignar' => true]]]);
        }
        foreach (array_keys(self::MOMENTOS) as $momento) {
            $this->cuentaDeMomento($momento, $claves[$momento]);
        }

        $this->dia(-24);
        $ventas = [];
        foreach (['por-venir' => [120000], 'cambio-hora' => [240000], 'realizada' => [120000, 120000], 'cancelada' => [120000], 'en-verificacion' => [120000], 'falta-dato' => [120000]] as $momento => $abonos) {
            $ventas[$momento] = $this->venderMomento($registros[$momento], $completo, $abonos);
        }

        $this->dia(-3);
        $this->api('momento-cambio-hora', 'mi-graduacion'); // La vio con la hora de antes.
        $this->api('administrador', 'eventos/'.$conCambio->id, ['revision' => $this->revision($conCambio->id), 'ceremonias' => [['id' => $conCambio->ceremonias[0]->id, 'nombre' => $conCambio->ceremonias[0]->nombre, 'hora' => '11:00']]]);
        $this->api('administrador', 'eventos/'.$cancelada->id.'/cancelacion', ['revision' => $this->revision($cancelada->id), 'operation_id' => $this->uuid()]);

        $this->medioDePagoEnCeros();
        $this->api('momento-en-revision', 'mi-graduacion/busqueda', ['institucion' => 'Altos de Miraflores', 'ciudad' => 'Barranquilla', 'programa' => '11 B', 'tipo_documento' => 'tarjeta_identidad', 'numero_documento' => self::MOMENTOS['en-revision'][2]]);
        $this->dia(-1);
        $this->avisarPago('en-verificacion', ['venta_id' => $ventas['en-verificacion']], '120000', '7001 2288', 'transferencia');
        $falta = $this->avisarPago('falta-dato', ['venta_id' => $ventas['falta-dato']], '120000', '7001 2299', 'consignacion', pdf: true);
        $this->api('finanzas', "comercial/pagos-reportados/{$falta}/respuesta", ['respuesta' => 'falta_dato', 'revision' => 1, 'operation_id' => $this->uuid(), 'motivo' => 'El número del comprobante no aparece en el banco. Revísalo y escríbelo otra vez.']);
        $this->api('momento-pedido-abierto', 'mi-graduacion/pedidos', ['registro_id' => $registros['pedido-abierto'], 'operation_id' => $this->uuid()] + $fotos);
        $this->pagoAMedias($registros['falta-mitad'], $album);
    }

    /** @return array{completo: array{paquete_id: int, revision: int}, fotos: array{paquete_id: int, revision: int}} */
    private function paquetesDelPortal(): array
    {
        $creados = [];
        foreach ([
            'completo' => ['PQ-COMPLETO', 'Recuerdo completo', 'Fotos digitales e impresas, con toga y estola para la ceremonia.', 240000, 10, 2, false, [['Toga', 1], ['Estola', 1]]], 'fotos' => ['PQ-FOTOS', 'Diez fotos digitales', 'Diez fotos de la ceremonia para descargar.', 120000, 10, 0, true, []],
            'retrato' => ['PQ-RETRATO', 'Retrato impreso', 'Dos retratos impresos, con envío a la casa.', 60000, 0, 2, true, []], 'album' => ['PQ-ALBUM', 'Álbum familiar', 'Veinte fotos digitales, cinco impresas y el álbum de la ceremonia.', 180000, 20, 5, true, [['Álbum de la ceremonia', 1]]],
        ] as $clave => [$referencia, $nombre, $descripcion, $precio, $digitales, $impresas, $portal, $productos]) {
            $fila = $this->api('administrador', 'administracion/paquetes', ['referencia' => $referencia, 'nombre' => $nombre, 'descripcion' => $descripcion, 'precio' => $precio, 'fotos_digitales' => $digitales, 'fotos_impresas' => $impresas, 'vende_portal' => $portal,
                'componentes' => array_map(fn (array $uno): array => ['tipo' => 'producto', 'nombre' => $uno[0], 'cantidad' => $uno[1]], $productos)])['data'];
            $creados[$clave] = ['paquete_id' => (int) $fila['id'], 'revision' => (int) $fila['revision']];
        }

        return $creados;
    }

    private function ceremoniaDe(Institucion $institucion, int $dias, string $lugar): Evento
    {
        $id = $this->api('administrador', 'eventos', ['institucion_id' => $institucion->id, 'sede_id' => $institucion->sedes()->value('id'), 'fecha' => $this->diaDeCeremonia($dias), 'lugar' => $lugar, 'numero_ceremonias' => 1, 'operation_id' => $this->uuid(),
            'ceremonias' => [['nombre' => 'Promoción '.substr($this->diaDeCeremonia($dias), 0, 4).', once B', 'hora' => '09:00', 'graduandos_previstos' => 30, 'programas_previstos' => '11 B', 'responsable' => 'Equipo de ceremonias']]])['data']['id'];

        return Evento::query()->with('ceremonias')->findOrFail($id);
    }

    private function inscribirMomento(string $momento, Evento $evento, ?string $correo = null): int
    {
        [$nombres, $apellidos, $documento, $propio] = $this->persona($momento);
        $persona = $this->api('administrador', 'graduandos', ['operation_id' => $this->uuid(), 'nombre_completo' => $nombres.' '.$apellidos, 'tipo_documento' => 'TI', 'numero_documento' => $documento,
            'correo' => $correo ?? $propio, 'telefono' => $this->celular($documento)])['data']['id'];

        return (int) $this->api('administrador', 'ceremonias/'.$evento->ceremonias[0]->id.'/registros', ['operation_id' => $this->uuid(), 'evento_id' => $evento->id, 'graduando_id' => $persona, 'programa_academico' => '11 B'])['data']['id'];
    }

    /** La cuenta nace como en el registro. Al autorizar se une sola si coinciden documento y correo. */
    private function cuentaDeMomento(string $momento, #[\SensitiveParameter] string $contrasena): void
    {
        [$nombres, $apellidos, $documento, $correo, $acudiente] = $this->persona($momento);
        $cuenta = $this->cuenta('graduando-'.$momento, [$nombres, $apellidos, $correo], $contrasena, ['graduando']);
        $cuenta->forceFill(['telefono' => $this->celular($documento), 'tipo_documento' => 'tarjeta_identidad', 'numero_documento' => $documento])->saveOrFail();
        $this->cuentas['momento-'.$momento] = $cuenta;
        $this->api('momento-'.$momento, 'mi-graduacion/autorizacion', ['mayor_de_edad' => false, 'acudiente_nombre' => $acudiente, 'acudiente_celular' => $this->celular($acudiente), 'autoriza_datos' => true, 'version_autorizacion' => AutorizacionDeDatos::VERSION]);
        // * La aplicación la une al confirmarse la transacción, y aquí toda la carga es una sola.
        app(VincularGraduando::class)->automatica($cuenta->id);
    }

    /** @param array{paquete_id: int, revision: int} $paquete @param list<int> $abonos */
    private function venderMomento(int $registro, array $paquete, array $abonos): string
    {
        $venta = $this->api('vendedor', 'comercial/ventas', ['operation_id' => $this->uuid(), 'registro_id' => $registro, 'paquete_id' => $paquete['paquete_id'], 'revision_paquete' => $paquete['revision']])['venta_id'];
        foreach ($abonos as $indice => $importe) {
            $abono = $this->api('vendedor', "comercial/ventas/{$venta}/abonos", ['operation_id' => $this->uuid(), 'importe_cop' => (string) $importe, 'serie' => $this->serieDeMomento,
                'referencia_fisica' => str_pad((string) ++$this->reciboDeMomento, 5, '0', STR_PAD_LEFT), 'medio' => ['Efectivo', 'Transferencia'][$indice % 2]])['abono_id'];
            $this->api('finanzas', "comercial/ventas/{$venta}/abonos/{$abono}/confirmacion", ['operation_id' => $this->uuid()]);
        }

        return $venta;
    }

    /** @param array{venta_id: string}|array{pedido_id: int} $destino */
    private function avisarPago(string $momento, array $destino, string $valor, string $comprobante, string $medio, bool $pdf = false): int
    {
        return (int) $this->api('momento-'.$momento, 'mi-graduacion/reportes', $destino + ['valor' => $valor, 'imagen' => $this->comprobanteNeutro($valor, $comprobante, $pdf), 'medio' => $medio, 'comprobante' => $comprobante, 'quien_pago' => $this->persona($momento)[4],
            'fecha_pago' => $this->fecha(-1), 'operation_id' => $this->uuid()])['data']['id'];
    }

    /** Un recibo en blanco y negro con los datos del aviso. No imita el de ningún banco. */
    private function comprobanteNeutro(string $valor, string $numero, bool $pdf): string
    {
        $lineas = ['Comprobante de pago', 'Valor: $ '.number_format((int) $valor, 0, '', '.'), 'Fecha: '.CarbonImmutable::parse($this->fecha(-1))->format('d/m/Y'), 'Comprobante: '.$numero, 'Pago recibido'];
        if ($pdf) {
            $texto = 'BT /F1 16 Tf 40 160 Td ('.implode(') Tj 0 -28 Td (', $lineas).') Tj ET';
            $partes = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 360 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
                '<</Length '.strlen($texto).">>\nstream\n{$texto}\nendstream", '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
            $archivo = "%PDF-1.4\n";
            $posiciones = '';
            foreach ($partes as $indice => $parte) {
                $posiciones .= sprintf("%010d 00000 n \n", strlen($archivo));
                $archivo .= ($indice + 1)." 0 obj\n{$parte}\nendobj\n";
            }
            $inicio = strlen($archivo);

            return base64_encode($archivo."xref\n0 6\n0000000000 65535 f \n{$posiciones}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n{$inicio}\n%%EOF\n");
        }
        $imagen = imagecreatetruecolor(300, 200);
        imagefill($imagen, 0, 0, imagecolorallocate($imagen, 255, 255, 255));
        $negro = imagecolorallocate($imagen, 22, 24, 29);
        imagerectangle($imagen, 8, 8, 291, 191, imagecolorallocate($imagen, 200, 204, 212));
        foreach ($lineas as $indice => $linea) {
            imagestring($imagen, $indice === 0 ? 5 : 4, 28, 28 + $indice * 30, $linea, $negro);
        }
        $imagen = imagescale($imagen, 900, 600, IMG_NEAREST_NEIGHBOUR);
        ob_start();
        imagepng($imagen);

        return base64_encode((string) ob_get_clean());
    }

    /** La cuenta va en ceros y al dibujo le faltan las marcas de un QR: ninguna cámara lo lee. Los datos reales y el WhatsApp los pone Administración. */
    private function medioDePagoEnCeros(): void
    {
        $imagen = imagecreatetruecolor(420, 420);
        [$blanco, $negro] = [imagecolorallocate($imagen, 255, 255, 255), imagecolorallocate($imagen, 22, 24, 29)];
        imagefill($imagen, 0, 0, $blanco);
        for ($fila = 0; $fila < 25; $fila++) {
            for ($columna = 0; $columna < 25; $columna++) {
                if (hexdec(md5($fila.'-'.$columna)[0]) % 2 === 1) {
                    imagefilledrectangle($imagen, 22 + $columna * 15, 22 + $fila * 15, 36 + $columna * 15, 36 + $fila * 15, $negro);
                }
            }
        }
        ob_start();
        imagepng($imagen);
        $archivo = ArchivosPrivados::guardarImagen(base64_encode((string) ob_get_clean()), 'medios-de-pago', 'imagen');
        DB::afterRollBack(fn () => ArchivosPrivados::borrar($archivo));
        (new MedioDePago)->forceFill(['tipo' => MedioDePago::CUENTA, 'activo' => true, 'banco' => 'Banco Altos del Río', 'tipo_cuenta' => 'ahorros', 'numero' => '000-000000-00', 'titular' => 'Master Express',
            'qr_archivo' => $archivo, 'actor_id' => $this->cuentas['administrador']->id])->saveOrFail();
    }
}
