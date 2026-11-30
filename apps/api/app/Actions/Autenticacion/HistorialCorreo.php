<?php

namespace App\Actions\Autenticacion;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Throwable;

class HistorialCorreo
{
    public static function registrar(string $tipo, string $estado, ?string $referencia = null): void
    {
        try {
            if (! Schema::hasTable('historial_comunicaciones')) {
                return;
            }
            DB::table('historial_comunicaciones')->insert([
                'tipo' => $tipo, 'estado' => $estado, 'referencia' => $referencia, 'created_at' => now(),
            ]);
        } catch (Throwable) {
            // El registro auxiliar jamás reintenta un correo que pudo haberse enviado.
            Log::warning('No se pudo registrar el estado de una comunicación.', ['tipo' => $tipo, 'estado' => $estado]);
        }
    }
}
