<?php

namespace App\Servicios;

/**
 * Un comprobante de banco es una hoja para leer. Un PDF que además ejecuta código, abre programas o trae archivos adentro no se recibe.
 * Es un filtro, no un antivirus: el archivo nunca se ejecuta en el servidor y quien lo abre lo ve dentro del navegador.
 */
final class RevisionDePdf
{
    public const string CON_CLAVE = 'con-clave';

    public const string ACTIVO = 'activo';

    /** Tope de lo que se descomprime, para que un archivo pequeño no agote la memoria. */
    private const int MAXIMO_ABIERTO = 20 * 1024 * 1024;

    private const string PELIGROSO = '~/(?:JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA|ImportData|SubmitForm|GoToE|GoToR|Rendition|Movie|Sound)(?![A-Za-z0-9])~';

    /** Nombres largos: no salen por azar dentro de una imagen comprimida, así que se buscan en todo el archivo. */
    private const string PELIGROSO_EN_TODO = '~/(?:JavaScript|Launch|EmbeddedFiles?|RichMedia|ImportData|SubmitForm)(?![A-Za-z0-9])~';

    public static function problema(string $pdf): ?string
    {
        $estructura = self::estructura($pdf);
        if ($estructura === null) {
            return self::ACTIVO;
        }
        $legible = self::sinClaves($estructura);
        if (preg_match('~/Encrypt(?![A-Za-z0-9])~', $legible) === 1) {
            return self::CON_CLAVE;
        }

        return preg_match(self::PELIGROSO, $legible) === 1 || preg_match(self::PELIGROSO_EN_TODO, self::sinClaves($pdf)) === 1 ? self::ACTIVO : null;
    }

    /** Un nombre se puede escribir en clave: «/J#53» es «/JS». */
    private static function sinClaves(string $texto): string
    {
        return (string) preg_replace_callback('/#([0-9A-Fa-f]{2})/', fn (array $par): string => chr((int) hexdec($par[1])), $texto);
    }

    /** Las instrucciones del documento, también las que vienen comprimidas, sin el contenido de textos e imágenes. Vacío si no se pueden leer. */
    private static function estructura(string $pdf): ?string
    {
        $partes = [];
        $abierto = 0;
        $lugar = 0;
        while (preg_match('/stream\r?\n/', $pdf, $marca, PREG_OFFSET_CAPTURE, $lugar) === 1) {
            [$texto, $inicio] = $marca[0];
            $antes = substr($pdf, $lugar, $inicio - $lugar);
            $partes[] = $antes;
            $desde = $inicio + strlen($texto);
            $fin = strpos($pdf, 'endstream', $desde);
            if ($fin === false) {
                return null;
            }
            $diccionario = self::sinClaves(substr($antes, (int) strrpos($antes, ' obj')));
            if (str_contains($diccionario, '/ObjStm')) {
                $dentro = substr($pdf, $desde, $fin - $desde);
                if (str_contains($diccionario, '/Filter')) {
                    $dentro = preg_match('~/Filter\s*\[?\s*/(?:FlateDecode|Fl)\s*\]?\s*(?:/|>|$)~', $diccionario) === 1
                        ? self::descomprimir($dentro, self::MAXIMO_ABIERTO - $abierto) : null;
                }
                if ($dentro === null) {
                    return null;
                }
                $abierto += strlen($dentro);
                $partes[] = $dentro;
            }
            $lugar = $fin + 9;
        }
        $partes[] = substr($pdf, $lugar);

        return implode("\n", $partes);
    }

    private static function descomprimir(string $datos, int $tope): ?string
    {
        $flujo = inflate_init(ZLIB_ENCODING_DEFLATE);
        $salida = '';
        foreach (str_split($datos, 8192) as $trozo) {
            $abierto = @inflate_add($flujo, $trozo);
            if ($abierto === false) {
                return null;
            }
            $salida .= $abierto;
            if (strlen($salida) > $tope) {
                return null;
            }
            if (inflate_get_status($flujo) === ZLIB_STREAM_END) {
                return $salida;
            }
        }

        return null;
    }
}
