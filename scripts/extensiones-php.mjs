import { execFile } from 'node:child_process';

const PARA_QUE = { gd: 'preparar las fotos', zip: 'armar «Descargar todas»', exif: 'enderezar las fotos y leer su fecha' };
const REVISION = "echo json_encode(['faltan' => array_values(array_filter(['gd', 'zip', 'exif'], fn ($una) => ! extension_loaded($una))), 'jpeg' => ! extension_loaded('gd') || (gd_info()['JPEG Support'] ?? false), 'letras' => ! extension_loaded('gd') || (gd_info()['FreeType Support'] ?? false), 'ini' => php_ini_loaded_file() ?: '']);";

/** Qué le falta a PHP para trabajar con fotos, en líneas listas para leer. Vacío si está completo. */
export function faltaParaFotos({ faltan, jpeg, letras, ini }) {
  const lineas = faltan.map(una => `  - ${una}: hace falta para ${PARA_QUE[una]}.`);
  if (!jpeg) lineas.push('  - gd está, pero sin soporte JPEG: instala el PHP oficial de windows.php.net.');
  if (!letras) lineas.push('  - gd está, pero sin letras (FreeType): la marca de agua saldría sin texto.');
  if (lineas.length === 0) return '';
  return ['ATENCIÓN: a PHP le falta algo y las fotos no se van a preparar. Lo demás funciona.', ...lineas,
    ...(faltan.length ? [`  Cómo se arregla: abre ${ini || 'php.ini (cópialo de php.ini-development, en la carpeta de PHP)'}, quita el «;» de ${faltan.map(una => 'extension=' + una).join(', ')} y vuelve a abrir MasterExpress.`] : [])].join('\n');
}

export function revisarPhp() {
  return new Promise(listo => {
    execFile('php', ['-r', REVISION], { windowsHide: true, timeout: 15000 }, (error, salida) => {
      // Sin PHP no hay nada que revisar aquí: el arranque ya lo dice con su propio mensaje.
      try { listo(error ? '' : faltaParaFotos(JSON.parse(salida.slice(salida.indexOf('{'))))); } catch { listo(''); }
    });
  });
}
