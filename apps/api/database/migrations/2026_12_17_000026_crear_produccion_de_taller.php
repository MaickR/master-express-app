<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('articulos_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->string('nombre', 120);
            $tabla->string('referencia', 40);
            $tabla->string('referencia_normalizada', 40);
            $tabla->string('variante', 80)->nullable();
            $tabla->string('variante_normalizada', 80)->default('');
            $tabla->string('unidad_base', 24);
            $tabla->string('unidad_normalizada', 24);
            $tabla->string('modalidad', 24);
            $tabla->boolean('reutilizable')->default(false);
            $tabla->boolean('elaborado')->default(false);
            $tabla->boolean('personalizado')->default(false);
            $tabla->boolean('materia_prima')->default(false);
            $tabla->json('campos_especificacion');
            $tabla->boolean('activo')->default(true);
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->foreignId('creado_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
            $tabla->unique(['referencia_normalizada', 'variante_normalizada'], 'articulos_taller_referencia');
            $tabla->index(['activo', 'nombre'], 'articulos_taller_activos');
        });

        Schema::create('necesidades_preparacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('ceremonia_id')->unique()->constrained('ceremonias')->restrictOnDelete();
            $tabla->timestamps();
        });

        Schema::create('renglones_preparacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('necesidad_id')->constrained('necesidades_preparacion')->restrictOnDelete();
            $tabla->foreignId('articulo_id')->nullable()->constrained('articulos_taller')->restrictOnDelete();
            $tabla->unsignedBigInteger('articulo_clave')->default(0);
            $tabla->string('finalidad', 120);
            $tabla->string('finalidad_normalizada', 120);
            $tabla->string('estado', 20);
            $tabla->unsignedInteger('cantidad_confirmada')->nullable();
            $tabla->date('plazo_preparacion')->nullable();
            $tabla->foreignId('responsable_id')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->unsignedInteger('revision_especificacion')->default(1);
            $tabla->json('especificacion')->nullable();
            $tabla->json('corte_origen');
            $tabla->unsignedInteger('colectivo_por_hacer')->default(0);
            $tabla->unsignedInteger('colectivo_en_elaboracion')->default(0);
            $tabla->unsignedInteger('colectivo_listas')->default(0);
            $tabla->unsignedTinyInteger('trabajo_abierto')->default(0);
            $tabla->timestamps();
            $tabla->unique(['necesidad_id', 'articulo_clave', 'finalidad_normalizada'], 'renglones_preparacion_unicos');
            $tabla->index(['plazo_preparacion', 'id'], 'renglones_preparacion_plazo');
            $tabla->index(['necesidad_id', 'estado'], 'renglones_preparacion_estado');
        });

        Schema::create('cubiertas_preparacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('renglon_id')->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->unsignedInteger('cantidad');
            $tabla->string('estado', 20);
            $tabla->json('especificacion')->nullable();
            $tabla->unsignedInteger('revision_especificacion')->default(1);
            $tabla->timestamps();
            $tabla->unique(['renglon_id', 'registro_id'], 'cubiertas_preparacion_unicas');
            $tabla->index(['renglon_id', 'estado'], 'cubiertas_preparacion_estado');
        });

        Schema::create('capacidades_preparacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->string('nombre', 80);
            $tabla->string('unidad_base', 24);
            $tabla->string('unidad_normalizada', 24);
            $tabla->unsignedInteger('unidades_por_jornada');
            $tabla->foreignId('creado_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
        });

        Schema::create('jornadas_preparacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('capacidad_id')->constrained('capacidades_preparacion')->restrictOnDelete();
            $tabla->date('fecha');
            $tabla->unique(['capacidad_id', 'fecha'], 'jornadas_preparacion_unicas');
        });

        Schema::create('capacidades_renglon', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('renglon_id')->unique()->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->foreignId('capacidad_id')->constrained('capacidades_preparacion')->restrictOnDelete();
            $tabla->index(['capacidad_id', 'renglon_id'], 'capacidades_renglon_recurso');
        });

        Schema::create('avisos_preparacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('renglon_id')->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->string('texto', 240);
            $tabla->string('origen', 16);
            $tabla->foreignId('creado_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamp('resuelto_en')->nullable();
            $tabla->timestamps();
            $tabla->index(['renglon_id', 'resuelto_en'], 'avisos_preparacion_vigentes');
        });

        Schema::create('revisiones_preparacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('renglon_id')->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->unsignedInteger('revision');
            $tabla->unsignedInteger('cantidad_anterior')->nullable();
            $tabla->unsignedInteger('cantidad_nueva')->nullable();
            $tabla->string('estado_anterior', 20)->nullable();
            $tabla->string('estado_nuevo', 20);
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('causa', 180);
            $tabla->json('detalle')->nullable();
            $tabla->timestamp('created_at')->useCurrent();
            $tabla->index(['renglon_id', 'id'], 'revisiones_preparacion_renglon');
        });

        Schema::create('operaciones_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->char('intencion', 36);
            $tabla->string('accion', 40);
            $tabla->char('huella', 64);
            $tabla->foreignId('ceremonia_id')->nullable()->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('renglon_id')->nullable()->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->json('constancia');
            $tabla->timestamp('created_at')->useCurrent();
            $tabla->unique(['actor_id', 'intencion'], 'operaciones_taller_intencion');
            $tabla->index(['renglon_id', 'id'], 'operaciones_taller_renglon');
        });

        Schema::create('movimientos_produccion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('operacion_id')->unique()->constrained('operaciones_taller')->restrictOnDelete();
            $tabla->foreignId('renglon_id')->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('responsable_id')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->string('ambito', 16);
            $tabla->string('origen', 20);
            $tabla->string('destino', 20);
            $tabla->unsignedInteger('cantidad');
            $tabla->json('registros')->nullable();
            $tabla->unsignedInteger('revision');
            $tabla->unsignedInteger('revision_especificacion');
            $tabla->json('especificacion')->nullable();
            $tabla->string('causa', 40)->nullable();
            $tabla->timestamp('created_at')->useCurrent();
            $tabla->index(['renglon_id', 'id'], 'movimientos_produccion_renglon');
        });

        DB::statement("ALTER TABLE articulos_taller ADD CONSTRAINT articulos_taller_modalidad CHECK (modalidad IN ('reutilizable', 'elaborado', 'personalizado', 'consumible', 'terminado'))");
        DB::statement("ALTER TABLE renglones_preparacion ADD CONSTRAINT renglones_preparacion_estado CHECK (estado IN ('por_definir', 'no_requerido', 'confirmado')), ADD CONSTRAINT renglones_preparacion_confirmacion CHECK ((estado = 'confirmado' AND cantidad_confirmada > 0 AND trabajo_abierto = 1) OR (estado <> 'confirmado' AND cantidad_confirmada IS NULL AND trabajo_abierto = 0 AND colectivo_por_hacer = 0 AND colectivo_en_elaboracion = 0 AND colectivo_listas = 0))");
        DB::statement("ALTER TABLE cubiertas_preparacion ADD CONSTRAINT cubiertas_preparacion_cantidad CHECK (cantidad > 0), ADD CONSTRAINT cubiertas_preparacion_estado CHECK (estado IN ('por_hacer', 'en_elaboracion', 'lista'))");
        DB::statement('ALTER TABLE capacidades_preparacion ADD CONSTRAINT capacidades_preparacion_ritmo CHECK (unidades_por_jornada > 0)');
        DB::statement("ALTER TABLE avisos_preparacion ADD CONSTRAINT avisos_preparacion_origen CHECK (origen = 'manual')");
        DB::statement('ALTER TABLE movimientos_produccion ADD CONSTRAINT movimientos_produccion_cantidad CHECK (cantidad > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('movimientos_produccion');
        Schema::dropIfExists('operaciones_taller');
        Schema::dropIfExists('revisiones_preparacion');
        Schema::dropIfExists('avisos_preparacion');
        Schema::dropIfExists('capacidades_renglon');
        Schema::dropIfExists('jornadas_preparacion');
        Schema::dropIfExists('capacidades_preparacion');
        Schema::dropIfExists('cubiertas_preparacion');
        Schema::dropIfExists('renglones_preparacion');
        Schema::dropIfExists('necesidades_preparacion');
        Schema::dropIfExists('articulos_taller');
    }
};
