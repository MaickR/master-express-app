import assert from 'node:assert/strict';
import { read } from 'xlsx';
import { celdaSegura, crearLibro, importeExcel } from '../apps/web/src/features/reportes/libro-operativo.js';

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

console.log('PASS Excel seguro.');
