<?php

namespace App\Actions;

use App\Jobs\ProcesarFoto;
use App\Models\Evento;
use App\Models\Foto;
use App\Models\FotoDePersona;
use App\Models\Registro;
use App\Models\User;
use App\Servicios\AlmacenDeFotos;
use App\Servicios\AvisosAGraduandos;
use App\Servicios\FotosCompradas;
use App\Servicios\PagosDelPortal;
use App\Servicios\PorConfirmar;
use App\Servicios\SoloAdministracion;
use App\Servicios\VersionesDeFoto;
use Closure;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Subir, revisar, publicar y retirar. El orden de bloqueo es cuenta, inscripción, foto y asignación:
 * dos personas trabajando con la misma foto dejan una sola copia y una sola publicación.
 */
class GestionarFotos
{
    /** Entrega un enlace para subir el archivo directo al almacén. Repetir la misma operación da otro enlace, no otra subida. @return array<string, mixed> */
    public function abrirSubida(User $actor, array $datos): array
    {
        return SoloAdministracion::escribir($actor, function (User $admin) use ($datos): array {
            $contenido = PagosDelPortal::huella($datos);
            $previa = DB::table('subidas_de_fotos')->where('user_id', $admin->id)->where('operation_id', $datos['operation_id'])->first();
            if ($previa !== null) {
                abort_unless(hash_equals($previa->contenido, $contenido), 409, 'La operación tiene otro contenido.');

                return ['id' => $previa->id, 'registrada' => $previa->foto_id !== null, 'enlace' => $previa->foto_id === null ? AlmacenDeFotos::enlaceParaSubir($previa->ruta) : null];
            }
            $this->registro((int) $datos['registro_id']);
            $id = (string) Str::uuid();
            $tipo = $datos['tipo'] === 'image/png' ? 'png' : 'jpg';
            $ruta = AlmacenDeFotos::SUBIDAS."/{$id}.{$tipo}";
            DB::table('subidas_de_fotos')->insert([
                'id' => $id, 'user_id' => $admin->id, 'registro_id' => $datos['registro_id'], 'nombre' => $datos['nombre'], 'tipo' => $tipo, 'ruta' => $ruta,
                'operation_id' => $datos['operation_id'], 'contenido' => $contenido, 'vence_en' => now()->addDay(), 'created_at' => now(), 'updated_at' => now(),
            ]);

            return ['id' => $id, 'registrada' => false, 'enlace' => AlmacenDeFotos::enlaceParaSubir($ruta)];
        });
    }

    /** Lo que llegó al almacén se revisa por su contenido antes de registrarlo. @return array<string, mixed> */
    public function registrarSubida(User $actor, string $id): array
    {
        $subida = DB::table('subidas_de_fotos')->where('user_id', $actor->id)->find($id);
        abort_if($subida === null, 404, 'Esa subida ya no existe. Sube la foto otra vez.');
        if ($subida->foto_id !== null) {
            return $this->resultadoDeSubida((int) $subida->foto_id, (int) $subida->registro_id, false);
        }
        abort_unless(AlmacenDeFotos::disco()->exists($subida->ruta), 409, 'La foto no alcanzó a subir. Vuelve a intentarlo.');
        $temporal = null;
        try {
            if (AlmacenDeFotos::disco()->size($subida->ruta) > AlmacenDeFotos::MAXIMO_BYTES) {
                throw ValidationException::withMessages(['foto' => 'Pesa más de 25 MB. Expórtala más liviana.']);
            }
            $temporal = AlmacenDeFotos::traer($subida->ruta);
            $datos = VersionesDeFoto::revisar($temporal);
            $huella = (string) hash_file('sha256', $temporal);
            $bytes = (int) filesize($temporal);
        } catch (ValidationException $rechazo) {
            AlmacenDeFotos::disco()->delete($subida->ruta);
            throw $rechazo;
        } finally {
            if ($temporal !== null) {
                @unlink($temporal);
            }
        }

        [$resultado, $nueva] = SoloAdministracion::escribir($actor, function (User $admin) use ($subida, $datos, $huella, $bytes): array {
            $actual = DB::table('subidas_de_fotos')->where('id', $subida->id)->lockForUpdate()->first();
            abort_if($actual === null, 404, 'Esa subida ya no existe. Sube la foto otra vez.');
            if ($actual->foto_id !== null) {
                return [$this->resultadoDeSubida((int) $actual->foto_id, (int) $actual->registro_id, false), true];
            }
            $registro = $this->registro((int) $subida->registro_id);
            // * La huella es única: de dos subidas simultáneas de la misma imagen queda una sola fila.
            DB::table('fotos')->insertOrIgnore(['huella' => $huella, 'subida' => $subida->ruta, 'nombre' => $subida->nombre, 'bytes' => $bytes,
                'estado' => Foto::PROCESANDO, 'subida_por' => $admin->id, 'created_at' => now(), 'updated_at' => now()] + $datos);
            $foto = Foto::query()->where('huella', $huella)->lockForUpdate()->firstOrFail();
            if ($foto->estado === Foto::FALLO) {
                $foto->forceFill(['estado' => Foto::PROCESANDO, 'subida' => $subida->ruta])->saveOrFail();
            }
            $puesta = $this->asignar($foto, $registro);
            DB::table('subidas_de_fotos')->where('id', $subida->id)->update(['foto_id' => $foto->id, 'updated_at' => now()]);
            if ($puesta) {
                $this->anotar($registro->id, $admin, 'subida', ['foto_id' => $foto->id, 'nombre' => $subida->nombre]);
            }

            return [$this->resultadoDeSubida($foto->id, $registro->id, ! $puesta), $foto->subida === $subida->ruta];
        });
        if ($nueva) {
            ProcesarFoto::encolar($resultado['foto_id']);
        } else {
            AlmacenDeFotos::disco()->delete($subida->ruta);
        }

        return $resultado;
    }

