<?php

namespace Tests\MySql;

use App\Models\Evento;
use App\Models\Institucion;
use App\Models\Rol;
use App\Models\Sede;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use App\Models\VinculoInstitucional;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/** Dos instituciones ficticias y sus representantes. Todo entra por HTTP salvo el escenario inicial. */
trait EscenarioInstitucion
{
    protected function cuenta(string $rol, ?string $correo = null, array $atributos = []): User
    {
        $cuenta = User::factory()->create($atributos + [
            'email' => $correo ?? $rol.'.'.Str::lower(Str::random(8)).'@example.invalid', 'email_verified_at' => now(),
        ]);
        $cuenta->roles()->attach(Rol::query()->where('codigo', $rol)->value('id'));

        return $cuenta->refresh();
    }

    /** @param list<string> $sedes */
    protected function institucion(string $nombre, ?string $nit, array $sedes = ['Sede Norte'], string $tipo = 'colegio'): Institucion
    {
        $institucion = Institucion::query()->forceCreate(['nombre' => $nombre, 'tipo' => $tipo, 'nit' => $nit, 'ciudad' => 'Bogotá']);
        foreach ($sedes as $sede) {
            $institucion->sedes()->create(['nombre' => $sede]);
        }

        return $institucion->refresh();
    }

    /** @param list<Sede> $sedes */
    protected function representante(Institucion $institucion, string $nivel = 'principal', array $sedes = []): User
    {
        $cuenta = $this->cuenta('institucion');
        $sede = $sedes[0] ?? $institucion->sedes()->firstOrFail();
        $solicitud = new SolicitudInstitucional;
        $solicitud->forceFill([
            'estado' => 'aprobada', 'tipo' => $institucion->tipo, 'razon_social' => $institucion->nombre, 'nit' => $institucion->nit ?? '',
            'sede_nombre' => $sede->nombre, 'representante_nombre' => $cuenta->name, 'email' => $cuenta->email, 'telefono' => '3000000000',
            'huella_solicitud' => str_repeat('a', 64), 'user_id' => $cuenta->id, 'institucion_id' => $institucion->id, 'sede_id' => $sede->id,
        ])->save();
        $vinculo = new VinculoInstitucional;
        $vinculo->forceFill([
            'user_id' => $cuenta->id, 'institucion_id' => $institucion->id, 'sede_id' => $sede->id,
            'solicitud_id' => $solicitud->id, 'estado' => 'activo', 'nivel' => $nivel, 'cargo' => 'Secretaría',
        ])->save();
        $vinculo->sedesAsignadas()->sync(array_map(fn (Sede $fila) => $fila->id, $sedes ?: [$sede]));

        return $cuenta;
    }

    protected function vinculoDe(User $cuenta): VinculoInstitucional
    {
        return VinculoInstitucional::query()->where('user_id', $cuenta->id)->sole();
    }

    protected function como(User $cuenta): static
    {
        // * Una petición nueva relee la cuenta: no arrastra relaciones del modelo de la anterior.
        return $this->actingAs(User::query()->findOrFail($cuenta->id), 'web');
    }

    protected function uuid(): string
    {
        return (string) Str::uuid();
    }

    protected function dia(int $dias = 30): string
    {
        return now('America/Bogota')->addDays($dias)->toDateString();
    }

    protected function programar(User $admin, Institucion $institucion, ?Sede $sede = null, array $cambios = []): Evento
    {
        $respuesta = $this->crearGraduacion($admin, $institucion, $sede, $cambios)->assertCreated();

        return Evento::query()->with('ceremonias')->findOrFail($respuesta->json('data.id'));
    }

    protected function crearGraduacion(User $admin, Institucion $institucion, ?Sede $sede = null, array $cambios = []): TestResponse
    {
        return $this->como($admin)->postJson('/api/eventos', $cambios + [
            'institucion_id' => $institucion->id, 'sede_id' => ($sede ?? $institucion->sedes()->firstOrFail())->id,
            'fecha' => $this->dia(), 'lugar' => 'Auditorio Central', 'numero_ceremonias' => 2, 'operation_id' => $this->uuid(),
            'ceremonias' => [
                ['nombre' => 'Ceremonia de la mañana', 'hora' => '09:00', 'graduandos_previstos' => 60, 'responsable' => 'RESPONSABLE-INTERNO', 'observaciones' => 'NOTA-INTERNA'],
                ['nombre' => 'Ceremonia de la tarde', 'hora' => '15:00', 'graduandos_previstos' => 36],
            ],
        ]);
    }
}
