<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gastos', function (Blueprint $tabla): void {
            $tabla->uuid('id')->primary();
            $tabla->string('concepto', 160);
            $tabla->string('categoria', 80);
            $tabla->string('descripcion', 500)->nullable();
            $tabla->bigInteger('importe_cop');
            $tabla->date('fecha')->index();
            $tabla->foreignId('evento_id')->nullable()->constrained('eventos')->restrictOnDelete();
            $tabla->foreignId('ceremonia_id')->nullable()->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('responsable_id')->constrained('users')->restrictOnDelete();
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->timestamp('anulado_en')->nullable();
            $tabla->timestamps();
        });
        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE gastos ADD CONSTRAINT gasto_importe_positivo CHECK (importe_cop > 0),
                ADD CONSTRAINT gasto_relacion_unica CHECK (evento_id IS NULL OR ceremonia_id IS NULL)');
        }

        Schema::create('auditoria_gastos', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignUuid('gasto_id')->constrained('gastos')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->string('accion', 16);
            $tabla->string('motivo', 500)->nullable();
            $tabla->json('resultado');
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('auditoria_gastos');
        Schema::dropIfExists('gastos');
    }
};
