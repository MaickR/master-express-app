<?php

namespace App\Servicios;

use App\Http\Requests\ReglasDeContacto;
use App\Models\Ceremonia;
use App\Models\Evento;
use App\Models\Graduando;
use App\Models\Registro;
use App\Models\RevisionListado;
use App\Models\VinculoGraduando;
use App\Models\VinculoInstitucional;
use Illuminate\Support\Collection;

/**
 * Dice qué pasaría con cada fila de un listado. La vista previa y el guardado usan esta misma función:
 * lo que la pantalla ofrece es lo que la escritura admite.
 */
class RevisarListado
{
    public const int MAXIMO = 2000;

    public const string LISTA = 'lista';

    public const string ERROR = 'error';

    public const string INSCRITA = 'inscrita';

    public const string CORRECCION = 'correccion';

    public const string CONFIRMAR = 'confirmar';

    public const string REVISION = 'revision';

    private const array CAMPOS = ['nombres', 'apellidos', 'nombre', 'tipo_documento', 'numero_documento', 'programa', 'correo', 'telefono'];

    public function __construct(private readonly ClaveDeInscripcion $clave) {}

    /**
     * @param  list<mixed>  $filas
     * @return list<array<string, mixed>>
     */
    public function analizar(Ceremonia $ceremonia, array $filas, VinculoInstitucional $vinculo): array
    {
        $limpias = array_map($this->limpiar(...), $filas);
        $inscritos = Registro::query()->with('graduando')->where('ceremonia_id', $ceremonia->id)->get();
        $porPersona = $inscritos->keyBy('graduando_id');
        $porNombre = $inscritos->groupBy(fn (Registro $fila): string => $this->nombre($fila->graduando->nombre_completo));
        $numeros = array_values(array_unique(array_filter(array_column($limpias, 'numero_documento'))));
        $conocidos = collect(array_chunk($numeros, 500))
            ->flatMap(fn (array $parte) => Graduando::query()->whereIn('numero_documento', $parte)->get())->groupBy('numero_documento');
        $enOtras = $this->enOtrasCeremonias($ceremonia, $vinculo);
        $vistos = $nombres = [];
        $salida = [];
        foreach ($limpias as $indice => $fila) {
            $salida[] = $this->resolver($fila, $indice, $porPersona, $porNombre, $conocidos, $enOtras, $vistos, $nombres) + ['fila' => $fila];
        }

        return $salida;
    }

    /** La institución corrige nombre y documento solo si la persona no tiene cuenta ni está en otra institución. @param Collection<int, int> $graduandos @return Collection<int, int> los que no puede */
    public static function identidadReservada(int $institucion, Collection $graduandos): Collection
    {
        return VinculoGraduando::query()->where('estado', VinculoGraduando::ACTIVO)->whereIn('graduando_id', $graduandos)->pluck('graduando_id')
            ->merge(Registro::query()->whereIn('graduando_id', $graduandos)
                ->whereHas('ceremonia.evento', fn ($eventos) => $eventos->where('institucion_id', '<>', $institucion))->pluck('graduando_id'))
            ->map(fn ($id): int => (int) $id)->unique()->values();
    }

    /** «Ruiz Díaz Ana» y «Ana Ruiz Diaz» son el mismo nombre escrito distinto. */
    public function nombre(string $nombre): string
    {
        $partes = explode(' ', $this->clave->plegar(str_replace(',', ' ', $nombre)));
        sort($partes);

        return implode(' ', $partes);
    }

    /** @return array<string, mixed> */
    public function limpiar(mixed $entrada): array
    {
        $entrada = is_array($entrada) ? $entrada : [];
        $fila = [];
        foreach (self::CAMPOS as $campo) {
            $valor = $entrada[$campo] ?? null;
            $texto = is_string($valor) || is_int($valor) ? (string) $valor : '';
            $texto = mb_check_encoding($texto, 'UTF-8') ? trim(preg_replace('/[\s\p{Cc}\p{Cf}\x{00A0}]+/u', ' ', $texto) ?? '') : '';
            $fila[$campo] = $texto === '' ? null : $texto;
        }
        $fila['nombre'] = $fila['nombres'] !== null || $fila['apellidos'] !== null ? trim($fila['nombres'].' '.$fila['apellidos']) : $fila['nombre'];
        $fila['numero_documento'] = $fila['numero_documento'] === null ? null : (mb_strtoupper(preg_replace('/[\s.,\'-]/u', '', $fila['numero_documento'])) ?: null);
        $fila['tipo_documento'] = $fila['numero_documento'] === null ? null : ($fila['tipo_documento'] === null ? null : mb_strtoupper($fila['tipo_documento']));
        $fila['telefono'] = $fila['telefono'] === null ? null : (Celular::normalizar($fila['telefono']) ?: null);
        $fila['correo'] = $fila['correo'] === null ? null : mb_strtolower($fila['correo']);
        $fila['posicion'] = is_int($entrada['posicion'] ?? null) ? $entrada['posicion'] : null;
        $fila['decision'] = in_array($entrada['decision'] ?? null, ['corregir', 'otra', 'mover', 'dos'], true) ? $entrada['decision'] : null;

        return $fila;
    }

