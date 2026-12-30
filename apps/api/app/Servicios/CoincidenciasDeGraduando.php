<?php

namespace App\Servicios;

use App\Models\BusquedaGraduacion;
use App\Models\Graduando;
use App\Models\Registro;
use App\Models\User;
use App\Models\VinculoGraduando;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as Consulta;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** A quién se parece una cuenta en los listados y en qué no coincide. Solo lo lee Administración. */
class CoincidenciasDeGraduando
{
    public const string COINCIDE = 'coincide';

    public function __construct(private readonly ClaveDeInscripcion $clave) {}

    /** Cuentas que se parecen a alguien del listado. @return Builder<User> */
    public function porUnir(): Builder
    {
        return $this->elegibles()->where(fn (Builder $caso) => $caso
            ->where(fn (Builder $sinUnir) => $sinUnir->whereNotExists($this->unida())->where(function (Builder $parecido): void {
                foreach (['graduandos.numero_documento = users.numero_documento', 'graduandos.correo = users.email',
                    'graduandos.nombre_completo = users.name AND graduandos.numero_documento IS NULL'] as $regla) {
                    $parecido->orWhereExists($this->noDescartado(DB::table('graduandos')->selectRaw('1')->whereRaw($regla)));
                }
            }))
            // * La misma persona repetida, con tarjeta y con cédula: la segunda ficha todavía no está en su cuenta.
            ->orWhere(fn (Builder $repetida) => $repetida->whereExists($this->unida())->whereExists($this->noDescartado(
                DB::table('graduandos')->selectRaw('1')->whereColumn('graduandos.numero_documento', 'users.numero_documento')
                    ->whereNotExists(fn (Consulta $ocupada) => $ocupada->from('vinculos_de_graduandos as v')->whereColumn('v.graduando_id', 'graduandos.id')->where('v.estado', VinculoGraduando::ACTIVO)),
            ))));
    }

    /** Buscaron su graduación y nadie del listado se les parece todavía. @return Builder<User> */
    public function enEspera(): Builder
    {
        return $this->elegibles()->whereNotExists($this->unida())
            ->whereExists(fn (Consulta $busqueda) => $busqueda->from('busquedas_de_graduacion as b')->whereColumn('b.user_id', 'users.id')->where('b.estado', '<>', BusquedaGraduacion::UNIDA))
            ->whereNotIn('users.id', $this->porUnir()->select('users.id'));
    }

    /**
     * Los que cumplen la regla de la unión automática y siguen sin unir, por ejemplo por ser cuentas anteriores.
     *
     * @return Collection<int, object{cuenta_id: int, graduando_id: int}>
     */
    public function exactas(int $maximo): Collection
    {
        $tipo = 'CASE users.tipo_documento '.implode(' ', array_map(fn (string $cuenta, string $codigo): string => "WHEN '$cuenta' THEN '$codigo'",
            array_keys(DocumentoDeIdentidad::DE_CUENTA), DocumentoDeIdentidad::DE_CUENTA)).' END';

        return $this->noDescartado($this->elegibles()->whereNotExists($this->unida())->toBase()
            ->join('graduandos', fn ($union) => $union->on('graduandos.numero_documento', '=', 'users.numero_documento')->on('graduandos.correo', '=', 'users.email'))
            ->whereRaw('graduandos.tipo_documento = '.$tipo)
            ->whereRaw('(SELECT COUNT(*) FROM graduandos g2 WHERE g2.numero_documento = graduandos.numero_documento) = 1'))
            ->whereNotExists(fn (Consulta $previa) => $previa->from('vinculos_de_graduandos as v')->whereColumn('v.graduando_id', 'graduandos.id')
                ->where(fn (Consulta $fila) => $fila->where('v.estado', VinculoGraduando::ACTIVO)->orWhereColumn('v.user_id', 'users.id')))
            ->orderBy('users.id')->limit($maximo)->get(['users.id as cuenta_id', 'graduandos.id as graduando_id']);
    }

