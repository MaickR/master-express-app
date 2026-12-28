<?php

namespace App\Actions;

use App\Models\Graduando;
use App\Models\MovimientoGraduacion;
use App\Models\PeticionMensaje;
use App\Models\Registro;
use App\Models\RevisionListado;
use App\Models\SolicitudInstitucional;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Administración dice si la fila es la persona que ya existe, otra distinta o un dato mal escrito. */
class DecidirRevisionListado
{
    public function __construct(private readonly GestionarListado $listado) {}

    public function ejecutar(User $actor, int $id, string $decision, ?string $mensaje): RevisionListado
    {
        return DB::transaction(function () use ($actor, $id, $decision, $mensaje): RevisionListado {
            $responsable = User::query()->lockForUpdate()->find($actor->id);
            abort_if(! $responsable || $responsable->version_sesion !== $actor->version_sesion, 401, 'Tu sesión terminó.');
            abort_if($responsable->cambio_clave_pendiente, 403);
            Gate::forUser($responsable)->authorize('decidir', SolicitudInstitucional::class);
            $pista = RevisionListado::query()->with('ceremonia')->find($id);
            abort_unless($pista, 404, 'La revisión no existe.');
            // * Mismo orden que las escrituras del listado: primero la graduación.
            $evento = $pista->ceremonia->evento()->lockForUpdate()->firstOrFail();
            $revision = RevisionListado::query()->lockForUpdate()->findOrFail($id);
            $destino = $decision === 'descartar' ? RevisionListado::DESCARTADA : RevisionListado::AGREGADA;
            if ($revision->estado !== RevisionListado::PENDIENTE) {
                abort_unless($revision->estado === $destino && $revision->decidida_por === $responsable->id && $revision->respuesta === $mensaje, 409, 'Esta fila ya se resolvió.');

                return $revision;
            }
            if ($decision !== 'descartar') {
                abort_unless(GestionarListado::abierto($evento), 409, 'La graduación ya pasó o se canceló. Solo puedes descartar la fila.');
                abort_if($decision === 'otra' && $revision->motivo === 'otro_nombre', 409, 'Ese documento ya es de otra persona. Corrige la ficha o descarta la fila.');
                if ($this->inscribir($revision, $decision === 'misma' ? $revision->graduando_id : null)) {
                    MovimientoGraduacion::anotar($evento, $responsable, PeticionMensaje::MASTER_EXPRESS, 'listado_agregado', ['cantidad' => 1, 'ceremonia' => $revision->ceremonia->nombre]);
                }
            }
            $revision->forceFill([
                'estado' => $destino, 'pendiente' => null, 'respuesta' => $mensaje, 'decidida_por' => $responsable->id, 'decidida_en' => now(),
            ])->saveOrFail();

            return $revision;
        }, 3);
    }

    private function inscribir(RevisionListado $revision, ?int $graduando): bool
    {
        if ($graduando !== null && Registro::query()->where('graduando_id', $graduando)->where('ceremonia_id', $revision->ceremonia_id)->exists()) {
            return false;
        }
        abort_if($graduando === null && Graduando::query()->where('tipo_documento', $revision->tipo_documento)->where('numero_documento', $revision->numero_documento)->exists(),
            409, 'Ese documento ya tiene una ficha. Vuelve a mirar la fila.');
        $this->listado->agregar($revision->ceremonia, $revision->autor_id, [
            'nombre' => $revision->nombre, 'tipo_documento' => $revision->tipo_documento, 'numero_documento' => $revision->numero_documento,
        ] + $revision->datos, $graduando);

        return true;
    }
}
