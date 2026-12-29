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

// Un día civil es una fecha de Excel que se lee en palabras; nunca queda AAAA-MM-DD a la vista.
const conFecha = read(crearLibro({ titulo: 'Gastos', generado: '2026-11-29T00:00:00-05:00', filtros: { Desde: '2026-12-31' },
  encabezados: ['Fecha'], filas: [['2026-12-31']], totales: [] }), { type: 'array', cellNF: true });
assert.equal(conFecha.Sheets.Registros.A2.t, 'n');
assert.match(conFecha.Sheets.Registros.A2.z, /mmmm/);
assert.equal(conFecha.Sheets.Registros.A2.w, '31 de December de 2026'); // La librería lo escribe en inglés; Excel aplica el español de Colombia.
assert.ok(!/\d{4}-\d{2}-\d{2}/.test(JSON.stringify(Object.values(conFecha.Sheets.Resumen).map(celda => celda?.v))));

console.log('PASS Excel seguro.');