    /** @return list<array<string, mixed>> */
    public function de(User $cuenta): array
    {
        $propias = VinculoGraduando::query()->where('user_id', $cuenta->id)->get();
        $unida = $propias->contains('estado', VinculoGraduando::ACTIVO);
        $consulta = Graduando::query()->where(function (Builder $parecido) use ($cuenta, $unida): void {
            $parecido->where('numero_documento', $cuenta->numero_documento ?? '');
            if (! $unida) {
                $parecido->orWhere('correo', $cuenta->email)
                    ->orWhere(fn (Builder $nombre) => $nombre->whereNull('numero_documento')->where('nombre_completo', $cuenta->name));
            }
        })->whereNotIn('id', DB::table('descartes_de_union')->where('user_id', $cuenta->id)->select('graduando_id'))
            ->whereNotIn('id', $propias->where('estado', VinculoGraduando::ACTIVO)->pluck('graduando_id'))
            ->with(['registros' => fn ($filas) => $filas->latest('id')->limit(3), 'registros.ceremonia.evento.institucion',
                'vinculos' => fn ($filas) => $filas->where('estado', VinculoGraduando::ACTIVO), 'vinculos.cuenta:id,name,email'])
            ->orderBy('id')->limit(10)->get();
        $mismoNumero = $consulta->where('numero_documento', $cuenta->numero_documento)->whereNotNull('numero_documento')->count();

        return $consulta->map(fn (Graduando $fila): array => [
            'id' => $fila->id, 'nombre' => $fila->nombre_completo, 'tipo_documento' => $fila->tipo_documento, 'numero_documento' => $fila->numero_documento,
            'correo' => $fila->correo, 'motivos' => $this->motivos($cuenta, $fila, $mismoNumero, $unida, $propias->contains('graduando_id', $fila->id)),
            'otra_cuenta' => $fila->vinculos->first()?->cuenta?->only(['name', 'email']),
            'inscripciones' => $fila->registros->map(fn (Registro $registro): array => [
                'institucion' => $registro->ceremonia->evento->institucion->nombre, 'ciudad' => $registro->ceremonia->evento->institucion->ciudad,
                'programa' => $registro->programa_academico, 'ceremonia' => $registro->ceremonia->nombre, 'fecha' => $registro->ceremonia->evento->fecha->toDateString(),
            ])->values()->all(),
        ])->values()->all();
    }

    /** Correos que comparten varios graduandos sin unir: con el mismo correo solo uno puede crear su cuenta. @return array{total: int, grupos: list<array<string, mixed>>} */
    public function correosRepetidos(): array
    {
        $grupos = Graduando::query()->whereNotNull('correo')->groupBy('correo')->havingRaw('COUNT(*) > 1')
            ->havingRaw('SUM(EXISTS(SELECT 1 FROM vinculos_de_graduandos v WHERE v.graduando_id = graduandos.id AND v.estado = ?)) < COUNT(*)', [VinculoGraduando::ACTIVO]);
        $correos = (clone $grupos)->orderBy('correo')->limit(20)->pluck('correo');
        $personas = Graduando::query()->whereIn('correo', $correos)->with(['registros' => fn ($filas) => $filas->latest('id')->limit(1), 'registros.ceremonia.evento.institucion'])
            ->orderBy('id')->get()->groupBy(fn (Graduando $fila): string => mb_strtolower($fila->correo));

        return [
            'total' => DB::query()->fromSub($grupos->select('correo')->toBase(), 'repetidos')->count(),
            'grupos' => $personas->map(fn (Collection $filas, string $correo): array => ['correo' => $correo, 'personas' => $filas->map(fn (Graduando $fila): array => [
                'id' => $fila->id, 'nombre' => $fila->nombre_completo, 'institucion' => $fila->registros->first()?->ceremonia->evento->institucion->nombre,
            ])->values()->all()])->values()->all(),
        ];
    }

    /** @return list<string> */
    private function motivos(User $cuenta, Graduando $fila, int $mismoNumero, bool $unida, bool $retirada): array
    {
        $mismoDocumento = $fila->numero_documento !== null && $fila->numero_documento === $cuenta->numero_documento;
        $motivos = array_keys(array_filter([
            'repetida' => $unida,
            'ya_unido' => $fila->vinculos->isNotEmpty(),
            'retirado' => $retirada,
            'sin_documento' => $fila->numero_documento === null,
            'documento_distinto' => $fila->numero_documento !== null && ! $mismoDocumento,
            'otro_tipo' => $mismoDocumento && $fila->tipo_documento !== DocumentoDeIdentidad::codigoDeCuenta($cuenta->tipo_documento),
            'doble' => $mismoDocumento && $mismoNumero > 1 && ! $unida,
            'sin_correo' => $fila->correo === null,
            'correo_distinto' => $fila->correo !== null && mb_strtolower($fila->correo) !== mb_strtolower($cuenta->email),
            'nombre_distinto' => $this->clave->plegar($fila->nombre_completo) !== $this->clave->plegar($cuenta->name),
        ]));

        return $motivos === [] || $motivos === ['nombre_distinto'] ? [self::COINCIDE, ...$motivos] : $motivos;
    }

    /** @return Builder<User> */
    private function elegibles(): Builder
    {
        return User::query()->conAccesoEfectivoDeGraduando();
    }

    private function unida(): Consulta
    {
        return DB::table('vinculos_de_graduandos as propio')->selectRaw('1')->whereColumn('propio.user_id', 'users.id')->where('propio.estado', VinculoGraduando::ACTIVO);
    }

    private function noDescartado(Consulta $consulta): Consulta
    {
        return $consulta->whereNotExists(fn (Consulta $descarte) => $descarte->from('descartes_de_union as d')
            ->whereColumn('d.user_id', 'users.id')->whereColumn('d.graduando_id', 'graduandos.id'));
    }
}
