<?php

namespace App\Servicios;

use App\Models\Evento;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Producción de Taller. Una unidad ocupa un solo estado.
 * Por hacer + en elaboración + listas = cantidad confirmada.
 * La asignación individual distribuye esa cantidad y no la aumenta.
 */
class ProduccionTaller
{
    /** @var list<string> */
    public const CAMPOS = ['color', 'talla', 'medida_prenda', 'bordado', 'texto'];

    /** @var list<string> */
    public const MODALIDADES = ['reutilizable', 'elaborado', 'personalizado', 'consumible', 'terminado'];

    /** @var list<string> Se prestan o llegan hechas: salen de lo contado en la bodega, sin pasar por Producción. */
    public const DE_BODEGA = ['reutilizable', 'terminado'];

    /** @var array<string, string|null> */
    private const TRANSICIONES = [
        'por_hacer|en_elaboracion' => null,
        'en_elaboracion|lista' => null,
        'lista|en_elaboracion' => 'retrabajo',
        'lista|por_hacer' => 'reposicion',
    ];

    /** @var list<string> Filtros de Producción. El vacío muestra lo vigente. */
    public const VISTAS = ['', 'pendiente', 'listas', 'revision', 'riesgo', 'sin_estimacion', 'cerrados'];

    public function __construct(private readonly ClaveDeInscripcion $claves) {}

    /** @param array<string, mixed> $datos */
    public function crearArticulo(User $actor, string $intencion, array $datos): array
    {
        $articulo = $this->normalizarArticulo($datos);
        $canonico = $articulo;

        return $this->operar($actor, $intencion, 'crear-articulo', $canonico, null, null, function (User $cuenta) use ($articulo): array {
            $this->exigirAlgunaConcesion($cuenta->id);
            $ocupada = DB::table('articulos_taller')
                ->where('referencia_normalizada', $articulo['referencia_normalizada'])
                ->where('variante_normalizada', $articulo['variante_normalizada'])
                ->lockForUpdate()->exists();
            if ($ocupada) {
                throw ValidationException::withMessages(['referencia' => 'Ya hay una prenda con ese código. Escribe uno distinto.']);
            }
            $ahora = now();
            $id = DB::table('articulos_taller')->insertGetId($articulo + [
                'activo' => true, 'revision' => 1, 'creado_por' => $cuenta->id,
                'created_at' => $ahora, 'updated_at' => $ahora,
            ]);

            return $this->constanciaDe($id, '«'.$articulo['nombre'].'» ya está en la lista.', [
                'articulo' => $this->filaArticulo(DB::table('articulos_taller')->where('id', $id)->first()),
            ]);
        });
    }

    public function cambiarArticulo(User $actor, int $articulo, string $intencion, int $revision, bool $activo): array
    {
        return $this->operar($actor, $intencion, 'estado-articulo', [
            'articulo' => $articulo, 'revision' => $revision, 'activo' => $activo,
        ], null, null, function (User $cuenta) use ($articulo, $revision, $activo): array {
            $this->exigirAlgunaConcesion($cuenta->id);
            $fila = DB::table('articulos_taller')->where('id', $articulo)->lockForUpdate()->first();
            abort_if($fila === null, 404);
            abort_unless((int) $fila->revision === $revision, 409, 'Otra persona cambió esta prenda. Mírala y vuelve a intentarlo.');
            DB::table('articulos_taller')->where('id', $articulo)->update([
                'activo' => $activo, 'revision' => $revision + 1, 'updated_at' => now(),
            ]);
            $texto = $activo ? 'se puede volver a usar' : 'ya no se usa. Lo anotado se conserva';

            return $this->constanciaDe($articulo, $fila->nombre.' '.$texto.'.', [
                'articulo' => $this->filaArticulo(DB::table('articulos_taller')->where('id', $articulo)->first()),
            ]);
        });
    }

    /** @param array<string, mixed> $filtros */
    public function listarArticulos(User $actor, array $filtros): array
    {
        $this->exigirLectura($actor);
        $consulta = DB::table('articulos_taller');
        $estado = $filtros['estado'] ?? 'activos';
        if ($estado === 'activos') {
            $consulta->where('activo', true);
        } elseif ($estado === 'inactivos') {
            $consulta->where('activo', false);
        }
        if (($filtros['q'] ?? '') !== '') {
            $patron = $this->patron($filtros['q']);
            $consulta->where(function ($busqueda) use ($patron): void {
                $busqueda->whereRaw("nombre LIKE ? ESCAPE '!'", [$patron])
                    ->orWhereRaw("referencia LIKE ? ESCAPE '!'", [$patron])
                    ->orWhereRaw("variante LIKE ? ESCAPE '!'", [$patron]);
            });
        }
        $pagina = $consulta->orderBy('nombre')->orderBy('variante')->orderBy('id')->paginate(config('taller.pagina'));

        return $this->pagina($pagina, fn ($fila) => $this->filaArticulo($fila));
    }

    /** @param array<string, mixed> $datos */
    public function crearNecesidad(User $actor, int $ceremonia, string $intencion, array $datos): array
    {
        $estado = $datos['estado'];
        $canonico = [
            'ceremonia' => $ceremonia, 'finalidad' => $this->claves->plegar($datos['finalidad']),
            'articulo_id' => $datos['articulo_id'] ?? null, 'estado' => $estado,
            'cantidad' => $datos['cantidad'] ?? null, 'plazo' => $datos['plazo'] ?? null,
            'responsable_id' => $datos['responsable_id'] ?? null,
            'especificacion' => $this->especificacionOrdenada($datos['especificacion'] ?? []),
        ];

        return $this->operar($actor, $intencion, 'crear-necesidad', $canonico, $ceremonia, null, function (User $cuenta) use ($ceremonia, $datos, $estado): array {
            $this->exigirVigente($ceremonia);
            $this->exigirConcesion($cuenta->id, $ceremonia);
            if ($estado === 'confirmado') {
                $this->validarConfirmacion($datos);
            } elseif (($datos['cantidad'] ?? null) !== null) {
                throw ValidationException::withMessages(['cantidad' => 'La cantidad solo se confirma cuando la necesidad queda confirmada.']);
            }
            $articulo = $this->articuloParaNecesidad($datos['articulo_id'] ?? null, $estado === 'confirmado');
            $especificacion = $this->validarEspecificacion($articulo, $datos['especificacion'] ?? []);
            $responsable = $this->responsable($datos['responsable_id'] ?? null, $ceremonia);
            $ahora = now();
            $necesidad = DB::table('necesidades_preparacion')->where('ceremonia_id', $ceremonia)->lockForUpdate()->first();
            if ($necesidad === null) {
                $necesidadId = DB::table('necesidades_preparacion')->insertGetId([
                    'ceremonia_id' => $ceremonia, 'created_at' => $ahora, 'updated_at' => $ahora,
                ]);
            } else {
                $necesidadId = (int) $necesidad->id;
            }
            $finalidad = trim($datos['finalidad']);
            $claveArticulo = $articulo === null ? 0 : (int) $articulo->id;
            $duplicada = DB::table('renglones_preparacion')
                ->where('necesidad_id', $necesidadId)
                ->where('articulo_clave', $claveArticulo)
                ->where('finalidad_normalizada', $this->claves->plegar($finalidad))
                ->lockForUpdate()->exists();
            if ($duplicada) {
                throw ValidationException::withMessages(['finalidad' => 'Esa prenda ya está anotada en esta ceremonia para lo mismo.']);
            }
            $confirmada = $estado === 'confirmado';
            $cantidad = $confirmada ? (int) $datos['cantidad'] : null;
            $id = DB::table('renglones_preparacion')->insertGetId([
                'necesidad_id' => $necesidadId,
                'articulo_id' => $articulo?->id,
                'articulo_clave' => $claveArticulo,
                'finalidad' => $finalidad,
                'finalidad_normalizada' => $this->claves->plegar($finalidad),
                'estado' => $estado,
                'cantidad_confirmada' => $cantidad,
                'plazo_preparacion' => $datos['plazo'] ?? null,
                'responsable_id' => $responsable,
                'revision' => 1,
                'revision_especificacion' => 1,
                'especificacion' => $especificacion === null ? null : json_encode($especificacion, JSON_THROW_ON_ERROR),
                'corte_origen' => json_encode($this->corte($ceremonia), JSON_THROW_ON_ERROR),
                'colectivo_por_hacer' => $confirmada ? $cantidad : 0,
                'colectivo_en_elaboracion' => 0,
                'colectivo_listas' => 0,
                'trabajo_abierto' => $confirmada ? 1 : 0,
                'created_at' => $ahora,
                'updated_at' => $ahora,
            ]);
            $this->revision($id, 1, null, $cantidad, null, $estado, $cuenta->id, $confirmada ? 'Se confirmó la necesidad y se abrió el trabajo.' : 'Se registró la necesidad.', null);
            $trabajo = $this->proyeccion($id, false);

            return $this->constanciaDe($id, $confirmada
                ? 'Quedó guardado: se necesitan '.$cantidad.'.'
                : 'Quedó anotada la prenda.', ['trabajo' => $trabajo]);
        });
    }

    /** @param array<string, mixed> $datos */
    public function actualizarNecesidad(User $actor, int $renglon, string $intencion, array $datos): array
    {
        $canonico = ['renglon' => $renglon, 'revision' => (int) $datos['revision'], 'causa' => trim((string) ($datos['causa'] ?? ''))];
        foreach (['estado', 'articulo_id', 'cantidad', 'plazo', 'responsable_id'] as $clave) {
            if (array_key_exists($clave, $datos)) {
                $canonico[$clave] = $datos[$clave];
            }
        }
        if (array_key_exists('especificacion', $datos)) {
            $canonico['especificacion'] = $this->especificacionOrdenada($datos['especificacion'] ?? []);
        }

        return $this->operar($actor, $intencion, 'actualizar-necesidad', $canonico, null, $renglon, function (User $cuenta, object $fila) use ($datos): array {
            $this->exigirVigente($this->ceremoniaDe($fila));
            if ($fila->estado !== 'confirmado') {
                return $this->resolverPendiente($cuenta, $fila, $datos);
            }
            if (($datos['estado'] ?? 'confirmado') !== 'confirmado') {
                abort(422, 'Una necesidad con trabajo ya abierto no vuelve a quedar por definir.');
            }
            $causa = trim((string) ($datos['causa'] ?? ''));
            if ($causa === '') {
                throw ValidationException::withMessages(['causa' => 'Escribe por qué cambia la necesidad.']);
            }
            $cantidad = array_key_exists('cantidad', $datos) ? (int) $datos['cantidad'] : (int) $fila->cantidad_confirmada;
            $this->validarCantidad($cantidad);
            $articulo = $this->articuloParaNecesidad((int) $fila->articulo_id, false);
            $especificacion = array_key_exists('especificacion', $datos)
                ? $this->validarEspecificacion($articulo, $datos['especificacion'] ?? [])
                : $this->decodificar($fila->especificacion);
            $responsable = array_key_exists('responsable_id', $datos)
                ? $this->responsable($datos['responsable_id'], $this->ceremoniaDe($fila))
                : ($fila->responsable_id === null ? null : (int) $fila->responsable_id);
            $plazo = array_key_exists('plazo', $datos) ? $datos['plazo'] : $fila->plazo_preparacion;
            $anterior = (int) $fila->cantidad_confirmada;
            $saldos = $this->saldosDe($fila);
            $deBodega = self::saleDeBodega($articulo->modalidad);
            $piso = $deBodega ? $saldos['individual'] : $saldos['en_elaboracion'] + $saldos['listas'] + $saldos['individual_por_hacer'];
            if ($cantidad < $piso) {
                abort(422, $deBodega ? 'No se puede dejar la cantidad por debajo de las que ya tienen nombre ('.$piso.').'
                    : 'No se puede dejar la cantidad por debajo del trabajo ya repartido o empezado.');
            }
            // ! Lo apartado, entregado o prestado para la ceremonia es un compromiso físico: la necesidad no baja de ahí.
            $comprometidas = (int) DB::table('apartados_taller')->where('renglon_id', $fila->id)->lockForUpdate()
                ->selectRaw('COALESCE(SUM(pendientes + entregadas + prestadas), 0) as total')->value('total');
            if ($cantidad < $comprometidas) {
                abort(422, 'No se puede dejar la cantidad por debajo de lo ya separado, entregado o prestado ('.$comprometidas.'). Primero deja de separar las que sobran.');
            }
            $porHacer = (int) $fila->colectivo_por_hacer + ($cantidad - $anterior);
            if (! $deBodega && $porHacer < 0) {
                abort(422, 'No hay suficientes unidades por hacer para ese cambio.');
            }
            $this->conservarEspecificacionYaTrabajada($fila, $especificacion);
            $revision = (int) $fila->revision + 1;
            $cambiaSpec = $this->decodificar($fila->especificacion) != $especificacion;
            DB::table('renglones_preparacion')->where('id', $fila->id)->update(($deBodega ? $this->ajustarColectivo($fila, $cantidad - $anterior) : ['colectivo_por_hacer' => $porHacer]) + [
                'cantidad_confirmada' => $cantidad,
                'plazo_preparacion' => $plazo,
                'responsable_id' => $responsable,
                'especificacion' => $especificacion === null ? null : json_encode($especificacion, JSON_THROW_ON_ERROR),
                'revision_especificacion' => (int) $fila->revision_especificacion + ($cambiaSpec ? 1 : 0),
                'revision' => $revision,
                'updated_at' => now(),
            ]);
            if (! $cambiaSpec) {
                DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->where('estado', 'por_hacer')->whereNull('especificacion')
                    ->update(['revision_especificacion' => (int) $fila->revision_especificacion, 'updated_at' => now()]);
            }
            $this->revision((int) $fila->id, $revision, $anterior, $cantidad, 'confirmado', 'confirmado', $cuenta->id, $causa, null);
            $this->exigirInvariante((int) $fila->id);

            return $this->constanciaDe((int) $fila->id, 'Quedó guardado: se necesitan '.$cantidad.'. Lo que ya hiciste se conserva.', [
                'trabajo' => $this->proyeccion((int) $fila->id, false),
            ]);
        });
    }

