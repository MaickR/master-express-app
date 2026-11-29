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
$entrada = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
abort_unless(preg_match('/^[a-f0-9]{12}$/D', $entrada['sufijo']) && strlen($entrada['clave']) >= 24, 422);
$resultado = DB::transaction(function () use ($entrada): array {
    $cuentas = [];
    foreach (['administrador', 'colaborador', 'institucion', 'graduando'] as $rol) {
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

    return ['cuentas' => array_map(fn ($cuenta) => ['id' => $cuenta->id, 'correo' => $cuenta->email], $cuentas),
        'evento_id' => $evento->id, 'ceremonia_id' => $evento->ceremonias->first()->id,
        'institucion_id' => $institucion->id, 'sede_id' => $sede->id];
});
echo json_encode($resultado, JSON_THROW_ON_ERROR);
