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

    /** Alcanza para cualquier foto de celular y corta las imágenes hechas para agotar la memoria. */
    private const int MAXIMO_LADO = 12000;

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

        return self::escribir($contenido, $carpeta, 'pdf');
    }

    public static function esPdf(?string $ruta): bool
    {
        return $ruta !== null && str_ends_with($ruta, '.pdf');
    }

    /** Guarda una imagen que llega en base64 y devuelve su ruta. Lo que manda es el contenido, no el nombre ni el tipo que diga. */
    public static function guardarImagen(string $base64, string $carpeta, string $campo, string $rechazo = 'Usa una imagen JPG o PNG.'): string
    {
        $contenido = self::leer($base64, $campo);
        $datos = @getimagesizefromstring($contenido);
        $extension = self::TIPOS[$datos[2] ?? 0] ?? null;
        $completa = $extension === 'png' ? str_contains(substr($contenido, -16), 'IEND') : str_contains(substr($contenido, -65536), "\xFF\xD9");
        if ($extension === null || ! $completa || $datos[0] < 1 || $datos[1] < 1 || max($datos[0], $datos[1]) > self::MAXIMO_LADO) {
            self::rechazar($campo, $rechazo);
        }

        return self::escribir($contenido, $carpeta, $extension);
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
