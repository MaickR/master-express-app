// Persistencia de operaciones inciertas de Taller: node --test tests/taller-pendientes.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PREFIJO_PENDIENTE, guardarPendiente, leerPendiente, listarPendientes, partesDeLlave, quitarPendiente,
} from '../apps/web/src/features/taller/pendientes-taller.js';

function almacen({ fallaAlGuardar = false, inaccesible = false } = {}) {
  const datos = new Map();
  return {
    get length() { if (inaccesible) throw new Error('sin acceso'); return datos.size; },
    key: i => [...datos.keys()][i] ?? null,
    getItem: llave => datos.get(llave) ?? null,
    setItem: (llave, valor) => { if (fallaAlGuardar || inaccesible) throw new Error('cuota'); datos.set(llave, String(valor)); },
    removeItem: llave => { datos.delete(llave); },
    datos,
  };
}

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const operacion = (intencion, cantidad = 5) => ({
  ruta: '/api/taller/inventario/entradas', intencion, descripcion: 'Registrar entrada', cuerpo: { cantidad, intencion },
});

test('conserva la identidad y el contenido después de volver a leer', () => {
  const s = almacen();
  assert.equal(guardarPendiente('7:inv-1-2:entrada-prendas', operacion(A), s), true);
  const leida = leerPendiente('7:inv-1-2:entrada-prendas', s);
  assert.equal(leida.intencion, A);
  assert.deepEqual(leida.cuerpo, { cantidad: 5, intencion: A });
});

test('aísla por cuenta y por destino', () => {
  const s = almacen();
  guardarPendiente('7:inv-1-2:entrada-prendas', operacion(A), s);
  guardarPendiente('71:inv-1-2:entrada-prendas', operacion(B), s);
  assert.deepEqual(listarPendientes('7:', s).map(p => p.intencion), [A]);
  assert.equal(leerPendiente('7:inv-1-3:entrada-prendas', s), null);
});

test('dos intenciones del mismo destino no se pisan y se atiende primero la más antigua', () => {
  const s = almacen();
  guardarPendiente('7:x:y', operacion(A), s);
  s.datos.set([...s.datos.keys()][0], JSON.stringify({ ...operacion(A), creada: 1 }));
  guardarPendiente('7:x:y', operacion(B, 9), s);
  assert.equal(leerPendiente('7:x:y', s).intencion, A);
  quitarPendiente('7:x:y', A, s);
  assert.equal(leerPendiente('7:x:y', s).intencion, B);
});

test('informa el fallo de almacenamiento para no enviar', () => {
  assert.equal(guardarPendiente('7:x:y', operacion(A), almacen({ fallaAlGuardar: true })), false);
  assert.equal(guardarPendiente('7:x:y', operacion(A), null), false);
  assert.deepEqual(listarPendientes('7:', almacen({ inaccesible: true })), []);
});

test('descarta datos alterados: otra ruta, otra intención o texto ilegible', () => {
  const s = almacen();
  const llave = `${PREFIJO_PENDIENTE}7:x:y|${A}`;
  for (const valor of [
    'no es json',
    JSON.stringify({ ...operacion(A), ruta: '/api/administracion/gastos' }),
    JSON.stringify({ ...operacion(A), ruta: '/api/taller/../administracion' }),
    JSON.stringify({ ...operacion(A), ruta: 'https://otro.invalid/api/taller/x' }),
    JSON.stringify(operacion(B)),
    JSON.stringify({ ...operacion(A), cuerpo: { cantidad: 5, intencion: B } }),
  ]) {
    s.datos.set(llave, valor);
    assert.equal(leerPendiente('7:x:y', s), null, valor);
  }
  assert.equal(partesDeLlave('otra-cosa'), null);
});

test('conserva el resumen legible de la operación y lo acota', () => {
  const s = almacen();
  guardarPendiente('7:x:y', { ...operacion(A), contexto: 'Toga · 3 piezas · Ceremonia de prueba' }, s);
  assert.equal(leerPendiente('7:x:y', s).contexto, 'Toga · 3 piezas · Ceremonia de prueba');
  guardarPendiente('7:x:y', { ...operacion(A), contexto: 'a'.repeat(400) }, s);
  assert.equal(leerPendiente('7:x:y', s).contexto.length, 300);
  guardarPendiente('7:x:z', operacion(B), s);
  assert.equal(leerPendiente('7:x:z', s).contexto, '');
});

test('conserva qué se hizo para decirlo igual después de recargar', () => {
  const s = almacen();
  guardarPendiente('7:x:y', { ...operacion(A), titulo: 'Se prestaron 3 prendas de toga', detalle: 'd'.repeat(400) }, s);
  assert.equal(leerPendiente('7:x:y', s).titulo, 'Se prestaron 3 prendas de toga');
  assert.equal(leerPendiente('7:x:y', s).detalle.length, 300);
  s.datos.set([...s.datos.keys()][0], JSON.stringify({ ...operacion(A), titulo: { html: 'x' } }));
  assert.equal(leerPendiente('7:x:y', s).titulo, '');
});
