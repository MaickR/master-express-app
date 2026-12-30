<?php

namespace Tests\MySql;

use App\Jobs\ProcesarFoto;
use App\Models\Evento;
use App\Models\Foto;
use App\Models\FotoDePersona;
use App\Models\Registro;
use App\Models\User;
use App\Servicios\AlmacenDeFotos;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Soporte\FotoFicticia;

/** Una ceremonia que ya pasó, con compras que traen fotos. */
trait EscenarioFotos
{
    use EscenarioGraduando;

    /** Una carpeta por proceso: las clases corren a la vez y Storage::fake comparte la suya. */
    protected function almacenPropio(): void
    {
        $carpeta = storage_path('framework/testing/fotos-'.getmypid());
        config(['portal.disco' => 'local', 'filesystems.disks.local.root' => $carpeta]);
        Storage::forgetDisk('local');
        File::deleteDirectory($carpeta);
        $this->beforeApplicationDestroyed(fn () => File::deleteDirectory($carpeta));
    }

    protected function pasada(Evento $evento, int $dias = 3): Evento
    {
        DB::table('eventos')->where('id', $evento->id)->update(['fecha' => $this->dia(-$dias)]);

        return $evento->refresh();
    }

    /** Vende un paquete con fotos y, si se pide, lo deja pagado y confirmado. */
    protected function comprar(Registro $registro, int $digitales = 2, int $impresas = 0, bool $pagada = true, int $precio = 100000): string
    {
        $vendedor = $this->cuenta('vendedor');
        $venta = $this->vender($vendedor, $registro, $this->paquete(['precio' => $precio, 'fotos_digitales' => $digitales, 'fotos_impresas' => $impresas]));
        if ($pagada) {
            $this->abonar($vendedor, $venta, $precio, $this->cuenta('finanzas'));
        }

        return $venta;
    }

    protected function abrir(User $admin, int $registro, string $datos, array $cambios = []): TestResponse
    {
        return $this->como($admin)->postJson('/api/administracion/fotos/subidas', $cambios + ['registro_id' => $registro, 'nombre' => 'IMG_1.jpg', 'tipo' => 'image/jpeg', 'bytes' => strlen($datos), 'operation_id' => $this->uuid()]);
    }

    /** Todo el recorrido del navegador: pedir el enlace, subir con PUT y registrar. */
    protected function subir(User $admin, int $registro, string $datos, bool $procesar = true): int
    {
        $subida = $this->abrir($admin, $registro, $datos)->assertCreated()->json('data');
        $this->call('PUT', $subida['enlace']['url'], server: ['CONTENT_TYPE' => $subida['enlace']['tipo'], 'CONTENT_LENGTH' => strlen($datos)], content: $datos)->assertNoContent();
        $foto = $this->como($admin)->postJson("/api/administracion/fotos/subidas/{$subida['id']}/registro")->assertOk()->json('data.foto_id');
        if ($procesar && Foto::query()->whereKey($foto)->value('estado') === Foto::PROCESANDO) {
            (new ProcesarFoto($foto))->handle();
        }

        return (int) FotoDePersona::query()->where('foto_id', $foto)->where('registro_id', $registro)->value('id');
    }

    /** @param list<int> $fotos */
    protected function publicar(User $admin, int $registro, string $venta, array $fotos, array $cambios = []): TestResponse
    {
        return $this->como($admin)->postJson("/api/administracion/fotos/personas/{$registro}/publicacion", $cambios + ['venta_id' => $venta, 'fotos' => $fotos, 'operation_id' => $this->uuid()]);
    }

    protected function existe(?string $ruta): bool
    {
        return AlmacenDeFotos::disco()->exists((string) $ruta);
    }

    protected function foto(int $semilla): string
    {
        return FotoFicticia::jpg($semilla);
    }
}
