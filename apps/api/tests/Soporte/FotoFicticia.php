<?php

namespace Tests\Soporte;

/** Imágenes dibujadas en el momento. Ninguna es de una persona. */
final class FotoFicticia
{
    /** Arriba a la izquierda roja, arriba a la derecha verde, abajo azul. */
    public static function jpg(int $semilla = 1, int $ancho = 400, int $alto = 300, ?int $orientacion = null): string
    {
        $imagen = self::dibujo($semilla, $ancho, $alto);
        ob_start();
        imagejpeg($imagen, null, 90);
        $datos = (string) ob_get_clean();

        return $orientacion === null ? $datos : "\xFF\xD8".self::exif($orientacion).substr($datos, 2);
    }

    public static function png(int $semilla = 1, int $ancho = 200, int $alto = 150): string
    {
        ob_start();
        imagepng(self::dibujo($semilla, $ancho, $alto));

        return (string) ob_get_clean();
    }

    private static function dibujo(int $semilla, int $ancho, int $alto): \GdImage
    {
        $imagen = imagecreatetruecolor($ancho, $alto);
        imagefilledrectangle($imagen, 0, 0, intdiv($ancho, 2), intdiv($alto, 2), 0xFF0000);
        imagefilledrectangle($imagen, intdiv($ancho, 2), 0, $ancho, intdiv($alto, 2), 0x00FF00);
        imagefilledrectangle($imagen, 0, intdiv($alto, 2), $ancho, $alto, 0x0000FF);
        imagestring($imagen, 5, intdiv($ancho, 2) - 20, $alto - 20, (string) $semilla, 0xFFFFFF);

        return $imagen;
    }

    /** Orientación, marca de la cámara, fecha y ubicación. */
    private static function exif(int $orientacion): string
    {
        $marca = "CAMARA-SECRETA\0";
        $fecha = "2026:12:10 09:30:00\0";
        $datos = 8 + 2 + 4 * 12 + 4;
        $tiff = "MM\0*".pack('N', 8).pack('n', 4)
            .pack('nnNN', 0x010F, 2, strlen($marca), $datos)
            .pack('nnNnn', 0x0112, 3, 1, $orientacion, 0)
            .pack('nnNN', 0x8769, 4, 1, $datos + strlen($marca) + 1)
            .pack('nnNN', 0x8825, 4, 1, $datos + strlen($marca) + 1 + 18 + strlen($fecha))
            .pack('N', 0).$marca."\0"
            .pack('n', 1).pack('nnNN', 0x9003, 2, strlen($fecha), $datos + strlen($marca) + 1 + 18).pack('N', 0).$fecha
            .pack('n', 1).pack('nnN', 0x0001, 2, 2)."N\0\0\0".pack('N', 0);
        $cuerpo = "Exif\0\0".$tiff;

        return "\xFF\xE1".pack('n', strlen($cuerpo) + 2).$cuerpo."\xFF\xFE".pack('n', 17).'COMENTARIO-GPS.';
    }
}
