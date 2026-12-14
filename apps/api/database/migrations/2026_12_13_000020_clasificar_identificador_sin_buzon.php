<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $tabla): void {
            // null conserva la clasificación vigente. true solo se escribe por una acción administrativa explícita.
            $tabla->boolean('identificador_sin_buzon')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $tabla) => $tabla->dropColumn('identificador_sin_buzon'));
    }
};
