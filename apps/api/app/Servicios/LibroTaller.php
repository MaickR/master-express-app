<?php

namespace App\Servicios;

use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Forma única de escribir los pedidos de prendas: una transacción, una intención por cuenta y una constancia que queda
 * en operaciones_taller. El reintento idéntico devuelve la misma constancia si la cuenta todavía tiene permiso.
 */
class LibroTaller
{
    public function __construct(private readonly AmbitoTaller $ambito) {}

    /**
     * @param  array<string, mixed>  $canonico  Lo que se pidió. Con la misma intención y otro contenido, es un conflicto.
     * @param  callable(User): array<string, mixed>  $aplicar
     */
    public function administrar(User $actor, string $intencion, string $accion, array $canonico, ?int $ceremonia, callable $aplicar): array
    {
        return $this->anotar($actor, $intencion, $accion, $canonico, $ceremonia, $aplicar, function (?User $cuenta): void {
            abort_unless($cuenta !== null && $cuenta->activa && in_array('administrador', $cuenta->codigosDeAcceso(), true), 403, 'Tu cuenta no puede administrar Taller.');
        });
    }

    /**
     * @param  array<string, mixed>  $canonico
     * @param  callable(User): array<string, mixed>  $aplicar
     * @param  null|callable(User): void  $autorizar  Permisos propios de la operación. También se revisan en el reintento.
     */
    public function operar(User $actor, string $intencion, string $accion, array $canonico, ?int $ceremonia, callable $aplicar, ?callable $autorizar = null): array
    {
        return $this->anotar($actor, $intencion, $accion, $canonico, $ceremonia, $aplicar, function (?User $cuenta) use ($ceremonia, $autorizar): void {
            abort_if($cuenta === null || ! $cuenta->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
            if ($ceremonia !== null) {
                abort_unless($this->ambito->veCeremonia($cuenta->id, $ceremonia, true), 404);
            }
            if ($autorizar !== null) {
                $autorizar($cuenta);
            }
        });
    }

    private function anotar(User $actor, string $intencion, string $accion, array $canonico, ?int $ceremonia, callable $aplicar, callable $exigir): array
    {
        if (! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $intencion)) {
            throw ValidationException::withMessages(['intencion' => 'No se pudo identificar esta operación. Vuelve a abrir la pantalla e inténtalo otra vez.']);
        }
        $intencion = strtolower($intencion);
        $huella = hash('sha256', json_encode([$accion, $canonico], JSON_THROW_ON_ERROR));

        return $this->reintentar(fn (): array => DB::transaction(function () use ($actor, $intencion, $accion, $huella, $ceremonia, $aplicar, $exigir): array {
            $cuenta = User::query()->whereKey($actor->id)->lockForUpdate()->first();
            $exigir($cuenta);
            $previa = DB::table('operaciones_taller')->where('actor_id', $cuenta->id)->where('intencion', $intencion)->lockForUpdate()->first();
            if ($previa !== null) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'Esta operación ya se usó con otros datos. Vuelve a abrirla para hacer otra.');

                return ['recuperada' => true, 'constancia' => (int) $previa->id] + json_decode($previa->constancia, true, 512, JSON_THROW_ON_ERROR);
            }
            $resultado = $aplicar($cuenta);
            $partes = array_intersect_key($resultado, array_flip(['movimientos', 'incidencias', 'produccion', 'renglon_id', 'ubicacion_id']));
            $resultado = array_diff_key($resultado, $partes) + ['recuperada' => false, 'intencion' => $intencion];
            $ahora = now();
            $id = DB::table('operaciones_taller')->insertGetId([
                'actor_id' => $cuenta->id, 'intencion' => $intencion, 'accion' => $accion, 'huella' => $huella, 'ceremonia_id' => $ceremonia,
                'renglon_id' => $partes['renglon_id'] ?? null, 'ubicacion_id' => $partes['ubicacion_id'] ?? null,
                'constancia' => json_encode($resultado, JSON_THROW_ON_ERROR), 'created_at' => $ahora,
            ]);
            if (($partes['movimientos'] ?? []) !== []) {
                DB::table('movimientos_inventario')->insert(array_map(fn (array $fila) => $fila + ['operacion_id' => $id, 'created_at' => $ahora], $partes['movimientos']));
            }
            if (($partes['incidencias'] ?? []) !== []) {
                DB::table('incidencias_taller')->insert(array_map(fn (array $fila) => $fila + ['operacion_id' => $id, 'actor_id' => $cuenta->id, 'created_at' => $ahora, 'ceremonia_id' => $ceremonia], $partes['incidencias']));
            }
            if (isset($partes['produccion'])) {
                DB::table('movimientos_produccion')->insert($partes['produccion'] + ['operacion_id' => $id, 'actor_id' => $cuenta->id, 'created_at' => $ahora]);
            }

            return ['constancia' => $id] + $resultado;
        }));
    }

    private function reintentar(callable $operacion): array
    {
        // * Dos personas a la vez pueden chocar más de una vez seguida. Cada intento es una transacción completa.
        for ($intento = 1; ; $intento++) {
            try {
                if (DB::transactionLevel() === 0) {
                    // ! Los saldos se calculan después de bloquear las existencias: deben verse los cambios que ya confirmó quien iba delante.
                    DB::statement('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
                }

                return $operacion();
            } catch (QueryException $error) {
                $mensaje = $error->getMessage();
                $choque = collect(['1213', 'Deadlock', 'operaciones_taller_intencion', 'existencias_taller_unicas', 'necesidades_preparacion_ceremonia_id_unique'])
                    ->contains(fn (string $marca): bool => str_contains($mensaje, $marca));
                if (! $choque || $intento === 4) {
                    throw $error;
                }
                usleep(random_int(10, 40) * 1000 * $intento);
            }
        }
    }
}
