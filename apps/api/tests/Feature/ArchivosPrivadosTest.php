<?php

namespace Tests\Feature;

use App\Servicios\ArchivosPrivados;
use App\Servicios\RevisionDePdf;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ArchivosPrivadosTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['portal.disco' => 'local']);
        Storage::fake('local');
    }

    public function test_la_imagen_se_guarda_dibujada_de_nuevo_y_sin_lo_escondido(): void
    {
        foreach (['jpg', 'png'] as $tipo) {
            $imagen = imagecreatetruecolor(3000, 1500);
            ob_start();
            $tipo === 'png' ? imagepng($imagen) : imagejpeg($imagen);
            $datos = (string) ob_get_clean();
            // El código va dentro del archivo, antes del cierre, y la imagen sigue siendo válida.
            $malo = $tipo === 'png' ? substr($datos, 0, 33).$this->trozoPng('<?php system($_GET[1]); ?>').substr($datos, 33) : substr($datos, 0, 2)."\xFF\xFE".pack('n', 30).str_pad('<?php system($_GET[1]); ?>', 28).substr($datos, 2);
            $ruta = ArchivosPrivados::guardarComprobante(base64_encode($malo), 'comprobantes', 'imagen');
            $guardada = Storage::disk('local')->get($ruta);

            $this->assertStringEndsWith('.'.$tipo, $ruta);
            $this->assertStringNotContainsString('<?php', $guardada);
            $this->assertSame([2400, 1200], array_slice(getimagesizefromstring($guardada), 0, 2));
        }
    }

    public function test_una_imagen_que_agota_la_memoria_se_rechaza_sin_abrirla(): void
    {
        $gigante = "\x89PNG\r\n\x1a\n".$this->trozo('IHDR', pack('NNCCCCC', 60000, 60000, 8, 2, 0, 0, 0)).$this->trozo('IEND', '');
        $this->assertRechaza($gigante, 'demasiado grande');
    }

    public function test_lo_que_no_es_imagen_ni_pdf_se_rechaza(): void
    {
        foreach (['<?php echo 1;', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "MZ\x90\0".str_repeat("\0", 200), 'GIF89a'.str_repeat("\0", 60)] as $datos) {
            $this->assertRechaza($datos, 'JPG o PNG');
        }
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_un_pdf_comun_se_recibe(): void
    {
        $pdf = $this->pdf("<< /Type /Catalog /Pages 2 0 R /OpenAction [3 0 R /Fit] >>");
        $this->assertNull(RevisionDePdf::problema($pdf));
        $this->assertStringEndsWith('.pdf', ArchivosPrivados::guardarComprobante(base64_encode($pdf), 'comprobantes', 'imagen'));
    }

    #[DataProvider('pdfsConTrampa')]
    public function test_un_pdf_con_trampa_no_se_recibe(string $objeto, string $motivo): void
    {
        $this->assertRechaza($this->pdf($objeto), $motivo);
    }

    public static function pdfsConTrampa(): array
    {
        $dentro = gzcompress('5 0 << /S /JavaScript /JS (app.alert(1)) >>');

        return [
            'código' => ['<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>', 'por seguridad'],
            'nombre en clave' => ['<< /OpenAction << /S /J#61vaScript /J#53 (app.alert(1)) >> >>', 'por seguridad'],
            'comprimido' => ["<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length 60 >>\nstream\n{$dentro}\nendstream", 'por seguridad'],
            'comprimido de otra forma' => ["<< /Type /ObjStm /Filter /ASCII85Decode >>\nstream\nabc\nendstream", 'por seguridad'],
            'escondido tras un comentario' => ["<< >>\n%stream\n<< /S /JavaScript >>\n%endstream", 'por seguridad'],
            'abre programas' => ['<< /S /Launch /F (cmd.exe) >>', 'por seguridad'],
            'archivo adjunto' => ['<< /Names << /EmbeddedFiles 9 0 R >> >>', 'por seguridad'],
            'con contraseña' => ['<< /Encrypt 8 0 R >>', 'contraseña'],
        ];
    }

    private function pdf(string $objeto): string
    {
        return "%PDF-1.7\n1 0 obj\n{$objeto}\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF\n";
    }

    private function assertRechaza(string $datos, string $motivo): void
    {
        try {
            ArchivosPrivados::guardarComprobante(base64_encode($datos), 'comprobantes', 'imagen');
            $this->fail('Se recibió un archivo que no se debía recibir.');
        } catch (ValidationException $error) {
            $this->assertStringContainsString($motivo, $error->errors()['imagen'][0]);
        }
    }

    private function trozoPng(string $texto): string
    {
        return $this->trozo('tEXt', "Comment\0".$texto);
    }

    private function trozo(string $tipo, string $datos): string
    {
        return pack('N', strlen($datos)).$tipo.$datos.pack('N', crc32($tipo.$datos));
    }
}
