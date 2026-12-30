import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { faltaParaFotos } from '../scripts/extensiones-php.mjs';

// * Las utilidades no tocan el navegador al cargarse, salvo por el aviso de cierre.
globalThis.window ??= { addEventListener() {}, location: new URL('http://127.0.0.1/') };
const { outputFiles } = await build({
  stdin: { contents: "export { MAXIMO_BYTES, porCarpeta, problemaDeFoto } from './apps/web/src/features/fotos/subidas.ts';", resolveDir: process.cwd() },
  alias: { '@': './apps/web/src' }, bundle: true, format: 'esm', platform: 'node', write: false, jsx: 'automatic',
});
const { MAXIMO_BYTES, porCarpeta, problemaDeFoto } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('una foto es JPG o PNG, tiene contenido y pesa hasta 25 MB', () => {
  assert.equal(problemaDeFoto({ type: 'image/jpeg', size: MAXIMO_BYTES }), '');
  assert.equal(problemaDeFoto({ type: 'image/png', size: 1 }), '');
  assert.match(problemaDeFoto({ type: 'image/jpeg', size: MAXIMO_BYTES + 1 }), /25 MB/);
  assert.match(problemaDeFoto({ type: 'image/jpeg', size: 0 }), /vacío/);
  assert.match(problemaDeFoto({ type: 'image/heic', size: 10 }), /JPG o PNG/);
});

test('cada archivo del lote va con la carpeta que lo contiene', () => {
  const archivo = ruta => ({ webkitRelativePath: ruta, name: ruta.split('/').at(-1) });
  const grupos = porCarpeta(['Grado/1040/a.jpg', 'Grado/1040/b.jpg', 'Grado/2050/a.jpg', 'Grado/2050/Thumbs.db', 'Grado/2050/.DS_Store', 'suelta.jpg'].map(archivo));
  assert.deepEqual([...grupos].map(([carpeta, fotos]) => [carpeta, fotos.length]), [['1040', 2], ['2050', 1]]);
});

test('el lanzador nombra lo que le falta a PHP y cómo se arregla', () => {
  assert.equal(faltaParaFotos({ faltan: [], jpeg: true, letras: true, ini: 'C:/php/php.ini' }), '');
  const aviso = faltaParaFotos({ faltan: ['gd', 'zip'], jpeg: true, letras: true, ini: 'C:/php/php.ini' });
  for (const parte of ['gd', 'zip', 'C:/php/php.ini', 'extension=gd, extension=zip']) assert.ok(aviso.includes(parte), parte);
  assert.match(faltaParaFotos({ faltan: [], jpeg: false, letras: true, ini: '' }), /JPEG/);
});
