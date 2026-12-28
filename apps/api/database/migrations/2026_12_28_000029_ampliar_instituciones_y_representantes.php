<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('instituciones', function (Blueprint $tabla): void {
            $tabla->string('ciudad', 100)->nullable();
            $tabla->string('contacto_nombre', 150)->nullable();
            $tabla->string('contacto_dato', 254)->nullable();
            $tabla->unsignedInteger('revision')->default(1);
            $tabla->foreignId('creada_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->uuid('operation_id')->nullable();
            $tabla->char('huella_solicitud', 64)->nullable();
            $tabla->unique(['creada_por', 'operation_id']);
        });

        Schema::table('solicitudes_institucionales', function (Blueprint $tabla): void {
            // * registro: la persona se registró. invitacion: Administración la invitó.
            $tabla->string('origen', 12)->default('registro');
            $tabla->string('cargo', 100)->nullable();
            $tabla->string('ciudad', 100)->nullable();
            $tabla->string('comprobacion', 500)->nullable();
            $tabla->index(['nit', 'estado']);
        });

        Schema::table('vinculos_institucionales', function (Blueprint $tabla): void {
            $tabla->string('nivel', 12)->default('principal');
            $tabla->string('cargo', 100)->nullable();
            $tabla->timestamp('suspendido_en')->nullable();
            $tabla->foreignId('suspendido_por')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->string('motivo_suspension', 500)->nullable();
        });

        Schema::create('vinculo_institucional_sede', function (Blueprint $tabla): void {
            $tabla->foreignId('vinculo_id')->constrained('vinculos_institucionales')->restrictOnDelete();
            $tabla->foreignId('sede_id')->constrained('sedes')->restrictOnDelete();
            $tabla->primary(['vinculo_id', 'sede_id']);
        });
        DB::statement('INSERT INTO vinculo_institucional_sede (vinculo_id, sede_id) SELECT id, sede_id FROM vinculos_institucionales');
    }

    public function down(): void
    {
        Schema::dropIfExists('vinculo_institucional_sede');
        Schema::table('vinculos_institucionales', function (Blueprint $tabla): void {
            $tabla->dropConstrainedForeignId('suspendido_por');
            $tabla->dropColumn(['nivel', 'cargo', 'suspendido_en', 'motivo_suspension']);
        });
        Schema::table('solicitudes_institucionales', function (Blueprint $tabla): void {
            $tabla->dropIndex(['nit', 'estado']);
            $tabla->dropColumn(['origen', 'cargo', 'ciudad', 'comprobacion']);
        });
        Schema::table('instituciones', function (Blueprint $tabla): void {
            $tabla->dropForeign(['creada_por']);
            $tabla->dropUnique(['creada_por', 'operation_id']);
            $tabla->dropColumn(['ciudad', 'contacto_nombre', 'contacto_dato', 'revision', 'creada_por', 'operation_id', 'huella_solicitud']);
        });
    }
};
