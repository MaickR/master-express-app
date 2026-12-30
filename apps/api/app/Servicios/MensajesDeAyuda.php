<?php

namespace App\Servicios;

use App\Models\FotoDePersona;
use App\Models\MensajeDeGraduando;
use App\Models\User;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** La conversación entre un graduando y Administración. Cada mensaje tiene número, estado y respuestas. */
final class MensajesDeAyuda
{
    public function __construct(private readonly FotosDeGraduando $fotos) {}

    /** Quien todavía no tiene su cuenta unida también puede escribir. */
    public function escribir(User $cuenta, array $datos): MensajeDeGraduando
    {
        return $this->unaVez($cuenta, ['mensaje' => null] + $datos, function (string $huella) use ($cuenta, $datos): MensajeDeGraduando {
            // La foto se elige de las suyas: una ajena responde igual que una que no existe.
            $foto = isset($datos['foto_id']) ? $this->fotos->publicada($cuenta, (int) $datos['foto_id'])->id : null;
            $mensaje = (new MensajeDeGraduando)->forceFill(['user_id' => $cuenta->id, 'motivo' => $datos['motivo'], 'estado' => MensajeDeGraduando::ENVIADA, 'recibo' => $datos['recibo'] ?? null, 'foto_de_persona_id' => $foto]);
            $mensaje->saveOrFail();
            $this->agregar($mensaje, $cuenta, 'escribe', $datos['texto'], $datos['operation_id'], $huella);

            return $mensaje;
        });
    }

    /** Otra línea en el mismo mensaje. Vuelve a quedar por responder. */
    public function continuar(User $cuenta, int $id, array $datos): MensajeDeGraduando
    {
        return $this->unaVez($cuenta, ['mensaje' => $id] + $datos, function (string $huella) use ($cuenta, $id, $datos): MensajeDeGraduando {
            $mensaje = $this->suyo($cuenta, $id);
            abort_if($mensaje->estado === MensajeDeGraduando::RESUELTA, 409, 'Este mensaje ya está resuelto. Escribe uno nuevo.');
            $this->agregar($mensaje, $cuenta, 'escribe', $datos['texto'], $datos['operation_id'], $huella);
            $mensaje->forceFill(['estado' => MensajeDeGraduando::ENVIADA, 'por_ver_en' => null, 'revision' => $mensaje->revision + 1])->saveOrFail();

            return $mensaje;
        });
    }

    public function visto(User $cuenta, int $id): void
    {
        $this->suyo($cuenta, $id)->forceFill(['por_ver_en' => null])->saveOrFail();
    }

    /** Administración responde, resuelve o las dos a la vez. */
    public function atender(User $admin, int $id, array $datos): MensajeDeGraduando
    {
        return $this->unaVez($admin, ['mensaje' => $id] + $datos, function (string $huella) use ($admin, $id, $datos): MensajeDeGraduando {
            $mensaje = MensajeDeGraduando::query()->lockForUpdate()->find($id);
            abort_if($mensaje === null, 404, 'Ese mensaje no existe.');
            abort_unless($mensaje->revision === (int) $datos['revision'], 409, 'Este mensaje cambió: la persona escribió algo más o alguien ya respondió. Míralo otra vez.');
            abort_if($mensaje->estado === MensajeDeGraduando::RESUELTA, 409, 'Este mensaje ya está resuelto.');
            $this->agregar($mensaje, $admin, $datos['resuelto'] ? 'resuelve' : 'responde', $datos['texto'] ?? null, $datos['operation_id'], $huella);
            $mensaje->forceFill(['estado' => $datos['resuelto'] ? MensajeDeGraduando::RESUELTA : MensajeDeGraduando::RESPONDIDA, 'por_ver_en' => now(), 'revision' => $mensaje->revision + 1])->saveOrFail();

            return $mensaje;
        });
    }

    /** Con «conNombres» se dice quién respondió: solo para Administración. @param Collection<int, MensajeDeGraduando> $mensajes @return list<array<string, mixed>> */
    public static function presentar(Collection $mensajes, bool $conNombres = false): array
    {
        $lineas = DB::table('respuestas_de_mensajes')->join('users', 'users.id', '=', 'respuestas_de_mensajes.actor_id')->whereIn('mensaje_id', $mensajes->pluck('id'))->orderBy('respuestas_de_mensajes.id')
            ->get(['mensaje_id', 'actor_id', 'accion', 'texto', 'users.name', 'respuestas_de_mensajes.created_at'])->groupBy('mensaje_id');

        return $mensajes->map(fn (MensajeDeGraduando $uno): array => [
            'id' => $uno->id, 'numero' => $uno->numero(), 'motivo' => $uno->motivo, 'estado' => $uno->estado, 'recibo' => $uno->recibo, 'por_ver' => $uno->por_ver_en !== null,
            'foto_id' => $uno->foto?->estado === FotoDePersona::PUBLICADA || $conNombres ? $uno->foto_de_persona_id : null, 'en' => $uno->created_at->toISOString(),
            'lineas' => $lineas->get($uno->id, collect())->map(fn (object $una): array => [
                'mia' => (int) $una->actor_id === $uno->user_id, 'accion' => $una->accion, 'texto' => $una->texto, 'en' => Carbon::parse($una->created_at, 'UTC')->toISOString(),
            ] + ($conNombres ? ['por' => $una->name] : []))->values()->all(),
        ])->values()->all();
    }

    private function suyo(User $cuenta, int $id): MensajeDeGraduando
    {
        $mensaje = MensajeDeGraduando::query()->where('user_id', $cuenta->id)->lockForUpdate()->find($id);
        abort_if($mensaje === null, 404, PortalGraduando::NO_DISPONIBLE);

        return $mensaje;
    }

    private function unaVez(User $actor, array $datos, Closure $hacer): MensajeDeGraduando
    {
        $huella = PagosDelPortal::huella($datos);
        $previa = DB::table('respuestas_de_mensajes')->where('actor_id', $actor->id)->where('operation_id', $datos['operation_id'])->first();
        if ($previa !== null) {
            abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');

            return MensajeDeGraduando::query()->findOrFail($previa->mensaje_id);
        }

        return $hacer($huella);
    }

    private function agregar(MensajeDeGraduando $mensaje, User $actor, string $accion, ?string $texto, string $operacion, string $huella): void
    {
        DB::table('respuestas_de_mensajes')->insert(['mensaje_id' => $mensaje->id, 'actor_id' => $actor->id, 'accion' => $accion, 'texto' => $texto, 'operation_id' => $operacion, 'huella' => $huella, 'created_at' => now()]);
    }
}