    /** @param array<string, mixed> $fila @return array<string, string> */
    public function errores(array $fila, bool $conPrograma = true): array
    {
        $errores = [];
        if ($fila['nombre'] === null || preg_match('/\p{L}/u', $fila['nombre']) !== 1) {
            $errores['nombre'] = 'Falta el nombre.';
        } elseif (preg_match('/\d/', $fila['nombre']) === 1) {
            $errores['nombre'] = 'El nombre tiene números.';
        } elseif (preg_match(ReglasDeContacto::NOMBRE_DE_PERSONA, $fila['nombre']) !== 1) {
            $errores['nombre'] = 'El nombre tiene símbolos que no van.';
        } elseif (mb_strlen($fila['nombre']) > 255 || mb_strlen((string) $fila['nombres']) > 150 || mb_strlen((string) $fila['apellidos']) > 150) {
            $errores['nombre'] = 'El nombre es demasiado largo.';
        }
        if ($conPrograma && $fila['programa'] === null) {
            $errores['programa'] = 'Falta el grado o programa.';
        } elseif (mb_strlen((string) $fila['programa']) > 255) {
            $errores['programa'] = 'Es demasiado largo.';
        }
        if ($fila['numero_documento'] !== null) {
            if (! in_array($fila['tipo_documento'], DocumentoDeIdentidad::TIPOS, true)) {
                $errores['tipo_documento'] = 'Elige el tipo de documento.';
            } elseif (! DocumentoDeIdentidad::numeroValido($fila['tipo_documento'], $fila['numero_documento'])) {
                $errores['numero_documento'] = $fila['tipo_documento'] === 'PA' ? 'El pasaporte solo lleva letras y números.' : 'El documento solo lleva números.';
            }
        }
        if ($fila['correo'] !== null && (strlen($fila['correo']) > 254 || filter_var($fila['correo'], FILTER_VALIDATE_EMAIL) === false)) {
            $errores['correo'] = 'El correo no está bien escrito.';
        }
        if ($fila['telefono'] !== null && ! Celular::valido($fila['telefono'])) {
            $errores['telefono'] = 'El celular lleva 10 dígitos.';
        }

        return $errores;
    }

