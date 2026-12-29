<?php

namespace App\Http\Requests;

use App\Servicios\Celular;
use App\Servicios\Nit;
use App\Servicios\ServiciosPedidos;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** Lo que la institución escribe en una solicitud. El ámbito y el nivel los comprueba la acción, con la fila bloqueada. */
class GuardarPeticion extends FormRequest
{
    public const array SERVICIOS = ['fotografia', 'togas', 'birretes', 'estolas', 'otro'];

    private const array CAMPOS = [
        'graduacion' => 'sede_id,fecha,lugar,ceremonias,servicios,servicio_otro,contacto_nombre,contacto_celular,observaciones',
        'cambio' => 'evento_id,evento_revision,fecha,lugar,ceremonias,mensaje',
        'cancelacion' => 'evento_id,mensaje',
        'correccion' => 'nombre,nit,ciudad,mensaje',
        'consulta' => 'evento_id,mensaje',
        'retiro' => 'registro_id,mensaje',
        'traslado' => 'registro_id,ceremonia_id,mensaje',
        'representante' => 'nombre,cargo,email,telefono,nivel,sedes',
    ];

    public function authorize(): bool
    {
        return true;
    }

    /** Un borrador ya guardado siempre es de una graduación: los demás formularios son cortos. */
    public function tipo(): string
    {
        return $this->route('peticion') === null ? (string) $this->json('tipo') : 'graduacion';
    }

    public function esBorrador(): bool
    {
        return $this->json('borrador') === true || $this->routeIs('mi-institucion.solicitudes.guardar');
    }

    public function validationData(): array
    {
        return $this->isJson() ? $this->json()->all() : [];
    }

    protected function prepareForValidation(): void
    {
        $datos = $this->json()->all();
        if (! is_array($datos['datos'] ?? null)) {
            return;
        }
        foreach (['email' => fn (string $valor): string => mb_strtolower(trim($valor)),
            'telefono' => Celular::normalizar(...), 'contacto_celular' => Celular::normalizar(...)] as $campo => $limpiar) {
            if (is_string($datos['datos'][$campo] ?? null)) {
                $datos['datos'][$campo] = $limpiar($datos['datos'][$campo]);
            }
        }
        $this->json()->replace($datos);
    }

    public function rules(): array
    {
        $crea = $this->route('peticion') === null;
        $tipo = array_key_exists($this->tipo(), self::CAMPOS) ? $this->tipo() : 'consulta';

        return [
            'tipo' => $crea ? ['required', 'in:'.implode(',', array_keys(self::CAMPOS))] : ['prohibited'],
            'operation_id' => $crea ? ['required', 'uuid'] : ['prohibited'],
            'borrador' => $crea ? ['sometimes', 'boolean'] : ['prohibited'],
            'revision' => $crea ? ['prohibited'] : ['required', 'integer', 'min:1'],
            'datos' => ['required', 'array:'.self::CAMPOS[$tipo]],
            ...$this->reglasDe($tipo),
        ];
    }

