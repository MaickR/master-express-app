<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RegistroResource extends JsonResource
{
    public const array RELACIONES = ['graduando', 'ceremonia.evento.institucion', 'ceremonia.evento.sede'];

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'graduando' => [
                'id' => $this->graduando->id,
                'nombre_completo' => $this->graduando->nombre_completo,
            ],
            'evento_id' => $this->ceremonia->evento_id,
            'ceremonia_id' => $this->ceremonia_id,
            // * Los identificadores relacionan y filtran; a la persona se le muestran estos nombres.
            'ceremonia' => [
                'nombre' => $this->ceremonia->nombre,
                'fecha' => $this->ceremonia->evento->fecha->toDateString(),
                'hora' => $this->ceremonia->hora === null ? null : substr($this->ceremonia->hora, 0, 5),
                'lugar' => $this->ceremonia->lugar ?: $this->ceremonia->evento->lugar,
                'institucion' => $this->ceremonia->evento->institucion->nombre,
                'sede' => $this->ceremonia->evento->sede?->nombre,
                'cancelada' => $this->ceremonia->evento->cancelado_en !== null,
            ],
            'programa_academico' => $this->programa_academico,
            'created_at' => $this->created_at->toISOString(),
        ];
    }
}
