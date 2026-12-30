<?php

namespace App\Jobs;

use App\Models\Foto;
use App\Servicios\AlmacenDeFotos;
use App\Servicios\VersionesDeFoto;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Str;
use Throwable;

/** Prepara la liviana, la muestra con marca de agua y la original sin datos de la cámara. Corre en su propio trabajador. */
class ProcesarFoto implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $timeout = 600;

    public function __construct(private readonly int $fotoId) {}

    public static function encolar(int $fotoId): void
    {
        Bus::dispatch((new self($fotoId))->onConnection('fotos')->onQueue('fotos'));
    }

    public function handle(): void
    {
        $foto = Foto::query()->find($this->fotoId);
        if ($foto?->estado !== Foto::PROCESANDO) {
            return;
        }
        $subida = $foto->subida;
        $temporales = [];
        $carpeta = (string) Str::uuid();
        $foto->carpeta = $carpeta;
        try {
            $temporales[] = $archivo = AlmacenDeFotos::traer($subida);
            // El enlace de subida sigue vivo unos minutos: se procesa solo lo que se revisó.
            if (! hash_equals($foto->huella, (string) hash_file('sha256', $archivo))) {
                $this->failed(null);

                return;
            }
            foreach (VersionesDeFoto::preparar($archivo, $foto->tipo) as $version => $listo) {
                $temporales[] = $listo;
                AlmacenDeFotos::guardar($foto->ruta($version), $listo);
            }
            $guardada = Foto::query()->whereKey($foto->id)->where('estado', Foto::PROCESANDO)
                ->update(['estado' => Foto::LISTA, 'carpeta' => $carpeta, 'subida' => null, 'updated_at' => now()]);
            // Otro proceso terminó antes, o la quitaron mientras tanto: esta copia sobra.
            AlmacenDeFotos::disco()->{$guardada === 1 ? 'delete' : 'deleteDirectory'}($guardada === 1 ? $subida : AlmacenDeFotos::CARPETA.'/'.$carpeta);
        } catch (Throwable $error) {
            rescue(fn () => AlmacenDeFotos::disco()->deleteDirectory(AlmacenDeFotos::CARPETA.'/'.$carpeta), report: false);
            throw $error;
        } finally {
            foreach ($temporales as $temporal) {
                @unlink($temporal);
            }
        }
    }

    /** Queda a la vista de Administración, que puede quitarla o subirla otra vez. */
    public function failed(?Throwable $error): void
    {
        Foto::query()->whereKey($this->fotoId)->where('estado', Foto::PROCESANDO)->update(['estado' => Foto::FALLO, 'updated_at' => now()]);
    }
}
