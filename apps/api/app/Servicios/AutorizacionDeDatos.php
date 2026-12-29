<?php

namespace App\Servicios;

use App\Http\Requests\ReglasDeContacto;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Quién autorizó el uso de datos y fotos, cuándo y con qué texto. Un texto nuevo exige una versión nueva. */
final class AutorizacionDeDatos
{
    public const string VERSION = '2026-12-29';

    /** @var array<string, string> Los textos anteriores se conservan: prueban qué se aceptó. */
    public const array TEXTOS = [
        '2026-12-29' => 'Autorizo a Master Express a usar los datos y las fotos del graduando para organizar su graduación, atender su compra y entregarle sus fotos. Puedo pedir que se corrijan o se eliminen escribiendo a Master Express.',
    ];

    public const string TITULAR = 'titular';

    public const string ACUDIENTE = 'acudiente';

    public static function pendiente(User $cuenta): bool
    {
        return DB::table('autorizaciones_de_datos')->where('user_id', $cuenta->id)->where('version', self::VERSION)->doesntExist();
    }

    /** @return array<string, mixed> Reglas de quién autoriza. El menor necesita a su acudiente. */
    public static function reglas(bool $menor): array
    {
        $acudiente = $menor ? 'required' : 'prohibited';

        return [
            'mayor_de_edad' => ['bail', 'required', 'boolean:strict'],
            'acudiente_nombre' => $menor ? ReglasDeContacto::nombre() : [$acudiente],
            'acudiente_celular' => $menor ? ReglasDeContacto::telefono() : [$acudiente],
            'autoriza_datos' => ['bail', 'required', 'boolean:strict', 'accepted'],
            'version_autorizacion' => ['bail', 'required', 'string', 'in:'.self::VERSION],
        ];
    }

    /** @return array<string, string> */
    public static function mensajes(): array
    {
        return [
            'mayor_de_edad.*' => 'Dinos si ya cumpliste 18 años.',
            'acudiente_nombre.*' => 'Escribe el nombre completo de tu acudiente.',
            'acudiente_celular.*' => 'Escribe los 10 dígitos del celular de tu acudiente.',
            'autoriza_datos.*' => 'Necesitamos la autorización para continuar.',
            'version_autorizacion.*' => 'El texto de la autorización cambió. Recarga la página y léelo de nuevo.',
        ];
    }

    /** @param array<string, mixed> $datos */
    public static function guardar(User $cuenta, array $datos): void
    {
        $menor = ! $datos['mayor_de_edad'];
        if ($menor && $datos['acudiente_nombre'] === $cuenta->name) {
            throw ValidationException::withMessages(['acudiente_nombre' => 'Escribe el nombre de tu acudiente, no el tuyo.']);
        }
        $cuenta->forceFill([
            'mayor_de_edad' => ! $menor,
            'acudiente_nombre' => $menor ? $datos['acudiente_nombre'] : null,
            'acudiente_celular' => $menor ? $datos['acudiente_celular'] : null,
        ])->saveOrFail();
        DB::table('autorizaciones_de_datos')->insertOrIgnore([
            'user_id' => $cuenta->id, 'version' => self::VERSION, 'otorgada_por' => $menor ? self::ACUDIENTE : self::TITULAR,
            'nombre' => $menor ? $datos['acudiente_nombre'] : $cuenta->name, 'celular' => $menor ? $datos['acudiente_celular'] : $cuenta->telefono,
            'created_at' => now(),
        ]);
    }
}
