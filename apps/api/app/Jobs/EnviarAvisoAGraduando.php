<?php

namespace App\Jobs;

use App\Actions\Autenticacion\ConexionResend;
use App\Actions\Autenticacion\HistorialCorreo;
use App\Actions\Autenticacion\OrigenPublico;
use App\Actions\Autenticacion\TransporteDeCorreoSeguro;
use App\Models\AvisoAGraduando;
use App\Models\Evento;
use App\Models\Foto;
use App\Models\FotoDePersona;
use App\Models\Registro;
use App\Servicios\AvisosAGraduandos;
use App\Servicios\CambioEnPalabras;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/** Envía un aviso guardado. El texto se arma al salir, así dice lo que es cierto en ese momento. */
class EnviarAvisoAGraduando implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    /** Sin conexión se insiste cada hora por un día. El límite diario del servicio no gasta intentos. */
    private const int INTENTOS = 24;

    public function __construct(private readonly int $avisoId) {}

    public static function encolar(int $aviso, ?DateTimeInterface $sale = null): void
    {
        $trabajo = (new self($aviso))->onConnection('database')->onQueue(app(TransporteDeCorreoSeguro::class)->colaPara('registro-graduando'));
        Bus::dispatch($sale !== null && $sale > now() ? $trabajo->delay($sale) : $trabajo);
    }

    public static function haceFalta(int $aviso): bool
    {
        return (new self($aviso))->texto(self::conDatos($aviso)) !== null;
    }

    private static function conDatos(int $aviso): AvisoAGraduando
    {
        return AvisoAGraduando::query()->with(['registro.ceremonia.evento.institucion', 'movimiento.evento'])->findOrFail($aviso);
    }

    public function handle(TransporteDeCorreoSeguro $transporte, OrigenPublico $origen): void
    {
        // Quien lo toma primero lo envía: dos trabajadores no repiten el correo.
        if (AvisoAGraduando::query()->whereKey($this->avisoId)->where('estado', AvisoAGraduando::PENDIENTE)->where('sale_en', '<=', now())
            ->update(['estado' => AvisoAGraduando::ENVIANDO, 'updated_at' => now()]) !== 1) {
            return;
        }
        $aviso = self::conDatos($this->avisoId);
        if ($aviso->tipo === AvisoAGraduando::FOTOS && $this->yaSalioHoy($aviso)) {
            $this->esperar($aviso, AvisosAGraduandos::manana());

            return;
        }
        $texto = $this->texto($aviso);
        if ($texto === null) {
            $this->cerrar($aviso, AvisoAGraduando::OMITIDO);

            return;
        }
        $correo = AvisosAGraduandos::correoDe($aviso->graduando_id);
        if (blank($correo)) {
            $this->cerrar($aviso, AvisoAGraduando::FALLIDO, 'sin_correo');

            return;
        }
        $tipo = $aviso->tipo === AvisoAGraduando::FOTOS ? 'fotos_listas' : 'ceremonia_cambiada';
        try {
            throw_unless($transporte->habilitar($correo), RuntimeException::class);
            $enviado = Mail::send(['html' => 'correo.aviso', 'text' => 'correo.aviso-texto'], ['url' => $origen->paraCorreo($correo).$texto['ruta']] + $texto,
                fn (Message $mensaje) => $mensaje->to($correo)->subject($texto['asunto'].' | MasterExpress'));
            throw_if($enviado === null, RuntimeException::class);
        } catch (Throwable $error) {
            $codigo = ConexionResend::rechazo($error);
            // * Solo se repite lo que con seguridad no salió: el límite del servicio o una conexión que nunca abrió.
            $limite = in_array($codigo, [429, 421, 450, 451, 452], true);
            if ($limite || (ConexionResend::nuncaConecto($error) && $aviso->intentos + 1 < self::INTENTOS)) {
                $this->esperar($aviso, CarbonImmutable::now()->addHour()->addSeconds($aviso->id % 600), $limite ? 0 : 1);

                return;
            }
            $this->cerrar($aviso, AvisoAGraduando::FALLIDO, $codigo === null ? 'sin_confirmar' : 'rechazado');
            HistorialCorreo::registrar($tipo, 'fallido', 'aviso:'.$aviso->id);

            return;
        }
        $aviso->forceFill(['estado' => AvisoAGraduando::ENVIADO, 'enviado_en' => now(), 'motivo' => null])->saveOrFail();
        HistorialCorreo::registrar($tipo, config('mail.default') === 'array' ? 'procesado_local' : 'aceptado', 'aviso:'.$aviso->id);
    }

    public function failed(?Throwable $error): void
    {
        AvisoAGraduando::query()->whereKey($this->avisoId)->where('estado', AvisoAGraduando::ENVIANDO)->update(['estado' => AvisoAGraduando::FALLIDO, 'motivo' => 'sin_confirmar', 'updated_at' => now()]);
    }

    /** @return array<string, mixed>|null */
    private function texto(AvisoAGraduando $aviso): ?array
    {
        $evento = $aviso->registro->ceremonia->evento;
        $ceremonia = ['Ceremonia' => $aviso->registro->ceremonia->nombre, 'Institución' => $evento->institucion->nombre];
        if ($aviso->tipo === AvisoAGraduando::FOTOS) {
            $fotos = FotoDePersona::query()->whereIn('registro_id', Registro::query()->whereIn('graduando_id', AvisosAGraduandos::mismaPersona($aviso->graduando_id))->select('id'))
                ->where('estado', FotoDePersona::PUBLICADA)->whereHas('foto', fn ($foto) => $foto->where('estado', Foto::LISTA))->get(['id', 'vista_en']);
            $nuevas = $fotos->whereNull('vista_en')->count();
            if ($nuevas === 0) {
                return null;
            }
            $conCuenta = AvisosAGraduandos::cuenta($aviso->graduando_id) !== null;

            return ['asunto' => 'Tus fotos están listas', 'parrafo' => 'Ya puedes ver tus fotos de grado en tu portal de Master Express.',
                'datos' => $ceremonia + ['Fotos nuevas' => (string) $nuevas],
                'boton' => $conCuenta ? 'Ver mis fotos' : 'Crear mi cuenta', 'ruta' => $conCuenta ? '/portal/graduando?seccion=fotos' : '/registro/graduando',
                'cierre' => $conCuenta ? 'Si tienes un saldo, verás una muestra y podrás descargarlas al completar el pago.' : 'Crea tu cuenta con este mismo correo y con tu documento, y las verás al entrar.'];
        }
        if ($evento->cancelado_en !== null xor $aviso->tipo === AvisoAGraduando::CANCELACION) {
            return null;
        }
        if ($aviso->tipo === AvisoAGraduando::CANCELACION) {
            return ['asunto' => 'Tu ceremonia fue cancelada', 'parrafo' => 'Master Express canceló tu ceremonia de grado.',
                'datos' => $ceremonia + ['Estaba para el' => Evento::fechaLarga($evento->fecha->toDateString())], 'boton' => 'Entrar a mi portal', 'ruta' => '/portal/graduando',
                'cierre' => 'Lo que compraste sigue en tu portal y por ahora no tienes que pagar nada más. Si tienes dudas, escríbenos desde «Ayuda».'];
        }
        $cambios = AvisosAGraduandos::cambiosDe($aviso->movimiento, $aviso->registro);
        // Si volvió a cambiar antes de salir este correo, el siguiente trae los datos de ahora.
        if ($cambios === [] || array_any($cambios, fn (array $cambio): bool => self::ahora($aviso->registro, $cambio) !== ($cambio['despues'] ?? null))) {
            return null;
        }

        return ['asunto' => 'Cambió tu ceremonia', 'parrafo' => 'Master Express cambió tu ceremonia de grado. Así estaba y así queda:',
            'datos' => $ceremonia + CambioEnPalabras::datos($aviso->movimiento, $cambios, conCeremonia: false), 'boton' => 'Ver mi ceremonia', 'ruta' => '/portal/graduando', 'cierre' => 'Lo demás sigue igual.'];
    }

    /** @param array<string, mixed> $cambio */
    private static function ahora(Registro $registro, array $cambio): ?string
    {
        return match (true) {
            $cambio['campo'] === 'fecha' => $registro->ceremonia->evento->fecha->toDateString(),
            $cambio['campo'] === 'hora' => $registro->ceremonia->hora === null ? null : substr($registro->ceremonia->hora, 0, 5),
            default => ($cambio['ceremonia_id'] ?? null) === null ? $registro->ceremonia->evento->lugar : $registro->ceremonia->lugar,
        };
    }

    private function yaSalioHoy(AvisoAGraduando $aviso): bool
    {
        return AvisoAGraduando::query()->whereIn('graduando_id', AvisosAGraduandos::mismaPersona($aviso->graduando_id))->where('tipo', AvisoAGraduando::FOTOS)
            ->where('estado', AvisoAGraduando::ENVIADO)->where('enviado_en', '>=', AvisosAGraduandos::inicioDelDia())->exists();
    }

    private function esperar(AvisoAGraduando $aviso, CarbonImmutable $sale, int $gasta = 0): void
    {
        $aviso->forceFill(['estado' => AvisoAGraduando::PENDIENTE, 'sale_en' => $sale, 'intentos' => $aviso->intentos + $gasta])->saveOrFail();
        self::encolar($aviso->id, $sale);
    }

    private function cerrar(AvisoAGraduando $aviso, string $estado, ?string $motivo = null): void
    {
        $aviso->forceFill(['estado' => $estado, 'motivo' => $motivo])->saveOrFail();
    }
}
