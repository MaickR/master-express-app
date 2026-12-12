import { consultarSesion, ErrorSesion, leerCsrf, solicitar } from '@/features/acceso/cliente-sesion';
import { guardarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';

export class ErrorOperacion extends Error {}

export const porResolver = fila => ['pendiente', 'sincronizando', 'incierto', 'error'].includes(fila.estado);

export function conCola(actorId, ejecutar) {
  if (!navigator.locks) throw new ErrorOperacion('La sincronización requiere un navegador compatible.');
  return navigator.locks.request('masterexpress-cola-' + actorId, ejecutar);
}

async function enviar(actorId, fila, venta) {
  const enviando = { ...fila, ventaId: venta, estado: 'sincronizando', intentos: (fila.intentos ?? 0) + 1 };
  await guardarBorrador(actorId, enviando);
  let enviado = false;
  try {
    const signal = AbortSignal.timeout(18000);
    await solicitar('/sanctum/csrf-cookie', signal);
    // Vincular el POST a la sesión comprobada aunque otra pestaña cambie la cookie.
    const csrf = leerCsrf();
    const sesion = await consultarSesion(signal);
    if (sesion.id !== actorId || !sesion.roles.includes('vendedor') || sesion.cambio_clave_pendiente) throw new ErrorSesion(403);
    const ruta = fila.tipo === 'venta' ? '/api/comercial/ventas' : '/api/comercial/ventas/' + venta + '/abonos';
    enviado = true;
    const respuesta = await solicitar(ruta, signal, { ...fila.contenido, operation_id: fila.operationId }, [], csrf);
    const datos = await respuesta.json();
    const resultado = fila.tipo === 'venta' ? datos.venta_id : datos.abono_id;
    if (!resultado) throw new ErrorOperacion('Falta el identificador confirmado por el servidor.');
    const confirmada = { ...enviando, estado: 'sincronizado', resultado, codigo: undefined };
    await guardarBorrador(actorId, confirmada);
    return confirmada;
  } catch (error) {
    const codigo = error.estado ?? 0;
    // Tras perder una respuesta, un 404 puede ser una asignación revocada después del commit.
    const sinAmbito = codigo === 404 && ['incierto', 'sincronizando', 'error'].includes(fila.estado);
    const conflicto = enviado && !sinAmbito && [404, 409, 422].includes(codigo);
    const desconocido = enviado || ['sincronizando', 'incierto'].includes(fila.estado);
    const estado = conflicto ? 'conflicto' : desconocido ? 'incierto' : 'error';
    const fallida = { ...enviando, estado, codigo };
    await guardarBorrador(actorId, fallida);
    return { ...fallida, aviso: error.aviso };
  }
}

export function mismaVenta(fila, contenido) {
  return fila.tipo === 'venta' && fila.contenido.registro_id === contenido.registro_id
    && fila.contenido.paquete_id === contenido.paquete_id;
}

// La lectura y la reserva ocurren bajo el mismo bloqueo que usa la sincronización.
// Una segunda pestaña debe reconocer la última venta antes de iniciar otra igual.
export function prepararOperacion(actorId, datos, confirmar, anterior) {
  return conCola(actorId, async () => {
    const filas = await listarBorradores(actorId);
    const original = filas.find(fila => fila.operationId === datos.operationId);
    if (original?.estado === 'sincronizado' && mismaVenta(original, datos.contenido)) return original;
    if (datos.operationId && (!original || original.tipo !== datos.tipo || original.estado !== 'borrador')) {
      throw new ErrorOperacion('La operación cambió. Revisa Operaciones pendientes.');
    }
    const ventaVinculada = fila => fila.ventaId ?? filas.find(v => v.operationId === fila.dependeDe)?.resultado;
    if (original?.tipo === 'abono') {
      if (!datos.ventaId || ventaVinculada(original) !== datos.ventaId) {
        throw new ErrorOperacion('Revisa la venta vinculada al abono.');
      }
      datos = { ...datos, dependeDe: original.dependeDe };
    }
    if (datos.dependeDe && !datos.ventaId && !filas.some(f => f.operationId === datos.dependeDe && f.tipo === 'venta' && f.estado === 'borrador')) {
      throw new ErrorOperacion('La venta cambió. Revisa su estado.');
    }
    const iguales = filas.filter(fila => datos.tipo === 'venta' ? mismaVenta(fila, datos.contenido)
      : fila.tipo === 'abono' && ['serie', 'referencia_fisica'].every(campo =>
        fila.contenido[campo].trim().toUpperCase() === datos.contenido[campo].trim().toUpperCase()));
    if (datos.tipo === 'abono' && iguales.some(fila => fila.estado !== 'conflicto' &&
      (ventaVinculada(fila) !== datos.ventaId || fila.dependeDe !== datos.dependeDe ||
        (fila !== original && Object.keys(datos.contenido).some(campo => fila.contenido[campo] !== datos.contenido[campo]))))) {
      throw new ErrorOperacion('Este recibo ya tiene otros datos en el dispositivo. Revisa Operaciones pendientes.');
    }
    const pendiente = iguales.find(porResolver);
    if (pendiente) return pendiente;
    const ultima = iguales.filter(fila => fila.estado === 'sincronizado').sort((a, b) => b.actualizadaEn - a.actualizadaEn)[0];
    if (ultima && datos.tipo === 'abono') throw new ErrorOperacion('El recibo ya fue registrado. Consulta la venta.');
    if (ultima && ultima.operationId !== anterior) return ultima;
    const borrador = iguales.find(fila => fila.estado === 'borrador');
    if (borrador && original && borrador.operationId !== original.operationId) throw new ErrorOperacion('Ya existe otro borrador para esta selección.');
    const base = original ?? borrador;
    if (base && filas.some(fila => fila.dependeDe === base.operationId) && !mismaVenta(base, datos.contenido)) {
      throw new ErrorOperacion('Resuelve los abonos vinculados antes de cambiar la inscripción o el paquete.');
    }
    const fila = { ...base, ...datos, creadaEn: base?.creadaEn ?? Date.now(), operationId: base?.operationId ?? crypto.randomUUID(),
      estado: confirmar ? 'pendiente' : 'borrador' };
    await guardarBorrador(actorId, fila);
    return confirmar && (!fila.dependeDe || fila.ventaId) ? enviar(actorId, fila, fila.ventaId) : fila;
  });
}

export async function sincronizarBorradores(actorId, automatico = false, soloId) {
  if (!navigator.onLine) return;
  return conCola(actorId, async () => {
    const filas = await listarBorradores(actorId);
    const ventas = new Map(filas.filter(fila => fila.tipo === 'venta' && fila.estado === 'sincronizado')
      .map(fila => [fila.operationId, fila.resultado]));
    const pendientes = filas.filter(fila => porResolver(fila)
      && (!soloId || fila.operationId === soloId)
      && (!automatico || (fila.intentos < 3 && fila.estado !== 'incierto')));
    pendientes.sort((a, b) => Number(a.tipo === 'abono') - Number(b.tipo === 'abono') || a.creadaEn - b.creadaEn);
    for (const fila of pendientes) {
      if (!navigator.onLine) break;
      const venta = fila.ventaId ?? ventas.get(fila.dependeDe);
      if (fila.tipo === 'abono' && !venta) continue;
      const resultado = await enviar(actorId, fila, venta);
      if (soloId) return resultado;
      if ([401, 403, 419].includes(resultado.codigo)) throw new ErrorSesion(resultado.codigo);
      if (fila.tipo === 'venta' && resultado.resultado) ventas.set(fila.operationId, resultado.resultado);
    }
  });
}
