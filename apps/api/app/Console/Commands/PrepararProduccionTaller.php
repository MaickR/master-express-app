<?php

namespace App\Console\Commands;

use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Institucion;
use App\Models\Registro;
use App\Models\User;
use App\Servicios\ProduccionTaller;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PrepararProduccionTaller extends Command
{
    protected $signature = 'taller:preparar-produccion';

    protected $description = 'Agrega el caso de 42 estolas a la aceptación de Taller, sin tocar cuentas ni dinero.';

    public function handle(ProduccionTaller $produccion): int
    {
        $puerto = (int) DB::connection()->getConfig('port');
        $esquema = (string) DB::connection()->getDatabaseName();
        if (app()->environment('production') || $puerto === 3328 || $esquema !== 'masterexpress_taller_f1') {
            $this->error('Esta preparación solo corre en masterexpress_taller_f1, fuera del puerto 3328.');

            return self::FAILURE;
        }
        if (! User::query()->where('email', 'qa.taller.varias@example.invalid')->exists()) {
            $this->error('Primero prepara la aceptación de F1.');

            return self::FAILURE;
        }
        if (DB::table('articulos_taller')->where('referencia', 'EST-42')->exists()) {
            $this->info('La producción de aceptación ya está preparada.');

            return self::SUCCESS;
        }

        $taller = User::query()->where('email', 'qa.taller.varias@example.invalid')->firstOrFail();
        $admin = User::query()->where('email', 'qa.taller.admin@example.invalid')->firstOrFail();
        DB::transaction(function () use ($produccion, $taller, $admin): void {
            $institucion = Institucion::query()->create(['nombre' => 'Instituto Horizonte', 'tipo' => 'universidad', 'nit' => '9001112230']);
            $sede = $institucion->sedes()->create(['nombre' => 'Sede Central']);
            $ceremonia = $this->ceremonia($institucion, $admin, $sede->id, '2027-04-17', 'Ceremonia de Horizonte', 45);
            $vacia = $this->ceremonia($institucion, $admin, $sede->id, '2027-08-20', 'Ceremonia sin prendas', null);
            $sinDato = $this->ceremonia($institucion, $admin, $sede->id, '2027-09-03', 'Ceremonia sin estimación', 12);
            for ($indice = 1; $indice <= 43; $indice++) {
                if ($indice === 1) {
                    $this->inscribir($ceremonia, $admin, 'Ana Ruiz', 'Medicina');
                } elseif ($indice === 2) {
                    $this->inscribir($ceremonia, $admin, 'Ana Ruiz', 'Derecho');
                } elseif ($indice === 3 || $indice === 4) {
                    $this->inscribir($ceremonia, $admin, 'Luis Gómez', null);
                } elseif ($indice === 5) {
                    $this->inscribir($ceremonia, $admin, 'Marta Soler', null);
                } else {
                    $this->inscribir($ceremonia, $admin, sprintf('Persona %02d', $indice), 'Programa '.$indice);
                }
            }
            $this->inscribir($ceremonia, $admin, 'Alta tardía', 'Programa tardío', true);
            $ahora = now();
            DB::table('concesiones_taller')->insert([
                ['cuenta_id' => $taller->id, 'ceremonia_id' => $ceremonia->id, 'vigente_desde' => $ahora, 'marca_vigente' => 1, 'concedida_por' => $admin->id, 'created_at' => $ahora, 'updated_at' => $ahora],
                ['cuenta_id' => $taller->id, 'ceremonia_id' => $vacia->id, 'vigente_desde' => $ahora, 'marca_vigente' => 1, 'concedida_por' => $admin->id, 'created_at' => $ahora, 'updated_at' => $ahora],
                ['cuenta_id' => $taller->id, 'ceremonia_id' => $sinDato->id, 'vigente_desde' => $ahora, 'marca_vigente' => 1, 'concedida_por' => $admin->id, 'created_at' => $ahora, 'updated_at' => $ahora],
            ]);

            $estola = $produccion->crearArticulo($taller, (string) Str::uuid(), [
                'nombre' => 'Estola', 'referencia' => 'EST-42', 'variante' => 'Lisa', 'unidad_base' => 'pieza',
                'modalidad' => 'personalizado', 'personalizado' => true, 'campos' => ['color', 'bordado'],
            ]);
            $articulo = (int) $estola['articulo']['id'];
            $birrete = $produccion->crearArticulo($taller, (string) Str::uuid(), [
                'nombre' => 'Birrete', 'referencia' => 'BIR-42', 'variante' => null, 'unidad_base' => 'pieza',
                'modalidad' => 'reutilizable', 'reutilizable' => true, 'campos' => [],
            ]);
            $confirmada = $produccion->crearNecesidad($taller, $ceremonia->id, (string) Str::uuid(), [
                'finalidad' => 'Estolas de la ceremonia', 'articulo_id' => $articulo, 'estado' => 'confirmado',
                'cantidad' => 42, 'plazo' => '2027-04-16', 'responsable_id' => $taller->id, 'especificacion' => ['color' => 'Azul'],
            ]);
            $produccion->crearNecesidad($taller, $ceremonia->id, (string) Str::uuid(), [
                'finalidad' => 'Birrete', 'articulo_id' => $birrete['articulo']['id'], 'estado' => 'no_requerido',
            ]);
            $produccion->crearNecesidad($taller, $vacia->id, (string) Str::uuid(), [
                'finalidad' => 'No hay prendas pedidas', 'estado' => 'no_requerido',
            ]);
            $id = (int) $confirmada['trabajo']['id'];
            $revision = (int) $confirmada['trabajo']['revision'];
            $buscar = function (string $nombre, ?string $programa) use ($ceremonia): int {
                return (int) DB::table('registros as registro')->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
                    ->where('registro.ceremonia_id', $ceremonia->id)->where('graduando.nombre_completo', $nombre)
                    ->when($programa !== null, fn ($consulta) => $consulta->where('registro.programa_academico', $programa))
                    ->value('registro.id');
            };
            $personas = [
                $buscar('Ana Ruiz', 'Derecho'), $buscar('Ana Ruiz', 'Medicina'),
                $buscar('Marta Soler', null), $buscar('Persona 06', 'Programa 6'),
            ];
            foreach ($personas as $registro) {
                $resultado = $produccion->asignar($taller, $id, (string) Str::uuid(), [
                    'revision' => $revision, 'cantidad' => 1, 'registros' => [$registro],
                ]);
                $revision = (int) $resultado['trabajo']['revision'];
            }
            $revision = $this->mover($produccion, $taller, $id, $revision, 'colectivo', 'por_hacer', 'en_elaboracion', 35);
            $revision = $this->mover($produccion, $taller, $id, $revision, 'colectivo', 'en_elaboracion', 'lista', 29);
            $revision = $this->mover($produccion, $taller, $id, $revision, 'individual', 'por_hacer', 'en_elaboracion', 3, array_slice($personas, 0, 3));
            $revision = $this->mover($produccion, $taller, $id, $revision, 'individual', 'en_elaboracion', 'lista', 1, [$personas[0]]);
            $produccion->capacidad($taller, $id, (string) Str::uuid(), [
                'revision' => $revision, 'nombre' => 'Mesa de estolas', 'unidades_por_jornada' => 5,
                'jornadas' => ['2027-04-14', '2027-04-15'],
            ]);
            $otra = $produccion->crearNecesidad($taller, $sinDato->id, (string) Str::uuid(), [
                'finalidad' => 'Togas sin calendario', 'articulo_id' => $articulo, 'estado' => 'confirmado', 'cantidad' => 4,
            ]);
            $produccion->aviso($taller, (int) $otra['trabajo']['id'], (string) Str::uuid(), 1, 'Falta tela. Este aviso es manual y no afirma existencias.');
        });
        $this->info('Producción de aceptación preparada.');

        return self::SUCCESS;
    }

    /** @param list<int> $registros */
    private function mover(ProduccionTaller $produccion, User $taller, int $id, int $revision, string $ambito, string $origen, string $destino, int $cantidad, array $registros = []): int
    {
        $resultado = $produccion->avanzar($taller, $id, (string) Str::uuid(), [
            'revision' => $revision, 'ambito' => $ambito, 'origen' => $origen, 'destino' => $destino,
            'cantidad' => $cantidad, 'registros' => $registros,
        ]);

        return (int) $resultado['trabajo']['revision'];
    }

    private function ceremonia(Institucion $institucion, User $actor, int $sede, string $fecha, string $nombre, ?int $estimacion): Ceremonia
    {
        $evento = (new Evento)->forceFill([
            'institucion_id' => $institucion->id, 'sede_id' => $sede, 'fecha' => $fecha, 'actor_id' => $actor->id,
            'operation_id' => (string) Str::uuid(), 'huella_solicitud' => hash('sha256', $nombre.Str::uuid()), 'lugar' => 'Auditorio Central',
        ]);
        $evento->saveOrFail();
        $ceremonia = (new Ceremonia)->forceFill([
            'evento_id' => $evento->id, 'nombre' => $nombre, 'orden' => 1, 'hora' => '08:15:00',
            'lugar' => 'Auditorio Central', 'graduandos_previstos' => $estimacion,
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
            'programa_academico' => $programa, 'origen_operativo' => $provisional ? 'provisional' : 'institucional',
            'revision_operativa' => $provisional ? 'pendiente' : null,
        ])->saveOrFail();
    }
}
