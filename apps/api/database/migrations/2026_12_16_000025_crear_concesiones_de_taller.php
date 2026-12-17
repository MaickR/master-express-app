<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('concesiones_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('cuenta_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->timestamp('vigente_desde');
            $tabla->timestamp('vigente_hasta')->nullable();
            // 1 mientras está vigente. Nulo al revocar, para conservar el historial sin duplicar la vigencia.
            $tabla->unsignedTinyInteger('marca_vigente')->nullable();
            $tabla->foreignId('concedida_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamp('revocada_en')->nullable();
            $tabla->foreignId('revocada_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
            $tabla->unique(['cuenta_id', 'ceremonia_id', 'marca_vigente'], 'concesiones_taller_vigencia_unica');
            $tabla->index(['cuenta_id', 'marca_vigente', 'ceremonia_id'], 'concesiones_taller_cuenta');
            $tabla->index(['ceremonia_id', 'marca_vigente'], 'concesiones_taller_ceremonia');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('concesiones_taller');
    }
};
