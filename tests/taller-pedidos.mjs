// Cuentas de «Pedir prendas»: node --test tests/taller-pedidos.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  abrirBorrador, agrupar, compradores, cuantoFalta, cuerpoDelPedido, diasEntre, familiasDeInicio, filtrar, fraseFaltan, marcarUna, marcarVarias, mismoPedido, nombrePrenda, partirResumen,
  plazo, resumir, totales,
} from '../apps/web/src/features/taller/armar-pedido.js';

const prenda = (articulo_id, familia, nombre, talla, extra = {}) => ({ articulo_id, familia, nombre, talla, hace: false, vuelve: true, pedidas: 0, salieron: 0, salieron_sin_nombre: 0, terminadas: null, contada: true, alcanzan: 0, ...extra });
const persona = (registro_id, extra = {}) => ({ registro_id, nombre: 'Persona ' + registro_id, grupo: registro_id % 2 ? '11 A' : '11 B', impedimento: null, llego_despues: false, compro: [], ya_no_compro: [], prendas: [], ...extra });
const detalle = (extra = {}) => ({
  ceremonia: { pidio: ['togas'] }, pedido: { revision: 3, enviado: true },
  prendas: [prenda(1, 'toga', 'Toga negra', 'Talla S', { alcanzan: 2 }), prenda(2, 'toga', 'Toga negra', 'Talla M', { alcanzan: 5 }), prenda(9, 'estola', 'Estola azul', null, { hace: true, alcanzan: null })],
  personas: [1, 2, 3, 4].map(id => persona(id)), ...extra,
});
const grupos = datos => agrupar(datos.prendas);

test('los nombres se reparten dentro de la cantidad y no suman dos veces', () => {
  const datos = detalle({ prendas: detalle().prendas.map(una => una.articulo_id === 2 ? { ...una, pedidas: 10 } : una) });
  const inicial = abrirBorrador(datos);
  assert.equal(inicial.escritas[2], '10');
  const [conNombres] = marcarVarias(inicial, datos.personas, grupos(datos)[0], 2);
  assert.deepEqual(totales(datos, conNombres)[2], { nombres: 4, minimo: 4, cantidad: 10, corta: false });
  assert.deepEqual(cuerpoDelPedido(datos, conNombres).prendas, [{ articulo_id: 2, cantidad: 10, registros: [1, 2, 3, 4] }]);
  // Pedir menos que los nombres no se deja pasar.
  assert.equal(totales(datos, { ...conNombres, escritas: { 2: '3' } })[2].corta, true);
});

test('un pedido por graduando sube y baja con las marcas', () => {
  const datos = detalle({ personas: [persona(1, { prendas: [{ articulo_id: 1, cantidad: 1, salio: true }] }), persona(2, { prendas: [{ articulo_id: 2, cantidad: 1, salio: false }] }), persona(3)],
    prendas: detalle().prendas.map(una => una.familia === 'toga' ? { ...una, pedidas: 1 } : una) });
  const [toga] = grupos(datos);
  const inicial = abrirBorrador(datos);
  assert.deepEqual(inicial.escritas, {});
  assert.ok(mismoPedido(cuerpoDelPedido(datos, inicial), cuerpoDelPedido(datos, abrirBorrador(datos))));
  const cambiada = marcarUna(inicial, 2, 'toga', 1);
  assert.deepEqual(cuerpoDelPedido(datos, cambiada).prendas, [{ articulo_id: 1, cantidad: 2, registros: [1, 2] }]);
  assert.ok(!mismoPedido(cuerpoDelPedido(datos, inicial), cuerpoDelPedido(datos, cambiada)));
  // «Quitar a todos» no toca a quien ya la recibió.
  const [sinNadie, quitadas] = marcarVarias(inicial, datos.personas, toga, null);
  assert.equal(quitadas, 1);
  assert.deepEqual(cuerpoDelPedido(datos, sinNadie).prendas, [{ articulo_id: 1, cantidad: 1, registros: [1] }]);
});

test('«A todos» respeta la talla ya puesta y salta a quien no se puede marcar', () => {
  const datos = detalle({ personas: [persona(1), persona(2, { impedimento: 'por_confirmar' }), persona(3, { impedimento: 'repetida' }), persona(4)] });
  const [toga] = grupos(datos);
  const [final, total] = marcarVarias(marcarUna(abrirBorrador(datos), 1, 'toga', 1), datos.personas, toga, 2);
  assert.equal(total, 1);
  assert.deepEqual([final.marcas[1].toga, final.marcas[2], final.marcas[3], final.marcas[4].toga], [1, undefined, undefined, 2]);
});

