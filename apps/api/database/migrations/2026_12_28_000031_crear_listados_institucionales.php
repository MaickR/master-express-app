<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cargas_listado', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            // * Quien sube declara que puede entregar estos datos. Queda quién (actor) y cuándo (created_at).
            $tabla->boolean('declaro_autorizacion');
            $tabla->json('resultado');
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
        });

        Schema::create('confirmaciones_listado', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('evento_id')->constrained('eventos')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->uuid('operation_id');
            $tabla->unsignedInteger('cantidad');
            $tabla->char('huella', 64);
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
            $tabla->index(['evento_id', 'id']);
        });

        Schema::create('revisiones_listado', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('autor_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('graduando_id')->constrained('graduandos')->restrictOnDelete();
            $tabla->string('motivo', 24);
            $tabla->string('nombre', 255);
            $tabla->string('tipo_documento', 2);
            $tabla->string('numero_documento', 30);
            $tabla->json('datos');
            $tabla->string('estado', 16)->default('pendiente');
            // * Mientras está pendiente, un mismo documento cabe una sola vez por ceremonia.
            $tabla->string('pendiente', 64)->nullable()->unique();
            $tabla->text('respuesta')->nullable();
            $tabla->foreignId('decidida_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamp('decidida_en')->nullable();
            $tabla->timestamps();
            $tabla->index(['estado', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('revisiones_listado');
        Schema::dropIfExists('confirmaciones_listado');
        Schema::dropIfExists('cargas_listado');
    }
};