    /**
     * @param  array<string, mixed>  $fila
     * @param  array<string, array{posicion: int, nombre: string}>  $vistos
     * @param  array<string, int>  $nombres
     * @return array<string, mixed>
     */
    private function resolver(array $fila, int $indice, Collection $porPersona, Collection $porNombre, Collection $conocidos, Collection $enOtras, array &$vistos, array &$nombres): array
    {
        $posicion = $fila['posicion'] ?? $indice + 1;
        if ($errores = $this->errores($fila)) {
            return $this->respuesta(self::ERROR, reset($errores), errores: $errores);
        }
        $nombre = $this->nombre($fila['nombre']);
        $numero = $fila['numero_documento'];
        if ($numero !== null) {
            $documento = $fila['tipo_documento'].':'.$numero;
            if (isset($vistos[$documento])) {
                return $vistos[$documento]['nombre'] === $nombre
                    ? $this->respuesta(self::INSCRITA, 'Repetida: es la misma de la fila '.$vistos[$documento]['posicion'].'.')
                    : $this->respuesta(self::ERROR, 'El mismo documento está en la fila '.$vistos[$documento]['posicion'].' con otro nombre.', errores: ['numero_documento' => 'Revisa cuál de las dos es la correcta.']);
            }
            $vistos[$documento] = ['posicion' => $posicion, 'nombre' => $nombre];
        }
        $enArchivo = $nombres[$nombre] ?? null;
        $nombres[$nombre] ??= $posicion;
        $homonimos = $porNombre->get($nombre, collect());

        if ($numero === null) {
            if ($fila['decision'] === 'otra') {
                return $this->respuesta(self::LISTA, accion: 'agregar');
            }
            if ($homonimos->isNotEmpty()) {
                $unico = $homonimos->count() === 1 ? $homonimos->first() : null;
                if ($homonimos->contains(fn (Registro $otro): bool => $this->igual($otro->programa_academico, $fila['programa']))) {
                    return $this->respuesta(self::INSCRITA, 'Ya está en el listado.', opciones: ['otra']);
                }
                if ($unico && $fila['decision'] === 'corregir') {
                    return $this->respuesta(self::LISTA, accion: 'corregir', registro: $unico->id);
                }

                return $this->respuesta(self::CONFIRMAR, 'Ya hay alguien con ese nombre en '.($homonimos->first()->programa_academico ?? 'la ceremonia').'.', opciones: $unico ? ['corregir', 'otra'] : ['otra']);
            }

            return $enArchivo === null ? $this->porNombreEnOtra($fila, $nombre, $enOtras)
                : $this->respuesta(self::CONFIRMAR, 'Tiene el mismo nombre que la fila '.$enArchivo.'.', opciones: ['otra']);
        }

        $fichas = $conocidos->get($numero, collect());
        $ficha = $fichas->firstWhere('tipo_documento', $fila['tipo_documento']);
        if ($ficha === null && $fichas->isNotEmpty()) {
            return $this->respuesta(self::REVISION, 'Necesita revisión de Master Express.', motivo: 'otro_tipo', graduando: $fichas->first()->id);
        }
        if ($ficha !== null) {
            if ($this->nombre($ficha->nombre_completo) !== $nombre) {
                return $this->respuesta(self::REVISION, 'Necesita revisión de Master Express.', motivo: 'otro_nombre', graduando: $ficha->id);
            }
            $registro = $porPersona->get($ficha->id);
            if ($registro !== null) {
                if ($this->igual($registro->programa_academico, $fila['programa'])) {
                    return $this->respuesta(self::INSCRITA, 'Ya está en el listado.');
                }

                return $fila['decision'] === 'corregir' ? $this->respuesta(self::LISTA, accion: 'corregir', registro: $registro->id)
                    : $this->respuesta(self::CORRECCION, 'Ya está en '.($registro->programa_academico ?? 'el listado sin grado').'. ¿Cambia a '.$fila['programa'].'?', opciones: ['corregir']);
            }

            $suyas = $enOtras->where('graduando_id', $ficha->id)->values();

            return $suyas->isEmpty() ? $this->respuesta(self::LISTA, accion: 'agregar', graduando: $ficha->id) : $this->enOtra($fila, $suyas);
        }

        $sinDocumento = $homonimos->filter(fn (Registro $otro): bool => $otro->graduando->numero_documento === null);
        if ($fila['decision'] === 'otra') {
            return $this->respuesta(self::LISTA, accion: 'agregar');
        }
        if ($sinDocumento->isEmpty()) {
            return $this->porNombreEnOtra($fila, $nombre, $enOtras->filter(fn (Registro $otro): bool => $otro->graduando->numero_documento === null));
        }
        if ($sinDocumento->count() === 1 && $fila['decision'] === 'corregir') {
            return $this->respuesta(self::LISTA, accion: 'corregir', registro: $sinDocumento->first()->id);
        }

        return $this->respuesta(self::CORRECCION, 'Ya hay alguien con ese nombre y sin documento. ¿Es la misma persona?', opciones: $sinDocumento->count() === 1 ? ['corregir', 'otra'] : ['otra']);
    }

    /** Sin documento que lo confirme, el mismo nombre en otra ceremonia puede ser otra persona. @param array<string, mixed> $fila @return array<string, mixed> */
    private function porNombreEnOtra(array $fila, string $nombre, Collection $enOtras): array
    {
        $iguales = $enOtras->where('nombre_plegado', $nombre)->values();
        if ($iguales->isEmpty()) {
            return $this->respuesta(self::LISTA, accion: 'agregar');
        }

        return $iguales->unique('graduando_id')->count() === 1 ? $this->enOtra($fila, $iguales, porNombre: true)
            : $this->respuesta(self::CONFIRMAR, 'Ya hay varias personas con ese nombre en otras ceremonias de tu institución.', opciones: ['otra']);
    }

