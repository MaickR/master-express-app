<?php

namespace App\Console\Commands\Concerns;

use App\Jobs\ProcesarFoto;
use App\Models\AvisoAGraduando;
use App\Models\Foto;
use App\Models\Institucion;
use App\Servicios\AlmacenDeFotos;
use App\Servicios\Nit;
use GdImage;
use Illuminate\Support\Facades\DB;

/** Una cuenta por cada estado de las fotos y de los envíos. Las fotos son dibujos: ninguna es de una persona. */
trait FotosDelGraduando
{
    /** Clave de la cuenta => [nombres, apellidos, documento, correo, acudiente]. */
    private const array CON_FOTOS = [
        'fotos-preparacion' => ['Isabela', 'Correa Llanos', '1988329604', 'isabela.correa@personas.masterexpress.com.co', 'Gloria Llanos Mejía'],
        'fotos-saldo' => ['Martín', 'Osorio Barros', '1988337182', 'martin.osorio@personas.masterexpress.com.co', 'Luis Osorio Peñaranda'],
        'fotos-listas' => ['Gabriela', 'Nieto Fontalvo', '1988345917', 'gabriela.nieto@personas.masterexpress.com.co', 'Carmen Fontalvo Ruiz'],
        'fotos-nuevas' => ['Nicolás', 'Prada Villalobos', '1988352046', 'nicolas.prada@personas.masterexpress.com.co', 'Mónica Villalobos Sáenz'],
        'envio-preparando' => ['Antonia', 'Rueda Cervantes', '1988360538', 'antonia.rueda@personas.masterexpress.com.co', 'Ricardo Rueda Pinto'],
        'envio-entregado' => ['Jerónimo', 'Salas Blanco', '1988374215', 'jeronimo.salas@personas.masterexpress.com.co', 'Yolanda Blanco Tapia'],
        'envio-devuelto' => ['Salomé', 'Vargas Movilla', '1988388971', 'salome.vargas@personas.masterexpress.com.co', 'Fernando Vargas Acuña'],
    ];

