import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../apps/web/src/', import.meta.url));
// Un UUID recortado no es único ni explicable. La venta se muestra con su folio.
const recorte = /\b(?:id|venta_id|gasto_id|abono_id|operation_id)\)?\.slice\(0,\s*\d+\)/;
const prefijo = /(?:Venta|Gasto|Recibo)\s*\{[^}]*\.slice\(0,/;

function archivos(dir) {
  return readdirSync(dir).flatMap(nombre => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return /\.(jsx|tsx)$/.test(nombre) ? [ruta] : [];
  });
}

const hallazgos = [];
for (const ruta of archivos(raiz)) {
  readFileSync(ruta, 'utf8').split('\n').forEach((linea, indice) => {
    if (recorte.test(linea) || prefijo.test(linea)) hallazgos.push(`${ruta}:${indice + 1}`);
  });
}
assert.deepEqual(hallazgos, []);
console.log('PASS sin UUID recortados como referencia visible.');
