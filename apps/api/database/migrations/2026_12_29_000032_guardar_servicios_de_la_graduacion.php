<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const string SIN_DECLARAR = 'Ámbito institucional (sin sede declarada)';

    public function up(): void
    {
        // * Los del evento son del día. Los de una ceremonia existen solo si pidió algo distinto; nulo significa «los del día».
        foreach (['eventos', 'ceremonias'] as $nombre) {
            Schema::table($nombre, function (Blueprint $tabla): void {
                $tabla->json('servicios')->nullable();
                $tabla->string('servicio_otro', 120)->nullable();
            });
        }
        DB::table('eventos')->join('peticiones', 'peticiones.id', '=', 'eventos.peticion_id')
            ->select('eventos.id', 'peticiones.datos')->orderBy('eventos.id')->each(function (object $fila): void {
                $datos = json_decode($fila->datos, true);
                if (($datos['servicios'] ?? []) !== []) {
                    DB::table('eventos')->where('id', $fila->id)->update(['servicios' => json_encode($datos['servicios']), 'servicio_otro' => $datos['servicio_otro'] ?? null]);
                }
            });

        DB::table('sedes')->where('nombre', self::SIN_DECLARAR)->orderBy('id')->get(['id', 'institucion_id'])->each(function (object $sede): void {
            $ocupado = DB::table('sedes')->where('institucion_id', $sede->institucion_id)->where('nombre', 'Principal')->exists();
            DB::table('sedes')->where('id', $sede->id)->update(['nombre' => $ocupado ? 'Principal (general)' : 'Principal']);
        });
    }

    public function down(): void
    {
        // * El nombre de la sede no se devuelve: «Principal» también pudo escribirlo una persona.
        foreach (['ceremonias', 'eventos'] as $nombre) {
            Schema::table($nombre, function (Blueprint $tabla): void {
                $tabla->dropColumn(['servicios', 'servicio_otro']);
            });
        }
    }
};