    /** La misma foto en otras personas de la misma ceremonia. El archivo no se copia. @param list<int> $registros @return array<string, mixed> */
    public function compartir(User $actor, int $asignacion, array $registros): array
    {
        return SoloAdministracion::escribir($actor, function (User $admin) use ($asignacion, $registros): array {
            $origen = FotoDePersona::query()->with('registro')->find($asignacion);
            abort_if($origen === null, 404, 'Esa foto ya no está.');
            $personas = Registro::query()->whereKey($registros)->where('ceremonia_id', $origen->registro->ceremonia_id)->orderBy('id')->lockForUpdate()->get();
            abort_unless($personas->count() === count($registros), 409, 'Alguna de esas personas ya no está en la ceremonia. Recarga la lista.');
            $foto = Foto::query()->lockForUpdate()->findOrFail($origen->foto_id);
            $puestas = 0;
            foreach ($personas as $registro) {
                if ($this->asignar($foto, $registro)) {
                    $puestas++;
                    $this->anotar($registro->id, $admin, 'subida', ['foto_id' => $foto->id, 'nombre' => $foto->nombre, 'desde' => $origen->registro_id]);
                }
            }

            return ['puestas' => $puestas];
        });
    }

    /** @return array<string, mixed> */
    public function publicar(User $actor, int $registroId, array $datos): array
    {
        return $this->operar($actor, $registroId, $datos, function (User $admin, Registro $registro) use ($datos): array {
            $evento = $registro->ceremonia->evento;
            abort_if($evento->fecha->toDateString() > Evento::fechaOperativa(), 409, 'La ceremonia todavía no pasa. Puedes dejar las fotos listas y publicarlas desde ese día.');
            $venta = DB::table('ventas')->whereNull('anulada_en')->where('id', $datos['venta_id'])->where('registro_id', $registro->id)->lockForUpdate()->first();
            abort_if($venta === null, 404, 'Esa compra no es de esta persona.');
            $incluye = FotosCompradas::porVenta()->where('venta_id', $venta->id)->first();
            $digitales = (int) ($incluye->digitales ?? 0);
            abort_if($digitales === 0 && ! ($incluye->sin_definir ?? 0), 409, 'Esta compra no incluye fotos digitales. No se pueden publicar.');
            $fotos = $this->elegidas($registro, $datos['fotos']);
            abort_unless($fotos->every(fn (FotoDePersona $una): bool => $una->estado === FotoDePersona::BORRADOR), 409, 'Otra persona ya publicó o retiró alguna de estas fotos. Mira cómo quedaron.');
            abort_unless($fotos->every(fn (FotoDePersona $una): bool => $una->foto->estado === Foto::LISTA), 409, 'Alguna foto todavía se está preparando. Espera un momento.');
            $total = $fotos->count() + FotoDePersona::query()->where('venta_id', $venta->id)->where('estado', FotoDePersona::PUBLICADA)->count();
            if ($total !== $digitales && ! ($datos['confirmo_cantidad'] ?? false)) {
                PorConfirmar::pedir('cantidad_distinta', $digitales === 0 ? 'El paquete de esta compra no dice cuántas fotos trae. Confirma que las incluye.'
                    : ($total > $digitales ? "Compró {$digitales} y quedarían {$total}." : "Compró {$digitales} y solo tendría {$total}."), ['compradas' => $digitales, 'quedarian' => $total]);
            }
            FotoDePersona::query()->whereKey($fotos->modelKeys())->update([
                'estado' => FotoDePersona::PUBLICADA, 'venta_id' => $venta->id, 'publicada_en' => now(), 'vista_en' => null, 'descargada_en' => null, 'retirada_en' => null, 'motivo_retiro' => null, 'updated_at' => now(),
            ]);
            AvisosAGraduandos::fotosListas($registro);

            return ['accion' => 'publicada', 'fotos' => $fotos->modelKeys(), 'cantidad' => $fotos->count(), 'total' => $total];
        });
    }

