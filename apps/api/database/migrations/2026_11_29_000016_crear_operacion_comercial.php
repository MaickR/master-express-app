<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('asignaciones_comerciales', function (Blueprint $tabla): void {
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->foreignId('vendedor_id')->constrained('users')->restrictOnDelete();
            $tabla->primary(['registro_id', 'vendedor_id']);
        });

        Schema::create('ventas', function (Blueprint $tabla): void {
            $tabla->uuid('id')->primary();
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->foreignId('vendedor_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('paquete_id')->constrained('paquetes')->restrictOnDelete();
            $tabla->unsignedInteger('revision_paquete');
            $tabla->string('referencia', 40);
            $tabla->string('nombre_paquete', 120);
            $tabla->unsignedInteger('precio_cop');
            $tabla->json('componentes');
            $tabla->timestamp('created_at')->index();
        });

        Schema::create('abonos', function (Blueprint $tabla): void {
            $tabla->uuid('id')->primary();
            $tabla->foreignUuid('venta_id')->constrained('ventas')->restrictOnDelete();
            $tabla->foreignId('registrado_por')->constrained('users')->restrictOnDelete();
            $tabla->string('serie', 40);
            $tabla->string('referencia_fisica', 64);
            $tabla->unique(['serie', 'referencia_fisica']);
            $tabla->unsignedInteger('importe_cop');
            $tabla->string('medio', 50);
            $tabla->foreignId('confirmado_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamp('confirmado_en')->nullable()->index();
            $tabla->timestamp('created_at');
        });

        Schema::create('operaciones_comerciales', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->uuid('operation_id');
            $tabla->unique(['actor_id', 'operation_id']);
            $tabla->string('accion', 24);
            $tabla->char('huella', 64);
            $tabla->foreignUuid('venta_id')->constrained('ventas')->restrictOnDelete();
            $tabla->foreignUuid('abono_id')->nullable()->constrained('abonos')->restrictOnDelete();
            $tabla->json('resultado');
            $tabla->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('operaciones_comerciales');
        Schema::dropIfExists('abonos');
        Schema::dropIfExists('ventas');
        Schema::dropIfExists('asignaciones_comerciales');
    }
};
