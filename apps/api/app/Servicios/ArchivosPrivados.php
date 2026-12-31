<?php

namespace App\Servicios;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** El QR y los comprobantes. Nunca tienen una dirección pública: cada lectura pasa por una ruta que revisa el permiso. */
final class ArchivosPrivados
{
    public const int MAXIMO_BYTES = 5 * 1024 * 1024;

    /** Lado con el que se guarda una imagen: un comprobante se lee completo y un QR no pierde nitidez. */
    private const int LADO = 2400;

    /** Alcanza para cualquier foto de celular y corta las imágenes hechas para agotar la memoria. */
    private const int MAXIMO_PIXELES = 50_000_000;

    private const array TIPOS = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png'];

    /** El comprobante: una foto o el PDF que descarga el banco. */
    public static function guardarComprobante(string $base64, string $carpeta, string $campo): string
    {
        $contenido = self::leer($base64, $campo);
        if (! str_starts_with($contenido, '%PDF-')) {
            return self::guardarImagen($base64, $carpeta, $campo, 'Usa una foto JPG o PNG, o un PDF.');
        }
        if (! str_contains(substr($contenido, -2048), '%%EOF')) {
            self::rechazar($campo, 'El PDF está incompleto. Descárgalo otra vez.');
        }
        match (RevisionDePdf::problema($contenido)) {
            RevisionDePdf::CON_CLAVE => self::rechazar($campo, 'El PDF tiene contraseña y no podemos abrirlo. Envía una captura de pantalla.'),
            RevisionDePdf::ACTIVO => self::rechazar($campo, 'Ese PDF trae contenido que no aceptamos por seguridad. Envía una captura de pantalla.'),
            null => null,
        };

        return self::escribir($contenido, $carpeta, 'pdf');
    }

    public static function esPdf(?string $ruta): bool
    {
        return $ruta !== null && str_ends_with($ruta, '.pdf');
    }

    /**
     * Guarda una imagen que llega en base64 y devuelve su ruta. Manda el contenido, no el nombre ni el tipo que diga.
     * Lo que se guarda es una copia dibujada de nuevo: cualquier cosa escondida en el archivo, y el lugar donde se tomó la foto, se queda afuera.
     */
    public static function guardarImagen(string $base64, string $carpeta, string $campo, string $rechazo = 'Usa una imagen JPG o PNG.'): string
    {
        $contenido = self::leer($base64, $campo);
        $datos = @getimagesizefromstring($contenido);
        $extension = self::TIPOS[$datos[2] ?? 0] ?? null;
        $completa = $extension === 'png' ? str_contains(substr($contenido, -16), 'IEND') : str_contains(substr($contenido, -65536), "\xFF\xD9");
        if ($extension === null || ! $completa || $datos[0] < 1 || $datos[1] < 1) {
            self::rechazar($campo, $rechazo);
        }
        if ($datos[0] * $datos[1] > self::MAXIMO_PIXELES) {
            self::rechazar($campo, 'La imagen es demasiado grande. Envía una captura de pantalla.');
        }

        return self::escribir(VersionesDeFoto::redibujar($contenido, $extension, self::LADO) ?? self::rechazar($campo, 'No pudimos abrir la imagen. Elige otra.'), $carpeta, $extension);
    }

    private static function leer(string $base64, string $campo): string
    {
        $contenido = base64_decode($base64, true);
        if ($contenido === false || $contenido === '') {
            self::rechazar($campo, 'No pudimos leer el archivo. Elige otro.');
        }
        if (strlen($contenido) > self::MAXIMO_BYTES) {
            self::rechazar($campo, 'El archivo pesa más de 5 MB. Elige uno más liviano.');
        }

        return $contenido;
    }

    private static function escribir(string $contenido, string $carpeta, string $extension): string
    {
        $ruta = $carpeta.'/'.Str::uuid().'.'.$extension;
        throw_unless(self::disco()->put($ruta, $contenido), RuntimeException::class, 'No se pudo guardar el archivo.');

        return $ruta;
    }

    public static function borrar(?string $ruta): void
    {
        if ($ruta !== null) {
            self::disco()->delete($ruta);
        }
    }

    public static function entregar(?string $ruta): StreamedResponse
    {
        abort_unless($ruta !== null && self::disco()->exists($ruta), 404, 'No encontramos ese archivo.');

        return self::disco()->response($ruta, null, [
            'Content-Type' => match (pathinfo($ruta, PATHINFO_EXTENSION)) {
                'pdf' => 'application/pdf', 'png' => 'image/png', default => 'image/jpeg',
            }, 'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox", 'Cache-Control' => 'no-store, private',
        ]);
    }

    private static function disco(): Filesystem
    {
        return Storage::disk(config('portal.disco'));
    }

    private static function rechazar(string $campo, string $mensaje): never
    {
        throw ValidationException::withMessages([$campo => $mensaje]);
    }
}