    /** @return array<string, mixed> */
    public function retirar(User $actor, int $registroId, array $datos): array
    {
        $mover = [];
        $resultado = $this->operar($actor, $registroId, $datos, function (User $admin, Registro $registro) use ($datos, &$mover): array {
            $mover = [];
            $fotos = $this->elegidas($registro, $datos['fotos']);
            abort_unless($fotos->every(fn (FotoDePersona $una): bool => $una->estado === FotoDePersona::PUBLICADA), 409, 'Alguna de estas fotos ya no está publicada. Mira cómo quedaron.');
            FotoDePersona::query()->whereKey($fotos->modelKeys())->update(['estado' => FotoDePersona::RETIRADA, 'retirada_en' => now(), 'motivo_retiro' => $datos['motivo'], 'updated_at' => now()]);
            $mover = ['fotos' => $fotos->pluck('foto_id')->all(), 'ventas' => $fotos->pluck('venta_id')->unique()->all()];

            return ['accion' => 'retirada', 'fotos' => $fotos->modelKeys(), 'cantidad' => $fotos->count(), 'motivo' => $datos['motivo'],
                'vistas' => $fotos->whereNotNull('vista_en')->count(), 'descargadas' => $fotos->whereNotNull('descargada_en')->count()];
        });
        // Un enlace que ya se entregó vale cinco minutos: al cambiar los archivos de lugar deja de servir ahora.
        foreach ($mover['fotos'] ?? [] as $foto) {
            $this->mudar($foto);
        }
        foreach (DB::table('descargas_de_fotos')->whereIn('venta_id', $mover['ventas'] ?? [])->pluck('id') as $descarga) {
            rescue(fn () => AlmacenDeFotos::disco()->delete(AlmacenDeFotos::DESCARGAS."/{$descarga}.zip"));
            DB::table('descargas_de_fotos')->where('id', $descarga)->delete();
        }

        return $resultado;
    }

    /** Saca fotos que nadie ha publicado. Si no quedan en ninguna persona, la limpieza borra el archivo. @return array<string, mixed> */
    public function quitar(User $actor, int $registroId, array $datos): array
    {
        return $this->operar($actor, $registroId, $datos, function (User $admin, Registro $registro) use ($datos): array {
            $fotos = $this->elegidas($registro, $datos['fotos']);
            abort_unless($fotos->every(fn (FotoDePersona $una): bool => $una->estado === FotoDePersona::BORRADOR), 409, 'Alguna de estas fotos ya está publicada. Para quitarla, retírala con su motivo.');
            // La que ya estuvo publicada vuelve a quedar retirada, con su historia.
            FotoDePersona::query()->whereKey($fotos->whereNotNull('retirada_en')->modelKeys())->update(['estado' => FotoDePersona::RETIRADA, 'updated_at' => now()]);
            FotoDePersona::query()->whereKey($fotos->whereNull('retirada_en')->modelKeys())->delete();

            return ['accion' => 'quitada', 'fotos' => $fotos->pluck('foto_id')->all(), 'cantidad' => $fotos->count()];
        });
    }

