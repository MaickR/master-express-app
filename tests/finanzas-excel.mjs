import assert from 'node:assert/strict';
import XLSX from 'xlsx';

const { CFB, read, utils } = XLSX;
import { celdaSegura, crearLibro, formatoPeso, importeExcel, importeMoneda, nombreReporte, periodoArchivo } from '../apps/web/src/features/reportes/libro-operativo.js';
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
  cartera_cop: '12345678901234567890', cartera_cancelada_cop: '150000', gastos_registrados_cop: '0', gastos_anulados_cop: '0', gastos_pendientes_cop: '0',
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
assert.equal(caja.z, formatoPeso);
assert.equal(completo.hoja['!autofilter'].ref, 'A1:C14');
assert.ok(completo.hoja['!cols'].length >= 3);
assert.ok(completo.hoja['!cols'].every(columna => (columna.wch ?? columna.width) >= 12));
assert.equal(completo.hoja['!freeze'], undefined);
assert.equal(fila('Recaudo confirmado')[1], 20000);
assert.equal(fila('Gastos pagados')[1], 75000);
assert.equal(fila('Cartera al corte')[1], '12345678901234567890');
assert.equal(completo.hoja['B' + (completo.registros.indexOf(fila('Cartera al corte')) + 1)].t, 's');
assert.equal(fila('Ventas registradas')[1], 0);
assert.equal(completo.registros.length, 14);
assert.equal(completo.resumen.Informe, 'Conciliación operativa');
assert.equal(completo.resumen['Generado en Bogotá'], '14 de diciembre de 2026 a las 12:00 p. m.');
assert.equal(completo.resumen['Hasta y fecha de corte'], '10 de diciembre de 2026');
assert.equal(completo.resumen['ID de institución'], '7');
assert.equal(completo.resumen['Zona horaria'], 'America/Bogota');
assert.match(completo.resumen['Criterio temporal'], /instante de confirmación/);
assert.equal(nombreArchivoCorte(corte, false), 'reporte_conciliacion_10_diciembre_2026.xlsx');
assert.equal(nombreArchivoCorte({ ...corte, filtros: { hasta: '2026-12-10' } }, false), 'reporte_conciliacion_historico_al_10_diciembre_2026.xlsx');
assert.equal(nombreArchivoCorte({ ...corte, corte: '2026-12-10', filtros: { desde: '2026-11-01' } }, false), 'reporte_conciliacion_del_1_noviembre_2026_al_10_diciembre_2026.xlsx');

const cartera = abrir(libroCorte({ ...corte, filtros: { hasta: '2026-12-10' } }, true, importeMoneda));
assert.equal(cartera.registros.length, 3);
assert.deepEqual(cartera.registros[2].slice(0, 2), ['En ceremonias canceladas', 150000]);
assert.deepEqual(cartera.registros[1].slice(0, 2), ['Cartera al corte', '12345678901234567890']);
assert.equal(cartera.resumen.Desde, 'Sin fecha inicial, incluye la historia anterior');
assert.equal(cartera.resumen.Informe, 'Cartera al corte');
assert.ok(!JSON.stringify(cartera.registros).includes('Resultado de caja'));
assert.equal(nombreArchivoCorte(corte, true), 'reporte_cartera_al_10_diciembre_2026.xlsx');

const ventas = abrir({ titulo: 'Ventas y recaudos', generado: corte.generado_en, filtros: { 'Venta desde': '2026-12-10' },
  encabezados: ['Venta', 'Paquete', 'Precio'], filas: [['=cmd|calc', '@Álbum', importeMoneda('500000')]], totales: [['Saldo por recaudar', importeMoneda('-1')]] });
assert.deepEqual(ventas.registros[1], ["'=cmd|calc", "'@Álbum", 500000]);
assert.equal(ventas.hoja.C2.z, formatoPeso);
assert.equal(ventas.resumen['Saldo por recaudar'], -1);
// Los conteos no reciben formato de dinero y los importes inseguros siguen siendo texto exacto.
assert.equal(completo.hoja['B' + (completo.registros.indexOf(fila('Ventas registradas')) + 1)].z ?? 'General', 'General');
assert.equal(completo.hoja['B' + (completo.registros.indexOf(fila('Cartera al corte')) + 1)].v, '12345678901234567890');

// Nombres por período efectivo, nunca por fecha de descarga.
assert.equal(periodoArchivo('2026-12-01', '2026-12-14'), 'del_1_diciembre_2026_al_14_diciembre_2026');
assert.equal(periodoArchivo('2026-11-28', '2027-01-03'), 'del_28_noviembre_2026_al_3_enero_2027');
assert.equal(periodoArchivo('2026-12-14', '2026-12-14'), '14_diciembre_2026');
assert.equal(periodoArchivo('2026-12-01', undefined), 'desde_1_diciembre_2026');
assert.equal(periodoArchivo(undefined, '2026-12-14'), 'historico_al_14_diciembre_2026');
assert.equal(periodoArchivo(), 'historico');
assert.equal(nombreReporte('gastos', '2026-12-14', '2026-12-14'), 'reporte_gastos_14_diciembre_2026.xlsx');

// El XML real lleva el encabezado en negrita, el ajuste de texto y la hoja Resumen con anchos propios.
const bytes = crearLibro({ titulo: 'Gastos', generado: corte.generado_en, filtros: { 'Fecha del gasto desde': '2026-12-01' },
  encabezados: ['Concepto', 'Valor'], filas: [['Alquiler de sonido para la ceremonia principal del auditorio norte con montaje', importeMoneda('-55000')]],
  totales: [['Gastos exportados', 1], ['Vigentes', importeMoneda('55000')]] });
const zip = CFB.read(new Uint8Array(bytes), { type: 'array' });
const xml = ruta => new TextDecoder().decode(zip.FileIndex[zip.FullPaths.indexOf('Root Entry/' + ruta)].content);
const estilos = xml('xl/styles.xml');
const hojaXml = xml('xl/worksheets/sheet1.xml');
assert.match(estilos, /<b\/>/);
assert.match(estilos, /wrapText="(1|true)"/);
assert.match(estilos, /patternType="solid"/);
assert.match(hojaXml, /<c r="A1"[^>]* s="\d+"/);
assert.match(hojaXml, /<autoFilter ref="A1:B2"\/>/);
assert.doesNotMatch(hojaXml, /<pane /);
const crudo = read(bytes, { type: 'array', cellStyles: true, cellNF: true });
const registrosCrudos = crudo.Sheets.Registros;
assert.equal(registrosCrudos.B2.v, -55000);
assert.equal(registrosCrudos.B2.z, formatoPeso);
const resumenCrudo = crudo.Sheets.Resumen;
assert.ok(resumenCrudo['!cols'][1].wch >= 59);
assert.equal(resumenCrudo.B5.v, 1);
assert.equal(resumenCrudo.B5.z ?? 'General', 'General');
assert.equal(resumenCrudo.B6.z, formatoPeso);

console.log('PASS Excel de corte, cartera y ventas: signo, enteros largos, ceros, tipos y fórmulas neutralizadas.');
