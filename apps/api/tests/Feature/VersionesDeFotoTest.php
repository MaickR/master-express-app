<?php

namespace Tests\Feature;

use App\Servicios\AlmacenDeFotos;
use App\Servicios\VersionesDeFoto;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Soporte\FotoFicticia;
use Tests\TestCase;

class VersionesDeFotoTest extends TestCase
{
    /** @var list<string> */
    private array $temporales = [];

    protected function tearDown(): void
    {
        array_map(unlink(...), array_filter($this->temporales, is_file(...)));
        parent::tearDown();
    }

    public function test_la_original_pierde_los_datos_de_la_camara_y_no_se_recomprime(): void
    {
        $sinExif = FotoFicticia::jpg();
        $entrada = FotoFicticia::jpg(orientacion: 6).'VIDEO-CON-UBICACION';
        $archivo = $this->guardar($entrada);
        $this->assertSame('CAMARA-SECRETA', @exif_read_data($archivo)['Make']);
        $this->assertSame(['tipo' => 'jpg', 'ancho' => 300, 'alto' => 400, 'tomada_el' => '2026-12-10'], VersionesDeFoto::revisar($archivo));

        ['datos' => $limpia, 'orientacion' => $orientacion] = VersionesDeFoto::sinDatos($entrada, 'jpg');
        $this->assertSame(6, $orientacion);
        foreach (['CAMARA', 'COMENTARIO', '2026:12', 'VIDEO'] as $dato) {
            $this->assertStringNotContainsString($dato, $limpia);
        }
        $leida = exif_read_data($this->guardar($limpia));
        $this->assertSame(6, $leida['Orientation']);
        $this->assertArrayNotHasKey('GPS', array_flip(explode(', ', $leida['SectionsFound'])));
        // Desde las tablas de la imagen hasta el final, byte por byte igual.
        $this->assertSame(substr($sinExif, strpos($sinExif, "\xFF\xDB")), substr($limpia, strpos($limpia, "\xFF\xDB")));
    }

    /** @return array<int, array{int, list<string>}> */
    public static function orientaciones(): array
    {
        // Color que debe quedar en: arriba izquierda, arriba derecha, abajo izquierda y abajo derecha.
        return [
            1 => [1, ['rojo', 'verde', 'azul', 'azul']], 2 => [2, ['verde', 'rojo', 'azul', 'azul']], 3 => [3, ['azul', 'azul', 'verde', 'rojo']], 4 => [4, ['azul', 'azul', 'rojo', 'verde']],
            5 => [5, ['rojo', 'azul', 'verde', 'azul']], 6 => [6, ['azul', 'rojo', 'azul', 'verde']], 7 => [7, ['azul', 'verde', 'azul', 'rojo']], 8 => [8, ['verde', 'azul', 'rojo', 'azul']],
        ];
    }

    #[DataProvider('orientaciones')]
    public function test_la_liviana_y_la_muestra_quedan_derechas(int $orientacion, array $esperados): void
    {
        $rutas = VersionesDeFoto::preparar($this->guardar(FotoFicticia::jpg(orientacion: $orientacion)), 'jpg');
        array_push($this->temporales, ...array_values($rutas));
        $liviana = imagecreatefromjpeg($rutas['liviana']);
        [$ancho, $alto] = [imagesx($liviana), imagesy($liviana)];
        $this->assertSame($orientacion >= 5 ? [300, 400] : [400, 300], [$ancho, $alto]);
        $color = function (int $x, int $y) use ($liviana): string {
            $rgb = imagecolorat($liviana, $x, $y);
            $partes = ['rojo' => $rgb >> 16 & 255, 'verde' => $rgb >> 8 & 255, 'azul' => $rgb & 255];

            return (string) array_search(max($partes), $partes, true);
        };
        $this->assertSame($esperados, [$color(20, 20), $color($ancho - 20, 20), $color(20, $alto - 40), $color($ancho - 20, $alto - 40)]);
        $this->assertNotSame(file_get_contents($rutas['liviana']), file_get_contents($rutas['muestra']));
        $this->assertStringNotContainsString('CAMARA', file_get_contents($rutas['liviana']).file_get_contents($rutas['muestra']));
    }

    public function test_un_png_pierde_sus_textos_y_conserva_la_imagen(): void
    {
        $png = FotoFicticia::png();
        $texto = 'tEXtComment'."\0".'UBICACION-SECRETA';
        $conTexto = substr($png, 0, 33).pack('N', strlen($texto) - 4).$texto.pack('N', crc32($texto)).substr($png, 33);
        $this->assertSame($png, VersionesDeFoto::sinDatos($conTexto, 'png')['datos']);
    }

