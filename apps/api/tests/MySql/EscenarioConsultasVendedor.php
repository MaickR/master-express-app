<?php

namespace Tests\MySql;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class EscenarioConsultasVendedor
{
    public static function preparar(string $clave, bool $escalaPwa = false, string $prefijo = 'ven02'): array
    {
        $cuentas = [];
        foreach (['a' => 'vendedor', 'b' => 'vendedor', 'vacio' => 'vendedor', 'admin' => 'administrador', 'finanzas' => 'finanzas'] as $perfil => $rol) {
            $cuentas[$perfil] = User::create(['name' => match ($perfil) {
                'a' => 'Valentina QA', 'b' => 'Samuel QA', 'vacio' => 'Camila QA',
                'admin' => 'Administración QA Vendedor', 'finanzas' => 'Finanzas QA Vendedor',
            }, 'email' => "$prefijo-$perfil@example.invalid", 'password' => $clave]);
            $cuentas[$perfil]->roles()->attach(Rol::where('codigo', $rol)->firstOrFail()->id);
            $cuentas[$perfil]->refresh();
        }
        if ($escalaPwa) {
            $cuentas['d'] = User::create(['name' => 'Mariana QA', 'email' => "$prefijo-d@example.invalid", 'password' => $clave]);
            $cuentas['d']->roles()->attach(Rol::where('codigo', 'vendedor')->firstOrFail()->id);
            $cuentas['d']->refresh();
            $cuentas['d']->refresh();
        }

        $institucionA = Institucion::create(['nombre' => 'Instituto Horizonte QA', 'tipo' => 'universidad']);
        $institucionB = Institucion::create(['nombre' => 'Colegio Altamira QA', 'tipo' => 'colegio']);
        $admin = $cuentas['admin']->id;
        $hoy = now('America/Bogota');
        $activa = self::evento($institucionA->id, $admin, $hoy->copy()->addDays(3)->toDateString());
        $otra = self::evento($institucionB->id, $admin, $hoy->copy()->addDays(4)->toDateString());
        $pasada = self::evento($institucionA->id, $admin, $hoy->copy()->subDay()->toDateString());
        $cancelada = self::evento($institucionA->id, $admin, $hoy->copy()->addDays(7)->toDateString());
        $cancelada->forceFill(['cancelado_en' => now(), 'cancelado_por' => $admin])->saveOrFail();
        $principal = $activa->ceremonias()->create(['nombre' => 'Ceremonia Horizonte', 'orden' => 1, 'hora' => '09:00', 'lugar' => 'Auditorio Norte']);
        $alterna = $activa->ceremonias()->create(['nombre' => 'Ceremonia de la tarde', 'orden' => 2, 'hora' => '15:30']);
        $exclusiva = $otra->ceremonias()->create(['nombre' => 'Ceremonia Altamira', 'orden' => 1, 'hora' => '10:00']);
        $historica = $pasada->ceremonias()->create(['nombre' => 'Ceremonia de promoción anterior', 'orden' => 1]);
        $suspendida = $cancelada->ceremonias()->create(['nombre' => 'Ceremonia cancelada QA', 'orden' => 1]);
        $vendedor = $cuentas['a']->id;
        $asignada = self::inscribir($principal, 'Ana Morales QA', $admin, $vendedor);
        $mismaPersona = self::inscribir($alterna, 'Ana Morales QA', $admin, $vendedor, $asignada->graduando_id);
        self::inscribir($principal, 'Ana Morales QA', $admin, $vendedor);
        $nombres = ['Sara Valencia', 'Diego Rojas', 'Lucía Cruz', 'Mateo Reyes', 'Elena Ríos', 'Juan Cárdenas'];
        for ($i = 1; $i <= 25; $i++) {
            self::inscribir($principal, $nombres[($i - 1) % count($nombres)].' QA '.str_pad((string) $i, 2, '0', STR_PAD_LEFT), $admin, $vendedor);
            $ceremonia = $activa->ceremonias()->create(['nombre' => "Jornada académica QA $i", 'orden' => $i + 2, 'hora' => '17:00']);
            self::inscribir($ceremonia, "Graduando Jornada QA $i", $admin, $vendedor);
        }
        $registroB = self::inscribir($exclusiva, 'Graduando exclusivo Altamira QA', $admin, $cuentas['b']->id);
        $sinAsignar = self::inscribir($principal, 'Graduando sin asignar QA', $admin);
        $registroHistorico = self::inscribir($historica, 'Graduando histórico QA', $admin, $vendedor);
        $registroCancelado = self::inscribir($suspendida, 'Graduando cancelado QA', $admin, $vendedor);
        if ($escalaPwa) {
            for ($i = 1; $i <= 194; $i++) {
                [$ceremonia, $cuenta] = match (true) {
                    $i <= 155 => [$principal, $cuentas['a']],
                    $i <= 168 => [$exclusiva, $cuentas['b']],
                    $i <= 181 => [$alterna, $cuentas['vacio']],
                    default => [$exclusiva, $cuentas['d']],
                };
                self::inscribir($ceremonia, "Graduando de prueba PWA $i", $admin, $cuenta->id);
            }
        }

        $paquetes = [];
        for ($i = 1; $i <= 28; $i++) {
            $paquetes[] = DB::table('paquetes')->insertGetId([
                'nombre' => match ($i) {
                    1 => 'Retrato y ceremonia',
                    2 => 'Recuerdo familiar',
                    27 => 'Paquete inactivo QA',
                    28 => 'Paquete retirado QA',
                    default => "Paquete de graduación QA $i",
                },
                'referencia' => strtoupper($prefijo).'-'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'descripcion' => 'Paquete de muestra para la atención de graduandos.',
                'precio' => 100000 + $i * 15000,
                'componentes' => json_encode([['tipo' => 'producto', 'nombre' => 'Retrato impreso', 'cantidad' => 2],
                    ['tipo' => 'servicio', 'nombre' => 'Cobertura de ceremonia', 'cantidad' => 1]], JSON_THROW_ON_ERROR),
                'activo' => $i <= 26,
                'revision' => 2,
                'retirado_en' => $i === 28 ? now() : null,
            ]);
        }

        return compact('cuentas', 'institucionA', 'institucionB', 'principal', 'alterna', 'exclusiva', 'historica', 'suspendida',
            'asignada', 'mismaPersona', 'registroB', 'sinAsignar', 'registroHistorico', 'registroCancelado', 'paquetes');
    }

    private static function evento(int $institucion, int $admin, string $fecha): Evento
    {
        $evento = (new Evento)->forceFill(['institucion_id' => $institucion, 'fecha' => $fecha, 'actor_id' => $admin,
            'operation_id' => Str::uuid(), 'huella_solicitud' => str_repeat('a', 64), 'lugar' => 'Salón principal']);
        $evento->saveOrFail();

        return $evento;
    }

    private static function inscribir(Ceremonia $ceremonia, string $nombre, int $admin, ?int $vendedor = null, ?int $graduando = null): Registro
    {
        $registro = (new Registro)->forceFill(['graduando_id' => $graduando ?? Graduando::create(['nombre_completo' => $nombre])->id,
            'ceremonia_id' => $ceremonia->id, 'actor_id' => $admin, 'operation_id' => Str::uuid(), 'huella_solicitud' => str_repeat('b', 64),
            'programa_academico' => 'Diseño y comunicación']);
        $registro->saveOrFail();
        if ($vendedor !== null) {
            DB::table('asignaciones_comerciales')->insert(['registro_id' => $registro->id, 'vendedor_id' => $vendedor]);
        }

        return $registro;
    }
}
