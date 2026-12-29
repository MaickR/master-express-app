import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { escribirHora, leerHora } from '../apps/web/src/shared/utils/hora-escrita.js';
import { celularCompleto, soloCantidad, soloCelular } from '../apps/web/src/shared/utils/numeros-escritos.js';

// Reglas visibles de todos los roles: docs/engineering/DESIGN.md, ME-REG-DESIGN-03 a 09.
const raiz = fileURLToPath(new URL('../apps/web/src/', import.meta.url));
const archivos = carpeta => readdirSync(carpeta).flatMap(nombre => {
  const ruta = join(carpeta, nombre);
  return statSync(ruta).isDirectory() ? archivos(ruta) : /\.(jsx|tsx|js|ts)$/.test(nombre) ? [ruta] : [];
});
const fuentes = archivos(raiz).map(ruta => ({ ruta: relative(raiz, ruta).replaceAll('\\', '/'), texto: readFileSync(ruta, 'utf8') }));
const incumplen = (regla, permitidos = []) => fuentes.filter(({ ruta, texto }) => regla.test(texto) && !permitidos.includes(ruta)).map(({ ruta }) => ruta);

test('ningún ejemplo empieza por «Ejemplo:»', () => assert.deepEqual(incumplen(/Ejemplo:/), []));
test('la fecha y la hora no usan el control del navegador', () => assert.deepEqual(incumplen(/type=(["'{]+)(date|time|datetime-local|month|week)["'}]/), []));
test('las cantidades no usan type="number", que acepta signos', () => assert.deepEqual(incumplen(/type=(["'{]+)number["'}]/), []));
test('un celular se escribe en CampoCelular', () => assert.deepEqual(incumplen(/type=(["'{]+)tel["'}]/, ['shared/components/campo-numerico.jsx', 'features/institucion/piezas.tsx']), []));
test('los avisos breves salen por avisar, con qué pasó y qué sigue', () => {
  assert.deepEqual(incumplen(/from ["']sonner["']/, ['shared/utils/avisar.js', 'shared/ui/sonner.jsx']), []);
  const sinSeguir = fuentes.flatMap(({ ruta, texto }) => [...texto.matchAll(/avisar\.(?:exito|info|precaucion|peligro)\((?:'[^']*'|"[^"]*"|`[^`]*`)\)/g)].map(([llamada]) => ruta + ' ' + llamada));
  assert.deepEqual(sinSeguir, []);
});

test('un texto que arma la API lleva la fecha en palabras', () => {
  const api = fileURLToPath(new URL('../apps/api/app/', import.meta.url));
  const php = carpeta => readdirSync(carpeta).flatMap(nombre => { const ruta = join(carpeta, nombre); return statSync(ruta).isDirectory() ? php(ruta) : nombre.endsWith('.php') ? [ruta] : []; });
  const crudas = php(api).filter(ruta => /' · '[^;=]{0,200}(?<!fechaLarga\(\$\w+->fecha)->toDateString\(\)/.test(readFileSync(ruta, 'utf8')));
  assert.deepEqual(crudas.map(ruta => relative(api, ruta)), []);
});

test('el celular son diez dígitos: quita espacios, signos y +57', () => {
  for (const escrito of ['3001234567', '300 123 4567', '+57 300 123 4567', '0057-300-123-4567', '(300) 123.4567']) assert.equal(soloCelular(escrito), '3001234567');
  assert.equal(soloCelular('300123456789'), '3001234567');
  assert.equal(soloCelular(null), '');
  assert.ok(celularCompleto('3001234567'));
  for (const incompleto of ['300123456', '30012345678', '', undefined, '30012a4567']) assert.ok(!celularCompleto(incompleto));
});

test('una cantidad no admite negativos, decimales ni letras', () => {
  assert.equal(soloCantidad('-15'), '15');
  assert.equal(soloCantidad('1e3'), '13');
  assert.equal(soloCantidad('007'), '7');
  assert.equal(soloCantidad('9000', 5000), '5000');
  assert.equal(soloCantidad('-'), '');
});

test('la hora se elige y se lee «9:00 a. m.»', () => {
  assert.equal(escribirHora({ hora: 9, minuto: 0, tarde: false }), '09:00');
  assert.equal(escribirHora({ hora: 12, minuto: 15, tarde: false }), '00:15');
  assert.equal(escribirHora({ hora: 12, minuto: 15, tarde: true }), '12:15');
  assert.deepEqual(leerHora('14:30'), { hora: 2, minuto: 30, tarde: true });
  assert.deepEqual(leerHora('00:05:00'), { hora: 12, minuto: 5, tarde: false });
  assert.equal(leerHora('25:00'), null);
});

test('el color del aviso breve le gana al estilo propio de la biblioteca', () => {
  const css = readFileSync(new URL('../apps/web/src/app/index.css', import.meta.url), 'utf8');
  const selectores = css.match(/^.*\.aviso-breve.*\{/gm) ?? [];
  assert.ok(selectores.length);
  assert.deepEqual(selectores.filter(linea => !linea.includes('.aviso-breve[data-sonner-toast][data-styled]')), []);
});
