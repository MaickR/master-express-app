<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paquetes', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->string('referencia', 40)->unique();
            $tabla->string('nombre', 120);
            $tabla->string('descripcion', 1000)->nullable();
            $tabla->unsignedInteger('precio');
            $tabla->json('componentes')->nullable();
            $tabla->boolean('activo')->default(true);
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->foreignId('creado_por')->nullable()->constrained('users')->nullOnDelete();
            $tabla->foreignId('actualizado_por')->nullable()->constrained('users')->nullOnDelete();
            $tabla->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paquetes');
    }
};
