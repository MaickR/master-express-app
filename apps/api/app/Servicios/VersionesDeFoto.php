<?php

namespace App\Servicios;

use App\Models\Foto;
use GdImage;
use Illuminate\Validation\ValidationException;

/**
 * Revisa una foto por su contenido y prepara sus tres versiones.
 * La original conserva cada dato de la imagen: solo se le quita lo que cuenta dónde, cuándo y con qué se tomó.
 */
final class VersionesDeFoto
{
    private const int MAXIMO_LADO = 12000;

    private const int MEMORIA = 512 * 1024 * 1024;

    private const int LADO_LIVIANA = 1600;

    private const int LADO_MUESTRA = 800;

    /** Lo que un PNG necesita para verse igual. Lo demás son textos y datos de la cámara. */
    private const array PARTES_PNG = ['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'bKGD', 'pHYs'];

    /** @return array{tipo: string, ancho: int, alto: int, tomada_el: ?string} */
    public static function revisar(string $archivo): array
    {
        if (filesize($archivo) > AlmacenDeFotos::MAXIMO_BYTES) {
            self::rechazar('Pesa más de 25 MB. Expórtala más liviana.');
        }
        $datos = @getimagesize($archivo);
        $tipo = match ($datos[2] ?? 0) {
            IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', default => self::rechazar('No es una foto JPG o PNG.'),
        };
        if ($datos[0] < 1 || $datos[1] < 1 || max($datos[0], $datos[1]) > self::MAXIMO_LADO) {
            self::rechazar('Mide más de 12.000 píxeles por lado. Expórtala más pequeña.');
        }
        ['orientacion' => $orientacion] = self::sinDatos((string) file_get_contents($archivo), $tipo);
        $exif = $tipo === 'jpg' ? @exif_read_data($archivo) : false;
        $fecha = is_array($exif) && is_string($exif['DateTimeOriginal'] ?? null) ? $exif['DateTimeOriginal'] : '';
        $partes = preg_match('/\A(\d{4}):(\d{2}):(\d{2}) /', $fecha, $halladas) ? array_map(intval(...), array_slice($halladas, 1)) : null;

        return ['tipo' => $tipo, 'ancho' => $datos[$orientacion >= 5 ? 1 : 0], 'alto' => $datos[$orientacion >= 5 ? 0 : 1],
            'tomada_el' => $partes !== null && checkdate($partes[1], $partes[2], $partes[0]) ? sprintf('%04d-%02d-%02d', ...$partes) : null];
    }

    /** Escribe «original», «liviana» y «muestra» en archivos temporales. @return array<string, string> */
    public static function preparar(string $archivo, string $tipo): array
    {
        ['datos' => $limpia, 'orientacion' => $orientacion] = self::sinDatos((string) file_get_contents($archivo), $tipo);
        $rutas = [];
        foreach (Foto::VERSIONES as $version) {
            $rutas[$version] = (string) tempnam(sys_get_temp_dir(), 'mef');
        }
        file_put_contents($rutas['original'], $limpia);
        unset($limpia);

        $grande = $tipo === 'jpg' ? @imagecreatefromjpeg($archivo) : @imagecreatefrompng($archivo);
        if (! $grande instanceof GdImage) {
            array_map(unlink(...), $rutas);
            self::rechazar('No se pudo abrir la imagen.');
        }
        $liviana = self::derecha(self::reducir($grande, self::LADO_LIVIANA), $orientacion);
        unset($grande);
        imageinterlace($liviana, true);
        imagejpeg($liviana, $rutas['liviana'], 82);
        $muestra = self::marcar(self::reducir($liviana, self::LADO_MUESTRA));
        imagejpeg($muestra, $rutas['muestra'], 70);

        return $rutas;
    }

    /** La misma imagen hecha de nuevo a partir de sus puntos, derecha y de hasta «lado» píxeles. Vacío si no se puede abrir. */
    public static function redibujar(string $contenido, string $tipo, int $lado): ?string
    {
        // Una foto abierta ocupa cuatro bytes por punto y el límite habitual de PHP no alcanza para las de un celular.
        $limite = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limite > 0 && $limite < self::MEMORIA) {
            ini_set('memory_limit', (string) self::MEMORIA);
        }
        $exif = $tipo === 'jpg' ? @exif_read_data('data://image/jpeg;base64,'.base64_encode($contenido)) : false;
        $orientacion = is_array($exif) ? (int) ($exif['Orientation'] ?? 1) : 1;
        $imagen = @imagecreatefromstring($contenido);
        if (! $imagen instanceof GdImage) {
            return null;
        }
        $imagen = self::derecha(self::reducir($imagen, $lado), $orientacion);
        ob_start();
        $tipo === 'png' ? imagepng($imagen, null, 6) : imagejpeg($imagen, null, 88);

        return (string) ob_get_clean() ?: null;
    }

