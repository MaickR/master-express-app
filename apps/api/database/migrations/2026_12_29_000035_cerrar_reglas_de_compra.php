<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Segunda copia autorizada por Administración y motivo de los cambios de cuenta que hace otra persona. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('autorizaciones_de_copia', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('registro_id')->constrained('registros')->restrictOnDelete();
            $tabla->foreignId('paquete_id')->constrained('paquetes')->restrictOnDelete();
            $tabla->string('motivo', 300);
            $tabla->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            // Vale 1 mientras nadie la usa y nulo después: solo hay una lista por paquete y cada una sirve una vez.
            $tabla->unsignedTinyInteger('pendiente')->nullable()->default(1);
            $tabla->foreignId('pedido_id')->nullable()->constrained('pedidos')->restrictOnDelete();
            $tabla->foreignUuid('venta_id')->nullable()->constrained('ventas')->restrictOnDelete();
            $tabla->timestamp('usada_en')->nullable();
            $tabla->uuid('operation_id');
            $tabla->char('huella', 64);
            $tabla->timestamp('created_at');
            $tabla->unique(['actor_id', 'operation_id']);
            $tabla->unique(['registro_id', 'paquete_id', 'pendiente'], 'copias_una_pendiente_unique');
        });
        Schema::table('eventos_de_cuenta', function (Blueprint $tabla): void {
            $tabla->string('motivo', 300)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('eventos_de_cuenta', fn (Blueprint $tabla) => $tabla->dropColumn('motivo'));
        Schema::dropIfExists('autorizaciones_de_copia');
    }
};
