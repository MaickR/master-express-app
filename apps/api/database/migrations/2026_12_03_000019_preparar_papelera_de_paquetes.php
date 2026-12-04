<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('paquetes', function (Blueprint $tabla): void {
            $tabla->timestamp('retirado_en')->nullable()->index();
        });

        Schema::create('auditoria_paquetes', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('paquete_id')->constrained('paquetes')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('accion', 30);
            $tabla->timestamp('created_at');
        });
    }

    public function down(): void
    {
        // Resguarda retiradas y restauraciones si se intenta revertir la migración.
        if (DB::table('auditoria_paquetes')->exists()) {
            throw new RuntimeException('La papelera ya tiene operaciones auditadas.');
        }
        Schema::dropIfExists('auditoria_paquetes');
        Schema::table('paquetes', fn (Blueprint $tabla) => $tabla->dropColumn('retirado_en'));
    }
};
