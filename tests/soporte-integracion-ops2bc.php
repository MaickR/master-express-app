<?php

use App\Actions\ProgramarEvento;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
$puerto = (int) DB::selectOne('SELECT @@port AS puerto')->puerto;
abort_unless(app()->environment('testing') && DB::getDefaultConnection() === 'mysql_pruebas'
    && ($puerto === 3338 || ($puerto === 3328 && getenv('ME_QA_ACEPTACION_HUMANA') === 'true' && getenv('ME_QA_INTEGRACION_APROBADA') === 'true')), 403);
if (in_array('--corte-sql', $argv, true)) {
    abort_unless($puerto === 3338 && getenv('ME_QA_AUTOMATIZADO') === 'true', 403);
    $vendido = (int) DB::table('ventas')->sum('precio_cop');
    $recaudado = (int) DB::table('abonos')->whereNotNull('confirmado_en')->sum('importe_cop');
    $gastos = (int) DB::table('gastos')->whereNull('anulado_en')->sum('importe_cop');
    $pagado = (int) DB::table('pagos_gastos')->join('gastos', 'gastos.id', '=', 'pagos_gastos.gasto_id')->sum('gastos.importe_cop');
    echo json_encode([
        'vendido_cop' => (string) $vendido,
        'recaudado_cop' => (string) $recaudado,
        'cartera_cop' => (string) ($vendido - $recaudado),
        'gastos_registrados_cop' => (string) $gastos,
        'gastos_pagados_cop' => (string) $pagado,
        'resultado_caja_cop' => (string) ($recaudado - $pagado),
    ], JSON_THROW_ON_ERROR);
    exit;
}
$entrada = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
abort_unless(preg_match('/^[a-f0-9]{12}$/D', $entrada['sufijo']) && strlen($entrada['clave']) >= 24, 422);
$comercial = $puerto === 3338 && getenv('ME_ADMIN_FINAL') === 'true' && config('comercial.habilitado');
$resultado = DB::transaction(function () use ($entrada, $comercial): array {
    $cuentas = [];
    $roles = ['administrador', 'colaborador', 'institucion', 'graduando'];
    foreach ($comercial ? [...$roles, 'vendedor', 'finanzas'] : $roles as $rol) {
        $correo = 'qa.ops2bc.'.$entrada['sufijo'].'.'.$rol.'@example.invalid';
        abort_if(User::where('email', $correo)->exists(), 409, 'La ejecución requiere cuentas sintéticas nuevas.');
        $cuenta = User::create(['name' => 'QA integración '.$rol, 'email' => $correo, 'password' => $entrada['clave']]);
        $cuenta->forceFill(['activa' => true, 'email_verified_at' => now(), 'cambio_clave_pendiente' => false])->saveOrFail();
        $cuenta->roles()->attach(Rol::where('codigo', $rol)->sole()->id);
        $cuentas[$rol] = $cuenta->refresh();
    }
    $institucion = Institucion::create(['nombre' => 'QA integración no comercial '.$entrada['sufijo'], 'tipo' => 'colegio']);
    $sede = $institucion->sedes()->create(['nombre' => 'Sede ficticia QA']);
    $solicitud = DB::table('solicitudes_institucionales')->insertGetId([
        'estado' => 'aprobada', 'tipo' => 'colegio', 'razon_social' => $institucion->nombre, 'nit' => '000000000',
        'sede_nombre' => $sede->nombre, 'representante_nombre' => 'Representante ficticio QA',
        'email' => $cuentas['institucion']->email, 'telefono' => '3000000000', 'huella_solicitud' => hash('sha256', $entrada['sufijo']),
    ]);
    DB::table('vinculos_institucionales')->insert(['user_id' => $cuentas['institucion']->id, 'institucion_id' => $institucion->id,
        'sede_id' => $sede->id, 'solicitud_id' => $solicitud, 'estado' => 'activo']);
    $evento = app(ProgramarEvento::class)->ejecutar($cuentas['administrador'], ['institucion_id' => $institucion->id,
        'sede_id' => $sede->id, 'fecha' => '2099-03-01', 'numero_ceremonias' => 1, 'operation_id' => (string) Str::uuid()]);

    $datosComerciales = [];
    if ($comercial) {
        $eventoComercial = app(ProgramarEvento::class)->ejecutar($cuentas['administrador'], ['institucion_id' => $institucion->id,
            'sede_id' => $sede->id, 'fecha' => '2099-03-02', 'numero_ceremonias' => 1, 'operation_id' => (string) Str::uuid()]);
        $perfil = DB::table('graduandos')->insertGetId(['nombre_completo' => 'Graduando comercial ficticio']);
        $registro = DB::table('registros')->insertGetId(['graduando_id' => $perfil, 'ceremonia_id' => $eventoComercial->ceremonias->first()->id,
            'actor_id' => $cuentas['administrador']->id, 'operation_id' => (string) Str::uuid(), 'huella_solicitud' => str_repeat('a', 64)]);
        if (getenv('ME_QA_CIERRE_ADMIN') !== 'true') {
            DB::table('asignaciones_comerciales')->insert(['registro_id' => $registro, 'vendedor_id' => $cuentas['vendedor']->id]);
        }
        $paquete = DB::table('paquetes')->insertGetId(['referencia' => 'COMERCIAL-'.$entrada['sufijo'], 'nombre' => 'Paquete comercial ficticio',
            'precio' => 150000, 'componentes' => '[]', 'created_at' => now(), 'updated_at' => now()]);
        $datosComerciales = ['inscripcion' => $registro, 'paquete' => $paquete];
        if (getenv('ME_QA_CIERRE_ADMIN') === 'true') {
            $datosComerciales['paqueteComplementario'] = DB::table('paquetes')->insertGetId([
                'referencia' => 'COMERCIAL-B-'.$entrada['sufijo'], 'nombre' => 'Paquete complementario ficticio',
                'precio' => 200000, 'componentes' => '[]', 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    return ['comercial' => $datosComerciales, 'cuentas' => array_map(fn ($cuenta) => ['id' => $cuenta->id, 'correo' => $cuenta->email], $cuentas),
        'evento_id' => $evento->id, 'ceremonia_id' => $evento->ceremonias->first()->id,
        'institucion_id' => $institucion->id, 'sede_id' => $sede->id];
});
echo json_encode($resultado, JSON_THROW_ON_ERROR);
