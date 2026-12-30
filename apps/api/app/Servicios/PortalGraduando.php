<?php

namespace App\Servicios;

use App\Models\BusquedaGraduacion;
use App\Models\Evento;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoGraduando;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Lo que una cuenta de graduando puede ver y hacer. Todo sale de sus uniones vigentes. */
class PortalGraduando
{
    public const string NO_DISPONIBLE = 'No encontramos lo que buscas en tu cuenta.';

    public function exigirCuenta(?User $cuenta, bool $autorizada = true): User
    {
        abort_unless($cuenta && ! $cuenta->cambio_clave_pendiente && in_array('graduando', $cuenta->codigosDeSesion(), true), 403, 'Tu cuenta no tiene acceso a este portal.');
        if ($autorizada && AutorizacionDeDatos::pendiente($cuenta)) {
            PorConfirmar::pedir('autorizacion_pendiente', 'Antes de continuar necesitamos tu autorización para usar tus datos.');
        }

        return $cuenta;
    }

    /** Escribe con la cuenta bloqueada y su sesión todavía vigente. */
    public function escribir(User $actor, Closure $cambio, bool $autorizada = true): mixed
    {
        return DB::transaction(function () use ($actor, $cambio, $autorizada): mixed {
            $cuenta = User::query()->lockForUpdate()->find($actor->id);
            abort_if(! $cuenta || ! $cuenta->activa || $cuenta->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');

            return $cambio($this->exigirCuenta($cuenta, $autorizada));
        }, 3);
    }

    /** @return Builder<Registro> */
    public function registros(User $cuenta): Builder
    {
        return Registro::query()->whereIn('graduando_id', VinculoGraduando::query()->where('user_id', $cuenta->id)
            ->where('estado', VinculoGraduando::ACTIVO)->select('graduando_id'));
    }

    public function unida(User $cuenta): bool
    {
        return VinculoGraduando::query()->where('user_id', $cuenta->id)->where('estado', VinculoGraduando::ACTIVO)->exists();
    }

    /** Si hay un parecido en revisión no se dice: la respuesta depende solo de lo que hizo la persona. */
    public function estadoDeUnion(User $cuenta, ?BusquedaGraduacion $busqueda): string
    {
        return match (true) {
            $this->unida($cuenta) => 'unida',
            $busqueda?->estado === BusquedaGraduacion::ABIERTA => 'en_revision',
            $busqueda?->estado === BusquedaGraduacion::POR_CORREGIR => 'por_corregir',
            default => 'sin_unir',
        };
    }

    /** Primero la próxima. Después las canceladas que venían y, al final, las que ya pasaron. @return Collection<int, array<string, mixed>> */
    public function ceremonias(User $cuenta): Collection
    {
        $hoy = Evento::fechaOperativa();
        $filas = $this->registros($cuenta)->with(['ceremonia.evento.institucion', 'ceremonia.evento.sede'])->get();
        $vistas = $this->vistas($cuenta, $filas);

        return $filas->map(function (Registro $fila) use ($hoy, $vistas): array {
            $evento = $fila->ceremonia->evento;
            $datos = self::programacion($fila);
            $dias = (int) round((strtotime($datos['fecha'].' UTC') - strtotime($hoy.' UTC')) / 86400);

            return [
                'id' => $fila->id, 'institucion' => $evento->institucion->nombre, 'ciudad' => $evento->institucion->ciudad, 'sede' => $evento->sede?->nombre,
                'nombre' => $fila->ceremonia->nombre, 'programa' => $fila->programa_academico, 'fecha' => $datos['fecha'], 'hora' => $datos['hora'], 'lugar' => $datos['lugar'],
                'estado' => match ($evento->estado($hoy)) {
                    'cancelado' => 'cancelada', 'finalizado' => 'realizada', 'en_ejecucion' => 'hoy', default => 'por_venir',
                },
                'dias' => $dias,
                'cambio' => $evento->cancelado_en !== null || $dias < 0 ? null : self::cambio($vistas[$fila->id] ?? $datos, $datos),
            ];
        })->sortBy(fn (array $una): string => match (true) {
            $una['dias'] < 0 => '2'.str_pad((string) (100000 + $una['dias'] * -1), 6, '0', STR_PAD_LEFT),
            $una['estado'] === 'cancelada' => '1'.$una['fecha'].($una['hora'] ?? '99'),
            default => '0'.$una['fecha'].($una['hora'] ?? '99'),
        }.'#'.str_pad((string) $una['id'], 12, '0', STR_PAD_LEFT), SORT_STRING)->values();
    }

    /** @return array{fecha: string, hora: ?string, lugar: ?string} */
    public static function programacion(Registro $fila): array
    {
        return [
            'fecha' => $fila->ceremonia->evento->fecha->toDateString(),
            'hora' => $fila->ceremonia->hora === null ? null : substr($fila->ceremonia->hora, 0, 5),
            'lugar' => $fila->ceremonia->lugar ?: $fila->ceremonia->evento->lugar,
        ];
    }

    /**
     * Lo último que la persona vio de cada ceremonia. La primera vez se guarda lo de hoy.
     *
     * @param  Collection<int, Registro>  $filas
     * @return array<int, array<string, ?string>>
     */
    private function vistas(User $cuenta, Collection $filas): array
    {
        $guardadas = DB::table('programaciones_vistas')->where('user_id', $cuenta->id)->whereIn('registro_id', $filas->modelKeys())->pluck('datos', 'registro_id');
        $nuevas = $filas->reject(fn (Registro $fila): bool => $guardadas->has($fila->id));
        if ($nuevas->isNotEmpty()) {
            DB::table('programaciones_vistas')->insertOrIgnore($nuevas->map(fn (Registro $fila): array => [
                'user_id' => $cuenta->id, 'registro_id' => $fila->id, 'datos' => json_encode(self::programacion($fila), JSON_THROW_ON_ERROR),
                'created_at' => now(), 'updated_at' => now(),
            ])->values()->all());
        }

        return $guardadas->map(fn (string $datos): array => json_decode($datos, true, flags: JSON_THROW_ON_ERROR))->all();
    }

    public function entender(User $cuenta, int $registroId, string $huella): void
    {
        $fila = $this->registros($cuenta)->with('ceremonia.evento')->find($registroId);
        abort_unless($fila !== null, 404, self::NO_DISPONIBLE);
        $actual = self::programacion($fila);
        abort_unless(hash_equals(self::huella($actual), $huella), 409, 'Volvió a cambiar mientras leías. Mira los datos de ahora.');
        DB::table('programaciones_vistas')->upsert([[
            'user_id' => $cuenta->id, 'registro_id' => $registroId, 'datos' => json_encode($actual, JSON_THROW_ON_ERROR), 'created_at' => now(), 'updated_at' => now(),
        ]], ['user_id', 'registro_id'], ['datos', 'updated_at']);
    }

    /** @return array{huella: string, campos: list<array{campo: string, antes: ?string, ahora: ?string}>}|null */
    private static function cambio(array $antes, array $ahora): ?array
    {
        $campos = [];
        foreach (['fecha', 'hora', 'lugar'] as $campo) {
            if (($antes[$campo] ?? null) !== $ahora[$campo]) {
                $campos[] = ['campo' => $campo, 'antes' => $antes[$campo] ?? null, 'ahora' => $ahora[$campo]];
            }
        }

        return $campos === [] ? null : ['huella' => self::huella($ahora), 'campos' => $campos];
    }

    public static function huella(array $programacion): string
    {
        return hash('sha256', json_encode($programacion, JSON_THROW_ON_ERROR));
    }
}
