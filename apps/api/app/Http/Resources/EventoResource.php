<?php

namespace App\Http\Resources;

use App\Models\Evento;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EventoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'institucion' => InstitucionResource::make($this->institucion),
            'sede' => $this->whenLoaded('sede', fn (): array => [
                'id' => $this->sede->id,
                'nombre' => $this->sede->nombre,
            ]),
            'fecha' => $this->fecha->toDateString(),
            'estado' => $this->resource->estado($request->attributes->get('fecha_operativa') ?? Evento::fechaOperativa()),
            'lugar' => $this->lugar,
            'numero_ceremonias' => $this->ceremonias_count,
            'ceremonias' => CeremoniaResource::collection($this->whenLoaded('ceremonias')),
            $this->mergeWhen($request->routeIs('eventos.show', 'eventos.store', 'eventos.update', 'eventos.cancelar'), fn (): array => [
                'datos_ceremonias_habilitados' => $request->attributes->getBoolean('datos_ceremonias_habilitados'),
                'revision' => $this->revision,
                // * Con número: la pidió la institución. Sin número: la creó Master Express.
                'peticion' => $this->peticion_id === null ? null : ['id' => $this->peticion_id, 'numero' => str_pad((string) $this->peticion_id, 4, '0', STR_PAD_LEFT)],
                'total_inscripciones' => $this->ceremonias->sum(fn ($ceremonia) => $ceremonia->registros->count()),
                'graduandos_previstos' => $this->graduandos_previstos,
                'servicios' => $this->servicios,
                'servicio_otro' => $this->servicio_otro,
                'responsable' => $this->responsable,
                'observaciones' => $this->observaciones,
                'cancelado_en' => $this->cancelado_en?->toISOString(),
            ]),
        ];
    }
}
