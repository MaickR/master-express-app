import assert from 'node:assert/strict';
import { read, utils } from 'xlsx';
import { celdaSegura, crearLibro, importeExcel, importeMoneda } from '../apps/web/src/features/reportes/libro-operativo.js';
import { libroCorte, nombreArchivoCorte } from '../apps/web/src/features/finanzas/corte-financiero.js';

for (const texto of ['=HYPERLINK("x")', '+57 300', '-abc', '@SUM(A1)', '\t=1', '\r=1']) assert.equal(celdaSegura(texto), "'" + texto);
for (const texto of ['0000217', '-123', 'Transferencia', '']) assert.equal(celdaSegura(texto), texto);
assert.equal(celdaSegura(-55000), -55000);
assert.equal(importeExcel('-55000'), -55000);
assert.equal(importeExcel('999999999999999'), 999999999999999);
assert.equal(importeExcel('9007199254740993'), '9007199254740993');
assert.equal(importeExcel('-9007199254740993'), '-9007199254740993');
assert.equal(importeExcel('0005'), '0005');

const corte = {
  disponible: true, corte: '2026-12-10', zona: 'America/Bogota', generado_en: '2026-12-14T12:00:00-05:00',
  filtros: { desde: '2026-12-10', hasta: '2026-12-10', institucion_id: '7' },
  ventas: 0, vendido_cop: '0', abonado_cop: '20000', recaudado_cop: '20000', abonos_pendientes: 0, por_confirmar_cop: '0',
  cartera_cop: '12345678901234567890', gastos_registrados_cop: '0', gastos_anulados_cop: '0', gastos_pendientes_cop: '0',
  gastos_pagados_cop: '75000', resultado_caja_cop: '-55000',
};

function abrir(args) {
  const libro = read(crearLibro(args), { type: 'array', cellNF: true, cellStyles: true });
  assert.deepEqual(libro.SheetNames, ['Registros', 'Resumen']);
  return {
    registros: utils.sheet_to_json(libro.Sheets.Registros, { header: 1, raw: true }),
    hoja: libro.Sheets.Registros,
    resumen: Object.fromEntries(utils.sheet_to_json(libro.Sheets.Resumen, { header: 1, raw: true })),
  };
}

const completo = abrir(libroCorte(corte, false, importeMoneda));
assert.deepEqual(completo.registros[0], ['Indicador', 'Valor', 'Criterio']);
const fila = nombre => completo.registros.find(f => f[0] === nombre);
assert.equal(fila('Resultado de caja')[1], -55000);
const caja = completo.hoja['B' + (completo.registros.indexOf(fila('Resultado de caja')) + 1)];
assert.equal(caja.t, 'n');
assert.equal(caja.z, '$#,##0;($#,##0)');
assert.equal(completo.hoja['!autofilter'].ref, 'A1:C13');
assert.ok(completo.hoja['!cols'].length >= 3);
assert.ok(completo.hoja['!cols'].every(columna => (columna.wch ?? columna.width) >= 12));
assert.equal(completo.hoja['!freeze'], undefined);
assert.equal(fila('Recaudo confirmado')[1], 20000);
assert.equal(fila('Gastos pagados')[1], 75000);
assert.equal(fila('Cartera al corte')[1], '12345678901234567890');
assert.equal(completo.hoja['B' + (completo.registros.indexOf(fila('Cartera al corte')) + 1)].t, 's');
assert.equal(fila('Ventas registradas')[1], 0);
assert.equal(completo.registros.length, 13);
assert.equal(completo.resumen.Informe, 'Conciliación operativa');
assert.equal(completo.resumen['Generado en Bogotá'], corte.generado_en);
assert.equal(completo.resumen['Hasta y fecha de corte'], '2026-12-10');
assert.equal(completo.resumen['ID de institución'], '7');
assert.equal(completo.resumen['Zona horaria'], 'America/Bogota');
assert.match(completo.resumen['Criterio temporal'], /instante de confirmación/);
assert.equal(nombreArchivoCorte(corte, false), 'reporte_conciliacion_10_diciembre_2026.xlsx');
assert.equal(nombreArchivoCorte({ ...corte, filtros: { hasta: '2026-12-10' } }, false), 'reporte_conciliacion_historico_al_10_diciembre_2026.xlsx');
assert.equal(nombreArchivoCorte({ ...corte, corte: '2026-12-10', filtros: { desde: '2026-11-01' } }, false), 'reporte_conciliacion_del_1_noviembre_2026_al_10_diciembre_2026.xlsx');

const cartera = abrir(libroCorte({ ...corte, filtros: { hasta: '2026-12-10' } }, true, importeMoneda));
assert.equal(cartera.registros.length, 2);
assert.deepEqual(cartera.registros[1].slice(0, 2), ['Cartera al corte', '12345678901234567890']);
assert.equal(cartera.resumen.Desde, 'Sin fecha inicial, incluye la historia anterior');
assert.equal(cartera.resumen.Informe, 'Cartera al corte');
assert.ok(!JSON.stringify(cartera.registros).includes('Resultado de caja'));
assert.equal(nombreArchivoCorte(corte, true), 'reporte_cartera_al_10_diciembre_2026.xlsx');

const ventas = abrir({ titulo: 'Ventas y recaudos', generado: corte.generado_en, filtros: { 'Venta desde': '2026-12-10' },
  encabezados: ['Venta', 'Paquete', 'Precio'], filas: [['=cmd|calc', '@Álbum', importeMoneda('500000')]], totales: [['Saldo por recaudar', importeMoneda('-1')]] });
assert.deepEqual(ventas.registros[1], ["'=cmd|calc", "'@Álbum", 500000]);
assert.equal(ventas.hoja.C2.z, '$#,##0;($#,##0)');
assert.equal(ventas.resumen['Saldo por recaudar'], -1);
console.log('PASS Excel de corte, cartera y ventas: signo, enteros largos, ceros, tipos y fórmulas neutralizadas.');
