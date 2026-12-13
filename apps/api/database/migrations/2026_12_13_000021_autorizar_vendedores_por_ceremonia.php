<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('graduandos', function (Blueprint $tabla): void {
            $tabla->string('nombres', 150)->nullable()->after('nombre_completo');
            $tabla->string('apellidos', 150)->nullable()->after('nombres');
        });

        Schema::table('registros', function (Blueprint $tabla): void {
            $tabla->string('origen_operativo', 24)->default('institucional');
            $tabla->string('revision_operativa', 24)->nullable();
            $tabla->boolean('comercializable')->default(true);
            $tabla->index(['ceremonia_id', 'comercializable'], 'registros_ceremonia_comercializable');
        });

        Schema::create('autorizaciones_ceremonia', function (Blueprint $tabla): void {
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('vendedor_id')->constrained('users')->restrictOnDelete();
            $tabla->primary(['ceremonia_id', 'vendedor_id']);
            $tabla->index('vendedor_id');
        });

        Schema::create('auditoria_autorizaciones_ceremonia', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('vendedor_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('accion', 16);
            $tabla->timestamp('created_at');
            $tabla->index(['vendedor_id', 'id']);
        });

        Schema::create('revisiones_identidad', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('vendedor_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('graduando_coincidente_id')->nullable()->constrained('graduandos')->restrictOnDelete();
            $tabla->foreignId('graduando_correspondiente_id')->nullable()->constrained('graduandos')->restrictOnDelete();
            $tabla->foreignId('registro_id')->nullable()->constrained('registros')->restrictOnDelete();
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->string('nombres', 150);
            $tabla->string('apellidos', 150);
            $tabla->string('tipo_documento', 2)->nullable();
            $tabla->string('numero_documento', 30)->nullable();
            $tabla->string('correo', 254)->nullable();
            $tabla->string('motivo', 32);
            $tabla->string('estado', 16)->default('pendiente');
            $tabla->string('resolucion', 32)->nullable();
            $tabla->foreignId('resuelta_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamp('resuelta_en')->nullable();
            $tabla->timestamps();
            $tabla->unique(['vendedor_id', 'operation_id'], 'revisiones_operacion_unica');
            $tabla->index(['estado', 'id']);
        });

        Schema::create('operaciones_altas_operativas', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->uuid('operation_id');
            $tabla->unique(['actor_id', 'operation_id'], 'altas_operacion_unica');
            $tabla->char('huella', 64);
            $tabla->foreignId('registro_id')->nullable()->constrained('registros')->restrictOnDelete();
            $tabla->foreignId('revision_id')->nullable()->constrained('revisiones_identidad')->restrictOnDelete();
            $tabla->json('resultado');
            $tabla->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('operaciones_altas_operativas');
        Schema::dropIfExists('revisiones_identidad');
        Schema::dropIfExists('auditoria_autorizaciones_ceremonia');
        Schema::dropIfExists('autorizaciones_ceremonia');
        Schema::table('registros', function (Blueprint $tabla): void {
            $tabla->dropIndex('registros_ceremonia_comercializable');
            $tabla->dropColumn(['origen_operativo', 'revision_operativa', 'comercializable']);
        });
        Schema::table('graduandos', function (Blueprint $tabla): void {
            $tabla->dropColumn(['nombres', 'apellidos']);
        });
    }
};
