<?php

namespace App\Servicios;

use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use RuntimeException;

/**
 * El almacén privado de las fotos: una carpeta del equipo o Cloudflare R2, según ME_ARCHIVOS_DISCO.
 * Las dos trabajan igual: el navegador sube y baja con un enlace firmado que vale cinco minutos.
 */
final class AlmacenDeFotos
{
    public const string CARPETA = 'fotos';

    public const string SUBIDAS = 'subidas';

    public const string DESCARGAS = 'descargas';

    public const int MAXIMO_BYTES = 25 * 1024 * 1024;

    public const int MINUTOS = 5;

    public const array TIPOS = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'zip' => 'application/zip'];

    public static function disco(): FilesystemAdapter
    {
        return Storage::disk(config('portal.disco'));
    }

    /** El enlace no limita ni el tipo ni el tamaño: eso se revisa al registrar. @return array{url: string, tipo: string} */
    public static function enlaceParaSubir(string $ruta): array
    {
        $tipo = self::tipo($ruta);
        $vence = now()->addMinutes(self::MINUTOS);

        return ['url' => self::enEsteEquipo() ? URL::temporarySignedRoute('almacen.subir', $vence, ['ruta' => $ruta], absolute: false)
            : self::disco()->temporaryUploadUrl($ruta, $vence, ['ContentType' => $tipo])['url'], 'tipo' => $tipo];
    }

    /** Con «nombre» el navegador lo guarda como archivo; sin él, lo muestra. */
    public static function enlace(string $ruta, ?string $nombre = null): string
    {
        $vence = now()->addMinutes(self::MINUTOS);
        $nombre = $nombre === null ? null : preg_replace('/[^A-Za-z0-9 ._-]/', '', str_replace(' ', '-', $nombre));
        if (self::enEsteEquipo()) {
            return URL::temporarySignedRoute('almacen.ver', $vence, array_filter(['ruta' => $ruta, 'nombre' => $nombre]), absolute: false);
        }

        return self::disco()->temporaryUrl($ruta, $vence, [
            'ResponseContentType' => self::tipo($ruta), 'ResponseCacheControl' => 'private, no-store',
            'ResponseContentDisposition' => $nombre === null ? 'inline' : 'attachment; filename="'.$nombre.'"',
        ]);
    }

    /** Copia un archivo del almacén a uno temporal de este equipo. Quien lo pide lo borra. */
    public static function traer(string $ruta): string
    {
        $origen = self::disco()->readStream($ruta);
        throw_unless(is_resource($origen), RuntimeException::class, 'No se pudo leer el archivo del almacén.');
        $temporal = tempnam(sys_get_temp_dir(), 'mef');
        $destino = fopen($temporal, 'wb');
        try {
            // Un byte de más basta para saber que se pasó, sin traerlo entero.
            stream_copy_to_stream($origen, $destino, self::MAXIMO_BYTES + 1);
        } finally {
            fclose($destino);
            fclose($origen);
        }

        return $temporal;
    }

    public static function guardar(string $ruta, string $archivo): void
    {
        $origen = fopen($archivo, 'rb');
        try {
            throw_unless(self::disco()->writeStream($ruta, $origen, ['ContentType' => self::tipo($ruta)]), RuntimeException::class, 'No se pudo guardar el archivo.');
        } finally {
            if (is_resource($origen)) {
                fclose($origen);
            }
        }
    }

    public static function tipo(string $ruta): string
    {
        return self::TIPOS[pathinfo($ruta, PATHINFO_EXTENSION)] ?? 'application/octet-stream';
    }

    public static function enEsteEquipo(): bool
    {
        return config('filesystems.disks.'.config('portal.disco').'.driver') === 'local';
    }
}
