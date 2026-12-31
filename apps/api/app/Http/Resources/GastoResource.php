<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GastoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $evento = $this->evento ?? $this->ceremonia?->evento;

        return [
            'id' => $this->id,
            'concepto' => $this->concepto,
            'categoria' => $this->categoria,
            'descripcion' => $this->descripcion,
            'fecha' => $this->fecha->toDateString(),
            'importe_cop' => $this->importe_cop,
            'evento_id' => $evento?->id,
            'ambito' => $this->ceremonia ? 'ceremonia' : ($evento ? 'evento' : 'general'),
            'evento' => $evento ? ['fecha' => $evento->fecha->toDateString(), 'lugar' => $evento->lugar] : null,
            'ceremonia_id' => $this->ceremonia?->id,
            'ceremonia' => $this->ceremonia?->nombre,
            'institucion' => $evento ? ['id' => $evento->institucion->id, 'nombre' => $evento->institucion->nombre] : null,
            'responsable' => $this->whenLoaded('responsable', fn () => $this->responsable?->name),
            'responsable_id' => $this->responsable_id,
            'estado' => $this->anulado_en ? 'anulado' : 'registrado',
            'fecha_pago' => $this->fecha_pago,
            'pago' => $this->fecha_pago ? ['fecha' => $this->fecha_pago, 'medio' => $this->pago_medio, 'referencia' => $this->pago_referencia, 'registro' => $this->pago_registro] : null,
            'motivo_anulacion' => $this->motivo_anulacion,
            'anulado_en' => $this->anulado_en?->toISOString(),
            'revision' => $this->revision,
        ];
    }
}