    public function test_rechaza_lo_que_no_es_una_foto_completa(): void
    {
        $foto = FotoFicticia::jpg();
        foreach (['<?php echo 1;', '%PDF-1.7 %%EOF', substr($foto, 0, 900), substr(FotoFicticia::png(), 0, 300), 'GIF89a'.str_repeat("\0", 60), ''] as $datos) {
            try {
                VersionesDeFoto::revisar($this->guardar($datos));
                $this->fail('Se aceptó un archivo que no es una foto.');
            } catch (ValidationException $rechazo) {
                $this->assertArrayHasKey('foto', $rechazo->errors());
            }
        }
        $pesada = $this->guardar($foto.str_repeat('x', AlmacenDeFotos::MAXIMO_BYTES));
        $this->expectExceptionMessage('25 MB');
        VersionesDeFoto::revisar($pesada);
    }

    public function test_una_foto_que_no_se_abre_no_deja_archivos_temporales(): void
    {
        // Las partes del archivo están completas, pero la imagen que llevan no se puede leer.
        $png = FotoFicticia::png();
        $inicio = strpos($png, 'IDAT') + 4;
        $danada = $this->guardar(substr_replace($png, str_repeat("\0", 200), $inicio, 200));
        $antes = glob(sys_get_temp_dir().'/mef*');
        try {
            VersionesDeFoto::preparar($danada, 'png');
            $this->fail('Se preparó una foto dañada.');
        } catch (ValidationException) {
            $this->assertSame($antes, glob(sys_get_temp_dir().'/mef*'));
        }
    }

    public function test_r2_firma_enlaces_de_cinco_minutos_sin_llamar_a_nadie(): void
    {
        config(['portal.disco' => 'r2', 'filesystems.disks.r2' => ['key' => 'llave-ficticia', 'secret' => 'secreto-ficticio', 'bucket' => 'deposito', 'endpoint' => 'https://cuenta.r2.cloudflarestorage.com'] + config('filesystems.disks.r2')]);
        Storage::forgetDisk('r2');
        $subir = AlmacenDeFotos::enlaceParaSubir('subidas/a.jpg');
        parse_str((string) parse_url($subir['url'], PHP_URL_QUERY), $firma);
        // Nunca más de cinco minutos. El SDK resta lo que tarde en cargar antes de firmar.
        $cincoMinutos = fn (array $firma): bool => (int) $firma['X-Amz-Expires'] <= 300 && (int) $firma['X-Amz-Expires'] > 270;
        $this->assertTrue($cincoMinutos($firma), $firma['X-Amz-Expires']);
        // El SDK no firma el tipo: por eso el servidor lo revisa después. Tampoco pide sumas de control, que R2 no acepta.
        $this->assertSame('host', $firma['X-Amz-SignedHeaders']);
        $this->assertStringNotContainsStringIgnoringCase('checksum', $subir['url']);
        $this->assertStringNotContainsString('secreto-ficticio', $subir['url']);

        $bajar = AlmacenDeFotos::enlace('fotos/x/original.jpg', 'Foto de grado 01.jpg');
        parse_str((string) parse_url($bajar, PHP_URL_QUERY), $firma);
        $this->assertTrue($cincoMinutos($firma), $firma['X-Amz-Expires']);
        $this->assertSame('attachment; filename="Foto-de-grado-01.jpg"', $firma['response-content-disposition']);
        $this->put('/api/almacen/subida?ruta=subidas/a.jpg')->assertNotFound();
    }

    public function test_el_almacen_local_solo_acepta_su_firma_y_se_vence(): void
    {
        Storage::fake('local');
        ['url' => $url] = AlmacenDeFotos::enlaceParaSubir('subidas/a.jpg');
        $foto = FotoFicticia::jpg();
        $subir = fn (string $a, string $tipo = 'image/jpeg') => $this->call('PUT', $a, server: ['CONTENT_TYPE' => $tipo, 'CONTENT_LENGTH' => strlen($foto)], content: $foto);
        $subir('/api/almacen/subida?ruta=subidas/a.jpg')->assertForbidden();
        $subir(str_replace('a.jpg', 'b.jpg', $url))->assertForbidden();
        $subir($url, 'text/html')->assertForbidden();
        $subir($url)->assertNoContent();
        $this->assertSame($foto, Storage::disk('local')->get('subidas/a.jpg'));
        $this->call('PUT', $url, server: ['CONTENT_TYPE' => 'image/jpeg', 'CONTENT_LENGTH' => AlmacenDeFotos::MAXIMO_BYTES + 1], content: $foto)->assertStatus(413);
        // Un enlace para subir no sirve para ver.
        $this->get(str_replace('subida', 'archivo', $url))->assertForbidden();
        $ver = AlmacenDeFotos::enlace('subidas/a.jpg');
        $this->get($ver)->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->travel(6)->minutes();
        $this->get($ver)->assertForbidden();
        $subir($url)->assertForbidden();
    }

    private function guardar(string $datos): string
    {
        $this->temporales[] = $archivo = (string) tempnam(sys_get_temp_dir(), 'mep');
        file_put_contents($archivo, $datos);

        return $archivo;
    }
}
