<?php

namespace App\Actions;

use App\Models\ReporteDePago;
use App\Models\User;
use App\Servicios\CompraUnica;
use App\Servicios\FolioVenta;
use App\Servicios\Recaudos;
use App\Servicios\ReglaDePago;
use Closure;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Ramsey\Uuid\Uuid;

/** Lo que le pasa a una venta después de registrada: anularla, corregir su recibo y comprobar el dinero. */
class GestionarVentas
{
    /** Solo sin pagos. Con pagos hay dinero que devolver y lo resuelve Administración. @param array{operation_id: string, motivo: string} $datos */
    public function anular(User $actor, string $venta, array $datos): array
    {
        return $this->unaVez($actor, ['administrador', 'vendedor'], 'anular', $venta, null, $datos, function (User $vigente) use ($venta, $datos): array {
            $propia = ! $vigente->roles()->where('codigo', 'administrador')->exists();
            $visible = DB::table('ventas')->where('id', $venta)->when($propia, fn ($filas) => $filas->where('vendedor_id', $vigente->id))->first(['registro_id']);
            abort_unless($visible !== null, 404, 'Esa venta no existe.');
            // * Primero la inscripción, como al vender y al avisar un pago en el portal.
            CompraUnica::bloquear((int) $visible->registro_id);
            $fila = DB::table('ventas')->where('id', $venta)->lockForUpdate()->first();
            abort_if($fila->anulada_en !== null, 409, 'Esta venta ya estaba anulada.');
            abort_if(DB::table('abonos')->where('venta_id', $venta)->lockForUpdate()->exists(), 409, 'Esta venta ya tiene pagos. Pídele a Administración que la resuelva.');
            abort_if(ReporteDePago::query()->where('venta_id', $venta)->whereIn('estado', ReporteDePago::SIN_RESOLVER)->lockForUpdate()->exists(),
                409, 'El graduando avisó un pago de esta venta. Espera la respuesta de Finanzas.');
            DB::table('ventas')->where('id', $venta)->update(['anulada_en' => now()->startOfSecond(), 'anulada_por' => $vigente->id, 'motivo_anulacion' => $datos['motivo']]);

            return ['folio' => FolioVenta::legible((int) $fila->folio)];
        });
    }

    /** Lo que no coincide queda pendiente, con el motivo a la vista del vendedor. @param array{operation_id: string, motivo: string} $datos */
    public function anotarNovedad(User $actor, string $venta, string $abono, array $datos): array
    {
        return $this->unaVez($actor, ['finanzas'], 'novedad', $venta, $abono, $datos, function (User $vigente) use ($venta, $abono, $datos): array {
            $recibo = $this->pendiente($venta, $abono);
            $this->partes($recibo)->update(['novedad' => $datos['motivo'], 'novedad_por' => $vigente->id, 'novedad_en' => now()->startOfSecond()]);

            return [];
        });
    }

    /** Corrige cómo se identifica el recibo, nunca su valor. @param array{operation_id: string, serie: string, referencia_fisica: string, medio: string} $datos */
    public function corregirRecibo(User $actor, string $venta, string $abono, array $datos): array
    {
        return $this->unaVez($actor, ['vendedor'], 'corregir', $venta, $abono, $datos, function (User $vigente) use ($venta, $abono, $datos): array {
            $recibo = $this->pendiente($venta, $abono, $vigente->id);
            $otro = DB::table('abonos')->where('serie', $datos['serie'])->where('referencia_fisica', $datos['referencia_fisica'])
                ->whereNotIn('id', $this->partes($recibo)->pluck('id'))->exists();
            abort_if($otro, 409, 'Ese número de recibo ya está en otra venta.');
            $antes = ['serie' => $recibo->serie, 'referencia_fisica' => $recibo->referencia_fisica, 'medio' => $recibo->medio, 'importe_cop' => (string) $recibo->importe_cop];
            if (isset($datos['importe_cop']) && (int) $datos['importe_cop'] !== (int) $recibo->importe_cop) {
                $this->corregirValor($recibo, (int) $datos['importe_cop']);
            }
            $this->partes($recibo)->update([
                'serie' => $datos['serie'], 'referencia_fisica' => $datos['referencia_fisica'], 'medio' => $datos['medio'],
                'novedad' => null, 'novedad_por' => null, 'novedad_en' => null,
            ]);

            return ['antes' => $antes];
        });
    }

    /** El valor solo cambia cuando Finanzas ya dijo que no coincide, y cumple la misma regla de un pago nuevo. */
    private function corregirValor(object $recibo, int $valor): void
    {
        abort_if($recibo->novedad === null, 409, 'El valor solo se corrige cuando Finanzas avisa que no coincide.');
        abort_if($this->partes($recibo)->count() > 1, 409, 'Ese recibo es de varias personas. Su valor no se puede cambiar aquí.');
        $precio = (int) DB::table('ventas')->where('id', $recibo->venta_id)->value('precio_cop');
        $otros = (int) DB::table('abonos')->where('venta_id', $recibo->venta_id)->where('id', '<>', $recibo->id)->lockForUpdate()->sum('importe_cop');
        $rechazo = (new ReglaDePago($precio, $otros))->rechazo($valor);
        abort_if($rechazo !== null, 409, (string) $rechazo);
        DB::table('abonos')->where('id', $recibo->id)->update(['importe_cop' => $valor]);
    }

