// Prueba de la cola real con almacenamiento y transporte simulados. Ejecutar en Node con registerHooks.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { before, test } from 'node:test';

const filas = new Map();
const solicitudes = [];
let cuenta = 1;
let codigo = 0;
let fallaLocal = false;

export class ErrorSesion extends Error {
  constructor(estado) { super(); this.estado = estado; }
}
export const leerCsrf = () => '';
export const consultarSesion = async () => ({ id: cuenta, roles: ['vendedor'] });
export const listarBorradores = async () => [...filas.values()];
export async function guardarBorrador(actor, fila) {
  if (fallaLocal) throw new Error('Transacción local abortada');
  filas.set(fila.operationId, structuredClone(fila));
}
export async function solicitar(ruta, signal, contenido) {
  if (!contenido) return;
  solicitudes.push(contenido);
  assert.equal(filas.get(contenido.operation_id).estado, 'sincronizando');
  if (codigo) throw new ErrorSesion(codigo);
  return Response.json({ abono_id: crypto.randomUUID(), venta_id: crypto.randomUUID() });
}

const dobles = new Set(['@/features/acceso/cliente-sesion', '@/shared/pwa/deposito-indexeddb']);
const enlace = registerHooks({
  resolve(nombre, contexto, siguiente) {
    if (dobles.has(nombre)) return { url: import.meta.url, shortCircuit: true };
    return siguiente(nombre, contexto);
  },
});
let prepararOperacion, sincronizarBorradores;
before(async () => {
  ({ prepararOperacion, sincronizarBorradores } = await import('../apps/web/src/features/ventas/sincronizar-borradores.js'));
  enlace.deregister();
});
Object.defineProperty(navigator, 'onLine', { value: true });

const datos = { tipo: 'venta', contenido: { registro_id: '1', paquete_id: '2', revision_paquete: '3' } };

test('si falla el primer commit no hay solicitud comercial', async () => {
  fallaLocal = true;
  await assert.rejects(prepararOperacion(1, datos, true), /abortada/);
  fallaLocal = false;
  assert.equal(solicitudes.length, 0);
});

test('la respuesta perdida conserva UUID y revisión incluso si se retira el ámbito', async () => {
  const borrador = await prepararOperacion(1, datos, false);
  codigo = 503;
  const envio = await prepararOperacion(1, { ...datos, operationId: borrador.operationId }, true);
  assert.equal(envio.estado, 'incierto');
  assert.equal(envio.operationId, borrador.operationId);
  const intento = await prepararOperacion(1, { ...datos, contenido: { ...datos.contenido, revision_paquete: '4' } }, false);
  assert.deepEqual(intento.contenido, datos.contenido);
  cuenta = 2;
  await assert.rejects(sincronizarBorradores(1), ErrorSesion);
  assert.equal(solicitudes.length, 1);
  cuenta = 1;
  codigo = 404;
  await sincronizarBorradores(1);
  assert.equal(filas.get(envio.operationId).estado, 'incierto');
  codigo = 0;
  await sincronizarBorradores(1);
  assert.equal(filas.get(envio.operationId).estado, 'sincronizado');
  assert.deepEqual(solicitudes, Array(3).fill({ ...datos.contenido, operation_id: borrador.operationId }));
});

test('dos confirmaciones simultáneas comparten resultado y otra venta exige reconocer la anterior', async () => {
  filas.clear();
  solicitudes.length = 0;
  const [a, b] = await Promise.all([prepararOperacion(1, datos, true), prepararOperacion(1, datos, true)]);
  assert.equal(a.resultado, b.resultado);
  assert.equal(solicitudes.length, 1);
  const otra = await prepararOperacion(1, datos, true, a.operationId);
  assert.notEqual(a.operationId, otra.operationId);
  assert.equal(solicitudes.length, 2);
});

test('un recibo provisional espera su venta y conserva identidad al recuperar una respuesta', async () => {
  filas.clear();
  solicitudes.length = 0;
  const venta = await prepararOperacion(1, datos, false);
  const recibo = { tipo: 'abono', dependeDe: venta.operationId,
    contenido: { serie: '0001', referencia_fisica: '000147', medio: 'Efectivo', importe_cop: '100000' } };
  const local = await prepararOperacion(1, recibo, false);
  assert.equal((await prepararOperacion(1, recibo, false)).operationId, local.operationId);
  await sincronizarBorradores(1);
  assert.equal(solicitudes.length, 0);
  const alta = await prepararOperacion(1, { ...datos, operationId: venta.operationId }, true);
  codigo = 503;
  const envio = await prepararOperacion(1, { tipo: 'abono', ventaId: alta.resultado,
    operationId: local.operationId, contenido: recibo.contenido }, true);
  assert.equal(envio.estado, 'incierto');
  await assert.rejects(prepararOperacion(1, { ...recibo, dependeDe: undefined, ventaId: crypto.randomUUID() }, true), /otros datos/);
  codigo = 0;
  await sincronizarBorradores(1, true);
  assert.equal(solicitudes.length, 2);
  await sincronizarBorradores(1, false, local.operationId);
  assert.deepEqual(solicitudes.slice(1), Array(2).fill({ ...recibo.contenido, operation_id: local.operationId }));
  assert.equal(filas.get(local.operationId).estado, 'sincronizado');
});
