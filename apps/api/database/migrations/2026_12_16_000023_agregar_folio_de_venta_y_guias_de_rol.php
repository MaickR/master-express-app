<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ventas', function (Blueprint $tabla): void {
            $tabla->unsignedInteger('folio')->nullable()->unique()->after('id');
        });
        $identificadores = DB::table('ventas')->orderBy('created_at')->orderBy('id')->pluck('id');
        $numero = 0;
        foreach ($identificadores as $id) {
            $numero++;
            DB::table('ventas')->where('id', $id)->update(['folio' => $numero]);
        }
        Schema::create('secuencias', function (Blueprint $tabla): void {
            $tabla->string('nombre', 32)->primary();
            $tabla->unsignedInteger('valor');
        });
        DB::table('secuencias')->insert(['nombre' => 'venta', 'valor' => $numero]);

        Schema::create('guias_rol', function (Blueprint $tabla): void {
            $tabla->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $tabla->string('rol', 32);
            $tabla->timestamp('vista_en');
            $tabla->primary(['user_id', 'rol']);
        });
        $ahora = now();
        foreach (DB::table('rol_user')->join('roles', 'roles.id', '=', 'rol_user.rol_id')->select('rol_user.user_id', 'roles.codigo')->get() as $par) {
            DB::table('guias_rol')->insert(['user_id' => $par->user_id, 'rol' => $par->codigo, 'vista_en' => $ahora]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('guias_rol');
        Schema::dropIfExists('secuencias');
        Schema::table('ventas', function (Blueprint $tabla): void {
            $tabla->dropUnique(['folio']);
            $tabla->dropColumn('folio');
        });
    }
};
