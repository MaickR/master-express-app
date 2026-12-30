<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaqueteResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'referencia' => $this->referencia,
            'nombre' => $this->nombre,
            'descripcion' => $this->descripcion,
            'precio' => $this->precio,
            'moneda' => 'COP',
            'componentes' => $this->componentes ?? [],
            'activo' => $this->activo,
            'fotos_digitales' => $this->fotos_digitales,
            'fotos_impresas' => $this->fotos_impresas,
            'vende_portal' => (bool) $this->vende_portal,
            'retirado_en' => $this->retirado_en?->toISOString(),
            'revision' => $this->revision,
            'actualizado_en' => $this->updated_at?->toISOString(),
        ];
    }
}