    /** La misma persona en otra ceremonia que no ha pasado: se mueve o va en las dos. @param array<string, mixed> $fila @param Collection<int, Registro> $suyas @return array<string, mixed> */
    private function enOtra(array $fila, Collection $suyas, bool $porNombre = false): array
    {
        $una = $suyas->first();
        // * Dice por qué se puede mover o no. El Apoyo no se entera de lo que pasa en otra sede.
        $enOtra = match (true) {
            ! $suyas->every('a_la_vista') => 'sede',
            $suyas->count() > 1 => 'varias',
            (bool) $una->comprometida => 'comprometida',
            $porNombre => 'nombre',
            default => 'mover',
        };
        $mueve = in_array($enOtra, ['mover', 'nombre'], true);
        if ($fila['decision'] === 'dos') {
            return $this->respuesta(self::LISTA, accion: 'agregar', graduando: $una->graduando_id);
        }
        if ($fila['decision'] === 'mover' && $mueve) {
            return $this->respuesta(self::LISTA, accion: 'mover', registro: $una->id);
        }
        $donde = $una->a_la_vista
            ? '«'.$una->ceremonia->nombre.'», el '.$una->ceremonia->evento->fecha->locale('es')->isoFormat('D [de] MMMM [de] YYYY')
            : 'otra graduación de tu institución';

        return $this->respuesta(self::CONFIRMAR, ($porNombre ? 'Hay alguien con ese nombre en ' : 'Ya está en ').$donde.'.'
            .($enOtra === 'comprometida' ? ' Ya tiene venta, prendas o cuenta: para cambiar su ceremonia, pídelo a Master Express desde su ficha.' : ''),
            opciones: [...($mueve ? ['mover'] : []), 'dos', ...($porNombre ? ['otra'] : [])], enOtra: $enOtra);
    }

    /** @param array<string, string> $errores @param list<string> $opciones @return array<string, mixed> */
    private function respuesta(string $estado, string $mensaje = '', array $errores = [], array $opciones = [], ?string $accion = null, ?int $registro = null, ?int $graduando = null, ?string $motivo = null, ?string $enOtra = null): array
    {
        return compact('estado', 'mensaje', 'errores', 'opciones', 'accion', 'registro', 'graduando', 'motivo') + ['en_otra' => $enOtra];
    }

    private function igual(?string $uno, ?string $otro): bool
    {
        return $this->clave->plegar((string) $uno) === $this->clave->plegar((string) $otro);
    }

    /** Solo graduaciones de la misma institución que no han pasado: de otra no se dice nada. @return Collection<int, Registro> */
    private function enOtrasCeremonias(Ceremonia $ceremonia, VinculoInstitucional $vinculo): Collection
    {
        $sedes = $vinculo->esPrincipal() ? null : $vinculo->sedesPermitidas()->pluck('id');
        $filas = Registro::query()->with(['graduando', 'ceremonia.evento'])->where('ceremonia_id', '<>', $ceremonia->id)
            ->whereHas('ceremonia.evento', fn ($eventos) => $eventos->whereNull('cancelado_en')
                ->where('institucion_id', $ceremonia->evento->institucion_id)->where('fecha', '>=', Evento::fechaOperativa()))->orderBy('id')->get();
        $comprometidas = Registro::query()->whereKey($filas->modelKeys())->comprometidos()->pluck('id')->flip();

        return $filas->toBase()->each(function (Registro $fila) use ($sedes, $comprometidas): void {
            $fila->setAttribute('nombre_plegado', $this->nombre($fila->graduando->nombre_completo));
            $fila->setAttribute('comprometida', $comprometidas->has($fila->id));
            // * El Apoyo de una sede no lee lo de las demás.
            $fila->setAttribute('a_la_vista', $sedes === null || $sedes->contains($fila->ceremonia->evento->sede_id));
        });
    }

    /** Lo que se le responde a la institución: sin la ficha con la que coincide. @param list<array<string, mixed>> $analisis @return list<array<string, mixed>> */
    public static function paraInstitucion(array $analisis): array
    {
        return array_map(fn (array $fila): array => [
            'estado' => $fila['estado'], 'mensaje' => $fila['mensaje'], 'errores' => (object) $fila['errores'], 'opciones' => $fila['opciones'],
            'en_otra' => $fila['en_otra'],
        ], $analisis);
    }

    public static function pendiente(int $ceremonia, array $fila): bool
    {
        return RevisionListado::query()->where('pendiente', RevisionListado::clave($ceremonia, $fila['tipo_documento'], $fila['numero_documento']))->exists();
    }
}
