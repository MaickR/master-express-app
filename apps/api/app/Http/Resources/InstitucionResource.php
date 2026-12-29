<?php

namespace App\Http\Resources;

use App\Models\Sede;
use App\Servicios\Nit;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InstitucionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nombre' => $this->nombre,
            'tipo' => $this->tipo,
            'nit' => Nit::mostrar($this->nit),
            'ciudad' => $this->ciudad,
            'sedes' => $this->whenLoaded('sedes', fn () => $this->sedes->map(fn (Sede $sede): array => [
                'id' => $sede->id,
                'nombre' => $sede->nombre,
            ])),
        ];
    }
}
