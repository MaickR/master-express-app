<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Una venta escrita por el código anterior mientras corría 000023 queda sin folio.
 * Se numera después del máximo existente y la secuencia nunca queda por debajo de él.
 * Los folios ya asignados no cambian.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            $secuencia = DB::table('secuencias')->where('nombre', 'venta')->lockForUpdate()->first();
            $numero = max((int) ($secuencia->valor ?? 0), (int) DB::table('ventas')->max('folio'));
            $pendientes = DB::table('ventas')->whereNull('folio')->orderBy('created_at')->orderBy('id')->lockForUpdate()->pluck('id');
            foreach ($pendientes as $id) {
                DB::table('ventas')->where('id', $id)->update(['folio' => ++$numero]);
            }
            DB::table('secuencias')->updateOrInsert(['nombre' => 'venta'], ['valor' => $numero]);
        });
    }

    public function down(): void
    {
        // Los folios ya comunicados se conservan.
    }
};
