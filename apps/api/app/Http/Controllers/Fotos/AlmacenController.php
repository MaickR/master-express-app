<?php

namespace App\Http\Controllers\Fotos;

use App\Http\Controllers\Controller;
use App\Servicios\AlmacenDeFotos;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * El almacén de este equipo se porta como R2: recibe y entrega archivos solo con un enlace firmado que vence.
 * Con R2 encendido estas dos rutas no existen.
 */
class AlmacenController extends Controller
{
    public function subir(Request $request): Response
    {
        $ruta = $this->rutaFirmada($request);
        abort_unless(str_starts_with($ruta, AlmacenDeFotos::SUBIDAS.'/'), 403);
        abort_unless($request->header('Content-Type') === AlmacenDeFotos::tipo($ruta), 403, 'El archivo no es del tipo anunciado.');
        $disco = AlmacenDeFotos::disco();
        abort_unless($disco->writeStream($ruta, $request->getContent(true)), 500);
        $llego = $disco->size($ruta);
        if ($llego === 0 || ($request->header('Content-Length') !== null && (int) $request->header('Content-Length') !== $llego)) {
            $disco->delete($ruta);
            abort(400, 'El archivo llegó incompleto.');
        }

        return response()->noContent()->withHeaders(['Cache-Control' => 'no-store']);
    }

    public function ver(Request $request): StreamedResponse
    {
        $ruta = $this->rutaFirmada($request);
        abort_unless(AlmacenDeFotos::disco()->exists($ruta), 404);
        $nombre = $request->query('nombre');

        return AlmacenDeFotos::disco()->response($ruta, is_string($nombre) ? $nombre : null, [
            'Content-Type' => AlmacenDeFotos::tipo($ruta), 'X-Content-Type-Options' => 'nosniff', 'Content-Security-Policy' => "default-src 'none'; sandbox",
            // La web y la API pueden estar en puertos distintos, y entre direcciones 127.0.0.1 «same-site» bloquea la imagen. Protege la firma.
            'Cache-Control' => 'private, no-store', 'Cross-Origin-Resource-Policy' => 'cross-origin',
        ], is_string($nombre) ? 'attachment' : 'inline');
    }

    private function rutaFirmada(Request $request): string
    {
        abort_unless(AlmacenDeFotos::enEsteEquipo(), 404);
        abort_unless($request->hasValidSignature(absolute: false), 403, 'El enlace venció.');
        $ruta = $request->query('ruta');
        abort_unless(is_string($ruta) && preg_match('~\A(?:subidas|descargas|fotos/[0-9a-f-]{36})/[0-9a-z-]+\.(?:jpg|png|zip)\z~', $ruta) === 1, 404);

        return $ruta;
    }
}
