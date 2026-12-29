<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Guarda el NIT como número solo. Si dos instituciones quedan con el mismo, no toca nada y las lista. */
return new class extends Migration
{
    public function up(): void
    {
        $instituciones = DB::table('instituciones')->whereNotNull('nit')->orderBy('id')->get(['id', 'nombre', 'nit']);
        $repetidos = $instituciones->groupBy(fn ($fila) => $this->numero($fila->nit))->filter(fn ($grupo) => $grupo->count() > 1);
        if ($repetidos->isNotEmpty()) {
            throw new RuntimeException("Hay instituciones con el mismo NIT. No se cambió ningún dato. Decida cuál conservar y vuelva a migrar:\n"
                .$repetidos->map(fn ($grupo, $numero) => "NIT {$numero}: ".$grupo
                    ->map(fn ($fila) => "institución {$fila->id} «{$fila->nombre}» ({$fila->nit})")->implode('; '))->implode("\n"));
        }

        DB::transaction(function () use ($instituciones): void {
            foreach ($instituciones as $fila) {
                DB::table('instituciones')->where('id', $fila->id)->update(['nit' => $this->numero($fila->nit)]);
            }
            DB::table('solicitudes_institucionales')->orderBy('id')->each(function ($fila): void {
                DB::table('solicitudes_institucionales')->where('id', $fila->id)->update(['nit' => $this->numero($fila->nit)]);
            });
        });
    }

    public function down(): void
    {
        // El dígito escrito originalmente no se conserva: se calcula.
    }

    /** Copia fija de la regla: una migración no depende del código que cambie después. */
    private function numero(string $nit): string
    {
        $numero = ltrim(preg_replace('/\D/', '', explode('-', $nit)[0]) ?? '', '0');

        return ! str_contains($nit, '-') && strlen($numero) === 10 ? substr($numero, 0, 9) : $numero;
    }
};
