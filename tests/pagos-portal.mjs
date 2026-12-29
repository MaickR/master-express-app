import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({ stdin: { contents: `
  export * from './apps/web/src/features/graduandos/compras-contrato.ts';
  export { problemaDeImagen } from './apps/web/src/shared/utils/leer-imagen.js';`, resolveDir: process.cwd() }, bundle: true, format: 'esm', write: false });
const { destinos, enCamino, fotosIncluidas, mitad, problemaDeImagen } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const ceremonia = estado => ({ id: 1, nombre: 'Ceremonia', institucion: 'Colegio', fecha: '2027-01-01', estado });
const venta = cambios => ({ id: 'v1', folio: 'V-000001', fecha: '2027-01-01', ceremonia: ceremonia('por_venir'), paquetes: [{ nombre: 'Uno' }, { nombre: 'Dos' }], total: '500000', pagado: '0', saldo: '500000', abonos: [], reportes: [], ...cambios });
const pedido = cambios => ({ id: 45, folio: 'P-000045', nombre: 'Álbum', precio: '180000', abierto: true, vence: '2027-01-05', ceremonia: ceremonia('realizada'), reportes: [], ...cambios });

test('las fotos sin definir no se anuncian como cero', () => {
  assert.deepEqual(fotosIncluidas({ digitales: null, impresas: null }), []);
  assert.deepEqual(fotosIncluidas({ digitales: 10, impresas: 1 }), ['10 fotos digitales', '1 foto impresa']);
  assert.deepEqual(fotosIncluidas({ digitales: 0, impresas: 2 }), ['2 fotos impresas']);
});

test('la mitad va en miles y siempre deja saldo', () => {
  assert.equal(mitad('240000'), '120000');
  assert.equal(mitad('85000'), '43000');
  assert.equal(mitad('1500'), '1000');
  assert.equal(mitad('1000'), null);
  assert.equal(mitad('900'), null);
});

test('solo se paga lo que tiene saldo, sigue abierto y no se canceló', () => {
  assert.deepEqual(destinos({ ventas: [venta(), venta({ id: 'v2', saldo: '0' }), venta({ id: 'v3', ceremonia: ceremonia('cancelada') })], pedidos: [pedido(), pedido({ id: 46, abierto: false })] })
    .map(uno => [uno.clave, uno.nombre, uno.saldo, uno.cuerpo]), [['v1', 'Uno y Dos', '500000', { venta_id: 'v1' }], ['P45', 'Álbum', '180000', { pedido_id: 45 }]]);
  assert.deepEqual(enCamino([{ estado: 'no_llego' }, { estado: 'falta_dato' }, { estado: 'en_verificacion' }]).map(uno => uno.estado), ['falta_dato', 'en_verificacion']);
});

test('la imagen es JPG o PNG de hasta 5 MB', () => {
  assert.equal(problemaDeImagen({ type: 'image/png', size: 5 * 1024 * 1024 }), '');
  assert.match(problemaDeImagen({ type: 'image/png', size: 5 * 1024 * 1024 + 1 }), /5 MB/);
  assert.match(problemaDeImagen({ type: 'image/webp', size: 10 }), /JPG o PNG/);
  assert.match(problemaDeImagen({ type: 'image/jpeg', size: 0 }), /vacía/);
});
