<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Inventario físico de Taller (ME-TAL-F3). Las existencias se guardan por artículo y ubicación; el historial
 * de movimientos es la auditoría y no se modifica. Las prendas prestadas viven en custodias, fuera de la existencia.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ubicaciones_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->string('nombre', 80);
            $tabla->string('nombre_normalizado', 80)->unique();
            $tabla->string('descripcion', 160)->nullable();
            $tabla->boolean('activa')->default(true);
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->foreignId('creada_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
        });

        Schema::create('concesiones_ubicacion_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('cuenta_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('ubicacion_id')->constrained('ubicaciones_taller')->restrictOnDelete();
            $tabla->timestamp('vigente_desde');
            // 1 mientras está vigente. Nulo al revocar, para conservar el historial sin duplicar la vigencia.
            $tabla->unsignedTinyInteger('marca_vigente')->nullable();
            $tabla->foreignId('concedida_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamp('revocada_en')->nullable();
            $tabla->foreignId('revocada_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
            $tabla->unique(['cuenta_id', 'ubicacion_id', 'marca_vigente'], 'concesiones_ubicacion_vigencia_unica');
            $tabla->index(['ubicacion_id', 'marca_vigente'], 'concesiones_ubicacion_ubicacion');
        });

        Schema::create('existencias_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('articulo_id')->constrained('articulos_taller')->restrictOnDelete();
            $tabla->foreignId('ubicacion_id')->constrained('ubicaciones_taller')->restrictOnDelete();
            // Nulo: sin conteo inicial. Un conteo con cero es un cero verificado.
            $tabla->timestamp('conteo_inicial_en')->nullable();
            $tabla->foreignId('conteo_inicial_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->unsignedInteger('aptas')->default(0);
            $tabla->unsignedInteger('danadas')->default(0);
            $tabla->unsignedInteger('por_inspeccionar')->default(0);
            $tabla->unsignedInteger('apartadas')->default(0);
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->timestamps();
            $tabla->unique(['articulo_id', 'ubicacion_id'], 'existencias_taller_unicas');
            $tabla->index(['ubicacion_id', 'articulo_id'], 'existencias_taller_ubicacion');
        });

        Schema::create('apartados_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('renglon_id')->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('existencia_id')->constrained('existencias_taller')->restrictOnDelete();
            $tabla->foreignId('articulo_id')->constrained('articulos_taller')->restrictOnDelete();
            $tabla->foreignId('ubicacion_id')->constrained('ubicaciones_taller')->restrictOnDelete();
            $tabla->unsignedInteger('cantidad');
            $tabla->unsignedInteger('pendientes');
            $tabla->unsignedInteger('entregadas')->default(0);
            $tabla->unsignedInteger('prestadas')->default(0);
            $tabla->unsignedInteger('liberadas')->default(0);
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->foreignId('creado_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
            $tabla->index(['renglon_id', 'id'], 'apartados_taller_renglon');
            $tabla->index(['existencia_id', 'pendientes'], 'apartados_taller_existencia');
        });

        Schema::create('custodias_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('apartado_id')->constrained('apartados_taller')->restrictOnDelete();
            $tabla->foreignId('renglon_id')->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->foreignId('ceremonia_id')->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('existencia_id')->constrained('existencias_taller')->restrictOnDelete();
            $tabla->foreignId('articulo_id')->constrained('articulos_taller')->restrictOnDelete();
            $tabla->foreignId('ubicacion_id')->constrained('ubicaciones_taller')->restrictOnDelete();
            $tabla->foreignId('registro_id')->nullable()->constrained('registros')->restrictOnDelete();
            $tabla->unsignedInteger('prestadas');
            $tabla->unsignedInteger('devueltas_aptas')->default(0);
            $tabla->unsignedInteger('devueltas_danadas')->default(0);
            $tabla->unsignedInteger('devueltas_inspeccion')->default(0);
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->timestamps();
            $tabla->index(['ubicacion_id', 'id'], 'custodias_taller_ubicacion');
            $tabla->index(['ceremonia_id', 'id'], 'custodias_taller_ceremonia');
        });

        Schema::create('salidas_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('apartado_id')->constrained('apartados_taller')->restrictOnDelete();
            $tabla->foreignId('renglon_id')->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->foreignId('registro_id')->nullable()->constrained('registros')->restrictOnDelete();
            $tabla->string('tipo', 12);
            $tabla->unsignedInteger('cantidad');
            $tabla->foreignId('custodia_id')->nullable()->constrained('custodias_taller')->restrictOnDelete();
            $tabla->timestamp('created_at')->useCurrent();
            $tabla->index(['renglon_id', 'registro_id'], 'salidas_taller_renglon');
        });

        Schema::table('operaciones_taller', function (Blueprint $tabla): void {
            $tabla->foreignId('ubicacion_id')->nullable()->after('renglon_id')->constrained('ubicaciones_taller')->restrictOnDelete();
        });

        Schema::create('movimientos_inventario', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('operacion_id')->constrained('operaciones_taller')->restrictOnDelete();
            $tabla->string('tipo', 24);
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('articulo_id')->constrained('articulos_taller')->restrictOnDelete();
            $tabla->foreignId('ubicacion_id')->constrained('ubicaciones_taller')->restrictOnDelete();
            $tabla->foreignId('existencia_id')->constrained('existencias_taller')->restrictOnDelete();
            $tabla->unsignedInteger('cantidad');
            $tabla->string('unidad', 24);
            $tabla->string('condicion', 20)->nullable();
            $tabla->string('motivo', 180);
            $tabla->foreignId('ceremonia_id')->nullable()->constrained('ceremonias')->restrictOnDelete();
            $tabla->foreignId('renglon_id')->nullable()->constrained('renglones_preparacion')->restrictOnDelete();
            $tabla->foreignId('apartado_id')->nullable()->constrained('apartados_taller')->restrictOnDelete();
            $tabla->foreignId('custodia_id')->nullable()->constrained('custodias_taller')->restrictOnDelete();
            $tabla->foreignId('registro_id')->nullable()->constrained('registros')->restrictOnDelete();
            // Instantáneas: el historial conserva lo que se movió aunque el catálogo cambie después.
            $tabla->string('articulo_nombre', 220);
            $tabla->string('ubicacion_nombre', 80);
            $tabla->json('especificacion')->nullable();
            $tabla->json('detalle')->nullable();
            $tabla->json('saldo');
            $tabla->timestamp('created_at')->useCurrent();
            $tabla->index(['ubicacion_id', 'id'], 'movimientos_inventario_ubicacion');
            $tabla->index(['articulo_id', 'id'], 'movimientos_inventario_articulo');
            $tabla->index(['ceremonia_id', 'id'], 'movimientos_inventario_ceremonia');
            $tabla->index(['operacion_id'], 'movimientos_inventario_operacion');
        });

        Schema::create('incidencias_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('operacion_id')->constrained('operaciones_taller')->restrictOnDelete();
            $tabla->string('tipo', 16);
            $tabla->foreignId('articulo_id')->constrained('articulos_taller')->restrictOnDelete();
            $tabla->foreignId('ubicacion_id')->constrained('ubicaciones_taller')->restrictOnDelete();
            $tabla->foreignId('ceremonia_id')->nullable()->constrained('ceremonias')->restrictOnDelete();
            $tabla->unsignedInteger('cantidad');
            $tabla->string('descripcion', 240);
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->timestamp('created_at')->useCurrent();
            $tabla->index(['ubicacion_id', 'id'], 'incidencias_taller_ubicacion');
        });

        Schema::table('renglones_preparacion', function (Blueprint $tabla): void {
            // Prendas listas de este trabajo que ya se llevaron al inventario. Evita acreditarlas dos veces.
            $tabla->unsignedInteger('ingresadas_inventario')->default(0)->after('colectivo_listas');
        });

        DB::statement('ALTER TABLE existencias_taller ADD CONSTRAINT existencias_taller_apartadas CHECK (apartadas <= aptas)');
        DB::statement('ALTER TABLE apartados_taller ADD CONSTRAINT apartados_taller_saldo CHECK (cantidad > 0 AND cantidad = pendientes + entregadas + prestadas + liberadas)');
        DB::statement('ALTER TABLE custodias_taller ADD CONSTRAINT custodias_taller_saldo CHECK (prestadas > 0 AND devueltas_aptas + devueltas_danadas + devueltas_inspeccion <= prestadas)');
        DB::statement("ALTER TABLE salidas_taller ADD CONSTRAINT salidas_taller_tipo CHECK (tipo IN ('entrega', 'prestamo') AND cantidad > 0)");
        DB::statement("ALTER TABLE movimientos_inventario ADD CONSTRAINT movimientos_inventario_tipo CHECK (tipo IN ('conteo_inicial', 'entrada_material', 'entrada_prendas', 'entrada_produccion', 'consumo', 'apartado', 'liberacion', 'entrega', 'prestamo', 'devolucion', 'dano', 'inspeccion'))");
        DB::statement("ALTER TABLE movimientos_inventario ADD CONSTRAINT movimientos_inventario_condicion CHECK (condicion IS NULL OR condicion IN ('apta', 'danada', 'por_inspeccionar', 'mixta'))");
        DB::statement("ALTER TABLE incidencias_taller ADD CONSTRAINT incidencias_taller_tipo CHECK (tipo IN ('dano', 'diferencia') AND cantidad > 0)");
        DB::statement('ALTER TABLE renglones_preparacion ADD CONSTRAINT renglones_preparacion_ingresadas CHECK (ingresadas_inventario <= COALESCE(cantidad_confirmada, 0))');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE renglones_preparacion DROP CHECK renglones_preparacion_ingresadas');
        Schema::table('renglones_preparacion', function (Blueprint $tabla): void {
            $tabla->dropColumn('ingresadas_inventario');
        });
        Schema::dropIfExists('incidencias_taller');
        Schema::dropIfExists('movimientos_inventario');
        Schema::table('operaciones_taller', function (Blueprint $tabla): void {
            $tabla->dropConstrainedForeignId('ubicacion_id');
        });
        Schema::dropIfExists('salidas_taller');
        Schema::dropIfExists('custodias_taller');
        Schema::dropIfExists('apartados_taller');
        Schema::dropIfExists('existencias_taller');
        Schema::dropIfExists('concesiones_ubicacion_taller');
        Schema::dropIfExists('ubicaciones_taller');
    }
};
