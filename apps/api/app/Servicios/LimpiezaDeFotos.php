<?php

namespace App\Servicios;

use App\Jobs\ProcesarFoto;
use App\Models\Foto;
use Illuminate\Support\Facades\DB;

/** Borra lo que quedó huérfano: subidas sin terminar, fotos que no son de nadie y archivos de «Descargar todas». */
final class LimpiezaDeFotos
{
    /** @return array{subidas: int, fotos: int, descargas: int} */
    public static function correr(): array
    {
        $disco = AlmacenDeFotos::disco();
        $hecho = ['subidas' => 0, 'fotos' => 0, 'descargas' => 0];

        // Una foto que nadie procesó en media hora vuelve a la cola.
        Foto::query()->where('estado', Foto::PROCESANDO)->where('updated_at', '<', now()->subMinutes(30))->limit(200)->get()->each(function (Foto $foto): void {
            $foto->touch();
            ProcesarFoto::encolar($foto->id);
        });

        $enUso = Foto::query()->whereNotNull('subida')->select('subida');
        foreach (DB::table('subidas_de_fotos')->where('vence_en', '<', now())->whereNotIn('ruta', $enUso)->limit(1000)->get(['id', 'ruta']) as $subida) {
            // Un enlace viejo pudo dejar el archivo otra vez después de registrarlo.
            $disco->delete($subida->ruta);
            $hecho['subidas'] += DB::table('subidas_de_fotos')->where('id', $subida->id)->delete();
        }

        foreach (Foto::query()->whereDoesntHave('personas')->where('updated_at', '<', now()->subHour())->limit(500)->pluck('id') as $id) {
            $hecho['fotos'] += DB::transaction(function () use ($id, $disco): int {
                $foto = Foto::query()->lockForUpdate()->find($id);
                if ($foto === null || $foto->personas()->lockForUpdate()->exists()) {
                    return 0;
                }
                if ($foto->carpeta !== null) {
                    $disco->deleteDirectory(AlmacenDeFotos::CARPETA.'/'.$foto->carpeta);
                }
                if ($foto->subida !== null) {
                    $disco->delete($foto->subida);
                }

                return (int) $foto->delete();
            });
        }

        foreach (DB::table('descargas_de_fotos')->where('updated_at', '<', now()->subDay())->limit(500)->pluck('id') as $id) {
            $disco->delete(AlmacenDeFotos::DESCARGAS."/{$id}.zip");
            $hecho['descargas'] += DB::table('descargas_de_fotos')->where('id', $id)->delete();
        }

        return $hecho;
    }
}
