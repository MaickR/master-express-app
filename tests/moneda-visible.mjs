import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../apps/web/src/', import.meta.url));
const prohibido = [
  /Pesos colombianos/,
  /Importe COP/,
  /Recaudado COP/,
  /Vigentes COP/,
  /Anulados COP/,
  /· COP/,
];

function archivos(dir) {
  return readdirSync(dir).flatMap(nombre => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return /\.(jsx|tsx|js|ts)$/.test(nombre) ? [ruta] : [];
  });
}

const hallazgos = [];
for (const ruta of archivos(raiz)) {
  const texto = readFileSync(ruta, 'utf8');
  for (const regla of prohibido) {
    if (regla.test(texto)) hallazgos.push(`${ruta}: ${regla}`);
  }
}
assert.deepEqual(hallazgos, []);
console.log('PASS etiquetas visibles de moneda sin COP redundante.');
