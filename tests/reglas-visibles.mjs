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

test('ninguna ayuda dentro de un campo empieza por «Ejemplo:»', () => assert.deepEqual(incumplen(/Ejemplo:/), []));
test('la ayuda dentro de un campo dice qué hacer y no parece un dato escrito', () => {
  const textos = /\b(?:placeholder|indicacion)=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g;
  const malas = fuentes.flatMap(({ ruta, texto }) => [...texto.matchAll(textos)].flatMap(([, doble, simple, expresion]) =>
    // * En una condición se miran los resultados, no lo que se compara.
    doble ?? simple !== undefined ? [doble ?? simple] : [...expresion.replace(/[=!]==?\s*(['"`]).*?\1/g, '').matchAll(/(['"`])(.*?)\1/g)].map(([, , cadena]) => cadena))
    .filter(cadena => !/^(Escribe|Busca|Elige|Usa|Cantidad|Vacío)\b/.test(cadena) || /\d{3}|@/.test(cadena)).map(cadena => ruta + ': ' + cadena));
  assert.deepEqual(malas, []);
});
test('la ayuda se distingue de lo escrito y se lee, en claro y en oscuro', () => {
  const css = readFileSync(join(raiz, 'app/index.css'), 'utf8');
  // * Con «::placeholder» solo, el gris de fábrica de Tailwind gana.
  assert.match(css, /input::placeholder, textarea::placeholder[^{]*\{[^}]*--indicacion/);
  assert.deepEqual(incumplen(/placeholder:text-(?!base|\[hsl\(var\(--indicacion)/), []);
  const luz = ([h, s, l]) => { const f = n => { const k = (n + h / 30) % 12; const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4); };
  const valores = nombre => [...css.matchAll(new RegExp('--' + nombre + ':\\s*([\\d.]+) ([\\d.]+)% ([\\d.]+)%', 'g'))].map(([, h, s, l]) => luz([+h, s / 100, l / 100]));
  const contraste = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const [indicacion, tarjeta, texto] = ['indicacion', 'card', 'foreground'].map(valores);
  assert.equal(indicacion.length, 2);
  indicacion.forEach((color, tema) => {
    assert.ok(contraste(color, tarjeta[tema]) >= 4.5, 'se lee: ' + contraste(color, tarjeta[tema]).toFixed(2));
    assert.ok(contraste(texto[tema], tarjeta[tema]) / contraste(color, tarjeta[tema]) >= 1.8, 'es claramente más suave: ' + (contraste(texto[tema], tarjeta[tema]) / contraste(color, tarjeta[tema])).toFixed(2));
  });
});
test('a una persona no se le dice «la quiten» ni «agregarla», y a un registro no se le «rechaza»', () => {
  assert.deepEqual(incumplen(/la quit(en|amos|aste)|(quitar|agregar|mover|reactivar)la\b|agrégala|la agregamos|que la muevan|la pasamos/i,   // * Aquí «la» es una institución, una prenda o una copia.
    ['features/ventas/borradores-comerciales.jsx', 'features/institucion/aprobar-registro.tsx', 'features/taller/entregar-taller.jsx', 'features/taller/prendas-taller.jsx']), []);
  assert.deepEqual(fuentes.filter(({ ruta, texto }) => /^features\/(paneles\/Solicitudes|correo|institucion|personal)/.test(ruta) && /[>'"«](Rechaz(ar|ó|ad[ao]s?)|Confirmar rechazo)\b/.test(texto)).map(({ ruta }) => ruta), []);
});
test('lo que quita, suspende o no aprueba se confirma en rojo', () => {
  const rojos = { 'features/institucion/un-graduando.tsx': 1, 'features/institucion/admin-listados.tsx': 1, 'features/institucion/admin-solicitudes.tsx': 2, 'features/institucion/admin-instituciones.tsx': 1, 'features/institucion/solicitudes.tsx': 1, 'features/institucion/graduaciones.tsx': 1,
    'features/taller/personas-admin-taller.jsx': 1, 'features/taller/pedir-prendas.jsx': 1, 'features/taller/hacer-taller.jsx': 1, 'features/taller/lugares-taller.jsx': 2, 'features/ventas/asignaciones-comerciales.jsx': 1, 'features/ventas/borradores-comerciales.jsx': 1, 'features/ventas/ventas-vendedor.jsx': 1, 'features/personal/GestionCuentasInternas.tsx': 1, 'features/fotos/fotos-de-persona.tsx': 1, 'features/fotos/admin-envios.tsx': 1 };
  for (const [ruta, cuantos] of Object.entries(rojos)) assert.ok((fuentes.find(fuente => fuente.ruta === ruta).texto.match(/\bpeligro\b/g) ?? []).length >= cuantos, ruta);
});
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
