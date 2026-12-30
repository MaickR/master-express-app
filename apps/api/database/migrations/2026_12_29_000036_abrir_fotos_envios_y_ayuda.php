<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Fotos privadas por persona, envío de las impresas, mensajes de ayuda y correos al graduando. */
return new class extends Migration
{
    public function up(): void
    {
        // La fecha en que la compra quedó pagada y confirmada. Se escribe una vez y no se borra: abre la descarga para siempre.
        Schema::table('ventas', function (Blueprint $tabla): void {
            $tabla->timestamp('pagada_en')->nullable()->index();
        });
        $pagadas = DB::table('abonos')->whereNotNull('confirmado_en')->groupBy('venta_id')->selectRaw('venta_id, SUM(importe_cop) confirmado, MAX(confirmado_en) ultimo');
        DB::table('ventas')->joinSub($pagadas, 'pagos', 'pagos.venta_id', '=', 'ventas.id')->whereColumn('pagos.confirmado', '>=', 'ventas.precio_cop')
            ->orderBy('ventas.id')->select('ventas.id', 'pagos.ultimo')->get()
            ->each(fn (object $venta) => DB::table('ventas')->where('id', $venta->id)->update(['pagada_en' => $venta->ultimo]));

        Schema::create('fotos', function (Blueprint $tabla): void {
            $tabla->id();
            // La misma imagen se guarda una sola vez, aunque salga en varias personas.
            $tabla->char('huella', 64)->unique();
            $tabla->uuid('carpeta')->nullable();
            $tabla->string('subida', 120)->nullable();
            $tabla->string('nombre', 200);
            $tabla->string('tipo', 3);
            $tabla->unsignedInteger('bytes');
            $tabla->unsignedSmallInteger('ancho');
            $tabla->unsignedSmallInteger('alto');
            $tabla->date('tomada_el')->nullable();
            $tabla->string('estado', 12);
            $tabla->foreignId('subida_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
        });

        Schema::create('subidas_de_fotos', function (Blueprint $tabla): void {
            $tabla->uuid('id')->primary();
            $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('registro_id')->constrained('registros')->cascadeOnDelete();
            $tabla->string('nombre', 200);
            $tabla->string('tipo', 3);
            $tabla->string('ruta', 120);
            $tabla->foreignId('foto_id')->nullable()->constrained('fotos')->nullOnDelete();
            $tabla->uuid('operation_id');
            $tabla->char('contenido', 64);
            $tabla->timestamp('vence_en')->index();
            $tabla->timestamps();
            $tabla->unique(['user_id', 'operation_id']);
        });

        Schema::create('fotos_de_personas', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('foto_id')->constrained('fotos')->restrictOnDelete();
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->foreignUuid('venta_id')->nullable()->constrained('ventas')->restrictOnDelete();
            $tabla->string('estado', 12);
            $tabla->timestamp('publicada_en')->nullable();
            $tabla->timestamp('vista_en')->nullable();
            $tabla->timestamp('descargada_en')->nullable();
            $tabla->timestamp('retirada_en')->nullable();
            $tabla->string('motivo_retiro', 300)->nullable();
            $tabla->timestamps();
            $tabla->unique(['foto_id', 'registro_id']);
            $tabla->index(['registro_id', 'estado']);
            $tabla->index(['venta_id', 'estado']);
        });

        Schema::create('eventos_de_fotos', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('registro_id')->nullable()->constrained('registros')->nullOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('accion', 20);
            $tabla->json('detalle');
            $tabla->uuid('operation_id')->nullable();
            $tabla->char('huella', 64)->nullable();
            $tabla->json('resultado')->nullable();
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
        });

        Schema::create('descargas_de_fotos', function (Blueprint $tabla): void {
            $tabla->uuid('id')->primary();
            $tabla->foreignUuid('venta_id')->constrained('ventas')->restrictOnDelete();
            $tabla->char('conjunto', 64);
            $tabla->string('estado', 12);
            $tabla->timestamps();
            $tabla->unique(['venta_id', 'conjunto']);
        });

        Schema::create('envios_de_fotos', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignUuid('venta_id')->unique()->constrained('ventas')->restrictOnDelete();
            $tabla->string('modo', 12);
            foreach (['departamento' => 80, 'ciudad' => 120, 'direccion' => 200, 'barrio' => 120, 'indicaciones' => 300, 'recibe' => 150, 'celular' => 10] as $campo => $largo) {
                $tabla->string($campo, $largo)->nullable();
            }
            $tabla->string('estado', 12)->index();
            $tabla->string('transportadora', 80)->nullable();
            $tabla->string('guia', 60)->nullable();
            $tabla->string('entregado_a', 150)->nullable();
            $tabla->string('motivo', 300)->nullable();
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->timestamps();
        });

        Schema::create('eventos_de_envios', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('envio_id')->constrained('envios_de_fotos')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('accion', 20);
            $tabla->json('detalle');
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
        });

        Schema::create('mensajes_de_graduandos', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $tabla->string('motivo', 12);
            $tabla->string('estado', 12);
            $tabla->string('recibo', 64)->nullable();
            $tabla->foreignId('foto_de_persona_id')->nullable()->constrained('fotos_de_personas')->restrictOnDelete();
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->timestamp('por_ver_en')->nullable();
            $tabla->timestamps();
            $tabla->index(['estado', 'motivo']);
        });

        Schema::create('respuestas_de_mensajes', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('mensaje_id')->constrained('mensajes_de_graduandos')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('accion', 12);
            $tabla->string('texto', 1000)->nullable();
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
        });

        Schema::create('avisos_a_graduandos', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('registro_id')->constrained('registros')->cascadeOnDelete();
            $tabla->foreignId('graduando_id')->constrained('graduandos')->cascadeOnDelete();
            $tabla->string('tipo', 12);
            $tabla->foreignId('movimiento_id')->nullable()->constrained('movimientos_graduacion')->cascadeOnDelete();
            $tabla->string('estado', 12);
            $tabla->unsignedSmallInteger('intentos')->default(0);
            $tabla->timestamp('sale_en');
            $tabla->timestamp('enviado_en')->nullable();
            $tabla->string('motivo', 20)->nullable();
            $tabla->timestamps();
            $tabla->index(['estado', 'sale_en']);
            $tabla->index(['graduando_id', 'tipo', 'estado']);
        });
    }

    public function down(): void
    {
        foreach (['avisos_a_graduandos', 'respuestas_de_mensajes', 'mensajes_de_graduandos', 'eventos_de_envios', 'envios_de_fotos', 'descargas_de_fotos', 'eventos_de_fotos', 'fotos_de_personas', 'subidas_de_fotos', 'fotos'] as $tabla) {
            Schema::dropIfExists($tabla);
        }
        Schema::table('ventas', fn (Blueprint $tabla) => $tabla->dropColumn('pagada_en'));
    }
};
