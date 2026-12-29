<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Fotos por paquete, medios de pago, pedidos del portal y pagos reportados.
 * Los paquetes y las ventas anteriores quedan con las fotos «sin definir» (nulo), nunca en cero.
 * Un reporte no es un abono: vive aparte y no cambia lo abonado, el saldo ni el máximo de la venta.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('paquetes', function (Blueprint $tabla): void {
            $tabla->unsignedSmallInteger('fotos_digitales')->nullable();
            $tabla->unsignedSmallInteger('fotos_impresas')->nullable();
            $tabla->boolean('vende_portal')->default(false);
        });
        Schema::table('lineas_venta', function (Blueprint $tabla): void {
            $tabla->unsignedSmallInteger('fotos_digitales')->nullable();
            $tabla->unsignedSmallInteger('fotos_impresas')->nullable();
        });
        Schema::table('ventas', function (Blueprint $tabla): void {
            $tabla->unsignedBigInteger('vendedor_id')->nullable()->change();
            $tabla->string('origen', 16)->default('vendedor');
        });
        Schema::table('abonos', function (Blueprint $tabla): void {
            // El mismo comprobante escrito con espacios, guiones o minúsculas.
            $tabla->string('referencia_clave', 64)->virtualAs("UPPER(REPLACE(REPLACE(referencia_fisica, ' ', ''), '-', ''))")->index();
        });

        Schema::create('medios_de_pago', function (Blueprint $tabla): void {
            // Cada cambio es una fila nueva: la última de cada tipo es la vigente y las demás son el historial.
            $tabla->id();
            $tabla->string('tipo', 16);
            $tabla->boolean('activo');
            $tabla->string('banco', 80)->nullable();
            $tabla->string('tipo_cuenta', 16)->nullable();
            $tabla->string('numero', 40)->nullable();
            $tabla->string('titular', 150)->nullable();
            $tabla->string('qr_archivo')->nullable();
            $tabla->string('enlace', 500)->nullable();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->timestamp('created_at');
            $tabla->index(['tipo', 'id']);
        });

        Schema::create('pedidos', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->foreignId('paquete_id')->constrained('paquetes')->restrictOnDelete();
            $tabla->unsignedInteger('revision_paquete');
            $tabla->string('referencia', 40);
            $tabla->string('nombre_paquete', 120);
            $tabla->unsignedInteger('precio_cop');
            $tabla->json('componentes');
            $tabla->unsignedSmallInteger('fotos_digitales')->nullable();
            $tabla->unsignedSmallInteger('fotos_impresas')->nullable();
            $tabla->string('estado', 16);
            // Vale 1 mientras está abierto y nulo después: así solo hay uno abierto del mismo paquete.
            $tabla->unsignedTinyInteger('abierto')->nullable()->default(1);
            $tabla->timestamp('vence_en');
            $tabla->timestamp('cerrado_en')->nullable();
            $tabla->foreignUuid('venta_id')->nullable()->unique()->constrained('ventas')->restrictOnDelete();
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->timestamps();
            $tabla->unique(['user_id', 'operation_id']);
            $tabla->unique(['user_id', 'registro_id', 'paquete_id', 'abierto'], 'pedidos_un_abierto_unique');
        });

        Schema::create('reportes_de_pago', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->foreignUuid('venta_id')->nullable()->constrained('ventas')->restrictOnDelete();
            $tabla->foreignId('pedido_id')->nullable()->constrained('pedidos')->restrictOnDelete();
            $tabla->unsignedInteger('importe_cop');
            $tabla->string('medio', 16);
            $tabla->string('comprobante', 40);
            $tabla->string('comprobante_clave', 40);
            // Vale 1 mientras el comprobante cuenta y nulo en «No llegó», que se puede reportar otra vez.
            $tabla->unsignedTinyInteger('vigente')->nullable()->default(1);
            $tabla->string('quien_pago', 150);
            $tabla->date('fecha_pago');
            $tabla->string('archivo')->nullable();
            $tabla->string('estado', 16);
            $tabla->string('resolucion', 16)->nullable();
            $tabla->string('motivo', 300)->nullable();
            $tabla->unsignedInteger('importe_visto_cop')->nullable();
            $tabla->unsignedInteger('excedente_cop')->default(0);
            $tabla->foreignUuid('abono_id')->nullable()->unique()->constrained('abonos')->restrictOnDelete();
            $tabla->foreignId('resuelto_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamp('resuelto_en')->nullable();
            $tabla->timestamp('visto_en')->nullable();
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->timestamps();
            $tabla->unique(['user_id', 'operation_id']);
            $tabla->unique(['medio', 'comprobante_clave', 'vigente'], 'reportes_un_comprobante_unique');
            $tabla->index(['estado', 'created_at']);
        });

        Schema::create('eventos_de_reporte', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('reporte_id')->constrained('reportes_de_pago')->restrictOnDelete();
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $tabla->string('accion', 16);
            $tabla->json('detalle');
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->json('resultado');
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
        });
    }

    public function down(): void
    {
        if (DB::table('ventas')->whereNull('vendedor_id')->exists()) {
            throw new RuntimeException('Hay ventas del portal sin vendedor. Este retroceso las dejaría sin origen.');
        }
        Schema::dropIfExists('eventos_de_reporte');
        Schema::dropIfExists('reportes_de_pago');
        Schema::dropIfExists('pedidos');
        Schema::dropIfExists('medios_de_pago');
        Schema::table('abonos', function (Blueprint $tabla): void {
            $tabla->dropIndex(['referencia_clave']);
            $tabla->dropColumn('referencia_clave');
        });
        Schema::table('ventas', function (Blueprint $tabla): void {
            $tabla->dropColumn('origen');
            $tabla->unsignedBigInteger('vendedor_id')->nullable(false)->change();
        });
        Schema::table('lineas_venta', fn (Blueprint $tabla) => $tabla->dropColumn(['fotos_digitales', 'fotos_impresas']));
        Schema::table('paquetes', fn (Blueprint $tabla) => $tabla->dropColumn(['fotos_digitales', 'fotos_impresas', 'vende_portal']));
    }
};