    /**
     * Confirma los que se pueden y dice por qué no los demás.
     *
     * @param  array{operation_id: string, abonos: list<string>}  $datos
     * @return array{confirmados: list<string>, omitidos: list<array{abono_id: string, motivo: string}>, total_cop: string}
     */
    public function confirmarVarios(User $actor, array $datos): array
    {
        return DB::transaction(function () use ($actor, $datos): array {
            $vigente = $this->vigente($actor, ['finanzas']);
            $ids = array_values(array_unique($datos['abonos']));
            $ventas = DB::table('abonos')->whereIn('id', $ids)->distinct()->orderBy('venta_id')->pluck('venta_id');
            DB::table('ventas')->whereIn('id', $ventas)->orderBy('id')->lockForUpdate()->get(['id']);
            $abonos = DB::table('abonos')->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $confirmados = $omitidos = [];
            $total = 0;
            foreach ($ids as $id) {
                $abono = $abonos->get($id);
                // Cada abono guarda su propia constancia: repetir el envío devuelve lo mismo y no confirma dos veces.
                $operacion = Uuid::uuid5($datos['operation_id'], $id)->toString();
                $previa = DB::table('operaciones_comerciales')->where('actor_id', $vigente->id)->where('operation_id', $operacion)->exists();
                $motivo = match (true) {
                    $previa => null,
                    $abono === null => 'Ese recibo ya no existe.',
                    $abono->confirmado_en !== null => 'Ya estaba confirmado.',
                    (int) $abono->registrado_por === $vigente->id => 'Lo registraste tú. Debe confirmarlo otra persona.',
                    default => null,
                };
                if ($motivo !== null) {
                    $omitidos[] = ['abono_id' => $id, 'motivo' => $motivo];

                    continue;
                }
                if (! $previa) {
                    $instante = Recaudos::confirmar($abono, $vigente);
                    $this->anotar($vigente, 'confirmar', $abono->venta_id, $id, $operacion, hash('sha256', 'confirmar-varios:'.$id), [
                        'venta_id' => $abono->venta_id, 'abono_id' => $id, 'accion' => 'confirmar', 'operation_id' => $operacion,
                        'importe_cop' => (string) $abono->importe_cop, 'confirmado_por' => $vigente->id, 'confirmado_en' => $instante->toIso8601String(),
                    ]);
                }
                $confirmados[] = $id;
                $total += (int) $abono->importe_cop;
            }

            return ['confirmados' => $confirmados, 'omitidos' => $omitidos, 'total_cop' => (string) $total];
        }, 3);
    }

    private function pendiente(string $venta, string $abono, ?int $registradoPor = null): object
    {
        DB::table('ventas')->where('id', $venta)->lockForUpdate()->first(['id']);
        $recibo = DB::table('abonos')->where('venta_id', $venta)->where('id', $abono)
            ->when($registradoPor !== null, fn ($filas) => $filas->where('registrado_por', $registradoPor))->lockForUpdate()->first();
        abort_unless($recibo !== null, 404, 'Ese recibo no existe.');
        abort_if($recibo->confirmado_en !== null || $this->partes($recibo)->whereNotNull('confirmado_en')->exists(), 409, 'Ese recibo ya está confirmado.');

        return $recibo;
    }

    /** Todas las partes del mismo recibo físico. */
    private function partes(object $recibo): Builder
    {
        return DB::table('abonos')->where('serie', $recibo->serie)->where('referencia_fisica', $recibo->referencia_fisica);
    }

    /** @param list<string> $roles */
    private function unaVez(User $actor, array $roles, string $accion, string $venta, ?string $abono, array $datos, Closure $hacer): array
    {
        $huella = hash('sha256', json_encode([$accion, $venta, $abono, $datos], JSON_THROW_ON_ERROR));

        return DB::transaction(function () use ($actor, $roles, $accion, $venta, $abono, $datos, $hacer, $huella): array {
            $vigente = $this->vigente($actor, $roles);
            $previa = DB::table('operaciones_comerciales')->where('actor_id', $vigente->id)->where('operation_id', $datos['operation_id'])->first();
            if ($previa) {
                abort_unless(hash_equals($previa->huella, $huella), 409, 'La operación tiene otro contenido.');

                return json_decode($previa->resultado, true, flags: JSON_THROW_ON_ERROR);
            }
            $resultado = ['venta_id' => $venta, 'abono_id' => $abono, 'accion' => $accion] + $hacer($vigente);
            $this->anotar($vigente, $accion, $venta, $abono, $datos['operation_id'], $huella, $resultado);

            return $resultado;
        }, 3);
    }

    private function anotar(User $actor, string $accion, string $venta, ?string $abono, string $operacion, string $huella, array $resultado): void
    {
        DB::table('operaciones_comerciales')->insert([
            'actor_id' => $actor->id, 'operation_id' => $operacion, 'accion' => $accion, 'huella' => $huella, 'venta_id' => $venta, 'abono_id' => $abono,
            'resultado' => json_encode($resultado, JSON_THROW_ON_ERROR), 'created_at' => now(),
        ]);
    }

    /** @param list<string> $roles */
    private function vigente(User $actor, array $roles): User
    {
        $vigente = User::query()->lockForUpdate()->findOrFail($actor->id);
        abort_unless($vigente->version_sesion === $actor->version_sesion, 401);
        abort_unless($vigente->activa && ! $vigente->cambio_clave_pendiente && $vigente->roles()->whereIn('codigo', $roles)->exists(), 403);
        abort_unless(config('comercial.habilitado'), 503, 'La operación comercial aún no está disponible.');

        return $vigente;
    }
}
