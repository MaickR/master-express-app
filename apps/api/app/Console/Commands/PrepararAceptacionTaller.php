<?php

namespace App\Console\Commands;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\Rol;
use App\Models\User;
use App\Models\VinculoInstitucional;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PrepararAceptacionTaller extends Command
{
    protected $signature = 'taller:preparar-aceptacion {--credenciales=}';

    protected $description = 'Prepara datos sintéticos de Taller en una base aislada.';

    public function handle(): int
    {
        $puerto = (int) DB::connection()->getConfig('port');
        $esquema = (string) DB::connection()->getDatabaseName();
        if (app()->environment('production') || $puerto === 3328 || $esquema === 'masterexpress_control_dev' || $esquema !== 'masterexpress_taller_f1') {
            $this->error('Esta preparación solo corre en masterexpress_taller_f1, fuera del puerto 3328.');

            return self::FAILURE;
        }
        $destino = $this->option('credenciales');
        if (! is_string($destino) || $destino === '') {
            $this->error('Indica un archivo de credenciales fuera del repositorio.');

            return self::FAILURE;
        }
        $repositorio = dirname(base_path(), 2);
        $carpeta = dirname($destino);
        if (! is_dir($carpeta)) {
            $this->error('La carpeta de credenciales no existe.');

            return self::FAILURE;
        }
        $real = realpath($carpeta);
        if ($real !== false && str_starts_with(strtolower($real), strtolower(realpath($repositorio) ?: $repositorio))) {
            $this->error('Las credenciales no se guardan dentro del repositorio.');

            return self::FAILURE;
        }
        if (User::query()->where('email', 'qa.taller.varias@example.invalid')->exists()) {
            $this->info('La aceptación de Taller ya está preparada.');

            return self::SUCCESS;
        }

        $lineas = [];
        $registrar = function (string $correo, string $nota) use (&$lineas): string {
            $clave = $this->clave();
            $lineas[] = $correo.' | '.$clave.' | '.$nota;

            return $clave;
        };
        $admin = $this->usuario('qa.taller.admin@example.invalid', 'Administración', 'Sintética', ['administrador'], $registrar('qa.taller.admin@example.invalid', 'Administra cuentas y concesiones'));
        $varias = $this->usuario('qa.taller.varias@example.invalid', 'Helena', 'Taller', ['inventario'], $registrar('qa.taller.varias@example.invalid', 'Taller con varias ceremonias'));
        $una = $this->usuario('qa.taller.una@example.invalid', 'Rosa', 'Taller', ['inventario'], $registrar('qa.taller.una@example.invalid', 'Taller con una ceremonia'));
        $this->usuario('qa.taller.vacio@example.invalid', 'Nora', 'Taller', ['inventario'], $registrar('qa.taller.vacio@example.invalid', 'Taller sin ceremonias'));
        $multi = $this->usuario('qa.taller.multi@example.invalid', 'Mario', 'Mixto', ['inventario', 'vendedor'], $registrar('qa.taller.multi@example.invalid', 'Taller y Vendedor'));
        $this->usuario('qa.taller.propietario@example.invalid', 'Propietario', 'Reservado', ['inventario'], $registrar('qa.taller.propietario@example.invalid', 'Reservada para el primer ingreso. No usarla en la revisión técnica.'), true);
        $this->usuario('qa.taller.vendedor@example.invalid', 'Vera', 'Ventas', ['vendedor'], $registrar('qa.taller.vendedor@example.invalid', 'Vendedor'));
        $this->usuario('qa.taller.finanzas@example.invalid', 'Felipe', 'Caja', ['finanzas'], $registrar('qa.taller.finanzas@example.invalid', 'Finanzas'));
        $this->usuario('qa.taller.colaborador@example.invalid', 'Camilo', 'Apoyo', ['colaborador'], $registrar('qa.taller.colaborador@example.invalid', 'Colaborador'));
        $this->usuario('qa.taller.graduando@example.invalid', 'Gloria', 'Portal', ['graduando'], $registrar('qa.taller.graduando@example.invalid', 'Graduando'));
        $institucional = $this->usuario('qa.taller.institucion@example.invalid', 'Irene', 'Portal', ['institucion'], $registrar('qa.taller.institucion@example.invalid', 'Institución'));

        $horizonte = Institucion::query()->create(['nombre' => 'Instituto Horizonte F1', 'tipo' => 'universidad', 'nit' => '9001112223']);
        $norte = Institucion::query()->create(['nombre' => 'Colegio del Norte F1', 'tipo' => 'colegio', 'nit' => '9001112224']);
        $sedeHorizonte = $horizonte->sedes()->create(['nombre' => 'Sede Norte']);
        $sedeSur = $horizonte->sedes()->create(['nombre' => 'Sede Sur']);
        $sedeNorte = $norte->sedes()->create(['nombre' => 'Campus Principal']);
        $grande = $this->ceremonia($horizonte, $admin, $sedeHorizonte->id, '2099-04-17', 'Ceremonia de la mañana', 'Auditorio Central', 45);
        $vacia = $this->ceremonia($horizonte, $admin, $sedeSur->id, '2099-05-02', 'Ceremonia sin inscritos', 'Salón menor', null);
        $historica = $this->ceremonia($horizonte, $admin, $sedeHorizonte->id, '2020-03-10', 'Ceremonia histórica', 'Salón antiguo', null);
        $cancelada = $this->ceremonia($norte, $admin, $sedeNorte->id, '2099-06-01', 'Ceremonia cancelada', 'Patio', null);
        $cancelada->evento->forceFill(['cancelado_en' => now(), 'cancelado_por' => $admin->id])->save();
        $this->ceremonia($norte, $admin, $sedeNorte->id, '2099-07-01', 'Ceremonia ajena', 'Aula 2', null);

        for ($indice = 1; $indice <= 42; $indice++) {
            if ($indice === 1) {
                $this->inscribir($grande, $admin, 'Ana Ruiz', 'Medicina');
            } elseif ($indice === 2) {
                $this->inscribir($grande, $admin, 'Ana Ruiz', 'Derecho');
            } elseif ($indice === 3 || $indice === 4) {
                $this->inscribir($grande, $admin, 'Luis Gómez', null);
            } elseif ($indice === 5) {
                $this->inscribir($grande, $admin, 'Marta Soler', null);
            } else {
                $this->inscribir($grande, $admin, sprintf('Persona %02d', $indice), 'Programa '.$indice);
            }
        }
        $this->inscribir($grande, $admin, 'Alta tardía', 'Programa tardío', true);
        $this->conceder($admin, $varias, [$grande->id, $vacia->id, $cancelada->id, $historica->id]);
        $this->conceder($admin, $una, [$vacia->id]);
        $this->conceder($admin, $multi, [$vacia->id]);
        $this->vincularInstitucion($institucional, $norte, $sedeNorte->id);

        file_put_contents($destino, "Cuentas sintéticas de ME-TAL-F1. No son cuentas reales.\r\n".implode("\r\n", $lineas)."\r\n");
        $this->info('Aceptación de Taller preparada.');

        return self::SUCCESS;
    }

    /** @param list<string> $roles */
    private function usuario(string $correo, string $nombres, string $apellidos, array $roles, string $clave, bool $temporal = false): User
    {
        $cuenta = User::factory()->create([
            'email' => $correo,
            'name' => $nombres.' '.$apellidos,
            'nombres' => $nombres,
            'apellidos' => $apellidos,
            'password' => $clave,
            'cambio_clave_pendiente' => $temporal,
            'email_verified_at' => now(),
        ]);
        $cuenta->roles()->attach(Rol::query()->whereIn('codigo', $roles)->pluck('id'));

        return $cuenta;
    }

    private function clave(): string
    {
        return 'Tf1-'.Str::password(16, symbols: false);
    }

    private function ceremonia(Institucion $institucion, User $actor, int $sede, string $fecha, string $nombre, ?string $lugar, ?int $estimacion): Ceremonia
    {
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'sede_id' => $sede, 'fecha' => $fecha, 'actor_id' => $actor->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre), 'lugar' => $lugar,
        ]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill([
            'evento_id' => $evento->id, 'nombre' => $nombre, 'orden' => 1, 'hora' => '08:15:00',
            'lugar' => $lugar, 'graduandos_previstos' => $estimacion,
        ]);
        $ceremonia->saveOrFail();

        return $ceremonia;
    }

    private function inscribir(Ceremonia $ceremonia, User $actor, string $nombre, ?string $programa, bool $provisional = false): void
    {
        $graduando = Graduando::query()->create(['nombre_completo' => $nombre]);
        (new Registro)->forceFill([
            'graduando_id' => $graduando->id, 'ceremonia_id' => $ceremonia->id, 'actor_id' => $actor->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre.$ceremonia->id.Str::uuid()),
            'programa_academico' => $programa,
            'origen_operativo' => $provisional ? 'provisional' : 'institucional',
            'revision_operativa' => $provisional ? 'pendiente' : null,
        ])->saveOrFail();
    }

    /** @param list<int|string|null> $ceremonias */
    private function conceder(User $admin, User $cuenta, array $ceremonias): void
    {
        $ahora = now();
        foreach ($ceremonias as $ceremonia) {
            DB::table('concesiones_taller')->insert([
                'cuenta_id' => $cuenta->id, 'ceremonia_id' => $ceremonia, 'vigente_desde' => $ahora,
                'marca_vigente' => 1, 'concedida_por' => $admin->id, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
        }
    }

    private function vincularInstitucion(User $cuenta, Institucion $institucion, int $sede): void
    {
        $solicitud = DB::table('solicitudes_institucionales')->insertGetId([
            'estado' => 'aprobada', 'tipo' => 'colegio', 'razon_social' => $institucion->nombre,
            'nit' => (string) $institucion->nit, 'sede_nombre' => 'Campus Principal', 'representante_nombre' => $cuenta->name,
            'email' => $cuenta->email, 'telefono' => '3000000000', 'huella_solicitud' => hash('sha256', 'f1-institucion'),
            'institucion_id' => $institucion->id, 'user_id' => $cuenta->id, 'correo_verificado_en' => now(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('vinculos_institucionales')->insert([
            'user_id' => $cuenta->id, 'institucion_id' => $institucion->id, 'sede_id' => $sede,
            'solicitud_id' => $solicitud, 'estado' => VinculoInstitucional::ACTIVO,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }
}
