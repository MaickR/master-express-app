<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ventas', function (Blueprint $tabla): void {
            // Una venta anulada no se borra: Taller y los informes necesitan saber qué era.
            $tabla->timestamp('anulada_en')->nullable()->index();
            $tabla->foreignId('anulada_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->string('motivo_anulacion', 300)->nullable();
        });
        Schema::table('abonos', function (Blueprint $tabla): void {
            // Un recibo físico puede pagar las compras de varias personas. Cada una lleva su parte del mismo recibo.
            $tabla->unsignedTinyInteger('parte')->default(1);
            $tabla->unsignedTinyInteger('partes')->default(1);
            $tabla->unique(['serie', 'referencia_fisica', 'parte'], 'abonos_recibo_parte_unico');
            $tabla->dropUnique(['serie', 'referencia_fisica']);
            // Lo que Finanzas encontró distinto. El abono sigue pendiente.
            $tabla->string('novedad', 300)->nullable();
            $tabla->foreignId('novedad_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamp('novedad_en')->nullable();
        });
        // Quien registró un vendedor ya puede comprar. Administración sigue viendo la revisión pendiente.
        DB::table('registros')->where('origen_operativo', 'provisional')->where('revision_operativa', 'pendiente')->update(['comercializable' => true]);
    }

    public function down(): void
    {
        Schema::table('abonos', function (Blueprint $tabla): void {
            $tabla->unique(['serie', 'referencia_fisica']);
            $tabla->dropUnique('abonos_recibo_parte_unico');
            $tabla->dropConstrainedForeignId('novedad_por');
            $tabla->dropColumn(['parte', 'partes', 'novedad', 'novedad_en']);
        });
        Schema::table('ventas', function (Blueprint $tabla): void {
            $tabla->dropConstrainedForeignId('anulada_por');
            $tabla->dropIndex(['anulada_en']);
            $tabla->dropColumn(['anulada_en', 'motivo_anulacion']);
        });
    }
};
