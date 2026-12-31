// Prueba de la cola real con almacenamiento y transporte simulados. Ejecutar en Node con registerHooks.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { before, test } from 'node:test';

const filas = new Map();
const solicitudes = [];
let cuenta = 1;
let codigo = 0;
let motivo;
let fallaLocal = false;

export class ErrorSesion extends Error {
  constructor(estado) { super(); this.estado = estado; }
}
export const leerCsrf = () => '';
export const consultarSesion = async () => ({ id: cuenta, roles: ['vendedor'] });
export const listarBorradores = async () => [...filas.values()];
export async function guardarBorrador(actor, fila, reemplaza, abonoInicial) {
  if (fallaLocal) throw new Error('Transacción local abortada');
  if (reemplaza) for (const local of filas.values()) {
    if (local.dependeDe === reemplaza) filas.set(local.operationId, { ...local, dependeDe: fila.operationId });
  }
  if (fila.tipo === 'venta' && fila.estado === 'conflicto') for (const local of filas.values()) {
    if (local.dependeDe === fila.operationId && local.estado === 'pendiente' && !local.intentos) {
      filas.set(local.operationId, { ...local, estado: 'borrador' });
    }
  }
  filas.set(fila.operationId, structuredClone(fila));
  if (abonoInicial) filas.set(abonoInicial.operationId, structuredClone(abonoInicial));
}
export async function solicitar(ruta, signal, contenido) {
  if (!contenido) return;
  solicitudes.push(contenido);
  assert.equal(filas.get(contenido.operation_id).estado, 'sincronizando');
  if (codigo) throw Object.assign(new ErrorSesion(codigo), { aviso: motivo });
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

test('una revisión rechazada preserva el intento y vincula el abono editable al nuevo UUID', async () => {
  filas.clear();
  solicitudes.length = 0;
  const original = await prepararOperacion(1, datos, false);
  const abono = await prepararOperacion(1, {
    tipo: 'abono', dependeDe: original.operationId,
    contenido: { serie: '0002', referencia_fisica: '000148', medio: 'Efectivo', importe_cop: '25000' },
  }, false);
  codigo = 409;
  motivo = 'Cambió la revisión del paquete.';
  assert.equal((await prepararOperacion(1, { ...datos, operationId: original.operationId }, true)).estado, 'conflicto');
  codigo = 0;
  motivo = undefined;
  const nueva = await prepararOperacion(1, { ...datos, operationId: original.operationId,
    contenido: { ...datos.contenido, revision_paquete: '4' } }, true);
  assert.notEqual(nueva.operationId, original.operationId);
  assert.equal(filas.get(original.operationId).contenido.revision_paquete, '3');
  assert.equal(filas.get(abono.operationId).dependeDe, nueva.operationId);
  assert.equal(filas.get(abono.operationId).estado, 'borrador');
  assert.deepEqual(solicitudes.map(fila => fila.revision_paquete), ['3', '4']);
});

test('el abono inicial espera su venta si se pierde la respuesta y se recupera con el mismo UUID', async () => {
  filas.clear();
  solicitudes.length = 0;
  const recibo = { serie: 'QA', referencia_fisica: '000149', medio: 'Efectivo', importe_cop: '25000' };
  codigo = 503;
  const incierta = await prepararOperacion(1, datos, true, undefined, recibo);
  const pendiente = filas.get(incierta.abono.operationId);
  assert.equal(incierta.estado, 'incierto');
  assert.equal(pendiente.estado, 'pendiente');
  assert.equal(pendiente.dependeDe, incierta.operationId);
  assert.equal(solicitudes.length, 1);
  codigo = 0;
  await sincronizarBorradores(1, true);
  assert.equal(solicitudes.length, 1);
  await sincronizarBorradores(1);
  assert.equal(filas.get(pendiente.operationId).estado, 'sincronizado');
  assert.deepEqual(solicitudes.map(x => x.operation_id), [incierta.operationId, incierta.operationId, pendiente.operationId]);
});

test('el rechazo definitivo de una venta deja editable el abono inicial sin enviarlo', async () => {
  filas.clear();
  solicitudes.length = 0;
  const recibo = { serie: 'QA', referencia_fisica: '000150', medio: 'Efectivo', importe_cop: '25000' };
  codigo = 409;
  motivo = 'Cambió la revisión del paquete.';
  const rechazada = await prepararOperacion(1, datos, true, undefined, recibo);
  assert.equal(rechazada.estado, 'conflicto');
  assert.equal(filas.get(rechazada.abono.operationId).estado, 'borrador');
  codigo = 0;
  motivo = undefined;
  const revisada = await prepararOperacion(1, { ...datos, operationId: rechazada.operationId,
    contenido: { ...datos.contenido, revision_paquete: '4' } }, true, undefined, recibo);
  assert.equal(revisada.abono.operationId, rechazada.abono.operationId);
  assert.equal(filas.get(revisada.abono.operationId).estado, 'sincronizado');
  assert.equal(solicitudes.length, 3);
});

test('sin internet, dos ventas con el mismo recibo quedan confirmadas y salen solas con su parte', async () => {
  filas.clear();
  solicitudes.length = 0;
  codigo = 0;
  const parte = numero => ({ serie: 'QA', referencia_fisica: '000200', medio: 'Efectivo', importe_cop: '60000', parte: numero, partes: 2 });
  for (const [registro_id, numero] of [['81', 1], ['82', 2]]) {
    await prepararOperacion(1, { tipo: 'venta', contenido: { registro_id, paquete_id: '2', revision_paquete: '3' } }, 'al-conectar', undefined, parte(numero));
  }
  assert.equal(solicitudes.length, 0);
  assert.equal(filas.size, 4);
  await sincronizarBorradores(1);
  await sincronizarBorradores(1);
  assert.ok([...filas.values()].every(fila => fila.estado === 'sincronizado'));
  assert.deepEqual(solicitudes.filter(una => una.referencia_fisica).map(una => una.parte).sort(), [1, 2]);
});

test('sin Web Locks no se prepara el envío ni se envía la operación', async () => {
  const antes = solicitudes.length;
  Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
  try {
    assert.throws(() => prepararOperacion(1, datos, true), /navegador no permite guardar/);
    await assert.rejects(sincronizarBorradores(1), /navegador no permite guardar/);
    assert.equal(solicitudes.length, antes);
  } finally {
    delete navigator.locks;
  }
});
