<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['concepto', 'categoria', 'descripcion', 'importe_cop', 'fecha', 'evento_id', 'ceremonia_id'])]
class Gasto extends Model
{
    use HasUuids;

    protected $table = 'gastos';

    protected $attributes = ['revision' => 1];

    protected function casts(): array
    {
        return ['importe_cop' => 'string', 'revision' => 'integer', 'fecha' => 'immutable_date',
            'anulado_en' => 'immutable_datetime'];
    }

    public function evento(): BelongsTo
    {
        return $this->belongsTo(Evento::class);
    }

    public function responsable(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responsable_id');
    }

    public function ceremonia(): BelongsTo
    {
        return $this->belongsTo(Ceremonia::class);
    }
}
