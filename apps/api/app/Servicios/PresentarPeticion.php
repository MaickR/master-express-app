<?php

namespace App\Servicios;

use App\Models\Evento;
use App\Models\Peticion;
use App\Models\PeticionMensaje;
use App\Models\Registro;
use App\Models\Sede;
use Illuminate\Support\Facades\DB;

/** Una solicitud vista por la institución y por Administración. A la institución solo se le nombra «Master Express». */
final class PresentarPeticion
{
    /** @return array<string, mixed> */
    public static function resumen(Peticion $peticion): array
    {
        return [
            'id' => $peticion->id,
            'numero' => $peticion->numero(),
            'tipo' => $peticion->tipo,
            'estado' => $peticion->estado,
            'sede' => $peticion->sede?->nombre,
            'evento_id' => $peticion->evento_id,
            'fecha' => $peticion->datos['fecha'] ?? $peticion->antes['fecha'] ?? $peticion->evento?->fecha->toDateString(),
            'lugar' => $peticion->datos['lugar'] ?? $peticion->antes['lugar'] ?? null,
            'ceremonias' => count($peticion->datos['ceremonias'] ?? $peticion->antes['ceremonias'] ?? []),
            'enviada_en' => $peticion->enviada_en?->toISOString(),
            'actualizada_en' => $peticion->updated_at?->toISOString(),
        ];
    }

    /** @return array<string, mixed> */
    public static function paraInstitucion(Peticion $peticion): array
    {
        return self::resumen($peticion) + [
            'revision' => $peticion->revision,
            'datos' => (object) self::datos($peticion),
            'antes' => self::antes($peticion),
            'autor' => $peticion->autor->name,
            'mensajes' => self::mensajes($peticion, interna: false),
            'respuesta' => $peticion->respuesta,
            'decidida_en' => $peticion->decidida_en?->toISOString(),
        ];
    }

    /** @return array<string, mixed> */
    public static function paraAdministracion(Peticion $peticion): array
    {
        $evento = $peticion->evento;
        $ceremonias = $evento?->ceremonias()->pluck('id') ?? collect();

        return self::resumen($peticion) + [
            'sede_id' => $peticion->sede_id,
            'institucion' => $peticion->institucion->ficha() + ['sedes' => $peticion->institucion->sedes->map->only(['id', 'nombre'])->values()],
            'datos' => (object) self::datos($peticion),
            'antes' => self::antes($peticion),
            'autor' => ['nombre' => $peticion->autor->name, 'correo' => $peticion->autor->email, 'telefono' => $peticion->autor->telefono],
            'mensajes' => self::mensajes($peticion, interna: true),
            'respuesta' => $peticion->respuesta,
            'decidida_en' => $peticion->decidida_en?->toISOString(),
            'decidida_por' => $peticion->responsable?->name,
            'aviso' => $peticion->aviso,
            'actual' => $evento === null ? null : $evento->programacion() + [
                'revision' => $evento->revision, 'sede' => $evento->sede?->nombre, 'estado' => $evento->estado(Evento::fechaOperativa()),
                'graduandos_previstos' => $evento->graduandos_previstos, 'servicios' => $evento->servicios, 'responsable' => $evento->responsable, 'observaciones' => $evento->observaciones,
            ],
            'cambio_desde_envio' => $evento !== null && $peticion->evento_revision !== null && $evento->revision !== $peticion->evento_revision,
            'impacto' => $evento === null ? null : [
                'inscritos' => Registro::query()->whereIn('ceremonia_id', $ceremonias)->count(),
                'ventas' => DB::table('ventas')->whereNull('anulada_en')->whereIn('registro_id', Registro::query()->select('id')->whereIn('ceremonia_id', $ceremonias))->count(),
            ],
            'ese_dia' => in_array($peticion->estado, Peticion::ABIERTAS, true) ? self::programadoEseDia($peticion) : [],
        ];
    }

    /** @return array<string, mixed> */
    private static function datos(Peticion $peticion): array
    {
        $datos = $peticion->datos;
        unset($datos['fecha_alterna']); // * Se dejó de preguntar. Las solicitudes anteriores la conservan guardada.
        if (isset($datos['nit'])) {
            $datos['nit'] = Nit::mostrar($datos['nit']);
        }
        if (isset($datos['sedes'])) {
            $datos['nombres_sedes'] = Sede::query()->whereIn('id', $datos['sedes'])->orderBy('nombre')->pluck('nombre')->all();
        }

        return $datos;
    }

    /** @return array<string, mixed>|null */
    private static function antes(Peticion $peticion): ?array
    {
        $antes = $peticion->antes;
        if ($antes !== null && array_key_exists('nit', $antes)) {
            $antes['nit'] = Nit::mostrar($antes['nit']);
        }

        return $antes;
    }

    /** @return list<array<string, mixed>> */
    private static function mensajes(Peticion $peticion, bool $interna): array
    {
        return $peticion->mensajes()->with('actor:id,name')->get()->map(fn (PeticionMensaje $fila): array => [
            'id' => $fila->id,
            'lado' => $fila->lado,
            'autor' => $fila->lado === PeticionMensaje::MASTER_EXPRESS && ! $interna ? 'Master Express' : $fila->actor->name,
            'texto' => $fila->texto,
            'fecha' => $fila->created_at->toISOString(),
        ])->all();
    }

    /** Lo activo en las fechas que piden, de cualquier institución. Las propias se pueden unir. @return list<array<string, mixed>> */
    private static function programadoEseDia(Peticion $peticion): array
    {
        $fechas = match ($peticion->tipo) {
            'graduacion' => array_filter([$peticion->datos['fecha'] ?? null]),
            'cambio' => [$peticion->datos['propuesta']['fecha']],
            default => [],
        };

        return $fechas === [] ? [] : Evento::query()->with(['institucion', 'sede', 'ceremonias'])->whereNull('cancelado_en')->whereIn('fecha', $fechas)
            ->when($peticion->evento_id, fn ($eventos, $propio) => $eventos->whereKeyNot($propio))
            ->orderBy('fecha')->orderBy('id')->limit(30)->get()->map(fn (Evento $evento): array => [
                'id' => $evento->id, 'fecha' => $evento->fecha->toDateString(), 'institucion' => $evento->institucion->nombre,
                'misma_institucion' => $evento->institucion_id === $peticion->institucion_id, 'sede' => $evento->sede?->nombre, 'lugar' => $evento->lugar,
                'horas' => $evento->ceremonias->map(fn ($fila) => $fila->hora === null ? null : substr($fila->hora, 0, 5))->all(),
            ])->all();
    }
}