test('el resumen dice cuántas faltan por talla y lo que hace Taller no falta en la bodega', () => {
  const datos = detalle();
  const [toga, estola] = grupos(datos);
  const cuentas = totales(datos, { marcas: {}, escritas: { 1: '4', 2: '6', 9: '3' } });
  const { pedidas, faltan } = resumir(toga, cuentas);
  assert.equal(pedidas, 10);
  assert.equal(fraseFaltan(faltan), 'Faltan 2 de talla S y 1 de talla M');
  assert.equal(fraseFaltan([{ talla: 'Negro', faltan: 1 }], false), 'Falta 1');
  assert.deepEqual(resumir(estola, cuentas).faltan, []);
  // Las que ya salieron no se vuelven a buscar en la bodega.
  const salidas = { ...toga, tallas: [{ ...toga.tallas[0], salieron: 4, alcanzan: 0 }] };
  assert.deepEqual(resumir(salidas, cuentas).faltan, []);
});

test('quien compró se propone sin marcarse solo, y una compra anulada se avisa', () => {
  const datos = detalle({ personas: [persona(1, { compro: ['estola'] }), persona(2, { compro: ['estola'], impedimento: 'por_confirmar' }), persona(3, { ya_no_compro: ['estola'], prendas: [{ articulo_id: 9, cantidad: 1, salio: false }] })],
    prendas: detalle().prendas.map(una => una.articulo_id === 9 ? { ...una, pedidas: 1 } : una) });
  const borrador = abrirBorrador(datos);
  const estola = grupos(datos)[1];
  assert.equal(borrador.marcas[1], undefined);
  assert.deepEqual(compradores(datos, borrador, estola).porMarcar.map(una => una.registro_id), [1]);
  assert.deepEqual(compradores(datos, borrador, estola).yaNo.map(una => una.registro_id), [3]);
});

test('al abrir se ven las prendas pedidas, vendidas o que pidió la institución', () => {
  const datos = detalle();
  assert.deepEqual(familiasDeInicio(grupos(datos), datos), ['toga']);
  assert.deepEqual(familiasDeInicio(grupos(datos), { ...datos, personas: [persona(1, { compro: ['estola'] })] }), ['toga', 'estola']);
  assert.deepEqual(familiasDeInicio(grupos(datos), { ...datos, ceremonia: { pidio: [] } }), ['toga', 'estola']);
});

test('buscar no depende de tildes ni mayúsculas', () => {
  const datos = detalle({ personas: [persona(1, { nombre: 'Tomás Peña' }), persona(2, { nombre: 'Ana Ríos', llego_despues: true })] });
  const vacio = abrirBorrador(datos);
  const ids = filtros => filtrar(datos, vacio, { q: '', grupo: '', ver: '', ...filtros }).map(una => una.registro_id);
  assert.deepEqual(ids({ q: 'tomas pena' }), [1]);
  assert.deepEqual(ids({ grupo: '11 B' }), [2]);
  assert.deepEqual(ids({ ver: 'nuevos' }), [2]);
  assert.deepEqual(ids({ ver: 'con' }), []);
});

test('las palabras: prenda, plazo, días y aviso', () => {
  assert.equal(nombrePrenda({ nombre: 'Toga negra', talla: 'Talla M' }), 'Toga negra, talla M');
  assert.equal(nombrePrenda({ nombre: 'Birrete negro', talla: null }), 'Birrete negro');
  assert.deepEqual(['atrasado', 'urgente', 'pronto', 'con_tiempo'].map(uno => plazo(uno).tono), ['error', 'error', 'aviso', 'info']);
  assert.equal(diasEntre('2026-12-31', '2027-01-01'), 1);
  assert.deepEqual([-1, -4, 0, 1, 9].map(cuantoFalta), ['fue ayer', 'fue hace 4 días', 'es hoy', 'es mañana', 'faltan 9 días']);
  assert.deepEqual(partirResumen('Pedido enviado. Taller ya lo puede ver.'), ['Pedido enviado', 'Taller ya lo puede ver.']);
  assert.deepEqual(partirResumen('Se guardaron los cambios.', 'Sigue.'), ['Se guardaron los cambios', 'Sigue.']);
});