    /** @return array<string, mixed> */
    private function reglasDe(string $tipo): array
    {
        $mensaje = ['bail', 'required', 'string', 'min:5', 'max:1000'];
        $exigido = $this->esBorrador() ? 'nullable' : 'required';

        return match ($tipo) {
            'graduacion' => [
                'datos.sede_id' => [$exigido, 'integer', 'min:1'],
                'datos.fecha' => [$exigido, 'date_format:Y-m-d'],
                'datos.lugar' => ['nullable', 'string', 'max:255'],
                'datos.ceremonias' => [$exigido, 'array', 'list', 'between:1,6'],
                'datos.ceremonias.*' => ['array:nombre,hora,graduandos_previstos,programas_previstos,servicios,servicio_otro'],
                'datos.ceremonias.*.nombre' => ['nullable', 'string', 'max:120'],
                'datos.ceremonias.*.hora' => ['nullable', 'date_format:H:i'],
                'datos.ceremonias.*.graduandos_previstos' => [$exigido, 'integer', 'between:1,5000'],
                'datos.ceremonias.*.programas_previstos' => ['nullable', 'string', 'max:255'],
                // * Solo la ceremonia que necesita algo distinto. Sin este dato usa los servicios del día.
                'datos.ceremonias.*.servicios' => ['nullable', 'array', 'list', 'max:5', function (string $campo, mixed $valor, Closure $falla): void {
                    if (is_array($valor) && (array_diff($valor, self::SERVICIOS) !== [] || count(array_unique($valor)) !== count($valor))) {
                        $falla('Elige los servicios de la lista.');
                    }
                }],
                'datos.ceremonias.*.servicios.*' => ['string'],
                'datos.ceremonias.*.servicio_otro' => ['nullable', 'string', 'max:120'],
                'datos.servicios' => ['nullable', 'array', 'list', 'max:5'],
                'datos.servicios.*' => ['distinct', 'in:'.implode(',', self::SERVICIOS)],
                'datos.servicio_otro' => ['nullable', 'string', 'max:120'],
                'datos.contacto_nombre' => $this->esBorrador() ? ['nullable', 'string', 'max:150'] : ReglasDeContacto::nombre(),
                'datos.contacto_celular' => $this->esBorrador() ? ['nullable', 'string', 'max:30'] : ReglasDeContacto::telefono(),
                'datos.observaciones' => ['nullable', 'string', 'max:1000'],
            ],
            'cambio' => [
                'datos.evento_id' => ['required', 'integer', 'min:1'],
                'datos.evento_revision' => ['required', 'integer', 'min:1'],
                'datos.fecha' => ['nullable', 'date_format:Y-m-d'],
                'datos.lugar' => ['nullable', 'string', 'max:255'],
                'datos.ceremonias' => ['nullable', 'array', 'list', 'max:6'],
                'datos.ceremonias.*' => ['array:id,hora,graduandos_previstos,programas_previstos'],
                'datos.ceremonias.*.id' => ['required', 'integer', 'min:1', 'distinct'],
                'datos.ceremonias.*.hora' => ['nullable', 'date_format:H:i'],
                'datos.ceremonias.*.graduandos_previstos' => ['nullable', 'integer', 'between:1,5000'],
                'datos.ceremonias.*.programas_previstos' => ['nullable', 'string', 'max:255'],
                'datos.mensaje' => ['nullable', 'string', 'max:1000'],
            ],
            'cancelacion' => ['datos.evento_id' => ['required', 'integer', 'min:1'], 'datos.mensaje' => $mensaje],
            'correccion' => [
                'datos.nombre' => ReglasDeContacto::textoInstitucional(200, obligatorio: false),
                'datos.nit' => ReglasDeContacto::nit(obligatorio: false),
                'datos.ciudad' => ReglasDeContacto::textoInstitucional(100, obligatorio: false),
                'datos.mensaje' => ['nullable', 'required_without_all:datos.nombre,datos.nit,datos.ciudad', 'string', 'max:1000'],
            ],
            'consulta' => ['datos.evento_id' => ['nullable', 'integer', 'min:1'], 'datos.mensaje' => $mensaje],
            'retiro' => ['datos.registro_id' => ['required', 'integer', 'min:1'], 'datos.mensaje' => $mensaje],
            'traslado' => [
                'datos.registro_id' => ['required', 'integer', 'min:1'], 'datos.ceremonia_id' => ['required', 'integer', 'min:1'],
                'datos.mensaje' => ['nullable', 'string', 'max:1000'],
            ],
            'representante' => [
                'datos.nombre' => ReglasDeContacto::nombre(),
                'datos.cargo' => ReglasDeContacto::textoInstitucional(100, obligatorio: false),
                'datos.email' => ReglasDeContacto::correo(),
                'datos.telefono' => ReglasDeContacto::telefono(obligatorio: false),
                'datos.nivel' => ['required', 'in:principal,apoyo'],
                'datos.sedes' => ['nullable', 'required_if:datos.nivel,apoyo', 'array', 'list', 'max:50'],
                'datos.sedes.*' => ['integer', 'min:1', 'distinct'],
            ],
        };
    }

    public function after(): array
    {
        return [function (Validator $validador): void {
            $ajenos = array_diff(array_keys($validador->getData()), ['tipo', 'operation_id', 'borrador', 'revision', 'datos']);
            if ($ajenos !== [] || ($this->json('borrador') === true && $this->tipo() !== 'graduacion')) {
                $validador->errors()->add('solicitud', 'La solicitud contiene campos no admitidos.');
            }
        }];
    }

    /** @return array<string, mixed> */
    public function datos(): array
    {
        $datos = array_filter($this->validated('datos'), fn ($valor) => $valor !== null && $valor !== []);
        if (isset($datos['nit'])) {
            $datos['nit'] = Nit::normalizar($datos['nit']);
        }

        return ServiciosPedidos::soloDistintos($datos);
    }

    public function messages(): array
    {
        return [
            'datos.sede_id.*' => 'Elige la sede.',
            'datos.fecha.*' => 'Elige la fecha.',
            'datos.lugar.*' => 'Escribe el lugar (hasta 255 caracteres).',
            'datos.ceremonias.*.graduandos_previstos.*' => 'Escribe cuántos graduandos esperan, entre 1 y 5000.',
            'datos.ceremonias.*.hora.*' => 'Escribe la hora.',
            'datos.ceremonias.*.servicios.*' => 'Elige los servicios de la lista.',
            'datos.ceremonias.*.servicio_otro.*' => 'Cuenta en pocas palabras qué más necesita esa ceremonia.',
            'datos.ceremonias.*' => 'Son entre una y seis ceremonias.',
            'datos.servicio_otro.*' => 'Cuenta en pocas palabras qué más necesitan.',
            'datos.contacto_nombre.*' => 'Escribe el nombre de la persona de contacto.',
            'datos.contacto_celular.*' => Celular::MENSAJE,
            'datos.observaciones.*' => 'Escribe hasta 1000 caracteres.',
            'datos.mensaje.required_without_all' => 'Escribe el dato correcto o cuéntanos qué está mal.',
            'datos.mensaje.*' => 'Cuéntanos qué necesitas, entre 5 y 1000 caracteres.',
            'datos.ceremonia_id.*' => 'Elige a qué ceremonia pasa.',
            'datos.nombre.*' => 'Escribe el nombre.',
            'datos.ciudad.*' => 'Escribe la ciudad.',
            'datos.cargo.*' => 'Escribe el cargo (hasta 100 caracteres).',
            'datos.email.*' => 'Escribe un correo válido.',
            'datos.telefono.*' => Celular::MENSAJE,
            'datos.nivel.*' => 'Elige si maneja toda la institución o solo una sede.',
            'datos.sedes.*' => 'Elige al menos una sede.',
            'datos.array' => 'La solicitud contiene campos no admitidos.',
        ];
    }
}