    private function operar(User $actor, int $registroId, array $datos, Closure $cambio): array
    {
        $huella = PagosDelPortal::huella(['registro' => $registroId] + $datos);

        return SoloAdministracion::escribir($actor, function (User $admin) use ($registroId, $datos, $cambio, $huella): array {
            if ($previa = DB::table('eventos_de_fotos')->where('actor_id', $admin->id)->where('operation_id', $datos['operation_id'])->first()) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');

                return json_decode($previa->resultado, true, flags: JSON_THROW_ON_ERROR);
            }
            $registro = $this->registro($registroId);
            $resultado = $cambio($admin, $registro);
            $this->anotar($registro->id, $admin, $resultado['accion'], $resultado, $datos['operation_id'], $huella, $resultado);

            return $resultado;
        });
    }

    private function registro(int $id): Registro
    {
        $registro = Registro::query()->lockForUpdate()->find($id);
        abort_if($registro === null, 404, 'Esa persona ya no está en la ceremonia.');

        return $registro->load('ceremonia.evento');
    }

    /** @param list<int> $ids @return Collection<int, FotoDePersona> */
    private function elegidas(Registro $registro, array $ids): Collection
    {
        $fotos = FotoDePersona::query()->with('foto')->where('registro_id', $registro->id)->whereKey($ids)->orderBy('id')->lockForUpdate()->get();
        abort_unless($fotos->count() === count($ids), 409, 'Alguna de estas fotos ya no está. Recarga la lista.');

        return $fotos;
    }

    /** Falso si esa persona ya la tenía. */
    private function asignar(Foto $foto, Registro $registro): bool
    {
        $nueva = DB::table('fotos_de_personas')->insertOrIgnore(['foto_id' => $foto->id, 'registro_id' => $registro->id, 'estado' => FotoDePersona::BORRADOR, 'created_at' => now(), 'updated_at' => now()]);

        return $nueva === 1 || FotoDePersona::query()->where('foto_id', $foto->id)->where('registro_id', $registro->id)->where('estado', FotoDePersona::RETIRADA)
            ->update(['estado' => FotoDePersona::BORRADOR, 'venta_id' => null, 'updated_at' => now()]) === 1;
    }

    /** @return array<string, mixed> */
    private function resultadoDeSubida(int $foto, int $registro, bool $repetida): array
    {
        return ['foto_id' => $foto, 'registro_id' => $registro, 'repetida' => $repetida];
    }

    private function mudar(int $fotoId): void
    {
        $vieja = DB::transaction(function () use ($fotoId): ?string {
            $foto = Foto::query()->lockForUpdate()->find($fotoId);
            if ($foto === null || $foto->carpeta === null) {
                return null;
            }
            [$anterior, $antes] = [$foto->carpeta, array_map($foto->ruta(...), Foto::VERSIONES)];
            $foto->carpeta = (string) Str::uuid();
            try {
                foreach (Foto::VERSIONES as $indice => $version) {
                    AlmacenDeFotos::disco()->copy($antes[$indice], $foto->ruta($version));
                }
            } catch (Throwable $error) {
                // La foto ya está retirada: los enlaces entregados vencen solos en cinco minutos.
                report($error);

                return null;
            }
            $foto->saveOrFail();

            return $anterior;
        });
        if ($vieja !== null) {
            rescue(fn () => AlmacenDeFotos::disco()->deleteDirectory(AlmacenDeFotos::CARPETA.'/'.$vieja));
        }
    }

    /** @param array<string, mixed> $detalle @param array<string, mixed>|null $resultado */
    private function anotar(int $registro, User $actor, string $accion, array $detalle, ?string $operacion = null, ?string $huella = null, ?array $resultado = null): void
    {
        DB::table('eventos_de_fotos')->insert([
            'registro_id' => $registro, 'actor_id' => $actor->id, 'accion' => $accion, 'detalle' => json_encode($detalle, JSON_THROW_ON_ERROR),
            'operation_id' => $operacion, 'huella' => $huella, 'resultado' => $resultado === null ? null : json_encode($resultado, JSON_THROW_ON_ERROR), 'created_at' => now(),
        ]);
    }
}
