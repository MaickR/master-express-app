<?php

namespace App\Servicios;

use App\Jobs\EnviarAvisoAGraduando;
use App\Models\AvisoAGraduando;
use App\Models\MovimientoGraduacion;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoGraduando;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Los correos que recibe el graduando fuera de sus pagos. Se guardan en la misma transacción que los causa
 * y salen por la cola: si el servicio llega a su límite del día, esperan y salen después.
 */
final class AvisosAGraduandos
{
    /** Uno al día como máximo. Si hay uno esperando, ese ya cuenta las fotos nuevas. */
    public static function fotosListas(Registro $registro): void
    {
        $avisos = fn () => AvisoAGraduando::query()->whereIn('graduando_id', self::mismaPersona($registro->graduando_id))->where('tipo', AvisoAGraduando::FOTOS);
        if ($avisos()->where('estado', AvisoAGraduando::PENDIENTE)->lockForUpdate()->exists()) {
            return;
        }
        $hoy = $avisos()->where(fn ($uno) => $uno->where('estado', AvisoAGraduando::ENVIANDO)->orWhere(fn ($otro) => $otro->where('estado', AvisoAGraduando::ENVIADO)->where('enviado_en', '>=', self::inicioDelDia())))->exists();
        self::crear([['registro_id' => $registro->id, 'graduando_id' => $registro->graduando_id, 'tipo' => AvisoAGraduando::FOTOS]], $hoy ? self::manana() : CarbonImmutable::now());
    }

    /** A quien ya tiene su cuenta unida, y solo si el cambio toca su ceremonia. */
    public static function cambio(MovimientoGraduacion $movimiento): void
    {
        $cancelada = $movimiento->accion === 'cancelada';
        $filas = Registro::query()->with('ceremonia')->whereIn('ceremonia_id', $movimiento->evento->ceremonias()->select('id'))
            ->whereIn('graduando_id', VinculoGraduando::query()->where('estado', VinculoGraduando::ACTIVO)->select('graduando_id'))->orderBy('id')->get()
            ->filter(fn (Registro $fila): bool => $cancelada || self::cambiosDe($movimiento, $fila) !== [])
            ->map(fn (Registro $fila): array => ['registro_id' => $fila->id, 'graduando_id' => $fila->graduando_id, 'movimiento_id' => $movimiento->id,
                'tipo' => $cancelada ? AvisoAGraduando::CANCELACION : AvisoAGraduando::CAMBIO]);
        self::crear($filas->values()->all(), CarbonImmutable::now());
    }

    /** El lugar del día no cambia nada para una ceremonia que tiene el suyo. @return list<array<string, mixed>> */
    public static function cambiosDe(MovimientoGraduacion $movimiento, Registro $fila): array
    {
        return array_values(array_filter(CambioEnPalabras::cambios($movimiento, $fila->ceremonia_id),
            fn (array $cambio): bool => ! ($cambio['campo'] === 'lugar' && ($cambio['ceremonia_id'] ?? null) === null && filled($fila->ceremonia->lugar))));
    }

    /** «Volver a avisar» de uno que falló. Falso si ya no hace falta, porque la persona vio todas sus fotos. */
    public static function reintentar(int $id): bool
    {
        $cambiado = AvisoAGraduando::query()->whereKey($id)->where('estado', AvisoAGraduando::FALLIDO)->update(['estado' => AvisoAGraduando::PENDIENTE, 'intentos' => 0, 'motivo' => null, 'sale_en' => now(), 'updated_at' => now()]);
        abort_unless($cambiado === 1, 409, 'Ese correo ya salió o se está enviando.');
        if (! EnviarAvisoAGraduando::haceFalta($id)) {
            AvisoAGraduando::query()->whereKey($id)->update(['estado' => AvisoAGraduando::OMITIDO]);

            return false;
        }
        EnviarAvisoAGraduando::encolar($id);

        return true;
    }

    /** Lo que quedó sin trabajador, y lo que se cortó a mitad del envío. */
    public static function recoger(): void
    {
        AvisoAGraduando::query()->where('estado', AvisoAGraduando::ENVIANDO)->where('updated_at', '<', now()->subMinutes(30))
            ->update(['estado' => AvisoAGraduando::FALLIDO, 'motivo' => 'sin_confirmar', 'updated_at' => now()]);
        AvisoAGraduando::query()->where('estado', AvisoAGraduando::PENDIENTE)->where('sale_en', '<', now()->subMinutes(30))->orderBy('id')->limit(500)->pluck('id')
            ->each(fn (int $id) => EnviarAvisoAGraduando::encolar($id));
    }

    /** La cuenta unida o, si no la tiene, el correo del listado. */
    public static function correoDe(int $graduando): ?string
    {
        $cuenta = self::cuenta($graduando);

        return $cuenta === null ? DB::table('graduandos')->where('id', $graduando)->value('correo') : ($cuenta->activa ? $cuenta->email : null);
    }

    public static function cuenta(int $graduando): ?User
    {
        return User::query()->find(VinculoGraduando::query()->where('graduando_id', $graduando)->where('estado', VinculoGraduando::ACTIVO)->value('user_id'));
    }

    /** Las fichas que comparten cuenta: tarjeta y cédula son la misma persona. @return list<int> */
    public static function mismaPersona(int $graduando): array
    {
        $activos = fn () => VinculoGraduando::query()->where('estado', VinculoGraduando::ACTIVO);

        return [$graduando, ...$activos()->whereIn('user_id', $activos()->where('graduando_id', $graduando)->select('user_id'))->where('graduando_id', '<>', $graduando)->pluck('graduando_id')->map(intval(...))->all()];
    }

    public static function inicioDelDia(): CarbonImmutable
    {
        return CarbonImmutable::now('America/Bogota')->startOfDay()->utc();
    }

    public static function manana(): CarbonImmutable
    {
        return CarbonImmutable::now('America/Bogota')->addDay()->setTime(8, 0)->utc();
    }

    /** @param list<array<string, mixed>> $filas */
    private static function crear(array $filas, CarbonImmutable $sale): void
    {
        foreach ($filas as $fila) {
            $aviso = (new AvisoAGraduando)->forceFill($fila + ['estado' => AvisoAGraduando::PENDIENTE, 'sale_en' => $sale]);
            $aviso->saveOrFail();
            EnviarAvisoAGraduando::encolar($aviso->id, $sale);
        }
    }
}
