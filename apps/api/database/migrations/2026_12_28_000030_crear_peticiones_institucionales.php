<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // * El identificador es el número que se le dice a la institución: «Solicitud 0043».
        Schema::create('peticiones', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('institucion_id')->constrained('instituciones')->restrictOnDelete();
            $tabla->foreignId('sede_id')->nullable()->constrained('sedes')->restrictOnDelete();
            $tabla->foreignId('autor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('tipo', 16);
            $tabla->string('estado', 16);
            $tabla->foreignId('evento_id')->nullable()->constrained('eventos')->restrictOnDelete();
            $tabla->unsignedInteger('evento_revision')->nullable();
            // * Vale el evento mientras el cambio está abierto. La unicidad deja uno solo por graduación.
            $tabla->unsignedBigInteger('cambio_abierto')->nullable()->unique();
            $tabla->json('datos');
            $tabla->json('antes')->nullable();
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->timestamp('enviada_en')->nullable();
            $tabla->timestamp('decidida_en')->nullable();
            $tabla->foreignId('decidida_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->uuid('decision_operacion')->nullable();
            $tabla->char('decision_huella', 64)->nullable();
            $tabla->string('respuesta', 1000)->nullable();
            $tabla->string('aviso', 12)->nullable();
            $tabla->timestamps();
            $tabla->unique(['autor_id', 'operation_id']);
            $tabla->index(['institucion_id', 'estado']);
            $tabla->index(['estado', 'enviada_en']);
        });

        Schema::create('peticion_mensajes', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('peticion_id')->constrained('peticiones')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('lado', 16);
            $tabla->string('texto', 1000);
            $tabla->uuid('operation_id');
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
        });

        // * Solo lo que la institución puede leer: nunca notas internas, ventas ni prendas.
        Schema::create('movimientos_graduacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('evento_id')->constrained('eventos')->restrictOnDelete();
            $tabla->foreignId('actor_id')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->string('lado', 16);
            $tabla->string('accion', 32);
            $tabla->foreignId('peticion_id')->nullable()->constrained('peticiones')->restrictOnDelete();
            $tabla->json('detalle')->nullable();
            $tabla->timestamp('created_at');
            $tabla->index(['evento_id', 'id']);
        });

        Schema::table('eventos', function (Blueprint $tabla): void {
            // * Con valor: la pidió la institución. Sin valor: la creó Master Express.
            $tabla->foreignId('peticion_id')->nullable()->unique()->constrained('peticiones')->restrictOnDelete();
        });
        Schema::table('ceremonias', function (Blueprint $tabla): void {
            $tabla->string('programas_previstos')->nullable();
        });

        DB::statement("INSERT INTO movimientos_graduacion (evento_id, actor_id, lado, accion, created_at)
            SELECT id, actor_id, 'master_express', 'creada', COALESCE(created_at, NOW()) FROM eventos");
        DB::statement("INSERT INTO movimientos_graduacion (evento_id, actor_id, lado, accion, created_at)
            SELECT id, cancelado_por, 'master_express', 'cancelada', cancelado_en FROM eventos WHERE cancelado_en IS NOT NULL");
    }

    public function down(): void
    {
        Schema::table('ceremonias', fn (Blueprint $tabla) => $tabla->dropColumn('programas_previstos'));
        Schema::table('eventos', function (Blueprint $tabla): void {
            $tabla->dropForeign(['peticion_id']);
            $tabla->dropUnique(['peticion_id']);
            $tabla->dropColumn('peticion_id');
        });
        Schema::dropIfExists('movimientos_graduacion');
        Schema::dropIfExists('peticion_mensajes');
        Schema::dropIfExists('peticiones');
    }
};
