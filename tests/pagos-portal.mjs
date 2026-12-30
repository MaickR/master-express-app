import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({ stdin: { contents: `
  export * from './apps/web/src/features/graduandos/compras-contrato.ts';
  export { problemaDeImagen } from './apps/web/src/shared/utils/leer-imagen.js';`, resolveDir: process.cwd() }, bundle: true, format: 'esm', write: false });
const { destinos, enCamino, fotosIncluidas, porPagar, problemaDeImagen, yaLoTiene } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const ceremonia = estado => ({ id: 1, nombre: 'Ceremonia', institucion: 'Colegio', fecha: '2027-01-01', estado });
const venta = cambios => ({ id: 'v1', folio: 'V-000001', fecha: '2027-01-01', ceremonia: ceremonia('por_venir'), paquetes: [{ paquete_id: 1, nombre: 'Uno' }, { paquete_id: 2, nombre: 'Dos' }], total: '500000', pagado: '0', saldo: '500000', minimo: '250000', maximo: '500000', falta: '0', abonos: [], reportes: [], ...cambios });
const pedido = cambios => ({ id: 45, folio: 'P-000045', paquete_id: 3, nombre: 'Álbum', precio: '180000', minimo: '90000', fecha: '2027-01-01', abierto: true, vence: '2027-01-05', ceremonia: ceremonia('realizada'), reportes: [], ...cambios });

test('las fotos sin definir no se anuncian como cero', () => {
  assert.deepEqual(fotosIncluidas({ digitales: null, impresas: null }), []);
  assert.deepEqual(fotosIncluidas({ digitales: 10, impresas: 1 }), ['10 fotos digitales', '1 foto impresa']);
  assert.deepEqual(fotosIncluidas({ digitales: 0, impresas: 2 }), ['2 fotos impresas']);
});

test('solo se paga lo que tiene saldo, sigue abierto y no se canceló', () => {
  const compras = { copias: [], ventas: [venta(), venta({ id: 'v2', maximo: '0' }), venta({ id: 'v3', ceremonia: ceremonia('cancelada') })], pedidos: [pedido(), pedido({ id: 46, abierto: false })] };
  assert.deepEqual(destinos(compras).map(uno => [uno.clave, uno.nombre, uno.minimo, uno.maximo, uno.cuerpo]),
    [['P45', 'Álbum', '90000', '180000', { pedido_id: 45 }], ['v1', 'Uno y Dos', '250000', '500000', { venta_id: 'v1' }]]);
  assert.deepEqual(enCamino([{ estado: 'no_llego' }, { estado: 'falta_dato' }, { estado: 'en_verificacion' }]).map(uno => uno.estado), ['falta_dato', 'en_verificacion']);
});

test('con un pago avisado no se pide pagar otra vez', () => {
  const compras = { copias: [], ventas: [venta({ reportes: [{ estado: 'en_verificacion' }] })], pedidos: [pedido({ reportes: [{ estado: 'no_llego' }] })] };
  assert.deepEqual(porPagar(compras).map(uno => uno.clave), ['P45']);
});

test('un paquete no se compra dos veces en la misma ceremonia', () => {
  const compras = { copias: [], ventas: [venta({ reportes: [{ estado: 'en_verificacion' }] })], pedidos: [pedido(), pedido({ id: 46, paquete_id: 9, abierto: false })] };
  assert.deepEqual(yaLoTiene(compras, 3, 1), { nombre: 'Álbum', clave: 'P45' });
  assert.deepEqual(yaLoTiene(compras, 1, 1), { nombre: 'Uno y Dos', clave: null });
  assert.equal(yaLoTiene(compras, 9, 1), null, 'Un pedido vencido no impide comprar.');
  assert.equal(yaLoTiene(compras, 3, 2), null, 'Otra ceremonia es otra compra.');
  assert.equal(yaLoTiene({ ...compras, copias: [{ registro_id: 1, paquete_id: 3 }] }, 3, 1), null, 'Administración autorizó otra copia.');
});

test('el comprobante admite PDF y las demás imágenes no', () => {
  assert.equal(problemaDeImagen({ type: 'application/pdf', size: 10 }, true), '');
  assert.match(problemaDeImagen({ type: 'application/pdf', size: 10 }), /JPG o PNG/);
});

test('la imagen es JPG o PNG de hasta 5 MB', () => {
  assert.equal(problemaDeImagen({ type: 'image/png', size: 5 * 1024 * 1024 }), '');
  assert.match(problemaDeImagen({ type: 'image/png', size: 5 * 1024 * 1024 + 1 }), /5 MB/);
  assert.match(problemaDeImagen({ type: 'image/webp', size: 10 }), /JPG o PNG/);
  assert.match(problemaDeImagen({ type: 'image/jpeg', size: 0 }), /vacío/);
});
