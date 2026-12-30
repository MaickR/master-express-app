<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Fortify\Contracts\LogoutResponse;

class MiSesionController
{
    public function __invoke(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $roles = $usuario->codigosDeSesion();

        if ($roles === [] && in_array('inventario', $usuario->codigosDeAcceso(), true)) {
            return response()->json(['message' => 'Actualiza MasterExpress Control para entrar a Taller.'], 403)
                ->header('Cache-Control', 'no-store');
        }

        if ($roles === []) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json(['message' => 'La cuenta ya no tiene acceso.'], 403)
                ->header('Cache-Control', 'no-store');
        }

        return response()->json(['data' => [
            'id' => $usuario->getKey(),
            'nombre' => $usuario->name,
            ...($usuario->nombres !== null && $usuario->apellidos !== null && array_intersect(User::ROLES_INTERNOS, $roles) !== []
                ? ['nombres' => $usuario->nombres, 'apellidos' => $usuario->apellidos] : []),
            'correo' => $usuario->email,
            'roles' => $roles,
            'guias_vistas' => Schema::hasTable('guias_rol')
                ? DB::table('guias_rol')->where('user_id', $usuario->getKey())->whereIn('rol', $roles)->pluck('rol')->values()
                : $roles,
            ...($usuario->cambio_clave_pendiente ? ['cambio_clave_pendiente' => true] : []),
        ]])->header('Cache-Control', 'no-store');
    }

    /** Cierra solo este equipo. Contraseña, suspensión y revocación cierran todos con RevocarSesiones. */
    public function cerrar(Request $request): LogoutResponse
    {
        // * logout() rotaría el recuerdo de la cuenta y sacaría a los demás equipos.
        Auth::guard('web')->logoutCurrentDevice();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return app(LogoutResponse::class);
    }
}
