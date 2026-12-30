<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $tabla): void {
            // * Vacío en las cuentas anteriores: lo responden al aceptar la autorización.
            $tabla->boolean('mayor_de_edad')->nullable();
            $tabla->string('acudiente_nombre', 150)->nullable();
            $tabla->string('acudiente_celular', 10)->nullable();
            $tabla->index('numero_documento');
        });

        Schema::table('graduandos', function (Blueprint $tabla): void {
            $tabla->index('numero_documento');
            $tabla->index('correo');
            $tabla->index('nombre_completo');
        });

        Schema::create('autorizaciones_de_datos', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $tabla->string('version', 20);
            $tabla->string('otorgada_por', 16);
            $tabla->string('nombre', 305);
            $tabla->string('celular', 30)->nullable();
            $tabla->timestamp('created_at');
            $tabla->unique(['user_id', 'version']);
        });

        // * Las claves foráneas necesitan su propio índice antes de soltar el único que las cubría.
        Schema::table('vinculos_de_graduandos', function (Blueprint $tabla): void {
            $tabla->index('user_id', 'vinculos_graduandos_cuenta');
            $tabla->string('origen', 16)->default('administracion');
            $tabla->boolean('vigente')->nullable();
            $tabla->foreignId('decidido_por')->nullable()->change();
        });
        DB::table('vinculos_de_graduandos')->where('estado', 'activo')->update(['vigente' => true]);
        Schema::table('vinculos_de_graduandos', function (Blueprint $tabla): void {
            $tabla->dropUnique(['user_id', 'graduando_id']);
            // * Un graduando tiene una sola unión vigente. Las retiradas quedan vacías y se conservan todas.
            $tabla->unique(['graduando_id', 'vigente'], 'vinculos_graduandos_vigente');
        });
        Schema::table('auditoria_vinculos_graduandos', function (Blueprint $tabla): void {
            $tabla->foreignId('actor_id')->nullable()->change();
        });

        Schema::create('busquedas_de_graduacion', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('user_id')->unique()->constrained('users')->restrictOnDelete();
            $tabla->string('institucion', 200);
            $tabla->string('ciudad', 120);
            $tabla->string('programa', 200);
            $tabla->string('estado', 16);
            $tabla->timestamp('enviada_en');
            $tabla->timestamps();
            $tabla->index(['estado', 'enviada_en']);
        });

        Schema::create('descartes_de_union', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('graduando_id')->constrained('graduandos')->cascadeOnDelete();
            $tabla->foreignId('decidido_por')->constrained('users')->restrictOnDelete();
            $tabla->timestamp('created_at');
            $tabla->unique(['user_id', 'graduando_id']);
        });

        Schema::create('programaciones_vistas', function (Blueprint $tabla): void {
            $tabla->id();
            $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('registro_id')->constrained('registros')->cascadeOnDelete();
            $tabla->json('datos');
            $tabla->timestamps();
            $tabla->unique(['user_id', 'registro_id']);
        });
    }

    public function down(): void
    {
        // ! El par único y el administrador obligatorio no admiten las uniones automáticas ni las repetidas.
        if (DB::table('vinculos_de_graduandos')->whereNull('decidido_por')->exists()
            || DB::table('vinculos_de_graduandos')->groupBy('user_id', 'graduando_id')->havingRaw('COUNT(*) > 1')->selectRaw('user_id')->get()->isNotEmpty()) {
            throw new RuntimeException('Hay uniones automáticas o repetidas: revertir perdería su historial.');
        }
        Schema::dropIfExists('programaciones_vistas');
        Schema::dropIfExists('descartes_de_union');
        Schema::dropIfExists('busquedas_de_graduacion');
        Schema::table('auditoria_vinculos_graduandos', fn (Blueprint $tabla) => $tabla->foreignId('actor_id')->nullable(false)->change());
        Schema::table('vinculos_de_graduandos', function (Blueprint $tabla): void {
            $tabla->unique(['user_id', 'graduando_id']);
            $tabla->index('graduando_id', 'vinculos_graduandos_graduando');
        });
        Schema::table('vinculos_de_graduandos', function (Blueprint $tabla): void {
            $tabla->dropUnique('vinculos_graduandos_vigente');
            $tabla->dropIndex('vinculos_graduandos_cuenta');
            $tabla->dropColumn(['origen', 'vigente']);
            $tabla->foreignId('decidido_por')->nullable(false)->change();
        });
        Schema::dropIfExists('autorizaciones_de_datos');
        Schema::table('graduandos', function (Blueprint $tabla): void {
            $tabla->dropIndex(['numero_documento']);
            $tabla->dropIndex(['correo']);
            $tabla->dropIndex(['nombre_completo']);
        });
        Schema::table('users', function (Blueprint $tabla): void {
            $tabla->dropIndex(['numero_documento']);
            $tabla->dropColumn(['mayor_de_edad', 'acudiente_nombre', 'acudiente_celular']);
        });
    }
};
