<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

#[Fillable(['programa_academico'])]
#[Hidden(['operation_id', 'huella_solicitud'])]
class Registro extends Model
{
    protected $table = 'registros';

    private const array PRENDAS = ['cubiertas_preparacion', 'custodias_taller', 'salidas_taller'];

    /** Con cuenta, venta, fotos, pedido, pago por verificar o prendas: la institución no la quita ni la mueve sola. @param Builder<Registro> $registros */
    #[Scope]
    protected function comprometidos(Builder $registros): void
    {
        $registros->where(function (Builder $alguno): void {
            $alguno->whereExists(fn ($cuenta) => $cuenta->from('vinculos_de_graduandos')->whereColumn('vinculos_de_graduandos.graduando_id', 'registros.graduando_id')
                ->where('vinculos_de_graduandos.estado', VinculoGraduando::ACTIVO));
            $alguno->orWhereExists(fn ($fila) => $fila->from('pedidos')->whereColumn('pedidos.registro_id', 'registros.id')->whereIn('pedidos.id', Pedido::query()->enPie()->select('id')))
                ->orWhereExists(fn ($fila) => $fila->from('reportes_de_pago')->whereColumn('reportes_de_pago.registro_id', 'registros.id')->whereIn('reportes_de_pago.estado', ReporteDePago::SIN_RESOLVER));
            foreach (['ventas', 'fotos_de_personas', ...self::PRENDAS] as $tabla) {
                $alguno->orWhereExists(fn ($fila) => $fila->from($tabla)->whereColumn($tabla.'.registro_id', 'registros.id'));
            }
        });
    }

    /** Por qué está comprometida, con palabras de Administración. @return list<string> */
    public function compromisos(): array
    {
        $tiene = fn (string $tabla): bool => DB::table($tabla)->where('registro_id', $this->id)->exists();

        return array_keys(array_filter([
            'una cuenta de graduando unida' => VinculoGraduando::query()->where('graduando_id', $this->graduando_id)->where('estado', VinculoGraduando::ACTIVO)->exists(),
            'ventas' => $tiene('ventas'),
            'un pedido del portal abierto' => Pedido::query()->where('registro_id', $this->id)->enPie()->exists(),
            'un pago por verificar' => ReporteDePago::query()->where('registro_id', $this->id)->whereIn('estado', ReporteDePago::SIN_RESOLVER)->exists(),
            'fotos subidas' => $tiene('fotos_de_personas'),
            'prendas en Taller' => $this->conPrendas(),
        ]));
    }

    public function conPrendas(): bool
    {
        return array_any(self::PRENDAS, fn (string $tabla): bool => DB::table($tabla)->where('registro_id', $this->id)->exists());
    }

    /** @return BelongsTo<Graduando, $this> */
    public function graduando(): BelongsTo
    {
        return $this->belongsTo(Graduando::class);
    }

    /** @return BelongsTo<Ceremonia, $this> */
    public function ceremonia(): BelongsTo
    {
        return $this->belongsTo(Ceremonia::class);
    }

    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
