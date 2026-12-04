<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ceremonias', function (Blueprint $tabla): void {
            $tabla->string('lugar')->nullable();
            $tabla->unsignedInteger('graduandos_previstos')->nullable();
            $tabla->string('responsable', 120)->nullable();
            $tabla->text('observaciones')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ceremonias', function (Blueprint $tabla): void {
            $tabla->dropColumn(['lugar', 'graduandos_previstos', 'responsable', 'observaciones']);
        });
    }
};