    /** @param array<string, mixed> $datos */
    private function resolverPendiente(User $cuenta, object $fila, array $datos): array
    {
        $estado = array_key_exists('estado', $datos) ? $datos['estado'] : $fila->estado;
        if (! in_array($estado, ['por_definir', 'no_requerido', 'confirmado'], true)) {
            throw ValidationException::withMessages(['estado' => 'Elige qué hacer con esta necesidad.']);
        }
        $ceremonia = $this->ceremoniaDe($fila);
        $causa = trim((string) ($datos['causa'] ?? '')) ?: 'Se actualizó la decisión de la necesidad.';
        $articuloId = array_key_exists('articulo_id', $datos) ? $datos['articulo_id'] : $fila->articulo_id;
        $articulo = $articuloId === null ? null : $this->articuloParaNecesidad((int) $articuloId, $estado === 'confirmado');
        $especificacion = array_key_exists('especificacion', $datos)
            ? $this->validarEspecificacion($articulo, $datos['especificacion'] ?? [])
            : $this->decodificar($fila->especificacion);
        $responsable = array_key_exists('responsable_id', $datos)
            ? $this->responsable($datos['responsable_id'] === null ? null : (int) $datos['responsable_id'], $ceremonia)
            : ($fila->responsable_id === null ? null : (int) $fila->responsable_id);
        $plazo = array_key_exists('plazo', $datos) ? $datos['plazo'] : $fila->plazo_preparacion;
        $clave = $articulo === null ? 0 : (int) $articulo->id;
        $duplicada = DB::table('renglones_preparacion')
            ->where('necesidad_id', $fila->necesidad_id)->where('articulo_clave', $clave)
            ->where('finalidad_normalizada', $fila->finalidad_normalizada)->where('id', '!=', $fila->id)
            ->lockForUpdate()->exists();
        if ($duplicada) {
            throw ValidationException::withMessages(['finalidad' => 'Esa prenda ya está anotada en esta ceremonia para lo mismo.']);
        }
        $confirmada = $estado === 'confirmado';
        if ($confirmada) {
            $this->validarConfirmacion(['articulo_id' => $articulo?->id, 'cantidad' => $datos['cantidad'] ?? null]);
        } elseif (($datos['cantidad'] ?? null) !== null) {
            throw ValidationException::withMessages(['cantidad' => 'La cantidad solo se confirma cuando la necesidad queda confirmada.']);
        }
        $cantidad = $confirmada ? (int) $datos['cantidad'] : null;
        $revision = (int) $fila->revision + 1;
        DB::table('renglones_preparacion')->where('id', $fila->id)->update([
            'articulo_id' => $articulo?->id, 'articulo_clave' => $clave, 'estado' => $estado,
            'cantidad_confirmada' => $cantidad, 'plazo_preparacion' => $plazo,
            'responsable_id' => $responsable,
            'especificacion' => $especificacion === null ? null : json_encode($especificacion, JSON_THROW_ON_ERROR),
            'colectivo_por_hacer' => $confirmada ? $cantidad : 0,
            'colectivo_en_elaboracion' => 0, 'colectivo_listas' => 0,
            'trabajo_abierto' => $confirmada ? 1 : 0, 'revision' => $revision, 'updated_at' => now(),
        ]);
        $this->revision((int) $fila->id, $revision, null, $cantidad, (string) $fila->estado, $estado, $cuenta->id, $causa, null);
        if ($confirmada) {
            $this->exigirInvariante((int) $fila->id);
        }

        return $this->constanciaDe((int) $fila->id, $confirmada
            ? 'Quedó guardado: se necesitan '.$cantidad.'.'
            : 'Quedó guardada la decisión.', ['trabajo' => $this->proyeccion((int) $fila->id, false)]);
    }

