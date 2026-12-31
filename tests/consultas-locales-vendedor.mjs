import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultarCopiaVendedor, tieneConsultaLocal } from '../apps/web/src/features/ventas/consultas-locales-vendedor.js';

const ceremonia = { id: 40, nombre: 'Ceremonia Norte', institucion_id: 12, institucion: 'Academia', sede: 'Norte', fecha: '2026-12-14' };
const otra = { id: 41, nombre: 'Ceremonia Sur', institucion_id: 13, institucion: 'Instituto', sede: 'Sur', fecha: '2026-12-15' };
const copia = {
  ceremonias: [ceremonia, otra],
  inscripciones: Array.from({ length: 64 }, (_, i) => ({
    id: i + 1, nombre: i % 2 ? 'Álvaro Gómez' : 'María Peña', institucion_id: i < 50 ? 12 : 13,
    institucion: i < 50 ? 'Academia' : 'Instituto', ceremonia_id: i < 50 ? 40 : 41,
  })),
  paquetes: Array.from({ length: 31 }, (_, i) => ({ id: String(i + 1), referencia: 'COP-' + i, nombre: 'Retratos' })),
};

test('la paginación y el detalle alcanzan la última inscripción guardada', () => {
  const ultima = consultarCopiaVendedor(copia, ['graduandos', {}, 3]);
  assert.deepEqual([ultima.total, ultima.last_page, ultima.from, ultima.to], [64, 3, 51, 64]);
  assert.equal(ultima.data.length, 14);
  assert.equal(consultarCopiaVendedor(copia, ['inscripcion', '64']), ultima.data.at(-1));
  assert.equal(consultarCopiaVendedor(copia, ['inscripcion', '65']), undefined);
});

test('los filtros locales se aplican al conjunto guardado y acotan las opciones', () => {
  const filtro = { buscar: 'alvaro gómez', institucion_id: '13', ceremonia_id: '41' };
  const resultado = consultarCopiaVendedor(copia, ['graduandos', filtro, 1]);
  assert.equal(resultado.total, 7);
  assert.deepEqual(resultado.opciones.ceremonias, [otra]);
  assert.equal(consultarCopiaVendedor(copia, ['ceremonias', { programacion: 'historica' }, 1]).total, 0);
  assert.equal(consultarCopiaVendedor(copia, ['ceremonias', { desde: '2026-12-15' }, 1]).total, 1);
});

test('la copia filtra el catálogo y excluye consultas de ventas y recibos', () => {
  const pagina = consultarCopiaVendedor(copia, ['catalogo-vendedor', {}, 2]);
  assert.deepEqual(pagina.meta, { from: 26, to: 31, total: 31, last_page: 2 });
  assert.equal(consultarCopiaVendedor(copia, ['catalogo-vendedor', { buscar: 'COP-30' }, 1]).data[0].id, '31');
  // Vender sin conexión necesita todos los paquetes, no una página.
  assert.equal(consultarCopiaVendedor(copia, ['catalogo-completo']).length, 31);
  assert.ok(!tieneConsultaLocal('ventas') && !tieneConsultaLocal('venta-propia'));
});

test('el panel local solo deriva programación de la copia y aplica la hora de Bogotá', () => {
  const hoy = { ...ceremonia, hora: '10:00', estado: 'proximo' };
  const sinHora = { ...ceremonia, id: 42, hora: null };
  const guardada = { ...copia, ceremonias: [hoy, sinHora, otra] };
  const consulta = instante => consultarCopiaVendedor(guardada, ['panel-vendedor'], new Date(instante));
  assert.ok(tieneConsultaLocal('panel-vendedor'));
  const antes = consulta('2026-12-14T14:59:59Z');
  assert.deepEqual(antes, { programacion: { ceremonias_activas: 3, inscripciones_atendibles: 64,
    proxima_ceremonia: { ...hoy, estado: 'en_ejecucion' } } });
  assert.equal(consulta('2026-12-14T15:00:01Z').programacion.proxima_ceremonia, otra);
  assert.equal(consulta('2026-12-16T05:00:00Z').programacion.proxima_ceremonia, null);
});
