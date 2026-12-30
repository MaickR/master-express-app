<?php

namespace App\Servicios;

use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/** El envío de las fotos impresas de una compra pagada. No cobra: quién paga la transportadora se acuerda por fuera. */
final class EnviosDeFotos
{
    public const string DIRECCION = 'direccion';

    public const string RECOGE = 'recoge';

    public const string PREPARANDO = 'preparando';

    public const string ENVIADO = 'enviado';

    public const string ENTREGADO = 'entregado';

    public const string DEVUELTO = 'devuelto';

    private const array CAMPOS = ['departamento', 'ciudad', 'direccion', 'barrio', 'indicaciones', 'recibe', 'celular'];

    /** El graduando elige, y corrige hasta que salga. Un envío devuelto se corrige y vuelve a prepararse. @return array<string, mixed> */
    public function pedir(User $cuenta, object $venta, array $datos): array
    {
        $huella = PagosDelPortal::huella(['venta' => $venta->id] + $datos);
        $envio = DB::table('envios_de_fotos')->where('venta_id', $venta->id)->lockForUpdate()->first();
        if ($this->repetida($cuenta, $datos['operation_id'], $huella)) {
            return FotosDeGraduando::envio($envio);
        }
        abort_if($venta->pagada_en === null, 409, 'Cuando tu compra esté pagada y confirmada podrás pedir el envío.');
        abort_unless((int) FotosCompradas::porVenta()->where('venta_id', $venta->id)->first()?->impresas > 0, 409, 'Esta compra no trae fotos impresas.');
        abort_if($envio !== null && $envio->estado === self::ENVIADO, 409, 'Tus fotos ya salieron. Si la dirección está mal, escríbenos por «Ayuda».');
        abort_if($envio !== null && $envio->estado === self::ENTREGADO, 409, 'Tus fotos ya fueron entregadas.');
        abort_unless((int) ($envio->revision ?? 0) === (int) $datos['revision'], 409, 'El envío cambió mientras escribías. Míralo otra vez.');
        $nuevo = ['modo' => $datos['modo'], 'estado' => self::PREPARANDO, 'transportadora' => null, 'guia' => null, 'entregado_a' => null, 'motivo' => null, 'updated_at' => now()]
            + ($datos['modo'] === self::DIRECCION ? Arr::only($datos, self::CAMPOS) : []) + array_fill_keys(self::CAMPOS, null);
        if ($envio === null) {
            DB::table('envios_de_fotos')->insert($nuevo + ['venta_id' => $venta->id, 'revision' => 1, 'created_at' => now()]);
        } else {
            DB::table('envios_de_fotos')->where('id', $envio->id)->update($nuevo + ['revision' => $envio->revision + 1]);
        }
        $actual = DB::table('envios_de_fotos')->where('venta_id', $venta->id)->first();
        $this->anotar($actual->id, $cuenta, $envio === null ? 'pedido' : 'corregido', ['antes' => $envio === null ? null : Arr::only((array) $envio, ['modo', 'estado', ...self::CAMPOS])] + Arr::only($nuevo, ['modo', ...self::CAMPOS]), $datos['operation_id'], $huella);

        return FotosDeGraduando::envio($actual);
    }

    /** Administración lo mueve de estado. Cada paso exige el anterior. @return array<string, mixed> */
    public function mover(User $admin, int $id, array $datos): array
    {
        $huella = PagosDelPortal::huella(['envio' => $id] + $datos);
        $envio = DB::table('envios_de_fotos')->where('id', $id)->lockForUpdate()->first();
        abort_if($envio === null, 404, 'Ese envío no existe.');
        if ($this->repetida($admin, $datos['operation_id'], $huella)) {
            return FotosDeGraduando::envio($envio);
        }
        abort_unless($envio->revision === (int) $datos['revision'], 409, 'El envío cambió: pudo corregirse la dirección. Míralo otra vez.');
        $desde = match ($datos['estado']) {
            self::ENVIADO => $envio->modo === self::DIRECCION ? [self::PREPARANDO] : [],
            self::ENTREGADO => $envio->modo === self::DIRECCION ? [self::ENVIADO] : [self::PREPARANDO],
            self::DEVUELTO => [self::ENVIADO],
            default => [],
        };
        abort_unless(in_array($envio->estado, $desde, true), 409, 'Ese paso no corresponde a como va el envío. Recarga y mira en qué va.');
        $cambios = Arr::only($datos, match ($datos['estado']) {
            self::ENVIADO => ['transportadora', 'guia'], self::ENTREGADO => ['entregado_a'], default => ['motivo'],
        });
        DB::table('envios_de_fotos')->where('id', $id)->update($cambios + ['estado' => $datos['estado'], 'revision' => $envio->revision + 1, 'updated_at' => now()]);
        $this->anotar($id, $admin, $datos['estado'], $cambios, $datos['operation_id'], $huella);

        return FotosDeGraduando::envio(DB::table('envios_de_fotos')->where('id', $id)->first());
    }

    private function repetida(User $actor, string $operacion, string $huella): bool
    {
        $previa = DB::table('eventos_de_envios')->where('actor_id', $actor->id)->where('operation_id', $operacion)->value('huella');
        abort_unless($previa === null || hash_equals($previa, $huella), 409, 'La operación tiene otro contenido.');

        return $previa !== null;
    }

    /** @param array<string, mixed> $detalle */
    private function anotar(int $envio, User $actor, string $accion, array $detalle, string $operacion, string $huella): void
    {
        DB::table('eventos_de_envios')->insert(['envio_id' => $envio, 'actor_id' => $actor->id, 'accion' => $accion, 'detalle' => json_encode($detalle, JSON_THROW_ON_ERROR), 'operation_id' => $operacion, 'huella' => $huella, 'created_at' => now()]);
    }
}
