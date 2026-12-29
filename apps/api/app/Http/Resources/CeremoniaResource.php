<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CeremoniaResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'evento_id' => $this->evento_id,
            'nombre' => $this->nombre,
            'hora' => $this->hora,
            'orden' => $this->orden,
            $this->mergeWhen(array_key_exists('observaciones', $this->resource->getAttributes()), fn () => [
                'lugar' => $this->lugar,
                'graduandos_previstos' => $this->graduandos_previstos,
                'programas_previstos' => $this->programas_previstos,
                // * Notas internas de Master Express: solo en las rutas de Administración.
                $this->mergeWhen($request->routeIs('eventos.*'), fn () => [
                    // * Nulo: usa los servicios del día.
                    'servicios' => $this->servicios,
                    'servicio_otro' => $this->servicio_otro,
                    'responsable' => $this->responsable,
                    'observaciones' => $this->observaciones,
                ]),
            ]),
            'graduandos_vinculados' => $this->whenLoaded('registros', fn () => $this->registros->count()),
            'programas' => $this->whenLoaded('registros', fn () => $this->registros->pluck('programa_academico')->filter()->unique()->sort()->values()),
        ];
    }
}