    /** @return array{datos: string, orientacion: int} */
    public static function sinDatos(string $datos, string $tipo): array
    {
        return $tipo === 'jpg' ? self::jpeg($datos) : self::png($datos);
    }

    /** @return array{datos: string, orientacion: int} */
    private static function jpeg(string $datos): array
    {
        $fin = strlen($datos);
        $lugar = 2;
        $orientacion = 1;
        $inicio = '';
        $partes = [];
        while (true) {
            while ($lugar + 1 < $fin && $datos[$lugar] === "\xFF" && $datos[$lugar + 1] === "\xFF") {
                $lugar++;
            }
            if ($lugar + 1 >= $fin || $datos[$lugar] !== "\xFF") {
                self::incompleta();
            }
            $marca = ord($datos[$lugar + 1]);
            // Lo que venga después del cierre (video, miniaturas, datos del celular) no es la foto.
            if ($marca === 0xD9) {
                break;
            }
            $largo = $lugar + 3 < $fin ? unpack('n', $datos, $lugar + 2)[1] : 0;
            if ($largo < 2 || $lugar + 2 + $largo > $fin) {
                self::incompleta();
            }
            $parte = substr($datos, $lugar, $largo + 2);
            $lugar += $largo + 2;
            if ($marca === 0xE1 && substr($parte, 4, 6) === "Exif\0\0") {
                $orientacion = self::orientacion(substr($parte, 10));
            } elseif ($marca === 0xE0 && substr($parte, 4, 5) === "JFIF\0" && $largo >= 16) {
                // Sin la miniatura que puede traer dentro.
                $inicio = "\xFF\xE0\0\x10".substr($parte, 4, 12)."\0\0";
            } elseif (($marca === 0xE2 && substr($parte, 4, 12) === "ICC_PROFILE\0") || ($marca === 0xEE && substr($parte, 4, 5) === 'Adobe')
                || ($marca < 0xE0 || $marca > 0xEF) && $marca !== 0xFE) {
                $partes[] = $parte;
            }
            if ($marca !== 0xDA) {
                continue;
            }
            $desde = $lugar;
            while (true) {
                $lugar = strpos($datos, "\xFF", $lugar);
                if ($lugar === false || $lugar + 1 >= $fin) {
                    self::incompleta();
                }
                $siguiente = ord($datos[$lugar + 1]);
                if ($siguiente !== 0 && $siguiente !== 0xFF && ($siguiente < 0xD0 || $siguiente > 0xD7)) {
                    break;
                }
                $lugar += $siguiente === 0xFF ? 1 : 2;
            }
            $partes[] = substr($datos, $desde, $lugar - $desde);
        }
        $giro = $orientacion === 1 ? '' : "\xFF\xE1".pack('n', 34)."Exif\0\0".self::soloOrientacion($orientacion);

        return ['datos' => "\xFF\xD8".$inicio.$giro.implode('', $partes)."\xFF\xD9", 'orientacion' => $orientacion];
    }

    /** @return array{datos: string, orientacion: int} */
    private static function png(string $datos): array
    {
        $fin = strlen($datos);
        $lugar = 8;
        $orientacion = 1;
        $partes = [substr($datos, 0, 8)];
        do {
            if ($lugar + 12 > $fin) {
                self::incompleta();
            }
            $largo = unpack('N', $datos, $lugar)[1];
            $nombre = substr($datos, $lugar + 4, 4);
            if ($lugar + 12 + $largo > $fin) {
                self::incompleta();
            }
            if (in_array($nombre, self::PARTES_PNG, true)) {
                $partes[] = substr($datos, $lugar, $largo + 12);
            } elseif ($nombre === 'eXIf' && ($orientacion = self::orientacion(substr($datos, $lugar + 8, $largo))) !== 1) {
                $cuerpo = 'eXIf'.self::soloOrientacion($orientacion);
                // Antes de los datos de la imagen, que es donde siempre se acepta.
                array_splice($partes, 2, 0, [pack('N', strlen($cuerpo) - 4).$cuerpo.pack('N', crc32($cuerpo))]);
            }
            $lugar += $largo + 12;
        } while ($nombre !== 'IEND');

        return ['datos' => implode('', $partes), 'orientacion' => $orientacion];
    }

