<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Paquete;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoGraduando;
use App\Servicios\AutorizacionDeDatos;
use Illuminate\Support\Facades\DB;

/** Graduandos ficticios con su cuenta, su ceremonia y su compra. */
trait EscenarioGraduando
{
    use EscenarioInstitucion;

    protected function graduando(array $cambios = []): Graduando
    {
        return Graduando::query()->forceCreate($cambios + [
            'nombre_completo' => 'Valentina Soto Ríos', 'tipo_documento' => 'TI', 'numero_documento' => '1000000415', 'correo' => 'valentina@example.invalid',
        ])->refresh();
    }

    protected function estudiante(string $correo = 'valentina@example.invalid', ?string $documento = '1000000415', bool $autorizada = true): User
    {
        $cuenta = $this->cuenta('graduando', $correo, ['name' => 'Valentina Soto Rios']);
        $cuenta->forceFill(['tipo_documento' => $documento === null ? null : 'tarjeta_identidad', 'numero_documento' => $documento, 'telefono' => '3000000000'])->save();
        if ($autorizada) {
            AutorizacionDeDatos::guardar($cuenta, ['mayor_de_edad' => true]);
        }

        return $cuenta->refresh();
    }

    protected function inscribir(Graduando $persona, int $ceremonia, User $actor): Registro
    {
        return Registro::query()->forceCreate([
            'graduando_id' => $persona->id, 'ceremonia_id' => $ceremonia, 'programa_academico' => '11 B', 'comercializable' => true,
            'actor_id' => $actor->id, 'operation_id' => $this->uuid(), 'huella_solicitud' => str_repeat('a', 64),
        ]);
    }

    /** Una graduación programada y una persona inscrita con su cuenta ya unida. @return array{cuenta: User, registro: Registro} */
    protected function unida(User $admin, Evento $evento, string $documento = '1000000415', string $correo = 'valentina@example.invalid'): array
    {
        $persona = $this->graduando(['numero_documento' => $documento, 'correo' => $correo]);
        $registro = $this->inscribir($persona, $evento->ceremonias[0]->id, $admin);
        $cuenta = $this->estudiante($correo, $documento);
        VinculoGraduando::query()->forceCreate(['user_id' => $cuenta->id, 'graduando_id' => $persona->id, 'decidido_por' => $admin->id, 'origen' => 'administracion', 'estado' => 'activo', 'decidida_en' => now()]);

        return ['cuenta' => $cuenta, 'registro' => $registro];
    }

    protected function graduacion(User $admin, ?Institucion $institucion = null): Evento
    {
        return $this->programar($admin, $institucion ?? $this->institucion('Colegio Los Robles', '900000001'));
    }

    protected function paquete(array $cambios = []): Paquete
    {
        return Paquete::query()->forceCreate($cambios + [
            'referencia' => 'P-'.strtoupper(substr($this->uuid(), 0, 8)), 'nombre' => 'Recuerdo completo', 'precio' => 500000, 'activo' => true,
            'componentes' => [['tipo' => 'producto', 'nombre' => 'Toga', 'cantidad' => 1], ['tipo' => 'servicio', 'nombre' => 'Cobertura de ceremonia', 'cantidad' => 1]],
        ])->refresh();
    }

    protected function vender(User $vendedor, Registro $registro, ?Paquete $paquete = null): string
    {
        $paquete ??= $this->paquete();
        DB::table('asignaciones_comerciales')->insertOrIgnore(['registro_id' => $registro->id, 'vendedor_id' => $vendedor->id]);

        return $this->como($vendedor)->postJson('/api/comercial/ventas', [
            'operation_id' => $this->uuid(), 'registro_id' => $registro->id, 'paquete_id' => $paquete->id, 'revision_paquete' => $paquete->revision,
        ])->assertCreated()->json('venta_id');
    }

    /** El vendedor registra y, si se indica, Finanzas confirma. */
    protected function abonar(User $vendedor, string $venta, int $importe, ?User $finanzas = null, array $cambios = []): string
    {
        $abono = $this->como($vendedor)->postJson("/api/comercial/ventas/{$venta}/abonos", $cambios + [
            'operation_id' => $this->uuid(), 'serie' => 'A', 'referencia_fisica' => substr($this->uuid(), 0, 12), 'medio' => 'Efectivo', 'importe_cop' => (string) $importe,
        ])->assertCreated()->json('abono_id');
        if ($finanzas) {
            $this->como($finanzas)->postJson("/api/comercial/ventas/{$venta}/abonos/{$abono}/confirmacion", ['operation_id' => $this->uuid()])->assertOk();
        }

        return $abono;
    }
}
