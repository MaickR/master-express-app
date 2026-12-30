<?php

namespace App\Jobs;

use App\Models\FotoDePersona;
use App\Servicios\AlmacenDeFotos;
use App\Servicios\FotosDeGraduando;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Throwable;
use ZipArchive;

/** «Descargar todas»: un solo archivo con las originales de una compra. */
class PrepararDescarga implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 600;

    public function __construct(private readonly string $descargaId) {}

    public static function encolar(string $id): void
    {
        Bus::dispatch((new self($id))->onConnection('fotos')->onQueue('fotos'));
    }

    public function handle(): void
    {
        $descarga = DB::table('descargas_de_fotos')->where('id', $this->descargaId)->where('estado', 'preparando')->first();
        if ($descarga === null) {
            return;
        }
        $fotos = FotosDeGraduando::publicadas($descarga->venta_id);
        // Publicaron o retiraron una mientras esperaba: la siguiente petición arma otra.
        if (FotosDeGraduando::conjunto($fotos) !== $descarga->conjunto) {
            $this->failed(null);

            return;
        }
        $temporales = [$archivo = (string) tempnam(sys_get_temp_dir(), 'mez')];
        try {
            $zip = new ZipArchive;
            throw_unless($zip->open($archivo, ZipArchive::OVERWRITE) === true, RuntimeException::class, 'No se pudo crear el archivo.');
            foreach ($fotos->values() as $indice => $una) {
                /** @var FotoDePersona $una */
                $temporales[] = $traida = AlmacenDeFotos::traer($una->foto->ruta('original'));
                $nombre = FotosDeGraduando::nombre($indice, $una->foto->tipo);
                $zip->addFile($traida, $nombre);
                // Una foto ya viene comprimida.
                $zip->setCompressionName($nombre, ZipArchive::CM_STORE);
            }
            throw_unless($zip->close(), RuntimeException::class, 'No se pudo cerrar el archivo.');
            $ruta = AlmacenDeFotos::DESCARGAS."/{$this->descargaId}.zip";
            AlmacenDeFotos::guardar($ruta, $archivo);
            // Si la retiraron mientras se guardaba, el archivo no se queda.
            if (DB::table('descargas_de_fotos')->where('id', $this->descargaId)->update(['estado' => 'lista', 'updated_at' => now()]) !== 1) {
                AlmacenDeFotos::disco()->delete($ruta);
            }
        } finally {
            foreach ($temporales as $temporal) {
                @unlink($temporal);
            }
        }
    }

    public function failed(?Throwable $error): void
    {
        DB::table('descargas_de_fotos')->where('id', $this->descargaId)->where('estado', 'preparando')->delete();
    }
}