    /** @param array<string, string> $claves */
    private function cargarFotos(#[\SensitiveParameter] array $claves): void
    {
        [$this->serieDeMomento, $this->reciboDeMomento] = ['C', 0];
        $this->dia(-40);
        $campestre = Institucion::query()->where('nit', Nit::normalizar(self::NIT_MOMENTOS))->firstOrFail();
        $evento = $this->ceremoniaDe($campestre, -12, 'Coliseo del colegio');
        $this->dia(-30);
        $registros = [];
        foreach (array_keys(self::CON_FOTOS) as $momento) {
            $registros[$momento] = $this->inscribirMomento($momento, $evento);
        }
        $this->api('administrador', 'comercial/asignaciones/ceremonias', ['ceremonia_id' => $evento->ceremonias[0]->id, 'cambios' => [['vendedor_id' => $this->cuentas['vendedor']->id, 'asignar' => true]]]);
        foreach (array_keys(self::CON_FOTOS) as $momento) {
            $this->cuentaDeMomento($momento, $claves[$momento]);
        }

        $this->dia(-20);
        $paquetes = DB::table('paquetes')->whereIn('referencia', ['PQ-COMPLETO', 'PQ-RETRATO'])->where('activo', true)->get(['id', 'revision', 'referencia'])
            ->mapWithKeys(fn (object $uno): array => [$uno->referencia => ['paquete_id' => (int) $uno->id, 'revision' => (int) $uno->revision]])->all();
        $ventas = [];
        foreach (['fotos-preparacion' => [240000], 'fotos-saldo' => [120000], 'fotos-listas' => [120000, 120000], 'fotos-nuevas' => [240000]] as $momento => $abonos) {
            $ventas[$momento] = $this->venderMomento($registros[$momento], $paquetes['PQ-COMPLETO'], $abonos);
        }
        foreach (['envio-preparando', 'envio-entregado', 'envio-devuelto'] as $momento) {
            $ventas[$momento] = $this->venderMomento($registros[$momento], $paquetes['PQ-RETRATO'], [60000]);
        }

        // Tres fotos de grupo que están en todos: se guardan una sola vez.
        $this->dia(-9);
        $grupo = [1, 2, 3];
        $propias = ['fotos-preparacion' => range(11, 15), 'fotos-saldo' => range(21, 27), 'fotos-listas' => range(31, 37), 'fotos-nuevas' => range(41, 44)];
        foreach ($propias as $momento => $numeros) {
            $ids = $this->subirFotos($registros[$momento], [...$grupo, ...$numeros]);
            if ($momento !== 'fotos-preparacion') {
                $this->publicarFotos($registros[$momento], $ventas[$momento], $ids);
                if ($momento !== 'fotos-saldo') { // Nunca las vio: por eso vale volver a avisarle.
                    $this->api('momento-'.$momento, 'mi-graduacion/fotos/vistas', ['fotos' => $ids]);
                }
            }
        }
        $this->dia(-1);
        $this->publicarFotos($registros['fotos-nuevas'], $ventas['fotos-nuevas'], $this->subirFotos($registros['fotos-nuevas'], [45, 46, 47]));
        $this->enviosDeEjemplo($ventas);
        $this->mensajesDeEjemplo($registros['fotos-saldo']);
        // Una con el correo rechazado, para «No se pudo avisar».
        AvisoAGraduando::query()->where('registro_id', $registros['fotos-saldo'])->where('tipo', AvisoAGraduando::FOTOS)->update(['estado' => AvisoAGraduando::FALLIDO, 'motivo' => 'rechazado']);
    }

    /** Por el mismo camino de la aplicación, sin esperar la cola. @param list<int> $numeros @return list<int> */
    private function subirFotos(int $registro, array $numeros): array
    {
        $fotos = [];
        foreach ($numeros as $numero) {
            $dibujo = tempnam(sys_get_temp_dir(), 'mee');
            try {
                imagejpeg($this->dibujoDeGrado($numero), $dibujo, 88);
                $subida = $this->api('administrador', 'administracion/fotos/subidas', ['registro_id' => $registro, 'nombre' => sprintf('GRADO_%04d.jpg', $numero), 'tipo' => 'image/jpeg', 'bytes' => filesize($dibujo), 'operation_id' => $this->uuid()])['data'];
                $ruta = DB::table('subidas_de_fotos')->where('id', $subida['id'])->value('ruta');
                AlmacenDeFotos::guardar($ruta, $dibujo);
                DB::afterRollBack(fn () => AlmacenDeFotos::disco()->delete($ruta));
            } finally {
                @unlink($dibujo);
            }
            $foto = $this->api('administrador', "administracion/fotos/subidas/{$subida['id']}/registro", [])['data']['foto_id'];
            (new ProcesarFoto($foto))->handle();
            $carpeta = Foto::query()->findOrFail($foto)->carpeta;
            DB::afterRollBack(fn () => AlmacenDeFotos::disco()->deleteDirectory(AlmacenDeFotos::CARPETA.'/'.$carpeta));
            $fotos[] = $foto;
        }

        return DB::table('fotos_de_personas')->where('registro_id', $registro)->whereIn('foto_id', $fotos)->orderBy('id')->pluck('id')->map(intval(...))->all();
    }

    /** @param list<int> $ids */
    private function publicarFotos(int $registro, string $venta, array $ids): void
    {
        $this->api('administrador', "administracion/fotos/personas/{$registro}/publicacion", ['venta_id' => $venta, 'fotos' => $ids, 'confirmo_cantidad' => true, 'operation_id' => $this->uuid()]);
    }

    /** @param array<string, string> $ventas */
    private function enviosDeEjemplo(array $ventas): void
    {
        foreach (['fotos-nuevas' => 'enviado', 'envio-preparando' => null, 'envio-entregado' => 'entregado', 'envio-devuelto' => 'devuelto'] as $momento => $hasta) {
            $this->dia(-6);
            $this->api('momento-'.$momento, "mi-graduacion/compras/{$ventas[$momento]}/envio", ['modo' => 'direccion', 'departamento' => 'Atlántico', 'ciudad' => 'Barranquilla', 'direccion' => 'Carrera 53 # 299-14, apartamento 302', 'barrio' => 'Miraflores del Norte',
                'indicaciones' => 'Dejar en portería', 'recibe' => $this->persona($momento)[4], 'celular' => $this->celular($this->persona($momento)[4]), 'revision' => 0, 'operation_id' => $this->uuid()]);
            if ($hasta === null) {
                continue;
            }
            $envio = (int) DB::table('envios_de_fotos')->where('venta_id', $ventas[$momento])->value('id');
            $this->dia(-4);
            $this->api('administrador', "administracion/envios-de-fotos/{$envio}", ['estado' => 'enviado', 'transportadora' => 'Mensajería Costa Norte', 'guia' => (string) (240700310 + 7 * $envio), 'revision' => 1, 'operation_id' => $this->uuid()]);
            if ($hasta !== 'enviado') {
                $this->dia(-1);
                $this->api('administrador', "administracion/envios-de-fotos/{$envio}", ['estado' => $hasta, 'revision' => 2, 'operation_id' => $this->uuid()]
                    + ($hasta === 'entregado' ? ['entregado_a' => $this->persona($momento)[4]] : ['motivo' => 'La transportadora no encontró la dirección.']));
            }
        }
    }

    private function mensajesDeEjemplo(int $conFoto): void
    {
        $this->dia(-3);
        $foto = (int) DB::table('fotos_de_personas')->where('registro_id', $conFoto)->orderBy('id')->value('id');
        $this->api('momento-fotos-saldo', 'mi-graduacion/mensajes', ['motivo' => 'fotos', 'foto_id' => $foto, 'texto' => 'Esta foto no es mía.', 'operation_id' => $this->uuid()]);
        $this->api('momento-fotos-preparacion', 'mi-graduacion/mensajes', ['motivo' => 'pago', 'recibo' => 'C-00123', 'texto' => 'Mi mamá pagó en el colegio y no veo ese pago.', 'operation_id' => $this->uuid()]);
        foreach ([['fotos-listas', 'datos', 'Mi segundo apellido lleva tilde.', 'Ya lo corregimos. Míralo en Mis datos.', false], ['envio-entregado', 'otra', '¿Puedo pedir más copias impresas?', 'Sí. En «Ver paquetes» está el Retrato impreso.', true]] as [$momento, $motivo, $texto, $respuesta, $resuelto]) {
            $id = $this->api('momento-'.$momento, 'mi-graduacion/mensajes', ['motivo' => $motivo, 'texto' => $texto, 'operation_id' => $this->uuid()])['data']['id'];
            $this->api('administrador', "administracion/mensajes/{$id}", ['resuelto' => $resuelto, 'texto' => $respuesta, 'revision' => 1, 'operation_id' => $this->uuid()]);
        }
    }

    /** Un telón, un escenario y figuras de toga sin rostro. El número hace única a cada una. */
    private function dibujoDeGrado(int $numero): GdImage
    {
        [$ancho, $alto] = $numero % 4 === 0 ? [1200, 1600] : [1800, 1200];
        $imagen = imagecreatetruecolor($ancho, $alto);
        $tonos = [[38, 62, 102], [84, 44, 70], [30, 88, 84], [104, 70, 34], [58, 54, 110]][$numero % 5];
        for ($fila = 0; $fila < $alto; $fila++) {
            $luz = 1 + 0.9 * $fila / $alto;
            imageline($imagen, 0, $fila, $ancho, $fila, imagecolorallocate($imagen, ...array_map(fn (int $tono): int => (int) min(255, $tono * $luz), $tonos)));
        }
        $dorado = imagecolorallocate($imagen, 226, 184, 92);
        imagefilledrectangle($imagen, 0, (int) ($alto * 0.82), $ancho, $alto, imagecolorallocate($imagen, 96, 66, 44));
        for ($luz = 0; $luz < 7; $luz++) {
            imagefilledellipse($imagen, (int) ($ancho * ($luz + 0.5) / 7), (int) ($alto * 0.1), 46, 46, $dorado);
        }
        $figuras = $numero < 10 ? 5 : 1 + $numero % 2;
        for ($uno = 0; $uno < $figuras; $uno++) {
            $centro = (int) ($ancho * ($uno + 1) / ($figuras + 1));
            $talla = $alto * ($figuras > 2 ? 0.42 : 0.56);
            $piso = $alto * 0.9;
            $toga = imagecolorallocate($imagen, 24 + 9 * $uno, 26, 40 + 5 * ($numero % 9));
            $cabeza = (int) ($piso - $talla);
            $radio = (int) ($talla * 0.17);
            imagefilledpolygon($imagen, [$centro - (int) ($radio * 0.9), $cabeza + $radio, $centro + (int) ($radio * 0.9), $cabeza + $radio, $centro + (int) ($talla * 0.32), (int) $piso, $centro - (int) ($talla * 0.32), (int) $piso], $toga);
            imagefilledellipse($imagen, $centro, $cabeza, $radio * 2, $radio * 2, imagecolorallocate($imagen, 214 - 14 * $uno, 178 - 12 * $uno, 150 - 10 * $uno));
            imagefilledpolygon($imagen, [$centro - (int) ($radio * 1.5), $cabeza - (int) ($radio * 0.75), $centro, $cabeza - (int) ($radio * 1.25), $centro + (int) ($radio * 1.5), $cabeza - (int) ($radio * 0.75), $centro, $cabeza - (int) ($radio * 0.3)], $toga);
            imagefilledrectangle($imagen, $centro + $radio, $cabeza - (int) ($radio * 0.75), $centro + $radio + 6, $cabeza + (int) ($radio * 0.2), $dorado);
        }

        return $imagen;
    }
}
