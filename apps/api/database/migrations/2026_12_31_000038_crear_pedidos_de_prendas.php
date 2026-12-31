<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Pedido de prendas de Administración a Taller. El pedido es la fila de necesidades_preparacion y sus renglones
 * son los de renglones_preparacion: no hay tablas paralelas.
 */
return new class extends Migration
{
    private const array MOVIMIENTOS = ['conteo_inicial', 'entrada_material', 'entrada_prendas', 'entrada_produccion', 'consumo', 'apartado', 'liberacion', 'entrega', 'prestamo', 'devolucion', 'dano', 'inspeccion'];

    private const array MOVIMIENTOS_NUEVOS = ['ajuste', 'arreglo', 'baja', 'perdida'];

    public function up(): void
    {
        Schema::table('necesidades_preparacion', function (Blueprint $tabla): void {
            $tabla->unsignedInteger('revision')->default(0);
            $tabla->foreignId('enviado_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->timestamp('enviado_en')->nullable();
            $tabla->timestamp('cambiado_en')->nullable();
            $tabla->unsignedInteger('revision_vista')->default(0);
            // Fecha, hora, lugar y cancelación como estaban cuando Taller lo vio. Nulo: todavía no lo ha visto.
            $tabla->json('programacion_vista')->nullable();
            $tabla->index(['enviado_en', 'id'], 'necesidades_preparacion_envio');
        });
        // * Lo que ya existía lo anotó Taller: queda visto y conserva su turno.
        DB::table('necesidades_preparacion as necesidad')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'necesidad.ceremonia_id')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->orderBy('necesidad.id')
            ->get(['necesidad.id', 'necesidad.created_at', 'evento.fecha', 'evento.cancelado_en', 'evento.lugar as lugar_evento', 'ceremonia.hora', 'ceremonia.lugar'])
            ->each(function (object $fila): void {
                DB::table('necesidades_preparacion')->where('id', $fila->id)->update([
                    'enviado_en' => $fila->created_at,
                    'programacion_vista' => json_encode([
                        'fecha' => substr((string) $fila->fecha, 0, 10), 'hora' => $fila->hora === null ? null : substr($fila->hora, 0, 5),
                        'lugar' => $fila->lugar ?? $fila->lugar_evento, 'cancelada' => $fila->cancelado_en !== null,
                    ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                ]);
            });

        // Una fila por cuenta limitada. Sin fila, la cuenta ve todos los pedidos.
        Schema::create('alcances_taller', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('cuenta_id')->unique()->constrained('users')->restrictOnDelete();
            $tabla->foreignId('limitada_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
        });

        // Qué prenda es cada componente de un paquete. Con articulo_id nulo, Administración dijo que no es una prenda.
        Schema::create('prendas_de_componentes', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('paquete_id')->constrained('paquetes')->restrictOnDelete();
            $tabla->string('componente', 120);
            $tabla->string('componente_normalizado', 120);
            $tabla->foreignId('articulo_id')->nullable()->constrained('articulos_taller')->restrictOnDelete();
            $tabla->foreignId('definida_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamps();
            $tabla->unique(['paquete_id', 'componente_normalizado'], 'prendas_de_componentes_unicas');
        });

        Schema::table('custodias_taller', function (Blueprint $tabla): void {
            $tabla->unsignedInteger('perdidas')->default(0)->after('devueltas_inspeccion');
        });
        Schema::table('salidas_taller', function (Blueprint $tabla): void {
            $tabla->string('recibe', 120)->nullable()->after('cantidad');
        });
        DB::statement('ALTER TABLE custodias_taller DROP CHECK custodias_taller_saldo');
        DB::statement('ALTER TABLE custodias_taller ADD CONSTRAINT custodias_taller_saldo CHECK (prestadas > 0 AND devueltas_aptas + devueltas_danadas + devueltas_inspeccion + perdidas <= prestadas)');
        $this->tiposDeMovimiento([...self::MOVIMIENTOS, ...self::MOVIMIENTOS_NUEVOS]);
        $this->tiposDeIncidencia(['dano', 'diferencia', ...self::MOVIMIENTOS_NUEVOS]);
    }

    public function down(): void
    {
        // ! El historial no se borra ni se disfraza: si ya hay operaciones que el esquema anterior no sabe guardar, no se retrocede.
        if (DB::table('movimientos_inventario')->whereIn('tipo', self::MOVIMIENTOS_NUEVOS)->exists()
            || DB::table('incidencias_taller')->whereIn('tipo', self::MOVIMIENTOS_NUEVOS)->exists()
            || DB::table('custodias_taller')->where('perdidas', '>', 0)->exists()) {
            throw new RuntimeException('Hay conteos, arreglos, bajas o pérdidas registrados. Retroceder los borraría: no se cambió nada.');
        }
        $this->tiposDeIncidencia(['dano', 'diferencia']);
        $this->tiposDeMovimiento(self::MOVIMIENTOS);
        DB::statement('ALTER TABLE custodias_taller DROP CHECK custodias_taller_saldo');
        DB::statement('ALTER TABLE custodias_taller ADD CONSTRAINT custodias_taller_saldo CHECK (prestadas > 0 AND devueltas_aptas + devueltas_danadas + devueltas_inspeccion <= prestadas)');
        Schema::table('salidas_taller', fn (Blueprint $tabla) => $tabla->dropColumn('recibe'));
        Schema::table('custodias_taller', fn (Blueprint $tabla) => $tabla->dropColumn('perdidas'));
        Schema::dropIfExists('prendas_de_componentes');
        Schema::dropIfExists('alcances_taller');
        Schema::table('necesidades_preparacion', function (Blueprint $tabla): void {
            $tabla->dropConstrainedForeignId('enviado_por');
            $tabla->dropIndex('necesidades_preparacion_envio');
            $tabla->dropColumn(['revision', 'enviado_en', 'cambiado_en', 'revision_vista', 'programacion_vista']);
        });
    }

    /** @param list<string> $tipos */
    private function tiposDeMovimiento(array $tipos): void
    {
        DB::statement('ALTER TABLE movimientos_inventario DROP CHECK movimientos_inventario_tipo');
        DB::statement("ALTER TABLE movimientos_inventario ADD CONSTRAINT movimientos_inventario_tipo CHECK (tipo IN ('".implode("', '", $tipos)."'))");
    }

    /** @param list<string> $tipos */
    private function tiposDeIncidencia(array $tipos): void
    {
        DB::statement('ALTER TABLE incidencias_taller DROP CHECK incidencias_taller_tipo');
        DB::statement("ALTER TABLE incidencias_taller ADD CONSTRAINT incidencias_taller_tipo CHECK (tipo IN ('".implode("', '", $tipos)."') AND cantidad > 0)");
    }
};
