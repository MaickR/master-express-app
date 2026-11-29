import assert from 'node:assert/strict';
import { read } from 'xlsx';
import { celdaSegura, crearLibro, importeExcel } from '../apps/web/src/features/reportes/libro-operativo.js';
import { crearCola } from '../apps/web/src/shared/pwa/cola-local.js';

assert.equal(importeExcel('6460'), 6460);
assert.equal(importeExcel('9007199254740993'), '9007199254740993');
assert.equal(celdaSegura('=1+1'), "'=1+1");
assert.equal(celdaSegura('00012'), '00012');

const libro = crearLibro({
  titulo: 'Gastos', generado: '2026-11-29T00:00:00-05:00', filtros: { Alcance: 'Sintético' },
  encabezados: ['Concepto', 'Importe COP'],
  filas: [['=CMD()', importeExcel('40000')], ['Otro', importeExcel('20000')]],
  totales: [['Vigentes COP', 60000]],
});
const abierto = read(libro, { type: 'array' });
assert.deepEqual(abierto.SheetNames, ['Registros', 'Resumen']);
const filas = abierto.Sheets.Registros;
assert.equal(filas.A2.v, "'=CMD()");
assert.equal(filas.B2.v, 40000);
assert.equal(filas.B3.v, 20000);

const cola = crearCola();
await cola.guardar(7, { operationId: '11111111-1111-4111-8111-111111111111', estado: 'pendiente', contenido: { importe: '50000' } });
await cola.guardar(8, { operationId: '22222222-2222-4222-8222-222222222222', estado: 'borrador', contenido: { nota: 'otra cuenta' } });
assert.equal((await cola.listar(7)).length, 1);
assert.equal((await cola.listar(8))[0].estado, 'borrador');
await cola.olvidar(7);
assert.equal((await cola.listar(7)).length, 0);
assert.equal((await cola.listar(8)).length, 1);
await assert.rejects(() => cola.guardar(7, { operationId: '33333333-3333-4333-8333-333333333333', estado: 'pendiente', contenido: { password: 'no' } }));
console.log('PASS Excel seguro y aislamiento de la cola local.');
