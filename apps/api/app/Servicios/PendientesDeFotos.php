<?php

namespace App\Servicios;

use App\Models\AvisoAGraduando;
use App\Models\Evento;
use App\Models\FotoDePersona;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Lo que Administración tiene por hacer con fotos, envíos y mensajes. Las listas y los conteos salen de las mismas consultas. */
final class PendientesDeFotos
{
    /** Compras con fotos digitales de ceremonias que ya pasaron y a las que nadie les ha publicado ninguna. */
    public static function comprasSinFotos(): Builder
    {
        return DB::table('ventas')->whereNull('ventas.anulada_en')->joinSub(FotosCompradas::porVenta(), 'incluye', 'incluye.venta_id', '=', 'ventas.id')->where('incluye.digitales', '>', 0)
            ->join('registros', 'registros.id', '=', 'ventas.registro_id')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')
            ->join('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')->join('eventos', 'eventos.id', '=', 'ceremonias.evento_id')
            ->join('instituciones', 'instituciones.id', '=', 'eventos.institucion_id')->whereNull('eventos.cancelado_en')->where('eventos.fecha', '<=', Evento::fechaOperativa())
            ->whereNotExists(fn (Builder $fotos) => $fotos->selectRaw('1')->from('fotos_de_personas')->whereColumn('fotos_de_personas.venta_id', 'ventas.id')->where('fotos_de_personas.estado', FotoDePersona::PUBLICADA));
    }

    public static function pagaronSinFotos(): Builder
    {
        return self::comprasSinFotos()->whereNotNull('ventas.pagada_en');
    }

    /** Compras pagadas con fotos impresas. */
    public static function comprasConImpresas(): Builder
    {
        return DB::table('ventas')->whereNull('ventas.anulada_en')->joinSub(FotosCompradas::porVenta(), 'incluye', 'incluye.venta_id', '=', 'ventas.id')->where('incluye.impresas', '>', 0)->whereNotNull('ventas.pagada_en')
            ->join('registros', 'registros.id', '=', 'ventas.registro_id')->join('graduandos', 'graduandos.id', '=', 'registros.graduando_id')
            ->join('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')->join('eventos', 'eventos.id', '=', 'ceremonias.evento_id')
            ->join('instituciones', 'instituciones.id', '=', 'eventos.institucion_id')->leftJoin('envios_de_fotos', 'envios_de_fotos.venta_id', '=', 'ventas.id');
    }

    /** @return array{falta_subir: int, pagaron_sin_fotos: int, envios: int, mensajes: int, sin_avisar: int} */
    public static function conteos(): array
    {
        return [
            'falta_subir' => self::comprasSinFotos()->distinct()->count('ceremonias.id'),
            'pagaron_sin_fotos' => self::pagaronSinFotos()->count(),
            'envios' => DB::table('envios_de_fotos')->whereIn('estado', ['preparando', 'devuelto'])->count(),
            'mensajes' => DB::table('mensajes_de_graduandos')->where('estado', 'enviada')->count(),
            'sin_avisar' => AvisoAGraduando::query()->where('estado', AvisoAGraduando::FALLIDO)->count(),
        ];
    }

    /** El texto que alguien busca, listo para LIKE con «!» como escape. */
    public static function patron(string $texto): string
    {
        return '%'.strtr(trim($texto), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }
}
