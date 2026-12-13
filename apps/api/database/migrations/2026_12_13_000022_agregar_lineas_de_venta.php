<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Agrega las líneas sin alterar las columnas de ventas.
 * El precio de la venta sigue siendo el total histórico.
 * Cada venta anterior se copia como una línea con los datos que ya tenía.
 * El retroceso elimina solo esta tabla: una venta de varias líneas conservaría el total y la primera línea en el encabezado, y perdería el detalle de las demás. No ejecutarlo sobre datos nuevos.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lineas_venta', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignUuid('venta_id')->constrained('ventas')->restrictOnDelete();
            $tabla->unsignedTinyInteger('posicion');
            $tabla->foreignId('paquete_id')->constrained('paquetes')->restrictOnDelete();
            $tabla->unsignedInteger('revision_paquete');
            $tabla->string('referencia', 40);
            $tabla->string('nombre_paquete', 120);
            $tabla->unsignedInteger('precio_cop');
            $tabla->json('componentes');
            $tabla->unique(['venta_id', 'posicion']);
            $tabla->unique(['venta_id', 'paquete_id']);
        });

        DB::table('lineas_venta')->insertUsing(
            ['venta_id', 'posicion', 'paquete_id', 'revision_paquete', 'referencia', 'nombre_paquete', 'precio_cop', 'componentes'],
            DB::table('ventas')->select('id')->selectRaw('1, paquete_id, revision_paquete, referencia, nombre_paquete, precio_cop, componentes')
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('lineas_venta');
    }
};