    private static function orientacion(string $tiff): int
    {
        $orden = substr($tiff, 0, 2);
        if (strlen($tiff) < 14 || ! in_array($orden, ['II', 'MM'], true)) {
            return 1;
        }
        [$corto, $largo] = $orden === 'II' ? ['v', 'V'] : ['n', 'N'];
        $lugar = unpack($largo, $tiff, 4)[1];
        if ($lugar + 2 > strlen($tiff)) {
            return 1;
        }
        $cuantas = unpack($corto, $tiff, $lugar)[1];
        for ($i = 0, $lugar += 2; $i < $cuantas && $lugar + 12 <= strlen($tiff); $i++, $lugar += 12) {
            if (unpack($corto, $tiff, $lugar)[1] === 0x0112) {
                $valor = unpack($corto, $tiff, $lugar + 8)[1];

                return $valor >= 1 && $valor <= 8 ? $valor : 1;
            }
        }

        return 1;
    }

    /** Un bloque con un solo dato: hacia dónde va derecha la foto. */
    private static function soloOrientacion(int $orientacion): string
    {
        return "MM\0*".pack('N', 8).pack('n', 1).pack('nnNnn', 0x0112, 3, 1, $orientacion, 0).pack('N', 0);
    }

    private static function reducir(GdImage $imagen, int $lado): GdImage
    {
        [$ancho, $alto] = [imagesx($imagen), imagesy($imagen)];
        $escala = min(1, $lado / max($ancho, $alto));
        [$nuevoAncho, $nuevoAlto] = [max(1, (int) round($ancho * $escala)), max(1, (int) round($alto * $escala))];
        $nueva = imagecreatetruecolor($nuevoAncho, $nuevoAlto);
        imagefill($nueva, 0, 0, imagecolorallocate($nueva, 255, 255, 255));
        imagecopyresampled($nueva, $imagen, 0, 0, 0, 0, $nuevoAncho, $nuevoAlto, $ancho, $alto);

        return $nueva;
    }

    private static function derecha(GdImage $imagen, int $orientacion): GdImage
    {
        $giro = [3 => 180, 4 => 180, 5 => 270, 6 => 270, 7 => 90, 8 => 90][$orientacion] ?? 0;
        $girada = $giro === 0 ? $imagen : imagerotate($imagen, $giro, 0);
        if (in_array($orientacion, [2, 4, 5, 7], true)) {
            imageflip($girada, IMG_FLIP_HORIZONTAL);
        }

        return $girada;
    }

    /** El texto cruza toda la imagen: recortar una esquina no lo quita. */
    private static function marcar(GdImage $imagen): GdImage
    {
        $texto = 'MUESTRA   MASTER EXPRESS   ';
        $ancho = imagefontwidth(5) * strlen($texto);
        $alto = imagefontheight(5);
        $sello = imagecreatetruecolor($ancho, $alto * 3);
        imagealphablending($sello, false);
        imagefill($sello, 0, 0, imagecolorallocatealpha($sello, 0, 0, 0, 127));
        imagestring($sello, 5, 1, $alto + 1, $texto, imagecolorallocatealpha($sello, 0, 0, 0, 70));
        imagestring($sello, 5, 0, $alto, $texto, imagecolorallocatealpha($sello, 255, 255, 255, 45));
        $vacio = imagecolorallocatealpha($sello, 0, 0, 0, 127);
        $sello = imagerotate(imagescale($sello, $ancho * 2, $alto * 6), 24, $vacio);
        imagealphablending($imagen, true);
        for ($y = -60; $y < imagesy($imagen); $y += (int) (imagesy($sello) * 0.62)) {
            for ($x = -80; $x < imagesx($imagen); $x += (int) (imagesx($sello) * 0.92)) {
                imagecopy($imagen, $sello, $x, $y, 0, 0, imagesx($sello), imagesy($sello));
            }
        }

        return $imagen;
    }

    private static function incompleta(): never
    {
        self::rechazar('El archivo está incompleto o dañado. Cópialo otra vez de la cámara.');
    }

    private static function rechazar(string $motivo): never
    {
        throw ValidationException::withMessages(['foto' => $motivo]);
    }
}
