<?php

namespace App\Models;

use App\Servicios\CompraUnica;
use App\Servicios\FolioVenta;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Un paquete pedido desde el portal. No es una venta: no suma en ventas, cartera, reportes ni Taller. */
class Pedido extends Model
{
    public const string ABIERTO = 'abierto';

    public const string PAGADO = 'pagado';

    public const string CERRADO = 'cerrado';

    public const string VENCIDO = 'vencido';

    protected $table = 'pedidos';

    /** Sigue en pie: dentro de su plazo, o con un pago que todavía se verifica. @param Builder<Pedido> $pedidos */
    #[Scope]
    protected function enPie(Builder $pedidos): void
    {
        $pedidos->where('estado', self::ABIERTO)->where(fn (Builder $uno) => $uno->where('vence_en', '>', now())
            ->orWhereHas('reportes', fn (Builder $reportes) => $reportes->whereIn('estado', ReporteDePago::SIN_RESOLVER)));
    }

    public function folio(): string
    {
        return 'P-'.str_pad((string) $this->id, FolioVenta::DIGITOS, '0', STR_PAD_LEFT);
    }

    public function vencio(): bool
    {
        return $this->estado === self::ABIERTO && $this->vence_en->isPast() && $this->reportes()->whereIn('estado', ReporteDePago::SIN_RESOLVER)->doesntExist();
    }

    public function cerrar(string $estado): void
    {
        $this->forceFill(['estado' => $estado, 'abierto' => null, 'cerrado_en' => now()])->saveOrFail();
        if ($estado !== self::PAGADO) {
            CompraUnica::devolverCopia($this->id);
        }
    }

    /** @return HasMany<ReporteDePago, $this> */
    public function reportes(): HasMany
    {
        return $this->hasMany(ReporteDePago::class);
    }

    protected function casts(): array
    {
        return ['componentes' => 'array', 'precio_cop' => 'integer', 'vence_en' => 'immutable_datetime', 'cerrado_en' => 'immutable_datetime'];
    }
}