    private function vincularCapacidad(User $actor, int $renglon, string $intencion, int $revision, int $capacidad): array
    {
        return $this->operar($actor, $intencion, 'vincular-capacidad', [
            'renglon' => $renglon, 'revision' => $revision, 'capacidad_id' => $capacidad,
        ], null, $renglon, function (User $cuenta, object $fila) use ($capacidad): array {
            $this->exigirVigente($this->ceremoniaDe($fila));
            $this->exigirTrabajo($fila);
            $this->exigirQueSeHaga($fila);
            $articulo = $this->articuloParaNecesidad((int) $fila->articulo_id, false);
            $recurso = DB::table('capacidades_preparacion')->where('id', $capacidad)->lockForUpdate()->first();
            abort_if($recurso === null, 404);
            $propia = (int) $recurso->creado_por === (int) $cuenta->id;
            $enAmbito = DB::table('capacidades_renglon as vinculo')
                ->join('renglones_preparacion as otro', 'otro.id', '=', 'vinculo.renglon_id')
                ->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'otro.necesidad_id')
                ->join('concesiones_taller as concesion', 'concesion.ceremonia_id', '=', 'necesidad.ceremonia_id')
                ->where('vinculo.capacidad_id', $recurso->id)->where('concesion.cuenta_id', $cuenta->id)
                ->where('concesion.marca_vigente', 1)->exists();
            abort_unless($propia || $enAmbito, 404);
            if ($recurso->unidad_normalizada !== $articulo->unidad_normalizada) {
                abort(422, 'Ese recurso no usa la misma unidad de esta prenda.');
            }
            DB::table('capacidades_renglon')->updateOrInsert(['renglon_id' => $fila->id], ['capacidad_id' => $recurso->id]);
            $nueva = (int) $fila->revision + 1;
            DB::table('renglones_preparacion')->where('id', $fila->id)->update(['revision' => $nueva, 'updated_at' => now()]);
            $this->revision((int) $fila->id, $nueva, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, 'confirmado', 'confirmado', $cuenta->id, 'Se usó un recurso ya declarado. No se creó otro calendario.', ['capacidad' => (int) $recurso->id]);

            return $this->constanciaDe((int) $recurso->id, 'Esta prenda la trabaja el equipo '.$recurso->nombre.'.', [
                'trabajo' => $this->proyeccion((int) $fila->id, false),
            ]);
        });
    }

    /** @param array<string, mixed> $datos */
    public function asignar(User $actor, int $renglon, string $intencion, array $datos): array
    {
        $registros = array_values(array_unique(array_map('intval', $datos['registros'])));
        sort($registros);

        return $this->operar($actor, $intencion, 'asignar', [
            'renglon' => $renglon, 'revision' => (int) $datos['revision'], 'registros' => $registros,
            'cantidad' => (int) $datos['cantidad'],
            'especificacion' => $this->especificacionOrdenada($datos['especificacion'] ?? []),
        ], null, $renglon, function (User $cuenta, object $fila) use ($datos, $registros): array {
            $this->exigirVigente($this->ceremoniaDe($fila));
            $this->exigirTrabajo($fila);
            if ($registros === []) {
                throw ValidationException::withMessages(['registros' => 'Elige a la persona inscrita.']);
            }
            $cantidad = (int) $datos['cantidad'];
            $this->validarCantidad($cantidad);
            $deBodega = $this->renglonDeBodega($fila);
            $libres = $deBodega ? $this->sinNombrePorSalir($fila) : (int) $fila->colectivo_por_hacer;
            if ($libres < $cantidad) {
                abort(422, 'Solo hay '.$libres.($deBodega ? ' sin nombre por salir.' : ' sin empezar y sin nombre.'));
            }
            $ceremonia = $this->ceremoniaDe($fila);
            $personas = DB::table('registros as registro')
                ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
                ->where('registro.ceremonia_id', $ceremonia)
                ->whereIn('registro.id', $registros)
                ->orderBy('registro.id')->lockForUpdate()->get([
                    'registro.id', 'registro.programa_academico', 'registro.origen_operativo', 'registro.revision_operativa',
                    'graduando.nombre_completo',
                ]);
            if ($personas->count() !== count($registros)) {
                abort(422, 'Una de las personas no está inscrita en esta ceremonia.');
            }
            $coincidencias = $this->coincidencias($ceremonia);
            $articulo = $this->articuloParaNecesidad((int) $fila->articulo_id, false);
            $especificacion = $this->validarEspecificacion($articulo, $datos['especificacion'] ?? []);
            $porPersona = intdiv($cantidad, count($registros));
            if ($porPersona < 1 || $porPersona * count($registros) !== $cantidad) {
                abort(422, 'La cantidad debe repartirse en partes enteras entre las personas elegidas.');
            }
            foreach ($personas as $persona) {
                $provisional = $persona->origen_operativo === 'provisional' && $persona->revision_operativa !== 'resuelta';
                if ($provisional) {
                    abort(422, 'Una inscripción provisional no confirma una prenda individual.');
                }
                if ($this->coincidencia($persona, $coincidencias) === 'indistinguible') {
                    abort(422, 'Hay otra inscripción con el mismo nombre y el mismo programa. No se asigna una prenda individual.');
                }
                $ya = DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->where('registro_id', $persona->id)->lockForUpdate()->exists();
                if ($ya) {
                    abort(422, 'Esa inscripción ya tiene esta prenda asignada.');
                }
            }
            $ahora = now();
            foreach ($personas as $persona) {
                DB::table('cubiertas_preparacion')->insert([
                    'renglon_id' => $fila->id, 'registro_id' => $persona->id, 'cantidad' => $porPersona,
                    'estado' => 'por_hacer',
                    'especificacion' => $especificacion === null ? null : json_encode($especificacion, JSON_THROW_ON_ERROR),
                    'revision_especificacion' => (int) $fila->revision_especificacion,
                    'created_at' => $ahora, 'updated_at' => $ahora,
                ]);
            }
            $revision = (int) $fila->revision + 1;
            DB::table('renglones_preparacion')->where('id', $fila->id)->update($this->ajustarColectivo($fila, -$cantidad) + [
                'revision' => $revision, 'updated_at' => $ahora,
            ]);
            $this->revision((int) $fila->id, $revision, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, 'confirmado', 'confirmado', $cuenta->id, 'Se asignó cobertura individual sin aumentar la cantidad.', ['registros' => $registros, 'cantidad' => $cantidad]);
            $this->exigirInvariante((int) $fila->id);

            return $this->constanciaDe((int) $fila->id, ($cantidad === 1 ? 'Se asignó 1' : 'Se asignaron '.$cantidad).' a graduandos. El total de prendas no cambió.', [
                'trabajo' => $this->proyeccion((int) $fila->id, false),
            ]);
        });
    }

    /**
     * Corrige las características de una persona o quita su asignación antes de que la prenda esté lista.
     * No cambia la cantidad confirmada y conserva lo anterior en el historial.
     *
     * @param  array<string, mixed>  $datos
     */
    public function corregirAsignacion(User $actor, int $renglon, int $registro, string $intencion, array $datos): array
    {
        $accion = $datos['accion'];
        $causa = trim((string) ($datos['causa'] ?? ''));
        if ($causa === '') {
            throw ValidationException::withMessages(['causa' => 'Escribe por qué se corrige.']);
        }

        return $this->operar($actor, $intencion, 'corregir-asignacion', [
            'renglon' => $renglon, 'revision' => (int) $datos['revision'], 'registro' => $registro, 'accion' => $accion, 'causa' => $causa,
            'especificacion' => $this->especificacionOrdenada($datos['especificacion'] ?? []),
        ], null, $renglon, function (User $cuenta, object $fila) use ($datos, $registro, $accion, $causa): array {
            $this->exigirVigente($this->ceremoniaDe($fila));
            $this->exigirTrabajo($fila);
            $cubierta = DB::table('cubiertas_preparacion as cubierta')
                ->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')
                ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
                ->where('cubierta.renglon_id', $fila->id)->where('cubierta.registro_id', $registro)
                ->lockForUpdate()->first(['cubierta.id', 'cubierta.estado', 'cubierta.cantidad', 'cubierta.especificacion', 'graduando.nombre_completo']);
            abort_if($cubierta === null, 422, 'Esa persona no tiene esta prenda asignada.');
            $deBodega = $this->renglonDeBodega($fila);
            if ($deBodega) {
                abort_if(DB::table('salidas_taller')->where('renglon_id', $fila->id)->where('registro_id', $registro)->exists(), 422,
                    'La prenda de '.$cubierta->nombre_completo.' ya salió de la bodega. Ya no se puede cambiar.');
            } else {
                abort_if($cubierta->estado === 'lista', 422, 'La prenda ya está lista. Devuélvela primero a elaboración en «Corregir una prenda lista».');
            }
            $anterior = $this->decodificar($cubierta->especificacion) ?? $this->decodificar($fila->especificacion);
            $revision = (int) $fila->revision + 1;
            $cambios = ['revision' => $revision, 'updated_at' => now()];
            if ($accion === 'quitar') {
                abort_unless($deBodega || $cubierta->estado === 'por_hacer', 422, 'La prenda ya se empezó: no se puede quitar. Corrige sus características.');
                DB::table('cubiertas_preparacion')->where('id', $cubierta->id)->delete();
                $cambios['colectivo_por_hacer'] = (int) $fila->colectivo_por_hacer + (int) $cubierta->cantidad;
                $nueva = null;
                $texto = 'Se quitó la asignación de '.$cubierta->nombre_completo;
                $resumen = 'Se quitó la asignación de '.$cubierta->nombre_completo.'. La prenda queda sin nombre y se puede asignar a otra persona.';
            } else {
                $articulo = $this->articuloParaNecesidad((int) $fila->articulo_id, false);
                $nueva = $this->validarEspecificacion($articulo, $datos['especificacion'] ?? []);
                if ($nueva === null) {
                    throw ValidationException::withMessages(['especificacion' => 'Escribe las características correctas.']);
                }
                $previa = $anterior ?? [];
                ksort($previa);
                if ($previa === $nueva) {
                    throw ValidationException::withMessages(['especificacion' => 'No cambiaste ninguna característica.']);
                }
                DB::table('cubiertas_preparacion')->where('id', $cubierta->id)->update([
                    'especificacion' => json_encode($nueva, JSON_THROW_ON_ERROR),
                    'revision_especificacion' => (int) $fila->revision_especificacion,
                    'updated_at' => now(),
                ]);
                $texto = 'Se corrigieron las características de '.$cubierta->nombre_completo;
                $resumen = $texto.'. La cantidad confirmada no cambió.';
            }
            DB::table('renglones_preparacion')->where('id', $fila->id)->update($cambios);
            $this->revision((int) $fila->id, $revision, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, 'confirmado', 'confirmado', $cuenta->id, $texto.': '.$causa, [
                'correccion' => $accion, 'registro' => $registro, 'anterior' => $anterior, 'nueva' => $nueva,
            ]);
            $this->exigirInvariante((int) $fila->id);

            return $this->constanciaDe((int) $fila->id, $resumen, ['trabajo' => $this->proyeccion((int) $fila->id, false)]);
        });
    }

    /** @param array<string, mixed> $datos */
    public function avanzar(User $actor, int $renglon, string $intencion, array $datos): array
    {
        $registros = array_values(array_unique(array_map('intval', $datos['registros'] ?? [])));
        sort($registros);
        $origen = $datos['origen'];
        $destino = $datos['destino'];
        $causa = $datos['causa'] ?? null;
        $clave = $origen.'|'.$destino;
        if (! array_key_exists($clave, self::TRANSICIONES)) {
            abort(422, 'Ese cambio de estado no está permitido.');
        }
        $causaExigida = self::TRANSICIONES[$clave];
        if ($causaExigida !== null && $causa !== $causaExigida) {
            abort(422, 'Indica si es retrabajo o reposición.');
        }
        if ($causaExigida === null && $causa !== null) {
            abort(422, 'Ese avance no lleva causa de retrabajo.');
        }

        return $this->operar($actor, $intencion, 'avanzar', [
            'renglon' => $renglon, 'revision' => (int) $datos['revision'], 'ambito' => $datos['ambito'],
            'origen' => $origen, 'destino' => $destino, 'cantidad' => (int) $datos['cantidad'],
            'registros' => $registros, 'causa' => $causa,
        ], null, $renglon, function (User $cuenta, object $fila) use ($datos, $registros, $origen, $destino, $causa): array {
            $this->exigirVigente($this->ceremoniaDe($fila));
            $this->exigirTrabajo($fila);
            $this->exigirQueSeHaga($fila);
            $cantidad = (int) $datos['cantidad'];
            $this->validarCantidad($cantidad);
            $ambito = $datos['ambito'];
            if ($ambito === 'colectivo') {
                if ($registros !== []) {
                    abort(422, 'Las prendas sin nombre no se marcan por persona.');
                }
                $columna = $this->columna($origen);
                $disponible = (int) $fila->{$columna};
                if ($disponible < $cantidad) {
                    abort(422, 'Solo hay '.$disponible.' sin nombre en ese paso.');
                }
                $revision = (int) $fila->revision + 1;
                DB::table('renglones_preparacion')->where('id', $fila->id)->update([
                    $columna => $disponible - $cantidad,
                    $this->columna($destino) => (int) $fila->{$this->columna($destino)} + $cantidad,
                    'revision' => $revision, 'updated_at' => now(),
                ]);
                $spec = $this->decodificar($fila->especificacion);
            } else {
                if ($registros === []) {
                    throw ValidationException::withMessages(['registros' => 'Elige a las personas que acabas de atender.']);
                }
                $cubiertas = DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->whereIn('registro_id', $registros)
                    ->orderBy('id')->lockForUpdate()->get();
                if ($cubiertas->count() !== count($registros)) {
                    abort(422, 'Una de las personas no tiene esta prenda asignada.');
                }
                $suma = 0;
                foreach ($cubiertas as $cubierta) {
                    if ($cubierta->estado !== $origen) {
                        abort(422, 'Una prenda elegida no está en el estado de origen.');
                    }
                    $suma += (int) $cubierta->cantidad;
                }
                if ($suma !== $cantidad) {
                    abort(422, 'La cantidad debe coincidir con las prendas de las personas elegidas.');
                }
                DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->whereIn('registro_id', $registros)->update([
                    'estado' => $destino, 'updated_at' => now(),
                ]);
                $revision = (int) $fila->revision + 1;
                DB::table('renglones_preparacion')->where('id', $fila->id)->update(['revision' => $revision, 'updated_at' => now()]);
                $spec = $this->decodificar($cubiertas->first()->especificacion) ?? $this->decodificar($fila->especificacion);
            }
            $this->exigirInvariante((int) $fila->id);
            $trabajo = $this->proyeccion((int) $fila->id, false);
            $resumen = $this->resumenAvance($cantidad, $origen, $destino, $ambito, $trabajo);
            $this->revision((int) $fila->id, $revision, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, 'confirmado', 'confirmado', $cuenta->id, $resumen, [
                'origen' => $origen, 'destino' => $destino, 'cantidad' => $cantidad, 'ambito' => $ambito, 'causa' => $causa,
            ]);

            return $this->constanciaDe((int) $fila->id, $resumen, ['trabajo' => $trabajo]) + [
                'movimiento' => [
                    'renglon_id' => $fila->id, 'actor_id' => $cuenta->id, 'responsable_id' => $fila->responsable_id,
                    'ambito' => $ambito, 'origen' => $origen, 'destino' => $destino, 'cantidad' => $cantidad,
                    'registros' => $registros === [] ? null : json_encode($registros, JSON_THROW_ON_ERROR),
                    'revision' => $revision, 'revision_especificacion' => (int) $fila->revision_especificacion,
                    'especificacion' => $spec === null ? null : json_encode($spec, JSON_THROW_ON_ERROR),
                    'causa' => $causa, 'created_at' => now(),
                ],
            ];
        });
    }

    public function aviso(User $actor, int $renglon, string $intencion, int $revision, string $texto): array
    {
        return $this->operar($actor, $intencion, 'aviso', [
            'renglon' => $renglon, 'revision' => $revision, 'texto' => trim($texto),
        ], null, $renglon, function (User $cuenta, object $fila) use ($texto): array {
            $this->exigirTrabajo($fila);
            $id = DB::table('avisos_preparacion')->insertGetId([
                'renglon_id' => $fila->id, 'texto' => trim($texto), 'origen' => 'manual', 'creado_por' => $cuenta->id,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $revision = (int) $fila->revision + 1;
            DB::table('renglones_preparacion')->where('id', $fila->id)->update(['revision' => $revision, 'updated_at' => now()]);
            $this->revision((int) $fila->id, $revision, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, 'confirmado', 'confirmado', $cuenta->id, 'Se registró un aviso manual de material.', ['aviso' => $id]);

            return $this->constanciaDe($id, 'Quedó publicado el aviso. No cambia cantidades ni existencias.', [
                'trabajo' => $this->proyeccion((int) $fila->id, false),
            ]);
        });
    }

    public function cerrarAviso(User $actor, int $renglon, int $aviso, string $intencion, int $revision): array
    {
        return $this->operar($actor, $intencion, 'cerrar-aviso', [
            'renglon' => $renglon, 'aviso' => $aviso, 'revision' => $revision,
        ], null, $renglon, function (User $cuenta, object $fila) use ($aviso): array {
            $vigente = DB::table('avisos_preparacion')->where('id', $aviso)->where('renglon_id', $fila->id)->lockForUpdate()->first();
            abort_if($vigente === null, 404);
            if ($vigente->resuelto_en === null) {
                DB::table('avisos_preparacion')->where('id', $aviso)->update(['resuelto_en' => now(), 'updated_at' => now()]);
            }
            $nueva = (int) $fila->revision + 1;
            DB::table('renglones_preparacion')->where('id', $fila->id)->update(['revision' => $nueva, 'updated_at' => now()]);
            $this->revision((int) $fila->id, $nueva, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, 'confirmado', 'confirmado', $cuenta->id, 'Se cerró el aviso. Las cantidades no cambiaron.', ['aviso' => $aviso]);

            return $this->constanciaDe($aviso, 'Se cerró el aviso. Las cantidades siguen igual.', [
                'trabajo' => $this->proyeccion((int) $fila->id, false),
            ]);
        });
    }

    /** @param array<string, mixed> $datos */
    public function capacidad(User $actor, int $renglon, string $intencion, array $datos): array
    {
        if (($datos['capacidad_id'] ?? null) !== null) {
            return $this->vincularCapacidad($actor, $renglon, $intencion, (int) $datos['revision'], (int) $datos['capacidad_id']);
        }
        $fechas = array_values(array_unique($datos['jornadas']));
        sort($fechas);

        return $this->operar($actor, $intencion, 'capacidad', [
            'renglon' => $renglon, 'revision' => (int) $datos['revision'], 'nombre' => trim($datos['nombre']),
            'unidades_por_jornada' => (int) $datos['unidades_por_jornada'], 'jornadas' => $fechas,
        ], null, $renglon, function (User $cuenta, object $fila) use ($datos, $fechas): array {
            $this->exigirVigente($this->ceremoniaDe($fila));
            $this->exigirTrabajo($fila);
            $this->exigirQueSeHaga($fila);
            $articulo = $this->articuloParaNecesidad((int) $fila->articulo_id, false);
            $ritmo = (int) $datos['unidades_por_jornada'];
            if ($ritmo < 1) {
                throw ValidationException::withMessages(['unidades_por_jornada' => 'Escribe cuántas se hacen en un día.']);
            }
            if ($fechas === []) {
                throw ValidationException::withMessages(['jornadas' => 'Agrega al menos un día de trabajo.']);
            }
            $ahora = now();
            $capacidad = DB::table('capacidades_preparacion')->insertGetId([
                'nombre' => trim($datos['nombre']), 'unidad_base' => $articulo->unidad_base,
                'unidad_normalizada' => $articulo->unidad_normalizada, 'unidades_por_jornada' => $ritmo,
                'creado_por' => $cuenta->id, 'created_at' => $ahora, 'updated_at' => $ahora,
            ]);
            foreach ($fechas as $fecha) {
                DB::table('jornadas_preparacion')->insert(['capacidad_id' => $capacidad, 'fecha' => $fecha]);
            }
            DB::table('capacidades_renglon')->updateOrInsert(
                ['renglon_id' => $fila->id],
                ['capacidad_id' => $capacidad]
            );
            $revision = (int) $fila->revision + 1;
            DB::table('renglones_preparacion')->where('id', $fila->id)->update(['revision' => $revision, 'updated_at' => $ahora]);
            $this->revision((int) $fila->id, $revision, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, 'confirmado', 'confirmado', $cuenta->id, 'Se declaró la capacidad de este trabajo.', ['capacidad' => $capacidad, 'jornadas' => $fechas]);

            return $this->constanciaDe($capacidad, 'Quedó guardado cuántas se hacen al día.', [
                'trabajo' => $this->proyeccion((int) $fila->id, false),
            ]);
        });
    }

    public function listarCapacidades(User $actor): array
    {
        $this->exigirLectura($actor);
        $this->exigirAlgunaConcesionLectura($actor->id);
        $propias = DB::table('capacidades_preparacion')->where('creado_por', $actor->id)->pluck('id');
        $vinculadas = DB::table('capacidades_renglon as vinculo')
            ->join('renglones_preparacion as renglon', 'renglon.id', '=', 'vinculo.renglon_id')
            ->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'renglon.necesidad_id')
            ->join('concesiones_taller as concesion', 'concesion.ceremonia_id', '=', 'necesidad.ceremonia_id')
            ->where('concesion.cuenta_id', $actor->id)->where('concesion.marca_vigente', 1)
            ->pluck('vinculo.capacidad_id');
        $ids = $propias->merge($vinculadas)->unique()->values();
        if ($ids->isEmpty()) {
            return ['data' => []];
        }
        $jornadas = DB::table('jornadas_preparacion')->whereIn('capacidad_id', $ids)->orderBy('fecha')->get()->groupBy('capacidad_id');

        return ['data' => DB::table('capacidades_preparacion')->whereIn('id', $ids)->orderBy('nombre')->orderBy('id')->get()
            ->map(fn ($fila) => [
                'id' => (int) $fila->id,
                'nombre' => $fila->nombre,
                'unidad' => $fila->unidad_base,
                'unidades_por_jornada' => (int) $fila->unidades_por_jornada,
                'jornadas' => collect($jornadas->get($fila->id, []))->map(fn ($jornada) => substr((string) $jornada->fecha, 0, 10))->values()->all(),
            ])->all()];
    }

    public function reconocer(User $actor, int $renglon, string $intencion, int $revision): array
    {
        return $this->operar($actor, $intencion, 'reconocer', [
            'renglon' => $renglon, 'revision' => $revision,
        ], null, $renglon, function (User $cuenta, object $fila) use ($revision): array {
            abort_unless((int) $fila->revision === $revision, 409, 'Otra persona ya actualizó este trabajo. Revisa las cantidades y vuelve a registrar.');
            $nueva = $revision + 1;
            DB::table('renglones_preparacion')->where('id', $fila->id)->update([
                'corte_origen' => json_encode($this->corte($this->ceremoniaDe($fila)), JSON_THROW_ON_ERROR),
                'revision' => $nueva, 'updated_at' => now(),
            ]);
            $this->revision((int) $fila->id, $nueva, (int) $fila->cantidad_confirmada, (int) $fila->cantidad_confirmada, (string) $fila->estado, (string) $fila->estado, $cuenta->id, 'Se revisó el cambio de origen. La cantidad confirmada no cambió.', null);

            return $this->constanciaDe((int) $fila->id, 'Quedó marcado como revisado. La cantidad de prendas sigue igual.', [
                'trabajo' => $this->proyeccion((int) $fila->id, false),
            ]);
        });
    }

    /** @param array<string, mixed> $filtros */
    public function listar(User $actor, array $filtros, bool $administracion = false): array
    {
        if ($administracion) {
            $this->exigirAdministracion($actor);
        } else {
            $this->exigirLectura($actor);
        }
        $trabajos = $this->trabajos($actor, $administracion);
        $vista = $filtros['vista'] ?? '';
        $q = $this->claves->plegar((string) ($filtros['q'] ?? ''));
        if ($q !== '') {
            $trabajos = array_values(array_filter($trabajos, function (array $trabajo) use ($q): bool {
                $texto = $this->claves->plegar(implode(' ', [
                    $trabajo['articulo'], $trabajo['referencia'], (string) $trabajo['variante'],
                    $trabajo['finalidad'], $trabajo['institucion'], $trabajo['ceremonia'],
                ]));

                return str_contains($texto, $q);
            }));
        }
        // * Cada filtro y su cantidad salen de la misma regla y de la misma búsqueda: nunca difieren.
        $conteos = $this->conteos($trabajos);
        $prendas = $this->prendas($trabajos);
        $trabajos = array_values(array_filter($trabajos, fn (array $trabajo): bool => $this->coincideVista($trabajo, $vista)));
        $pagina = max(1, (int) ($filtros['page'] ?? 1));
        $tamano = (int) config('taller.pagina');
        $total = count($trabajos);
        $ultima = max(1, (int) ceil($total / $tamano));
        $corte = array_slice($trabajos, ($pagina - 1) * $tamano, $tamano);

        return [
            'hoy' => Evento::fechaOperativa(), 'zona' => 'America/Bogota', 'generado_en' => now()->toIso8601String(),
            'current_page' => $pagina, 'last_page' => $ultima, 'total' => $total,
            'from' => $corte === [] ? null : (($pagina - 1) * $tamano) + 1,
            'to' => $corte === [] ? null : (($pagina - 1) * $tamano) + count($corte),
            'conteos' => $conteos, 'prendas' => $prendas,
            'data' => $corte,
        ];
    }

    public function detalle(User $actor, int $renglon, bool $administracion = false): array
    {
        if ($administracion) {
            $this->exigirAdministracion($actor);
        } else {
            $this->exigirLectura($actor);
            $this->visible($actor, $renglon);
        }
        $trabajo = $this->proyeccion($renglon, true);
        abort_if($trabajo === null, 404);
        $trabajo['asignaciones'] = $this->conDespachos($renglon, $trabajo['asignaciones']);
        // * Lo que ya entró al inventario o salió no puede volver a producción: la pantalla no lo ofrece.
        $ingresadas = (int) DB::table('renglones_preparacion')->where('id', $renglon)->value('ingresadas_inventario');
        $salidas = (int) DB::table('salidas_taller')->where('renglon_id', $renglon)->sum('cantidad');
        $trabajo['corregibles'] = max(0, $trabajo['saldos']['listas'] - max($ingresadas, $salidas));
        // * A cuántas se les puede poner nombre: en las de bodega, las del grupo que todavía no han salido.
        $trabajo['asignables'] = $trabajo['de_bodega']
            ? $this->sinNombrePorSalir(DB::table('renglones_preparacion')->where('id', $renglon)->first())
            : $trabajo['colectivo']['por_hacer'];

        return ['generado_en' => now()->toIso8601String(), 'data' => $trabajo];
    }

    public function historial(User $actor, int $renglon): array
    {
        $this->exigirLectura($actor);
        $this->visible($actor, $renglon);
        $filas = DB::table('movimientos_produccion as movimiento')
            ->join('users as actor', 'actor.id', '=', 'movimiento.actor_id')
            ->leftJoin('users as responsable', 'responsable.id', '=', 'movimiento.responsable_id')
            ->where('movimiento.renglon_id', $renglon)
            ->orderBy('movimiento.id')
            ->get([
                'movimiento.id', 'movimiento.ambito', 'movimiento.origen', 'movimiento.destino', 'movimiento.cantidad',
                'movimiento.revision', 'movimiento.causa', 'movimiento.created_at', 'movimiento.especificacion', 'movimiento.registros',
                'actor.name as actor', 'responsable.name as responsable',
            ]);

        $revisiones = DB::table('revisiones_preparacion as revision')
            ->join('users as actor', 'actor.id', '=', 'revision.actor_id')
            ->where('revision.renglon_id', $renglon)
            ->orderBy('revision.id')
            ->get(['revision.id', 'revision.revision', 'revision.cantidad_anterior', 'revision.cantidad_nueva', 'revision.estado_anterior',
                'revision.estado_nuevo', 'revision.causa', 'revision.detalle', 'revision.created_at', 'actor.name as actor']);
        $registrosDe = fn ($texto, ?string $clave = null): array => array_map('intval', (array) ($clave === null
            ? ($this->decodificar($texto) ?? []) : ($this->decodificar($texto)[$clave] ?? [])));
        $ids = $filas->flatMap(fn ($fila) => $registrosDe($fila->registros))
            ->merge($revisiones->flatMap(fn ($fila) => $registrosDe($fila->detalle, 'registros')))->unique()->values()->all();
        // ! Solo nombres de inscripciones de esta misma ceremonia: el trabajo ya se autorizó arriba.
        $nombres = $ids === [] ? [] : DB::table('registros as registro')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->join('necesidades_preparacion as necesidad', 'necesidad.ceremonia_id', '=', 'registro.ceremonia_id')
            ->join('renglones_preparacion as renglon', 'renglon.necesidad_id', '=', 'necesidad.id')
            ->where('renglon.id', $renglon)->whereIn('registro.id', $ids)->pluck('graduando.nombre_completo', 'registro.id')->all();
        $personas = fn (array $registros): array => array_values(array_filter(array_map(fn (int $id) => $nombres[$id] ?? null, $registros)));

        $avances = $filas->map(fn ($fila) => [
            'clave' => 'avance-'.$fila->id,
            'tipo' => 'avance',
            'id' => (int) $fila->id,
            'ambito' => $fila->ambito,
            'origen' => $fila->origen,
            'destino' => $fila->destino,
            'cantidad' => (int) $fila->cantidad,
            'revision' => (int) $fila->revision,
            'causa' => $fila->causa,
            'fecha' => Carbon::parse($fila->created_at)->timezone('America/Bogota')->toIso8601String(),
            'actor' => $fila->actor,
            'responsable' => $fila->responsable,
            'especificacion' => $this->decodificar($fila->especificacion),
            'personas' => $personas($registrosDe($fila->registros)),
        ]);
        // * Confirmaciones, correcciones de cantidad, asignaciones y cambios de características explican de dónde sale
        // * cada cantidad. Los avances ya están arriba; aquí van solo las revisiones que no mueven prendas.
        $necesidad = $revisiones
            ->filter(fn ($fila) => ! isset($this->decodificar($fila->detalle)['origen']))
            ->map(fn ($fila) => [
                'clave' => 'necesidad-'.$fila->id,
                'tipo' => 'necesidad',
                'id' => (int) $fila->id,
                'revision' => (int) $fila->revision,
                'cantidad_anterior' => $fila->cantidad_anterior === null ? null : (int) $fila->cantidad_anterior,
                'cantidad_nueva' => $fila->cantidad_nueva === null ? null : (int) $fila->cantidad_nueva,
                'estado_anterior' => $fila->estado_anterior,
                'estado_nuevo' => $fila->estado_nuevo,
                'causa' => $fila->causa,
                'asignadas' => isset($this->decodificar($fila->detalle)['registros']) ? (int) ($this->decodificar($fila->detalle)['cantidad'] ?? 0) : null,
                'personas' => $personas($registrosDe($fila->detalle, 'registros')),
                'fecha' => Carbon::parse($fila->created_at)->timezone('America/Bogota')->toIso8601String(),
                'actor' => $fila->actor,
            ]);

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => $avances->concat($necesidad)->sortBy([['revision', 'asc'], ['tipo', 'desc']])->values()->all(),
        ];
    }

    public function constancia(User $actor, string $intencion): array
    {
        $this->exigirLectura($actor);
        $cuenta = User::query()->whereKey($actor->id)->first();
        abort_if($cuenta === null || ! $cuenta->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
        $fila = DB::table('operaciones_taller')->where('actor_id', $cuenta->id)->where('intencion', $intencion)->first();
        abort_if($fila === null, 404);
        if ($fila->ceremonia_id !== null) {
            $this->exigirConcesionLectura($cuenta->id, (int) $fila->ceremonia_id);
        } elseif ($fila->ubicacion_id === null) {
            $this->exigirAlgunaConcesionLectura($cuenta->id);
        }
        // * Las operaciones de inventario también exigen que la ubicación siga autorizada.
        if ($fila->ubicacion_id !== null) {
            abort_if(DB::table('concesiones_ubicacion_taller')->where('cuenta_id', $cuenta->id)->where('ubicacion_id', $fila->ubicacion_id)
                ->where('marca_vigente', 1)->where('vigente_desde', '<=', now())->doesntExist(), 404);
        }
        $constancia = json_decode($fila->constancia, true, 512, JSON_THROW_ON_ERROR);
        $constancia['recuperada'] = true;
        $constancia['constancia'] = (int) $fila->id;

        return $constancia;
    }

    public function necesidades(User $actor, int $ceremonia): array
    {
        $this->exigirLectura($actor);
        $this->exigirConcesionLectura($actor->id, $ceremonia);
        $filas = $this->consultaBase(false)->where('ceremonia.id', $ceremonia)->orderBy('renglon.id')->get();
        // * Se consulta una vez para toda la ceremonia: hacerlo por renglón multiplicaba las consultas con cada fila.
        $ids = $filas->pluck('id')->map(fn ($id) => (int) $id)->all();
        $cubiertas = $this->cubiertas($ids);
        $avisos = $this->avisos($ids);
        $recursos = $this->recursosDe($ids);
        $estimaciones = $this->estimaciones($filas->all());

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => $filas->map(fn ($fila) => $this->proyectarFila($fila, $cubiertas, $avisos, $estimaciones[(int) $fila->id], false, $recursos[(int) $fila->id] ?? null))->all(),
        ];
    }

    public function responsables(User $actor, int $ceremonia): array
    {
        $this->exigirLectura($actor);
        $this->exigirConcesionLectura($actor->id, $ceremonia);
        $filas = DB::table('concesiones_taller as concesion')
            ->join('users as cuenta', 'cuenta.id', '=', 'concesion.cuenta_id')
            ->join('rol_user', 'rol_user.user_id', '=', 'cuenta.id')
            ->join('roles', 'roles.id', '=', 'rol_user.rol_id')
            ->where('concesion.ceremonia_id', $ceremonia)
            ->where('concesion.marca_vigente', 1)
            ->where('cuenta.activa', true)
            ->where('roles.codigo', 'inventario')
            ->orderBy('cuenta.name')->orderBy('cuenta.id')
            ->distinct()
            ->get(['cuenta.id', 'cuenta.name']);

        return ['data' => $filas->map(fn ($fila) => ['id' => (int) $fila->id, 'nombre' => $fila->name])->all()];
    }

    public function preparacionDeInscrito(User $actor, int $ceremonia, int $registro): array
    {
        $this->exigirLectura($actor);
        $this->exigirConcesionLectura($actor->id, $ceremonia);
        $fila = DB::table('registros as registro')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->where('registro.ceremonia_id', $ceremonia)->where('registro.id', $registro)
            ->first(['registro.id', 'registro.programa_academico', 'registro.origen_operativo', 'registro.revision_operativa', 'registro.created_at', 'graduando.nombre_completo']);
        abort_if($fila === null, 404);
        $coincidencia = $this->coincidencia($fila, $this->coincidencias($ceremonia));
        $provisional = $fila->origen_operativo === 'provisional' && $fila->revision_operativa !== 'resuelta';
        $prendas = [];
        if ($coincidencia !== 'indistinguible' && ! $provisional) {
            $prendas = DB::table('cubiertas_preparacion as cubierta')
                ->join('renglones_preparacion as renglon', 'renglon.id', '=', 'cubierta.renglon_id')
                ->join('articulos_taller as articulo', 'articulo.id', '=', 'renglon.articulo_id')
                ->where('cubierta.registro_id', $registro)
                ->orderBy('articulo.nombre')->orderBy('cubierta.id')
                ->get(['cubierta.id', 'cubierta.cantidad', 'cubierta.estado', 'cubierta.especificacion', 'articulo.nombre', 'articulo.referencia', 'articulo.variante', 'renglon.especificacion as especificacion_colectiva', 'renglon.id as renglon_id', 'renglon.plazo_preparacion', 'articulo.modalidad', 'articulo.reutilizable'])
                ->map(fn ($prenda) => [
                    'id' => (int) $prenda->id,
                    'renglon_id' => (int) $prenda->renglon_id,
                    'plazo' => $prenda->plazo_preparacion === null ? null : substr((string) $prenda->plazo_preparacion, 0, 10),
                    'se_presta' => $prenda->modalidad === 'reutilizable' || (bool) $prenda->reutilizable,
                    'de_bodega' => self::saleDeBodega($prenda->modalidad),
                    'articulo' => $prenda->nombre,
                    'referencia' => $prenda->referencia,
                    'variante' => $prenda->variante,
                    'cantidad' => (int) $prenda->cantidad,
                    'estado' => $prenda->estado,
                    'especificacion' => $this->decodificar($prenda->especificacion) ?? $this->decodificar($prenda->especificacion_colectiva),
                ])->all();
            $prendas = $this->conSalidasDe($registro, $prendas);
        }

        return ['generado_en' => now()->toIso8601String(), 'data' => [
            'inscrito_en' => $fila->created_at === null ? null : Carbon::parse($fila->created_at)->timezone('America/Bogota')->toDateString(),
            'nombre' => $fila->nombre_completo,
            'programa' => $fila->programa_academico,
            'clasificacion' => $provisional ? 'provisional' : 'efectivo',
            'coincidencia' => $coincidencia,
            'prendas' => $prendas,
            'aviso' => $coincidencia === 'indistinguible'
                ? 'Hay otra inscripción con el mismo nombre y el mismo programa. No se puede confirmar a cuál persona corresponde una prenda.'
                : ($provisional ? 'Esta inscripción es provisional. No confirma una prenda individual.' : null),
        ]];
    }

    /**
     * Lo que muestra Hoy: cifras de las ceremonias vigentes, lo que quedó de las que ya pasaron y las tareas.
     * Hoy, Producción, la ficha y Administración suman con la misma regla: `prendas`.
     *
     * @param  list<array<string, mixed>>  $custodias  Préstamos por recibir ya autorizados por ubicación.
     * @param  null|callable(list<int>): array<int, array{entregables: int, sin_contar: int}>  $salidas  Lo que la bodega permite entregar por trabajo.
     * @return array<string, mixed>
     */
    public function resumen(User $actor, array $custodias = [], ?callable $salidas = null): array
    {
        $trabajos = $this->trabajos($actor, false);
        $conteos = $this->conteos($trabajos);
        $prendas = $this->prendas($trabajos);

        return [
            'pendientes' => $prendas['por_hacer'] + $prendas['en_elaboracion'], 'listas' => $prendas['listas'],
            'revisiones' => $conteos['revision'], 'con_riesgo' => $conteos['riesgo'], 'sin_estimacion' => $conteos['sin_estimacion'],
            'prendas' => $prendas,
            'por_ceremonia' => $this->porCeremonia($trabajos),
            'pasadas' => $this->pasadas($trabajos),
            'tareas' => $this->tareas($actor, $trabajos, $custodias, $salidas === null ? [] : $salidas(array_column($trabajos, 'id'))),
        ];
    }

    /** Una prenda cuenta si su ceremonia está vigente y no es material que se gasta. @param array<string, mixed> $trabajo */
    private function cuenta(array $trabajo): bool
    {
        return $trabajo['situacion'] === 'vigente' && $trabajo['modalidad'] !== 'consumible';
    }

    /**
     * Sin empezar + empezadas + terminadas = las que se hacen en Taller. Con las que ya vienen hechas suman el total.
     *
     * @param  list<array<string, mixed>>  $trabajos
     * @return array<string, int>
     */
    private function prendas(array $trabajos): array
    {
        $suma = ['total' => 0, 'por_hacer' => 0, 'en_elaboracion' => 0, 'listas' => 0, 'se_hacen' => 0, 'ya_hechas' => 0];
        foreach ($trabajos as $trabajo) {
            if (! $this->cuenta($trabajo)) {
                continue;
            }
            $total = (int) $trabajo['saldos']['confirmadas'];
            $suma['total'] += $total;
            foreach (['por_hacer', 'en_elaboracion', 'listas'] as $estado) {
                $suma[$estado] += $trabajo['saldos'][$estado];
            }
            $suma[in_array($trabajo['modalidad'], ['elaborado', 'personalizado'], true) ? 'se_hacen' : 'ya_hechas'] += $total;
        }

        return $suma;
    }

    /** @param list<array<string, mixed>> $trabajos @return array<string, int> */
    private function conteos(array $trabajos): array
    {
        $conteos = [];
        foreach (self::VISTAS as $vista) {
            $conteos[$vista === '' ? 'todo' : $vista] = count(array_filter($trabajos, fn (array $trabajo): bool => $this->coincideVista($trabajo, $vista)));
        }

        return $conteos;
    }

    /** @param list<array<string, mixed>> $trabajos @return list<array<string, mixed>> */
    private function porCeremonia(array $trabajos): array
    {
        return collect($trabajos)->filter(fn (array $trabajo) => $this->cuenta($trabajo))->groupBy('ceremonia_id')
            ->map(fn ($grupo) => [
                'id' => $grupo[0]['ceremonia_id'], 'nombre' => $grupo[0]['ceremonia'], 'institucion' => $grupo[0]['institucion'],
                'fecha' => $grupo[0]['fecha_ceremonia'],
            ] + $this->prendas($grupo->all()))
            ->sortBy([['fecha', 'asc'], ['id', 'asc']])->values()->all();
    }

    /** Lo que quedó sin terminar en ceremonias ya realizadas. No suma en las cifras: se avisa aparte. @param list<array<string, mixed>> $trabajos */
    private function pasadas(array $trabajos): array
    {
        $quedaron = collect($trabajos)->filter(fn (array $trabajo) => $trabajo['situacion'] === 'realizada'
            && $trabajo['modalidad'] !== 'consumible' && $trabajo['saldos']['pendientes'] > 0);

        return [
            'prendas' => (int) $quedaron->sum('saldos.pendientes'),
            'ceremonias' => $quedaron->groupBy('ceremonia_id')->map(fn ($grupo) => [
                'id' => $grupo[0]['ceremonia_id'], 'nombre' => $grupo[0]['ceremonia'], 'institucion' => $grupo[0]['institucion'],
                'fecha' => $grupo[0]['fecha_ceremonia'], 'prendas' => (int) $grupo->sum('saldos.pendientes'),
                'trabajos' => $grupo->map(fn (array $trabajo) => [
                    'id' => $trabajo['id'], 'articulo' => $this->nombreDe($trabajo), 'finalidad' => $trabajo['finalidad'],
                    'pendientes' => $trabajo['saldos']['pendientes'], 'confirmadas' => (int) $trabajo['saldos']['confirmadas'],
                ])->values()->all(),
            ])->sortByDesc('fecha')->values()->all(),
        ];
    }

    /**
     * Qué hacer ahora. Cada tarea dice el paso exacto que sigue y lleva solo a formularios que hoy se pueden enviar.
     *
     * @param  list<array<string, mixed>>  $trabajos
     * @param  list<array<string, mixed>>  $custodias
     * @param  array<int, array{entregables: int, sin_contar: int}>  $bodega
     * @return list<array<string, mixed>>
     */
    private function tareas(User $actor, array $trabajos, array $custodias, array $bodega): array
    {
        $hoy = Evento::fechaOperativa();
        $ids = array_column($trabajos, 'id');
        $salidas = $ids === [] ? collect() : DB::table('salidas_taller')->whereIn('renglon_id', $ids)
            ->groupBy('renglon_id')->selectRaw('renglon_id, SUM(cantidad) as total')->pluck('total', 'renglon_id');
        $tareas = [];
        foreach ($trabajos as $trabajo) {
            $vigente = $trabajo['situacion'] === 'vigente';
            $fecha = $trabajo['plazo'] ?? $trabajo['fecha_ceremonia'];
            $base = [
                'renglon_id' => $trabajo['id'], 'ceremonia_id' => $trabajo['ceremonia_id'], 'custodia_id' => null, 'ubicacion_id' => null,
                'articulo' => $this->nombreDe($trabajo), 'finalidad' => $trabajo['finalidad'], 'ceremonia' => $trabajo['ceremonia'],
                'institucion' => $trabajo['institucion'], 'persona' => null, 'se_hace' => in_array($trabajo['modalidad'], ['elaborado', 'personalizado'], true),
                'por_hacer' => $trabajo['saldos']['por_hacer'], 'en_elaboracion' => $trabajo['saldos']['en_elaboracion'],
                'fecha' => $fecha, 'fecha_tipo' => $trabajo['plazo'] === null ? 'ceremonia' : 'plazo', 'motivo' => null,
            ];
            // * Una ceremonia cancelada no suma en ninguna cifra, pero quien la estaba preparando debe enterarse.
            if ($trabajo['cambios'] !== [] && ($vigente || ($trabajo['situacion'] === 'cancelada' && $trabajo['por_reconocer']))) {
                $tareas[] = ['tipo' => 'revisar', 'paso' => 'cambio', 'cantidad' => count($trabajo['cambios']), 'urgente' => true, 'motivo' => $trabajo['cambios'][0]['que']] + $base;
            }
            if (! $vigente || $trabajo['modalidad'] === 'consumible') {
                continue;
            }
            $pendientes = $trabajo['saldos']['pendientes'];
            if ($pendientes > 0) {
                $tareas[] = ['tipo' => 'terminar', 'paso' => $trabajo['saldos']['en_elaboracion'] > 0 ? 'terminar' : 'empezar', 'cantidad' => $pendientes,
                    'urgente' => $fecha <= $hoy || ($trabajo['estimacion']['riesgo_jornadas'] ?? 0) > 0] + $base;
            }
            // * De lo que se hace sale lo terminado; lo que ya viene hecho sale directo de la bodega.
            $porSalir = ($trabajo['de_bodega'] ? (int) $trabajo['saldos']['confirmadas'] : $trabajo['saldos']['listas']) - (int) ($salidas[$trabajo['id']] ?? 0);
            if ($porSalir <= 0 || ! isset($bodega[$trabajo['id']]) || $this->claves->plegar((string) $trabajo['unidad']) !== 'pieza') {
                continue;
            }
            // * Una sola tarea por prenda: entregar. Si todavía no se puede, dice qué falta: contar o reunir las que faltan.
            [$paso, $cantidad] = match (true) {
                $bodega[$trabajo['id']]['entregables'] > 0 => ['entregar', min($porSalir, $bodega[$trabajo['id']]['entregables'])],
                $bodega[$trabajo['id']]['sin_contar'] > 0 => ['contar', $porSalir],
                default => ['faltan', $porSalir],
            };
            $tareas[] = ['tipo' => 'entregar', 'paso' => $paso, 'cantidad' => $cantidad, 'fecha' => $trabajo['fecha_ceremonia'], 'fecha_tipo' => 'ceremonia',
                'urgente' => $trabajo['fecha_ceremonia'] <= $hoy, 'se_presta' => $trabajo['se_presta']] + $base;
        }
        foreach ($this->porDecidir($actor, $hoy) as $fila) {
            $tareas[] = [
                'tipo' => 'revisar', 'paso' => 'decidir', 'cantidad' => 1, 'urgente' => false, 'renglon_id' => (int) $fila->id, 'ceremonia_id' => (int) $fila->ceremonia_id,
                'custodia_id' => null, 'ubicacion_id' => null, 'articulo' => trim($fila->articulo.' '.$fila->variante) ?: $fila->finalidad, 'finalidad' => $fila->finalidad,
                'ceremonia' => $fila->ceremonia, 'institucion' => $fila->institucion, 'persona' => null, 'se_hace' => false, 'por_hacer' => 0, 'en_elaboracion' => 0,
                'fecha' => substr((string) $fila->fecha, 0, 10), 'fecha_tipo' => 'ceremonia', 'motivo' => 'Falta decidir si se necesita y cuántas.',
            ];
        }
        foreach ($custodias as $custodia) {
            $tareas[] = [
                'tipo' => 'recibir', 'paso' => 'recibir', 'cantidad' => $custodia['pendientes'], 'urgente' => false, 'renglon_id' => null, 'ceremonia_id' => $custodia['ceremonia_id'],
                'custodia_id' => $custodia['id'], 'ubicacion_id' => $custodia['ubicacion_id'], 'articulo' => $custodia['articulo'], 'finalidad' => $custodia['necesidad'],
                'ceremonia' => $custodia['ceremonia'], 'institucion' => '', 'persona' => $custodia['persona'], 'se_hace' => false, 'por_hacer' => 0, 'en_elaboracion' => 0,
                'fecha' => substr((string) $custodia['desde'], 0, 10), 'fecha_tipo' => 'desde', 'motivo' => null,
            ];
        }

        return collect($tareas)->map(fn (array $tarea) => ['clave' => $tarea['tipo'].'-'.$tarea['paso'].'-'.($tarea['custodia_id'] ?? $tarea['renglon_id'])] + $tarea + ['se_presta' => false])
            ->sortBy([['urgente', 'desc'], ['fecha', 'asc'], ['clave', 'asc']])->values()->all();
    }

    /** Prendas anotadas sin decidir, solo de ceremonias vigentes concedidas. */
    private function porDecidir(User $actor, string $hoy)
    {
        return $this->concedidas($this->consultaBase(false), $actor)->where('renglon.estado', 'por_definir')
            ->whereNull('evento.cancelado_en')->where('evento.fecha', '>=', $hoy)->orderBy('evento.fecha')->orderBy('renglon.id')->get();
    }

    /** @param array<string, mixed> $trabajo */
    private function nombreDe(array $trabajo): string
    {
        return trim($trabajo['articulo'].' '.$trabajo['variante']) ?: $trabajo['finalidad'];
    }

    /** Añade a cada prenda de una persona lo que salió y volvió a su nombre. @param list<array<string, mixed>> $prendas */
    private function conSalidasDe(int $registro, array $prendas): array
    {
        $salidas = DB::table('salidas_taller')->where('registro_id', $registro)->groupBy('renglon_id', 'tipo')
            ->selectRaw('renglon_id, tipo, SUM(cantidad) as total, MAX(created_at) as ultima')->get();
        $devueltas = DB::table('custodias_taller')->where('registro_id', $registro)->groupBy('renglon_id')
            ->selectRaw('renglon_id, SUM(devueltas_aptas + devueltas_danadas + devueltas_inspeccion) as total')->pluck('total', 'renglon_id');

        return array_map(function (array $prenda) use ($salidas, $devueltas): array {
            $propias = $salidas->where('renglon_id', $prenda['renglon_id']);
            $ultima = $propias->max('ultima');

            return $prenda + [
                'entregadas' => (int) $propias->where('tipo', 'entrega')->sum('total'),
                'prestadas' => (int) $propias->where('tipo', 'prestamo')->sum('total'),
                'devueltas' => (int) ($devueltas[$prenda['renglon_id']] ?? 0),
                'salida_en' => $ultima === null ? null : Carbon::parse($ultima)->timezone('America/Bogota')->toDateString(),
            ];
        }, $prendas);
    }

    /**
     * Lo que Taller tiene entre manos para un evento, para que Administración lo sepa antes de cambiarlo o cancelarlo.
     * Solo informa: no bloquea ninguna operación.
     *
     * @return array<string, mixed>
     */
    public function trabajoDeEvento(User $actor, int $evento): array
    {
        $this->exigirAdministracion($actor);
        abort_if(DB::table('eventos')->where('id', $evento)->doesntExist(), 404);
        $filas = $this->consultaBase(true)->where('evento.id', $evento)->get();
        $cubiertas = $this->cubiertas($filas->pluck('id')->map(fn ($id) => (int) $id)->all());
        $saldos = $filas->map(fn ($fila) => $this->proyectarFila($fila, $cubiertas, [], [], false)['saldos']);
        $yaHechas = $filas->filter(fn ($fila) => self::saleDeBodega($fila->modalidad))->sum('cantidad_confirmada');
        $ceremonias = DB::table('ceremonias')->where('evento_id', $evento)->pluck('id');

        return [
            'generado_en' => now()->toIso8601String(),
            'data' => [
                'trabajos' => $filas->count(),
                'por_hacer' => (int) $saldos->sum('por_hacer'),
                'en_elaboracion' => (int) $saldos->sum('en_elaboracion'),
                'listas' => (int) $saldos->sum('listas'),
                'ya_hechas' => (int) $yaHechas,
                'apartadas' => (int) DB::table('apartados_taller')->whereIn('ceremonia_id', $ceremonias)->sum('pendientes'),
                'prestadas' => (int) DB::table('custodias_taller')->whereIn('ceremonia_id', $ceremonias)
                    ->selectRaw('COALESCE(SUM(prestadas - devueltas_aptas - devueltas_danadas - devueltas_inspeccion), 0) as total')->value('total'),
            ],
        ];
    }

    /** @param list<object> $filas @return array<int, array<string, mixed>> */
    public function estimaciones(array $filas): array
    {
        $ids = array_map(fn ($fila) => (int) $fila->id, $filas);
        $vinculos = $ids === [] ? collect() : DB::table('capacidades_renglon')->whereIn('renglon_id', $ids)->get()->keyBy('renglon_id');
        $capacidadIds = $vinculos->pluck('capacidad_id')->unique()->values()->all();
        $pares = $capacidadIds === [] ? collect() : DB::table('renglones_preparacion as renglon')
            ->join('capacidades_renglon as vinculo', 'vinculo.renglon_id', '=', 'renglon.id')
            ->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'renglon.necesidad_id')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'necesidad.ceremonia_id')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('articulos_taller as articulo', 'articulo.id', '=', 'renglon.articulo_id')
            ->whereIn('vinculo.capacidad_id', $capacidadIds)
            ->whereNotIn('articulo.modalidad', self::DE_BODEGA)
            ->where('renglon.estado', 'confirmado')
            ->whereNull('evento.cancelado_en')
            ->get([
                'renglon.id', 'renglon.cantidad_confirmada', 'renglon.colectivo_listas', 'renglon.plazo_preparacion',
                'vinculo.capacidad_id', 'evento.fecha', 'articulo.unidad_normalizada',
            ]);
        $listasIndividuales = $this->sumarEstado($pares->pluck('id')->map(fn ($id) => (int) $id)->all(), 'lista');
        $capacidades = $capacidadIds === [] ? collect() : DB::table('capacidades_preparacion')->whereIn('id', $capacidadIds)->get()->keyBy('id');
        $jornadas = $capacidadIds === [] ? collect() : DB::table('jornadas_preparacion')->whereIn('capacidad_id', $capacidadIds)->orderBy('fecha')->orderBy('id')->get()->groupBy('capacidad_id');
        $hoy = Evento::fechaOperativa();
        $candidatos = [];
        foreach ($pares as $par) {
            $listas = (int) $par->colectivo_listas + (int) ($listasIndividuales[(int) $par->id] ?? 0);
            $candidatos[] = [
                'id' => (int) $par->id,
                'plazo' => $par->plazo_preparacion === null ? null : substr((string) $par->plazo_preparacion, 0, 10),
                'fecha' => substr((string) $par->fecha, 0, 10),
                'pendientes' => (int) $par->cantidad_confirmada - $listas,
                'unidad' => $par->unidad_normalizada,
                'capacidad_id' => (int) $par->capacidad_id,
            ];
        }
        $asignadas = $this->repartir($candidatos, $capacidades, $jornadas, $hoy);
        $salida = [];
        foreach ($filas as $fila) {
            $salida[(int) $fila->id] = $this->textoEstimacion($fila, $vinculos->get($fila->id), $capacidades, $asignadas[(int) $fila->id] ?? null, $hoy);
        }

        return $salida;
    }

    /** @param callable(User, object): array<string, mixed> $aplicar */
    private function operar(User $actor, string $intencion, string $accion, array $canonico, ?int $ceremonia, ?int $renglon, callable $aplicar): array
    {
        if (! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $intencion)) {
            abort(422, 'La operación no tiene un identificador válido.');
        }
        $huella = hash('sha256', json_encode([$accion, $canonico], JSON_THROW_ON_ERROR));

        return $this->reintentar(function () use ($actor, $intencion, $accion, $huella, $canonico, $ceremonia, $renglon, $aplicar): array {
            return DB::transaction(function () use ($actor, $intencion, $accion, $huella, $canonico, $ceremonia, $renglon, $aplicar): array {
                $cuenta = User::query()->whereKey($actor->id)->lockForUpdate()->first();
                abort_if($cuenta === null || ! $cuenta->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
                $fila = null;
                $ceremoniaId = $ceremonia;
                if ($renglon !== null) {
                    $fila = DB::table('renglones_preparacion')->where('id', $renglon)->lockForUpdate()->first();
                    abort_if($fila === null, 404);
                    $ceremoniaId = $this->ceremoniaDe($fila);
                    $this->exigirConcesion($cuenta->id, $ceremoniaId);
                } elseif ($ceremoniaId !== null) {
                    $this->exigirConcesion($cuenta->id, $ceremoniaId);
                }
                $previa = DB::table('operaciones_taller')->where('actor_id', $cuenta->id)->where('intencion', $intencion)->lockForUpdate()->first();
                if ($previa !== null) {
                    abort_unless(hash_equals($previa->huella, $huella), 409, 'Esta operación ya se usó con otros datos.');
                    $constancia = json_decode($previa->constancia, true, 512, JSON_THROW_ON_ERROR);
                    $constancia['recuperada'] = true;
                    $constancia['constancia'] = (int) $previa->id;

                    return $constancia;
                }
                if ($fila !== null && isset($canonico['revision']) && (int) $fila->revision !== (int) $canonico['revision']) {
                    abort(409, 'Otra persona ya actualizó este trabajo. Revisa las cantidades y vuelve a registrar.');
                }
                $resultado = $aplicar($cuenta, $fila);
                $movimiento = $resultado['movimiento'] ?? null;
                unset($resultado['movimiento']);
                $resultado['recuperada'] = false;
                $resultado['intencion'] = $intencion;
                $id = DB::table('operaciones_taller')->insertGetId([
                    'actor_id' => $cuenta->id, 'intencion' => $intencion, 'accion' => $accion, 'huella' => $huella,
                    'ceremonia_id' => $ceremoniaId, 'renglon_id' => $fila?->id,
                    'constancia' => json_encode($resultado, JSON_THROW_ON_ERROR), 'created_at' => now(),
                ]);
                $resultado['constancia'] = $id;
                DB::table('operaciones_taller')->where('id', $id)->update(['constancia' => json_encode($resultado, JSON_THROW_ON_ERROR)]);
                if (is_array($movimiento)) {
                    $movimiento['operacion_id'] = $id;
                    DB::table('movimientos_produccion')->insert($movimiento);
                }

                return $resultado;
            });
        });
    }

    /** @param array<string, mixed> $resultado */
    private function constanciaDe(int $referencia, string $resumen, array $extra): array
    {
        return ['referencia' => $referencia, 'resumen' => $resumen] + $extra;
    }

    private function reintentar(callable $operacion): mixed
    {
        // * Dos personas registrando a la vez pueden chocar más de una vez seguida. Cada intento es una transacción completa.
        for ($intento = 1; ; $intento++) {
            try {
                return $operacion();
            } catch (QueryException $error) {
                $mensaje = $error->getMessage();
                $choque = str_contains($mensaje, '1213') || str_contains($mensaje, 'Deadlock') || str_contains($mensaje, 'operaciones_taller_intencion');
                if (! $choque || $intento === 4) {
                    throw $error;
                }
                usleep(random_int(10, 40) * 1000 * $intento);
            }
        }
    }

    private function exigirLectura(User $actor): void
    {
        abort_unless($actor->puedeOperarTaller(), 403, 'Tu cuenta no tiene acceso a Taller.');
    }

    private function exigirAdministracion(User $actor): void
    {
        abort_unless($actor->activa && in_array('administrador', $actor->codigosDeAcceso(), true), 403, 'Tu cuenta no puede supervisar Taller.');
    }

    private function exigirConcesion(int $cuenta, int $ceremonia): void
    {
        abort_if($this->concesion($cuenta, $ceremonia, true) === null, 404);
    }

    private function exigirConcesionLectura(int $cuenta, int $ceremonia): void
    {
        abort_if($this->concesion($cuenta, $ceremonia, false) === null, 404);
    }

    private function exigirAlgunaConcesion(int $cuenta): void
    {
        abort_if($this->algunaConcesion($cuenta, true) === null, 403, 'Tu cuenta no tiene una ceremonia autorizada.');
    }

    private function exigirAlgunaConcesionLectura(int $cuenta): void
    {
        abort_if($this->algunaConcesion($cuenta, false) === null, 403, 'Tu cuenta no tiene una ceremonia autorizada.');
    }

    private function concesion(int $cuenta, int $ceremonia, bool $bloquear): ?object
    {
        $consulta = DB::table('concesiones_taller')
            ->where('cuenta_id', $cuenta)->where('ceremonia_id', $ceremonia)->where('marca_vigente', 1)
            ->where('vigente_desde', '<=', now())
            ->where(fn ($vigencia) => $vigencia->whereNull('vigente_hasta')->orWhere('vigente_hasta', '>', now()))
            ->orderBy('id');
        if ($bloquear) {
            $consulta->lockForUpdate();
        }

        return $consulta->first();
    }

    private function algunaConcesion(int $cuenta, bool $bloquear): ?object
    {
        $consulta = DB::table('concesiones_taller')->where('cuenta_id', $cuenta)->where('marca_vigente', 1)
            ->where('vigente_desde', '<=', now())
            ->where(fn ($vigencia) => $vigencia->whereNull('vigente_hasta')->orWhere('vigente_hasta', '>', now()))
            ->orderBy('id');
        if ($bloquear) {
            $consulta->lockForUpdate();
        }

        return $consulta->first();
    }

    private function visible(User $actor, int $renglon): void
    {
        $ceremonia = DB::table('renglones_preparacion as renglon')
            ->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'renglon.necesidad_id')
            ->where('renglon.id', $renglon)->value('necesidad.ceremonia_id');
        abort_if($ceremonia === null, 404);
        $this->exigirConcesionLectura($actor->id, (int) $ceremonia);
    }

    /** @return list<array<string, mixed>> */
    private function trabajos(User $actor, bool $administracion): array
    {
        $consulta = $this->consultaBase(true);
        if (! $administracion) {
            $this->concedidas($consulta, $actor);
        }
        $filas = $consulta->orderByRaw('renglon.plazo_preparacion is null')->orderBy('renglon.plazo_preparacion')
            ->orderBy('evento.fecha')->orderBy('renglon.id')->get();
        $ids = $filas->pluck('id')->map(fn ($id) => (int) $id)->all();
        $cubiertas = $this->cubiertas($ids);
        $avisos = $this->avisos($ids);
        $recursos = $this->recursosDe($ids);
        $estimaciones = $this->estimaciones($filas->all());

        // * Primero lo que tiene unidades pendientes; dentro de cada grupo se conserva el orden por plazo.
        return $filas->map(fn ($fila) => $this->proyectarFila($fila, $cubiertas, $avisos, $estimaciones[(int) $fila->id], false, $recursos[(int) $fila->id] ?? null))
            ->sortBy(fn (array $trabajo): int => $trabajo['saldos']['pendientes'] > 0 && $trabajo['situacion'] === 'vigente' ? 0 : 1)->values()->all();
    }

    private function concedidas($consulta, User $actor)
    {
        return $consulta->whereExists(function ($concesion) use ($actor): void {
            $concesion->selectRaw('1')->from('concesiones_taller as concesion')
                ->whereColumn('concesion.ceremonia_id', 'ceremonia.id')
                ->where('concesion.cuenta_id', $actor->id)
                ->where('concesion.marca_vigente', 1)
                ->where('concesion.vigente_desde', '<=', now())
                ->where(fn ($vigencia) => $vigencia->whereNull('concesion.vigente_hasta')->orWhere('concesion.vigente_hasta', '>', now()));
        });
    }

    /** @return array<string, mixed>|null */
    private function proyeccion(int $renglon, bool $conPersonas): ?array
    {
        $fila = $this->consultaBase(false)->where('renglon.id', $renglon)->first();
        if ($fila === null) {
            return null;
        }
        $cubiertas = $this->cubiertas([(int) $fila->id]);
        $estimaciones = $this->estimaciones([$fila]);

        $recursos = $this->recursosDe([(int) $fila->id]);

        return $this->proyectarFila($fila, $cubiertas, $this->avisos([(int) $fila->id]), $estimaciones[(int) $fila->id], $conPersonas, $recursos[(int) $fila->id] ?? null);
    }

    private function consultaBase(bool $soloConfirmados)
    {
        $consulta = DB::table('renglones_preparacion as renglon')
            ->join('necesidades_preparacion as necesidad', 'necesidad.id', '=', 'renglon.necesidad_id')
            ->join('ceremonias as ceremonia', 'ceremonia.id', '=', 'necesidad.ceremonia_id')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->join('instituciones as institucion', 'institucion.id', '=', 'evento.institucion_id')
            ->leftJoin('articulos_taller as articulo', 'articulo.id', '=', 'renglon.articulo_id')
            ->leftJoin('users as responsable', 'responsable.id', '=', 'renglon.responsable_id')
            ->select([
                'renglon.*', 'ceremonia.id as ceremonia_id', 'ceremonia.nombre as ceremonia', 'ceremonia.graduandos_previstos',
                'evento.fecha', 'evento.cancelado_en', 'institucion.nombre as institucion',
                'articulo.nombre as articulo', 'articulo.referencia', 'articulo.variante', 'articulo.unidad_base', 'articulo.modalidad', 'articulo.reutilizable',
                'articulo.unidad_normalizada', 'articulo.campos_especificacion', 'articulo.activo as articulo_activo', 'responsable.name as responsable',
            ])
            ->selectSub($this->conteo('efectivos'), 'inscritos_efectivos')
            ->selectSub($this->conteo('provisionales'), 'inscripciones_provisionales');
        if ($soloConfirmados) {
            $consulta->where('renglon.estado', 'confirmado');
        }

        return $consulta;
    }

    private function conteo(string $tipo)
    {
        $consulta = DB::table('registros')->whereColumn('registros.ceremonia_id', 'ceremonia.id');
        if ($tipo === 'efectivos') {
            $consulta->where(fn ($efectivos) => $efectivos->where('origen_operativo', '!=', 'provisional')->orWhere('revision_operativa', 'resuelta'));
        } else {
            $consulta->where('origen_operativo', 'provisional')
                ->where(fn ($pendientes) => $pendientes->whereNull('revision_operativa')->orWhere('revision_operativa', '!=', 'resuelta'));
        }

        return $consulta->selectRaw('count(*)');
    }

    /** @param list<int> $ids @return array<int, array<string, mixed>> */
    private function recursosDe(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $vinculos = DB::table('capacidades_renglon')->whereIn('renglon_id', $ids)->get()->keyBy('renglon_id');
        if ($vinculos->isEmpty()) {
            return [];
        }
        $capacidades = DB::table('capacidades_preparacion')->whereIn('id', $vinculos->pluck('capacidad_id'))->get()->keyBy('id');
        $jornadas = DB::table('jornadas_preparacion')->whereIn('capacidad_id', $capacidades->keys())->orderBy('fecha')->get()->groupBy('capacidad_id');
        $salida = [];
        foreach ($vinculos as $renglon => $vinculo) {
            $recurso = $capacidades->get($vinculo->capacidad_id);
            if ($recurso === null) {
                continue;
            }
            $salida[(int) $renglon] = [
                'id' => (int) $recurso->id, 'nombre' => $recurso->nombre, 'unidad' => $recurso->unidad_base,
                'unidades_por_jornada' => (int) $recurso->unidades_por_jornada,
                'jornadas' => collect($jornadas->get($recurso->id, []))->map(fn ($jornada) => substr((string) $jornada->fecha, 0, 10))->values()->all(),
            ];
        }

        return $salida;
    }

    /** @param list<int> $ids @return array<int, list<object>> */
    private function cubiertas(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $grupos = [];
        $filas = DB::table('cubiertas_preparacion as cubierta')
            ->join('registros as registro', 'registro.id', '=', 'cubierta.registro_id')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->whereIn('cubierta.renglon_id', $ids)
            ->orderBy('graduando.nombre_completo')->orderBy('cubierta.id')
            ->get(['cubierta.*', 'graduando.nombre_completo', 'registro.programa_academico']);
        foreach ($filas as $fila) {
            $grupos[(int) $fila->renglon_id][] = $fila;
        }

        return $grupos;
    }

    /** @param list<int> $ids @return array<int, list<array<string, mixed>>> */
    private function avisos(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $grupos = [];
        foreach (DB::table('avisos_preparacion')->whereIn('renglon_id', $ids)->whereNull('resuelto_en')->orderBy('id')->get() as $fila) {
            $grupos[(int) $fila->renglon_id][] = ['id' => (int) $fila->id, 'texto' => $fila->texto, 'origen' => 'manual'];
        }

        return $grupos;
    }

    /** @param array<int, list<object>> $cubiertas @param array<int, list<array<string, mixed>>> $avisos @param array<string, mixed> $estimacion */
    /** @param array<string, mixed>|null $recurso */
    /**
     * Añade a cada persona lo que consta que salió a su nombre. Lo despachado al grupo no se atribuye a nadie.
     *
     * @param  list<array<string, mixed>>  $asignaciones
     * @return list<array<string, mixed>>
     */
    private function conDespachos(int $renglon, array $asignaciones): array
    {
        if ($asignaciones === []) {
            return [];
        }
        $salidas = DB::table('salidas_taller')->where('renglon_id', $renglon)->whereNotNull('registro_id')
            ->groupBy('registro_id', 'tipo')->selectRaw('registro_id, tipo, SUM(cantidad) as total')->get();
        $devueltas = DB::table('custodias_taller')->where('renglon_id', $renglon)->whereNotNull('registro_id')
            ->groupBy('registro_id')->selectRaw('registro_id, SUM(devueltas_aptas + devueltas_danadas + devueltas_inspeccion) as total')
            ->pluck('total', 'registro_id');

        return array_map(function (array $persona) use ($salidas, $devueltas): array {
            $propias = $salidas->where('registro_id', $persona['registro_id']);

            return $persona + [
                'entregadas' => (int) $propias->where('tipo', 'entrega')->sum('total'),
                'prestadas' => (int) $propias->where('tipo', 'prestamo')->sum('total'),
                'devueltas' => (int) ($devueltas[$persona['registro_id']] ?? 0),
            ];
        }, $asignaciones);
    }

    private function proyectarFila(object $fila, array $cubiertas, array $avisos, array $estimacion, bool $conPersonas, ?array $recurso = null): array
    {
        $propias = $cubiertas[(int) $fila->id] ?? [];
        $deBodega = self::saleDeBodega($fila->modalidad);
        $individual = ['por_hacer' => 0, 'en_elaboracion' => 0, 'listas' => 0, 'personas' => count($propias)];
        $personas = [];
        foreach ($propias as $cubierta) {
            // * Una prenda de bodega no tiene pasos: lo que se haya anotado antes solo queda en el historial.
            $estado = $deBodega ? 'por_hacer' : $cubierta->estado;
            $clave = $estado === 'lista' ? 'listas' : $estado;
            $individual[$clave] += (int) $cubierta->cantidad;
            if ($conPersonas) {
                $personas[] = [
                    'registro_id' => (int) $cubierta->registro_id,
                    'nombre' => $cubierta->nombre_completo,
                    'programa' => $cubierta->programa_academico,
                    'cantidad' => (int) $cubierta->cantidad,
                    'estado' => $estado,
                    'especificacion' => $this->decodificar($cubierta->especificacion) ?? $this->decodificar($fila->especificacion),
                    'especificacion_anterior' => $estado !== 'por_hacer' && (int) $cubierta->revision_especificacion < (int) $fila->revision_especificacion,
                ];
            }
        }
        $colectivo = $deBodega
            ? ['por_hacer' => $this->colectivoTotal($fila), 'en_elaboracion' => 0, 'listas' => 0]
            : ['por_hacer' => (int) $fila->colectivo_por_hacer, 'en_elaboracion' => (int) $fila->colectivo_en_elaboracion, 'listas' => (int) $fila->colectivo_listas];
        $porHacer = $colectivo['por_hacer'] + $individual['por_hacer'];
        $elaboracion = $colectivo['en_elaboracion'] + $individual['en_elaboracion'];
        $listas = $colectivo['listas'] + $individual['listas'];
        $confirmadas = $fila->cantidad_confirmada === null ? null : (int) $fila->cantidad_confirmada;
        $consistente = $confirmadas !== null && $porHacer + $elaboracion + $listas === $confirmadas;
        $pendientes = $confirmadas === null || $deBodega ? 0 : $confirmadas - $listas;
        $hoy = Evento::fechaOperativa();
        $plazo = $fila->plazo_preparacion === null ? null : substr((string) $fila->plazo_preparacion, 0, 10);
        $fecha = substr((string) $fila->fecha, 0, 10);
        $cambios = $fila->estado === 'confirmado' ? $this->cambios($fila, $fecha) : [];
        // * Solo los cambios de origen se pueden dar por revisados; el plazo tardío se quita corrigiéndolo.
        $porReconocer = $cambios !== [];
        if ($plazo !== null && $fecha !== '' && $plazo > $fecha && $fila->cancelado_en === null) {
            $cambios[] = [
                'que' => 'La fecha para tenerlas listas ('.$this->fechaHumana($plazo).') es después de la ceremonia ('.$this->fechaHumana($fecha).').',
                'hacer' => 'Entra en «Qué prendas», toca «Cambiar» y elige una fecha antes de la ceremonia.',
            ];
        }

        return [
            'id' => (int) $fila->id,
            'revision' => (int) $fila->revision,
            'estado_necesidad' => $fila->estado,
            'finalidad' => $fila->finalidad,
            'articulo' => $fila->articulo,
            'articulo_id' => $fila->articulo_id === null ? null : (int) $fila->articulo_id,
            'referencia' => $fila->referencia,
            'variante' => $fila->variante,
            'unidad' => $fila->unidad_base,
            'articulo_activo' => $fila->articulo_activo === null ? null : (bool) $fila->articulo_activo,
            'campos' => $this->decodificar($fila->campos_especificacion ?? null) ?? [],
            'recurso' => $recurso,
            'institucion' => $fila->institucion,
            'ceremonia' => $fila->ceremonia,
            'ceremonia_id' => (int) $fila->ceremonia_id,
            'fecha_ceremonia' => $fecha,
            'plazo' => $plazo,
            'plazo_estado' => $plazo === null ? 'por_definir' : ($plazo < $hoy ? 'vencido' : 'definido'),
            'responsable' => $fila->responsable,
            'responsable_id' => $fila->responsable_id === null ? null : (int) $fila->responsable_id,
            'especificacion' => $this->decodificar($fila->especificacion),
            'saldos' => [
                'confirmadas' => $confirmadas,
                // ! Lo que ya viene hecho no es trabajo por hacer ni terminado: solo suma en la cantidad confirmada.
                'por_hacer' => $deBodega ? 0 : $porHacer,
                'en_elaboracion' => $elaboracion,
                'listas' => $listas,
                'pendientes' => max(0, $pendientes),
                'avance' => $confirmadas === null || $deBodega ? null : $listas.'/'.$confirmadas,
            ],
            'colectivo' => $colectivo,
            'individual' => $individual,
            'asignaciones' => $personas,
            'integridad' => $confirmadas === null || $consistente ? 'consistente' : 'inconsistente',
            'diferencias' => array_column($cambios, 'que'),
            'por_reconocer' => $porReconocer,
            'cancelada' => $fila->cancelado_en !== null,
            'situacion' => $fila->cancelado_en !== null ? 'cancelada' : ($fecha !== '' && $fecha < $hoy ? 'realizada' : 'vigente'),
            'modalidad' => $fila->modalidad,
            'se_presta' => $fila->modalidad === 'reutilizable' || (bool) $fila->reutilizable,
            'de_bodega' => $deBodega,
            'ingresadas' => (int) $fila->ingresadas_inventario,
            'cambios' => $cambios,
            'avisos' => $avisos[(int) $fila->id] ?? [],
            'estimacion' => $estimacion,
            'inscritos_efectivos' => (int) $fila->inscritos_efectivos,
            'inscripciones_provisionales' => (int) $fila->inscripciones_provisionales,
            'estimacion_asistentes' => $fila->graduandos_previstos === null ? null : (int) $fila->graduandos_previstos,
        ];
    }

    /**
     * Qué cambió desde que se decidió la cantidad y qué debe hacer quien prepara.
     *
     * @return list<array{que: string, hacer: string}>
     */
    private function cambios(object $fila, string $fecha): array
    {
        $corte = $this->decodificar($fila->corte_origen) ?? [];
        $cambios = [];
        $cancelado = $fila->cancelado_en !== null;
        if (($corte['cancelado'] ?? false) !== $cancelado && $cancelado) {
            $cambios[] = [
                'que' => 'La ceremonia se canceló.',
                'hacer' => 'No prepares más prendas para ella. Si prestaste alguna, todavía puedes recibirla. Después toca «Ya lo revisé».',
            ];
        }
        if (($corte['fecha'] ?? null) !== $fecha) {
            $antes = $this->fechaHumana((string) ($corte['fecha'] ?? ''));
            $cambios[] = [
                'que' => 'Cambió la fecha de la ceremonia: antes era el '.$antes.' y ahora es el '.$this->fechaHumana($fecha).'.',
                'hacer' => self::saleDeBodega($fila->modalidad)
                    ? 'Mira si las prendas estarán en la bodega para esa fecha. Después toca «Ya lo revisé».'
                    : 'Mira si alcanzas a terminar. Si hace falta, cambia la fecha para tenerlas listas en «Qué prendas». Después toca «Ya lo revisé».',
            ];
        }
        if ((int) ($corte['inscritos_efectivos'] ?? -1) !== (int) $fila->inscritos_efectivos) {
            $cambios[] = [
                'que' => 'Cambió el número de graduandos confirmados: antes eran '.(int) ($corte['inscritos_efectivos'] ?? 0).' y ahora son '.(int) $fila->inscritos_efectivos.'.',
                'hacer' => 'La cantidad de prendas sigue en '.(int) $fila->cantidad_confirmada.'. Si ya no alcanza o sobra, cámbiala en «Qué prendas». Después toca «Ya lo revisé».',
            ];
        }
        if ((int) ($corte['inscripciones_provisionales'] ?? -1) !== (int) $fila->inscripciones_provisionales) {
            $cambios[] = [
                'que' => 'Cambió el número de graduandos provisionales: antes eran '.(int) ($corte['inscripciones_provisionales'] ?? 0).' y ahora son '.(int) $fila->inscripciones_provisionales.'.',
                'hacer' => 'No tienes que preparar nada para ellos hasta que Administración los confirme. Toca «Ya lo revisé».',
            ];
        }
        $estimacion = $fila->graduandos_previstos === null ? null : (int) $fila->graduandos_previstos;
        if (($corte['estimacion'] ?? null) !== $estimacion) {
            $texto = fn (?int $valor): string => $valor === null ? 'sin dato' : (string) $valor;
            $cambios[] = [
                'que' => 'Cambió el número de graduandos que se esperan: antes '.$texto(isset($corte['estimacion']) ? (int) $corte['estimacion'] : null).' y ahora '.$texto($estimacion).'.',
                'hacer' => 'Es un cálculo, no un pedido. La cantidad de prendas sigue en '.(int) $fila->cantidad_confirmada.'. Toca «Ya lo revisé».',
            ];
        }

        return $cambios;
    }

    /** @return array<string, mixed> */
    private function corte(int $ceremonia): array
    {
        $fila = DB::table('ceremonias as ceremonia')
            ->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->where('ceremonia.id', $ceremonia)
            ->select(['evento.fecha', 'evento.cancelado_en', 'ceremonia.graduandos_previstos'])
            ->selectSub($this->conteo('efectivos'), 'inscritos_efectivos')
            ->selectSub($this->conteo('provisionales'), 'inscripciones_provisionales')
            ->first();
        abort_if($fila === null, 404);

        return [
            'fecha' => substr((string) $fila->fecha, 0, 10),
            'cancelado' => $fila->cancelado_en !== null,
            'inscritos_efectivos' => (int) $fila->inscritos_efectivos,
            'inscripciones_provisionales' => (int) $fila->inscripciones_provisionales,
            'estimacion' => $fila->graduandos_previstos === null ? null : (int) $fila->graduandos_previstos,
        ];
    }

    /** @param array<string, mixed> $trabajo */
    private function coincideVista(array $trabajo, string $vista): bool
    {
        // * Lo cancelado y lo ya realizado no cuenta en ningún filtro: tiene el suyo, para consultarlo.
        if (($trabajo['situacion'] === 'vigente') === ($vista === 'cerrados')) {
            return false;
        }

        return match ($vista) {
            'pendiente' => ($trabajo['saldos']['pendientes'] ?? 0) > 0,
            'listas' => ($trabajo['saldos']['listas'] ?? 0) > 0,
            'revision' => $trabajo['diferencias'] !== [],
            'riesgo' => ($trabajo['estimacion']['riesgo_jornadas'] ?? 0) > 0,
            'sin_estimacion' => ($trabajo['saldos']['pendientes'] ?? 0) > 0 && ($trabajo['estimacion']['estado'] ?? '') !== 'calculada',
            default => true,
        };
    }

    /** @param list<array<string, mixed>> $candidatos */
    private function repartir($candidatos, $capacidades, $jornadas, string $hoy): array
    {
        $grupos = [];
        foreach ($candidatos as $candidato) {
            $capacidad = $capacidades->get($candidato['capacidad_id']);
            if ($candidato['plazo'] === null || $capacidad === null || $candidato['unidad'] !== $capacidad->unidad_normalizada) {
                continue;
            }
            $grupos[$candidato['capacidad_id']][] = $candidato;
        }
        $ocupadas = [];
        $resultado = [];
        foreach ($grupos as $capacidadId => $grupo) {
            usort($grupo, fn (array $a, array $b): int => [$a['plazo'], $a['fecha'], $a['id']] <=> [$b['plazo'], $b['fecha'], $b['id']]);
            $ritmo = (int) $capacidades->get($capacidadId)->unidades_por_jornada;
            $fechas = collect($jornadas->get($capacidadId, []))->map(fn ($fila) => substr((string) $fila->fecha, 0, 10))->all();
            foreach ($grupo as $trabajo) {
                $necesarias = $trabajo['pendientes'] <= 0 ? 0 : (int) ceil($trabajo['pendientes'] / $ritmo);
                $eligibles = array_values(array_filter($fechas, fn (string $fecha): bool => $fecha >= $hoy && $fecha <= $trabajo['plazo'] && ! isset($ocupadas[$capacidadId.'|'.$fecha])));
                $toma = array_slice($eligibles, 0, $necesarias);
                foreach ($toma as $fecha) {
                    $ocupadas[$capacidadId.'|'.$fecha] = true;
                }
                $disponibles = count($toma);
                $resultado[$trabajo['id']] = [
                    'necesarias' => $necesarias,
                    'disponibles' => $disponibles,
                    'riesgo' => max(0, $necesarias - $disponibles),
                    'al_vencimiento' => max(0, $trabajo['pendientes'] - ($ritmo * $disponibles)),
                ];
            }
        }

        return $resultado;
    }

    /** @param array<string, int>|null $asignada */
    private function textoEstimacion(object $fila, ?object $vinculo, $capacidades, ?array $asignada, string $hoy): array
    {
        if (($fila->cancelado_en ?? null) !== null) {
            return $this->vacioEstimacion('sin_datos', 'La ceremonia está cancelada: no se calcula el tiempo.');
        }
        if ($fila->estado !== 'confirmado') {
            return $this->vacioEstimacion('sin_capacidad', 'Todavía no se ha decidido cuántas se necesitan.');
        }
        if (self::saleDeBodega($fila->modalidad)) {
            return $this->vacioEstimacion('sin_datos', 'Ya viene hecha: sale de la bodega y no hay tiempo de trabajo que calcular.');
        }
        $plazo = $fila->plazo_preparacion === null ? null : substr((string) $fila->plazo_preparacion, 0, 10);
        if ($plazo === null && $vinculo === null) {
            return $this->vacioEstimacion('sin_datos', 'Falta decir para cuándo deben estar y cuántas se hacen al día. Sin eso no se puede calcular si alcanza el tiempo.');
        }
        if ($plazo === null) {
            return $this->vacioEstimacion('sin_plazo', 'Falta decir para cuándo deben estar. Sin eso no se puede calcular si alcanza el tiempo.');
        }
        if ($vinculo === null) {
            return $this->vacioEstimacion('sin_capacidad', 'Falta decir cuántas se hacen al día. Sin eso no se puede calcular si alcanza el tiempo.');
        }
        $capacidad = $capacidades->get($vinculo->capacidad_id);
        if ($capacidad === null || $capacidad->unidad_normalizada !== (string) $fila->unidad_normalizada) {
            return $this->vacioEstimacion('unidad_incompatible', 'El equipo elegido trabaja con otra medida. Elige otro para calcular si alcanza el tiempo.');
        }
        $datos = $asignada ?? ['necesarias' => 0, 'disponibles' => 0, 'riesgo' => 0, 'al_vencimiento' => 0];
        $dias = fn (int $cuantos): string => $cuantos === 1 ? '1 día de trabajo' : $cuantos.' días de trabajo';
        $texto = $datos['necesarias'] === 0 ? 'Ya no falta ninguna.' : 'Se '.($datos['necesarias'] === 1 ? 'necesita ' : 'necesitan ').$dias($datos['necesarias'])
            .' y '.($datos['disponibles'] === 0 ? 'no hay ninguno anotado' : 'hay '.$datos['disponibles'].($datos['disponibles'] === 1 ? ' anotado' : ' anotados')).' antes de la fecha. '
            .($datos['riesgo'] > 0
                ? ($datos['riesgo'] === 1 ? 'Falta ' : 'Faltan ').$dias($datos['riesgo']).': '.($datos['al_vencimiento'] === 1 ? 'quedaría 1 prenda sin terminar.' : 'quedarían '.$datos['al_vencimiento'].' prendas sin terminar.')
                : 'Alcanza el tiempo.');
        if ($plazo < $hoy && $datos['al_vencimiento'] > 0) {
            $texto = 'La fecha para tenerlas listas ya pasó. '.$texto;
        }

        return [
            'estado' => 'calculada', 'jornadas_necesarias' => $datos['necesarias'], 'jornadas_disponibles' => $datos['disponibles'],
            'riesgo_jornadas' => $datos['riesgo'], 'unidades_al_vencimiento' => $datos['al_vencimiento'], 'texto' => $texto,
        ];
    }

    /** @return array<string, mixed> */
    private function vacioEstimacion(string $estado, string $texto): array
    {
        return [
            'estado' => $estado, 'jornadas_necesarias' => null, 'jornadas_disponibles' => null,
            'riesgo_jornadas' => null, 'unidades_al_vencimiento' => null, 'texto' => $texto,
        ];
    }

    /** @param array<string, mixed> $datos */
    private function normalizarArticulo(array $datos): array
    {
        $campos = array_values(array_unique($datos['campos'] ?? []));
        sort($campos);
        foreach ($campos as $campo) {
            if (! in_array($campo, self::CAMPOS, true)) {
                throw ValidationException::withMessages(['campos' => 'Uno de los datos marcados no se puede pedir.']);
            }
        }
        $variante = trim((string) ($datos['variante'] ?? ''));

        return [
            'nombre' => trim($datos['nombre']),
            'referencia' => trim($datos['referencia']),
            'referencia_normalizada' => $this->claves->plegar($datos['referencia']),
            'variante' => $variante === '' ? null : $variante,
            'variante_normalizada' => $variante === '' ? '' : $this->claves->plegar($variante),
            'unidad_base' => trim($datos['unidad_base']),
            'unidad_normalizada' => $this->claves->plegar($datos['unidad_base']),
            'modalidad' => $datos['modalidad'],
            'reutilizable' => (bool) ($datos['reutilizable'] ?? false),
            'elaborado' => (bool) ($datos['elaborado'] ?? false),
            'personalizado' => (bool) ($datos['personalizado'] ?? false) || $datos['modalidad'] === 'personalizado',
            'materia_prima' => (bool) ($datos['materia_prima'] ?? false),
            'campos_especificacion' => json_encode($campos, JSON_THROW_ON_ERROR),
        ];
    }

    private function filaArticulo(object $fila): array
    {
        return [
            'id' => (int) $fila->id, 'nombre' => $fila->nombre, 'referencia' => $fila->referencia,
            'variante' => $fila->variante, 'unidad' => $fila->unidad_base, 'modalidad' => $fila->modalidad,
            'reutilizable' => (bool) $fila->reutilizable, 'elaborado' => (bool) $fila->elaborado,
            'personalizado' => (bool) $fila->personalizado, 'materia_prima' => (bool) $fila->materia_prima,
            'campos' => $this->decodificar($fila->campos_especificacion) ?? [],
            'activo' => (bool) $fila->activo, 'revision' => (int) $fila->revision,
        ];
    }

    /** @param array<string, mixed> $datos */
    private function validarConfirmacion(array $datos): void
    {
        if (($datos['articulo_id'] ?? null) === null) {
            throw ValidationException::withMessages(['articulo_id' => 'Elige cuál prenda es.']);
        }
        $this->validarCantidad((int) ($datos['cantidad'] ?? 0));
    }

    private function validarCantidad(int $cantidad): void
    {
        if ($cantidad < 1 || $cantidad > 100000) {
            throw ValidationException::withMessages(['cantidad' => 'Indica una cantidad mayor que cero.']);
        }
    }

    private function articuloParaNecesidad(?int $id, bool $exigirActivo): ?object
    {
        if ($id === null) {
            return null;
        }
        $articulo = DB::table('articulos_taller')->where('id', $id)->lockForUpdate()->first();
        abort_if($articulo === null, 422, 'Elige cuál prenda es.');
        if ($exigirActivo && ! $articulo->activo) {
            abort(422, 'Esa prenda ya no se usa. Actívala en Bodega, en Prendas, o elige otra.');
        }

        return $articulo;
    }

    /** @param array<string, mixed> $espec @return array<string, string>|null */
    private function validarEspecificacion(?object $articulo, array $espec): ?array
    {
        $permitidos = $articulo === null ? [] : ($this->decodificar($articulo->campos_especificacion) ?? []);
        $limpia = [];
        foreach ($espec as $clave => $valor) {
            if ($valor === null || $valor === '') {
                continue;
            }
            if (! in_array($clave, self::CAMPOS, true) || ! in_array($clave, $permitidos, true)) {
                throw ValidationException::withMessages(['especificacion' => 'Ese dato no se pide para esta prenda.']);
            }
            $texto = trim((string) $valor);
            if (mb_strlen($texto) > 120) {
                throw ValidationException::withMessages(['especificacion' => 'La especificación es demasiado larga.']);
            }
            $limpia[$clave] = $texto;
        }
        ksort($limpia);

        return $limpia === [] ? null : $limpia;
    }

    /** @param array<string, mixed> $espec @return array<string, string> */
    private function especificacionOrdenada(array $espec): array
    {
        $limpia = [];
        foreach ($espec as $clave => $valor) {
            if ($valor !== null && $valor !== '') {
                $limpia[$clave] = trim((string) $valor);
            }
        }
        ksort($limpia);

        return $limpia;
    }

    private function responsable(?int $responsable, int $ceremonia): ?int
    {
        if ($responsable === null) {
            return null;
        }
        $vigente = DB::table('users as cuenta')
            ->join('rol_user', 'rol_user.user_id', '=', 'cuenta.id')
            ->join('roles', 'roles.id', '=', 'rol_user.rol_id')
            ->join('concesiones_taller as concesion', 'concesion.cuenta_id', '=', 'cuenta.id')
            ->where('cuenta.id', $responsable)->where('cuenta.activa', true)->where('roles.codigo', 'inventario')
            ->where('concesion.ceremonia_id', $ceremonia)->where('concesion.marca_vigente', 1)
            ->exists();
        if (! $vigente) {
            throw ValidationException::withMessages(['responsable_id' => 'Elige a una persona de Taller autorizada en esta ceremonia.']);
        }

        return $responsable;
    }

    private function ceremoniaDe(object $fila): int
    {
        if (isset($fila->ceremonia_id)) {
            return (int) $fila->ceremonia_id;
        }

        return (int) DB::table('necesidades_preparacion')->where('id', $fila->necesidad_id)->value('ceremonia_id');
    }

    private function exigirVigente(int $ceremonia): void
    {
        $cancelada = DB::table('ceremonias as ceremonia')->join('eventos as evento', 'evento.id', '=', 'ceremonia.evento_id')
            ->where('ceremonia.id', $ceremonia)->whereNotNull('evento.cancelado_en')->exists();
        abort_if($cancelada, 422, 'La ceremonia está cancelada: no se prepara nada nuevo. El historial y las devoluciones siguen disponibles.');
    }

    private function exigirTrabajo(object $fila): void
    {
        abort_unless($fila->estado === 'confirmado' && (int) $fila->trabajo_abierto === 1, 422, 'Este trabajo todavía no está confirmado.');
        $saldos = $this->saldosDe($fila);
        if ((int) $fila->cantidad_confirmada !== $saldos['por_hacer'] + $saldos['en_elaboracion'] + $saldos['listas']) {
            abort(422, 'Las cantidades de este trabajo no cuadran. No registres otro avance.');
        }
    }

    public static function saleDeBodega(?string $modalidad): bool
    {
        return in_array($modalidad, self::DE_BODEGA, true);
    }

    private function renglonDeBodega(object $fila): bool
    {
        return $fila->articulo_id !== null
            && self::saleDeBodega(DB::table('articulos_taller')->where('id', $fila->articulo_id)->value('modalidad'));
    }

    private function exigirQueSeHaga(object $fila): void
    {
        abort_if($this->renglonDeBodega($fila), 422, 'Esta prenda ya viene hecha: no se empieza ni se termina. Sale de la bodega, en «Entregar y recibir».');
    }

    private function colectivoTotal(object $fila): int
    {
        return (int) $fila->colectivo_por_hacer + (int) $fila->colectivo_en_elaboracion + (int) $fila->colectivo_listas;
    }

    private function sinNombrePorSalir(object $fila): int
    {
        return max(0, $this->colectivoTotal($fila) - (int) DB::table('salidas_taller')->where('renglon_id', $fila->id)->whereNull('registro_id')->sum('cantidad'));
    }

    /**
     * Suma o resta prendas sin nombre. Al restar toma primero las que están sin empezar. Solo una prenda de bodega
     * con anotaciones anteriores llega a las otras columnas: sus pasos ya no cuentan, pero la suma debe cuadrar.
     *
     * @return array<string, int>
     */
    private function ajustarColectivo(object $fila, int $cambio): array
    {
        $columnas = [];
        foreach (['colectivo_por_hacer', 'colectivo_en_elaboracion', 'colectivo_listas'] as $columna) {
            $valor = (int) $fila->{$columna} + $cambio;
            $columnas[$columna] = max(0, $valor);
            $cambio = min(0, $valor);
        }

        return $columnas;
    }

    /** @return array{por_hacer: int, en_elaboracion: int, listas: int, individual_por_hacer: int, individual: int} */
    private function saldosDe(object $fila): array
    {
        $individual = ['por_hacer' => 0, 'en_elaboracion' => 0, 'lista' => 0];
        foreach (DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->get(['estado', 'cantidad']) as $cubierta) {
            $individual[$cubierta->estado] = ($individual[$cubierta->estado] ?? 0) + (int) $cubierta->cantidad;
        }

        return [
            'por_hacer' => (int) $fila->colectivo_por_hacer + $individual['por_hacer'],
            'en_elaboracion' => (int) $fila->colectivo_en_elaboracion + $individual['en_elaboracion'],
            'listas' => (int) $fila->colectivo_listas + $individual['lista'],
            'individual_por_hacer' => $individual['por_hacer'],
            'individual' => array_sum($individual),
        ];
    }

    private function exigirInvariante(int $renglon): void
    {
        $fila = DB::table('renglones_preparacion')->where('id', $renglon)->first();
        $saldos = $this->saldosDe($fila);
        abort_unless((int) $fila->cantidad_confirmada === $saldos['por_hacer'] + $saldos['en_elaboracion'] + $saldos['listas'], 422, 'La operación dejaría las cantidades inconsistentes.');
        abort_unless($saldos['por_hacer'] >= 0 && $saldos['en_elaboracion'] >= 0 && $saldos['listas'] >= 0, 422, 'Una cantidad no puede quedar negativa.');
        $salidas = DB::table('salidas_taller')->where('renglon_id', $renglon)->groupBy('registro_id')->selectRaw('registro_id, SUM(cantidad) as total')->get();
        if ($this->renglonDeBodega($fila)) {
            abort_if($this->colectivoTotal($fila) < (int) $salidas->whereNull('registro_id')->sum('total'), 422, 'Las prendas sin nombre no pueden ser menos que las que ya salieron para el grupo.');

            return;
        }
        // ! Lo que ya entró al inventario o salió hacia la ceremonia no puede volver a producción.
        abort_if($saldos['listas'] < (int) ($fila->ingresadas_inventario ?? 0), 422, 'Esas prendas ya están guardadas en la bodega. Ya no pueden volver a Producción.');
        abort_if((int) $fila->colectivo_listas < (int) $salidas->whereNull('registro_id')->sum('total'), 422, 'Esas prendas ya se entregaron o prestaron. No pueden volver a producción.');
        foreach ($salidas->whereNotNull('registro_id') as $salida) {
            $lista = (int) DB::table('cubiertas_preparacion')->where('renglon_id', $renglon)->where('registro_id', $salida->registro_id)->where('estado', 'lista')->value('cantidad');
            abort_if($lista < (int) $salida->total, 422, 'La prenda de esa persona ya se entregó o prestó. No puede volver a producción.');
        }
    }

    private function columna(string $estado): string
    {
        return match ($estado) {
            'por_hacer' => 'colectivo_por_hacer',
            'en_elaboracion' => 'colectivo_en_elaboracion',
            'lista' => 'colectivo_listas',
        };
    }

    /** @param array<string, mixed> $trabajo */
    private function resumenAvance(int $cantidad, string $origen, string $destino, string $ambito, array $trabajo): string
    {
        $grupo = $ambito === 'colectivo' ? 'De las prendas sin nombre' : 'De las personas elegidas';
        $una = $cantidad === 1;
        $hecho = match ($destino) {
            'lista' => $cantidad.($una ? ' quedó terminada' : ' quedaron terminadas'),
            'en_elaboracion' => $origen === 'lista'
                ? $cantidad.($una ? ' volvió a empezadas' : ' volvieron a empezadas')
                : $cantidad.($una ? ' quedó empezada' : ' quedaron empezadas'),
            default => $cantidad.($una ? ' volvió a sin empezar' : ' volvieron a sin empezar'),
        };
        [$listas, $confirmadas] = [$trabajo['saldos']['listas'], $trabajo['saldos']['confirmadas']];

        return $grupo.', '.$hecho.'. Van '.$listas.' terminadas de '.$confirmadas.'.';
    }

    /** @param array<string, string>|null $nueva */
    private function conservarEspecificacionYaTrabajada(object $fila, ?array $nueva): void
    {
        $actual = $this->decodificar($fila->especificacion);
        if ($actual === $nueva) {
            return;
        }
        if ($actual === null) {
            return;
        }
        DB::table('cubiertas_preparacion')->where('renglon_id', $fila->id)->where('estado', '!=', 'por_hacer')->whereNull('especificacion')->update([
            'especificacion' => json_encode($actual, JSON_THROW_ON_ERROR),
            'updated_at' => now(),
        ]);
    }

    /** @return array{nombres: array<string, int>, programas: array<string, int>} */
    private function coincidencias(int $ceremonia): array
    {
        $filas = DB::table('registros as registro')
            ->join('graduandos as graduando', 'graduando.id', '=', 'registro.graduando_id')
            ->where('registro.ceremonia_id', $ceremonia)
            ->get(['graduando.nombre_completo', 'registro.programa_academico']);
        $programas = [];
        $nombres = [];
        foreach ($filas as $fila) {
            $nombre = $this->claves->plegar($fila->nombre_completo);
            $par = $this->claves->par($fila->nombre_completo, (string) $fila->programa_academico);
            $programas[$par] = ($programas[$par] ?? 0) + 1;
            $nombres[$nombre] = ($nombres[$nombre] ?? 0) + 1;
        }

        return ['nombres' => $nombres, 'programas' => $programas];
    }

    /** @param array{nombres: array<string, int>, programas: array<string, int>} $coincidencias */
    private function coincidencia(object $fila, array $coincidencias): string
    {
        $par = $coincidencias['programas'][$this->claves->par($fila->nombre_completo, (string) $fila->programa_academico)] ?? 1;
        $nombre = $coincidencias['nombres'][$this->claves->plegar($fila->nombre_completo)] ?? 1;

        return $par > 1 ? 'indistinguible' : ($nombre > 1 ? 'distinguible' : 'unica');
    }

    /** @param list<int> $ids @return array<int, int> */
    private function sumarEstado(array $ids, string $estado): array
    {
        if ($ids === []) {
            return [];
        }
        $sumas = [];
        foreach (DB::table('cubiertas_preparacion')->whereIn('renglon_id', $ids)->where('estado', $estado)->get(['renglon_id', 'cantidad']) as $fila) {
            $sumas[(int) $fila->renglon_id] = ($sumas[(int) $fila->renglon_id] ?? 0) + (int) $fila->cantidad;
        }

        return $sumas;
    }

    private function revision(int $renglon, int $revision, ?int $anterior, ?int $nueva, ?string $estadoAnterior, string $estadoNuevo, int $actor, string $causa, ?array $detalle): void
    {
        DB::table('revisiones_preparacion')->insert([
            'renglon_id' => $renglon, 'revision' => $revision, 'cantidad_anterior' => $anterior, 'cantidad_nueva' => $nueva,
            'estado_anterior' => $estadoAnterior, 'estado_nuevo' => $estadoNuevo, 'actor_id' => $actor,
            'causa' => mb_substr($causa, 0, 180), 'detalle' => $detalle === null ? null : json_encode($detalle, JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);
    }

    private function fechaHumana(string $fecha): string
    {
        if ($fecha === '') {
            return 'una fecha sin definir';
        }

        return Carbon::parse(substr($fecha, 0, 10))->locale('es')->isoFormat('D [de] MMMM [de] YYYY');
    }

    /** @return array<string, mixed>|null */
    private function decodificar(mixed $valor): ?array
    {
        if ($valor === null || $valor === '') {
            return null;
        }
        if (is_array($valor)) {
            return $valor;
        }
        $datos = json_decode((string) $valor, true);

        return is_array($datos) ? $datos : null;
    }

    private function patron(string $texto): string
    {
        return '%'.strtr(trim($texto), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }

    private function pagina(object $pagina, callable $mapa): array
    {
        return [
            'generado_en' => now()->toIso8601String(),
            'data' => collect($pagina->items())->map($mapa)->values(),
            'current_page' => $pagina->currentPage(), 'last_page' => $pagina->lastPage(), 'total' => $pagina->total(),
            'from' => $pagina->firstItem(), 'to' => $pagina->lastItem(),
        ];
    }
}
