<?php

namespace App\Console\Commands;

use App\Actions\Autenticacion\CorreoFicticio;
use App\Models\Rol;
use App\Models\User;
use Closure;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use PDOException;

class CrearCuentaDePrueba extends Command
{
    protected $signature = 'auth:crear-cuenta-prueba {--desde-stdin : Recibe las cuentas en JSON desde el lanzador de pruebas}';

    protected $description = 'Crea una cuenta ficticia interna en la base MySQL local de desarrollo';

    public function handle(): int
    {
        if (! app()->environment('local') || (! $this->option('desde-stdin') && ! $this->input->isInteractive())) {
            $this->error('Use una terminal interactiva en el entorno local.');

            return self::FAILURE;
        }

        $conexion = DB::connection();

        if ($conexion->getDriverName() !== 'mysql'
            || $conexion->getConfig('host') !== '127.0.0.1'
            || $conexion->getDatabaseName() !== 'masterexpress_control_dev') {
            $this->error('La conexión debe apuntar a MySQL local de desarrollo.');

            return self::FAILURE;
        }

        try {
            if ($conexion->selectOne('SELECT DATABASE() AS nombre')->nombre !== 'masterexpress_control_dev') {
                $this->error('MySQL identificó una base diferente a la autorizada.');

                return self::FAILURE;
            }

            return $this->option('desde-stdin') ? $this->crearDesdeElLanzador() : $this->crearCuenta();
        } catch (UniqueConstraintViolationException) {
            $this->error('Ya existe una cuenta con ese correo.');
        } catch (PDOException) {
            $this->error('MySQL no pudo completar la operación. Verifique la conexión, el esquema y los permisos.');
        }

        return self::FAILURE;
    }

    /** Las cuentas llegan por la entrada estándar para que ninguna contraseña quede en la línea de comandos. */
    private function crearDesdeElLanzador(): int
    {
        $cuentas = json_decode((string) stream_get_contents(STDIN, 8192), true);
        $valida = Validator::make(['cuentas' => $cuentas], [
            'cuentas' => ['required', 'array', 'list', 'max:10'],
            'cuentas.*.nombres' => ['required', 'string', 'max:100'],
            'cuentas.*.apellidos' => ['required', 'string', 'max:100'],
            'cuentas.*.correo' => ['required', 'email:rfc', 'max:255', 'lowercase', $this->soloFicticio(...)],
            'cuentas.*.rol' => ['required', Rule::in(User::ROLES_INTERNOS)],
            'cuentas.*.clave' => ['required', 'string', 'min:12', 'max:72'],
        ])->passes();
        if (! $valida) {
            $this->error('Las cuentas de prueba no son válidas.');

            return self::FAILURE;
        }

        DB::transaction(function () use ($cuentas): void {
            foreach ($cuentas as $datos) {
                $usuario = new User(['email' => $datos['correo'], 'password' => $datos['clave']]);
                $usuario->asignarNombreInterno($datos, 'cuenta');
                $usuario->save();
                $usuario->roles()->attach(Rol::query()->where('codigo', $datos['rol'])->sole(['id'])->id);
            }
        });
        $this->info('Cuentas ficticias creadas.');

        return self::SUCCESS;
    }

    private function soloFicticio(string $campo, mixed $valor, Closure $fallar): void
    {
        if (! is_string($valor) || ! CorreoFicticio::es($valor)) {
            $fallar('El correo no es de un dominio ficticio.');
        }
    }

    private function crearCuenta(): int
    {
        $nombre = trim((string) $this->ask('Nombre ficticio'));
        $correo = Str::lower(trim((string) $this->ask('Correo ficticio (@'.implode(', @', CorreoFicticio::DOMINIOS).')')));
        $entradaValida = Validator::make(['nombre' => $nombre, 'correo' => $correo], [
            'nombre' => ['required', 'string', 'max:255'],
            'correo' => ['required', 'email:rfc', 'max:255', $this->soloFicticio(...)],
        ])->passes();

        if (! $entradaValida) {
            $this->error('Indique un nombre y un correo de los dominios ficticios.');

            return self::FAILURE;
        }

        $roles = $this->choice('Seleccione uno o varios roles separados por coma', User::ROLES_DE_ACCESO, null, null, true);
        $idsDeRoles = Rol::query()->whereIn('codigo', $roles)->pluck('id');

        if ($idsDeRoles->isEmpty() || $idsDeRoles->count() !== count(array_unique($roles))) {
            $this->error('El catálogo de roles no está disponible.');

            return self::FAILURE;
        }

        $clave = $this->secret('Contraseña de prueba (mínimo 12 caracteres y máximo 72 bytes)', false);
        $confirmacion = $this->secret('Confirme la contraseña de prueba', false);

        if (! is_string($clave) || mb_strlen($clave) < 12 || strlen($clave) > 72 || $clave !== $confirmacion) {
            $this->error('Las contraseñas deben coincidir y cumplir los límites indicados.');

            return self::FAILURE;
        }

        DB::transaction(function () use ($nombre, $correo, $clave, $idsDeRoles): void {
            $usuario = User::query()->create(['name' => $nombre, 'email' => $correo, 'password' => $clave]);
            $usuario->roles()->attach($idsDeRoles);
        });

        $this->info('Cuenta ficticia creada.');

        return self::SUCCESS;
    }
}
