<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('auditoria_asignaciones_comerciales', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->foreignId('vendedor_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('accion', 16);
            $tabla->timestamp('created_at');
        });

        Schema::create('pagos_gastos', function (Blueprint $tabla): void {
            $tabla->foreignUuid('gasto_id')->primary()->constrained('gastos')->restrictOnDelete();
            $tabla->foreignId('confirmado_por')->constrained('users')->restrictOnDelete();
            $tabla->date('fecha_pago')->index();
            $tabla->timestamp('confirmado_en');
            $tabla->string('referencia', 120)->nullable();
            $tabla->string('medio', 50)->nullable();
        });

        Schema::create('historial_comunicaciones', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->string('tipo', 32);
            $tabla->string('estado', 24);
            $tabla->string('referencia', 80)->nullable();
            $tabla->timestamp('created_at')->index();
            $tabla->index(['tipo', 'estado']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('historial_comunicaciones');
        Schema::dropIfExists('pagos_gastos');
        Schema::dropIfExists('auditoria_asignaciones_comerciales');
    }
};
