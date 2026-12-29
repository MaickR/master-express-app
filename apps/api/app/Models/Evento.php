<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['fecha', 'lugar', 'graduandos_previstos', 'responsable', 'observaciones'])]
#[Hidden(['actor_id', 'operation_id', 'huella_solicitud', 'cancelado_por'])]
class Evento extends Model
{
    protected $table = 'eventos';

    protected $attributes = ['revision' => 1];

    public static function fechaOperativa(): string
    {
        return now('America/Bogota')->toDateString();
    }

    /**
     * Lo que se puede contar fuera de Master Express. Sirve para «Como está hoy» y para saber qué cambió.
     *
     * @return array{fecha: string, lugar: ?string, ceremonias: list<array<string, mixed>>}
     */
    public function programacion(): array
    {
        return [
            'fecha' => $this->fecha->toDateString(),
            'lugar' => $this->lugar,
            'ceremonias' => $this->ceremonias()->get()->map(fn (Ceremonia $fila): array => [
                'id' => $fila->id, 'nombre' => $fila->nombre, 'hora' => $fila->hora === null ? null : substr($fila->hora, 0, 5),
                'lugar' => $fila->lugar, 'graduandos_previstos' => $fila->graduandos_previstos, 'programas_previstos' => $fila->programas_previstos,
            ])->values()->all(),
        ];
    }

    /**
     * Qué cambió entre dos programaciones, campo por campo.
     *
     * @return list<array{campo: string, ceremonia: ?string, ceremonia_id: ?int, antes: mixed, despues: mixed}>
     */
    public static function cambios(array $antes, array $despues): array
    {
        $cambios = [];
        foreach (['fecha', 'lugar'] as $campo) {
            if ($antes[$campo] !== $despues[$campo]) {
                $cambios[] = ['campo' => $campo, 'ceremonia' => null, 'ceremonia_id' => null, 'antes' => $antes[$campo], 'despues' => $despues[$campo]];
            }
        }
        $previas = array_column($antes['ceremonias'], null, 'id');
        foreach ($despues['ceremonias'] as $fila) {
            foreach (['nombre', 'hora', 'lugar', 'graduandos_previstos', 'programas_previstos'] as $campo) {
                $previo = $previas[$fila['id']][$campo] ?? null;
                if ($previo !== $fila[$campo]) {
                    $cambios[] = ['campo' => $campo, 'ceremonia' => $fila['nombre'], 'ceremonia_id' => $fila['id'], 'antes' => $previo, 'despues' => $fila[$campo]];
                }
            }
        }

        return $cambios;
    }

    /** Por ceremonia, o el total del evento si ninguna lo tiene. Nunca se suma a lo inscrito. */
    public function esperados(): ?int
    {
        $porCeremonia = $this->ceremonias->pluck('graduandos_previstos')->filter(fn ($valor) => $valor !== null);

        return $porCeremonia->isEmpty() ? $this->graduandos_previstos : (int) $porCeremonia->sum();
    }

    public function estado(string $hoy): string
    {
        if ($this->cancelado_en !== null) {
            return 'cancelado';
        }

        return match ($this->fecha->toDateString() <=> $hoy) {
            -1 => 'finalizado',
            0 => 'en_ejecucion',
            1 => 'proximo',
        };
    }

    /** @return BelongsTo<Institucion, $this> */
    public function institucion(): BelongsTo
    {
        return $this->belongsTo(Institucion::class);
    }

    /** @return BelongsTo<Sede, $this> */
    public function sede(): BelongsTo
    {
        return $this->belongsTo(Sede::class);
    }

    /** @return HasMany<Ceremonia, $this> */
    public function ceremonias(): HasMany
    {
        return $this->hasMany(Ceremonia::class)->orderBy('orden');
    }

    /** @return HasMany<MovimientoGraduacion, $this> */
    public function movimientos(): HasMany
    {
        return $this->hasMany(MovimientoGraduacion::class);
    }

    /** «31 de diciembre de 2026» */
    public static function fechaLarga(string $fecha): string
    {
        return CarbonImmutable::parse(substr($fecha, 0, 10))->locale('es')->isoFormat('D [de] MMMM [de] YYYY');
    }

    protected function casts(): array
    {
        return ['fecha' => 'immutable_date:Y-m-d', 'cancelado_en' => 'immutable_datetime', 'servicios' => 'array'];
    }
}
