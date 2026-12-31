import { consultarSesion, ErrorSesion, leerCsrf, solicitar } from '@/features/acceso/cliente-sesion';
import { guardarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';

export class ErrorOperacion extends Error {}

export const porResolver = fila => ['pendiente', 'sincronizando', 'incierto', 'error'].includes(fila.estado);
export const resultadoIncierto = fila => ['sincronizando', 'incierto'].includes(fila.estado);

const motivos = new Map([
  ['Cambió la revisión del paquete.', 'paquete-modificado'],
  ['Paquete no disponible.', 'paquete-retirado'],
  ['El evento de la inscripción fue cancelado.', 'ceremonia-cancelada'],
  ['La referencia comercial ya está registrada.', 'referencia-duplicada'],
  ['La operación tiene otro contenido.', 'contenido-distinto'],
]);

export function conCola(actorId, ejecutar) {
  if (!navigator.locks) throw new ErrorOperacion('Este navegador no permite guardar ventas. Usa uno actualizado.');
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
    if (sesion.id !== actorId) throw new ErrorSesion(403, undefined, [], 'Cuenta diferente.');
    if (!sesion.roles.includes('vendedor') || sesion.cambio_clave_pendiente) throw new ErrorSesion(403);
    const ruta = fila.tipo === 'venta' ? '/api/comercial/ventas' : '/api/comercial/ventas/' + venta + '/abonos';
    enviado = true;
    const respuesta = await solicitar(ruta, signal, { ...fila.contenido, operation_id: fila.operationId }, ['importe_cop'], csrf);
    const datos = await respuesta.json();
    const resultado = fila.tipo === 'venta' ? datos.venta_id : datos.abono_id;
    if (!resultado) throw new ErrorOperacion('No recibimos la confirmación. Vuelve a intentar.');
    const confirmada = { ...enviando, estado: 'sincronizado', resultado, pedidosCerrados: datos.pedidos_cerrados, codigo: undefined, motivo: undefined };
    await guardarBorrador(actorId, confirmada);
    return confirmada;
  } catch (error) {
    const codigo = error.estado ?? 0;
    // Tras perder una respuesta, un 404 puede ser una asignación revocada después del commit.
    const sinAmbito = codigo === 404 && (resultadoIncierto(fila) || fila.estado === 'error');
    const conflicto = enviado && !sinAmbito && error.aviso !== 'La operación tiene otro contenido.' && [404, 409, 422].includes(codigo);
    const desconocido = enviado || ['sincronizando', 'incierto'].includes(fila.estado);
    const estado = conflicto ? 'conflicto' : desconocido ? 'incierto' : 'error';
    const motivo = motivos.get(error.aviso) ?? (['paquete_repetido', 'pago_en_camino'].includes(error.codigo) ? error.codigo : undefined) ?? (error.aviso === 'Cuenta diferente.' ? 'cuenta-diferente'
      : error.campos?.includes('importe_cop') ? 'importe-rechazado' : undefined);
    const fallida = { ...enviando, estado, codigo, motivo };
    await guardarBorrador(actorId, fallida);
    return { ...fallida, aviso: error.aviso, ventaExistente: error.datos?.venta_id };
  }
}

export function lineasDe(contenido) {
  if (Array.isArray(contenido?.lineas) && contenido.lineas.length) {
    return contenido.lineas.map(linea => ({ paquete_id: String(linea.paquete_id), revision_paquete: String(linea.revision_paquete) }));
  }
  if (contenido?.paquete_id) return [{ paquete_id: String(contenido.paquete_id), revision_paquete: String(contenido.revision_paquete ?? '') }];
  return [];
}

export function contenidoVenta(registroId, paquetes) {
  const lineas = paquetes.map(paquete => ({ paquete_id: String(paquete.id), revision_paquete: String(paquete.revision) }));
  if (lineas.length === 1) {
    return { registro_id: String(registroId), paquete_id: lineas[0].paquete_id, revision_paquete: lineas[0].revision_paquete };
  }
  return { registro_id: String(registroId), lineas };
}

function firmaPaquetes(contenido) {
  return lineasDe(contenido).map(linea => linea.paquete_id).sort().join(',');
}

function firmaRevision(contenido) {
  return lineasDe(contenido).map(linea => linea.paquete_id + '=' + linea.revision_paquete).sort().join('&');
}

function mismaReferencia(recibo, contenido) {
  return ['serie', 'referencia_fisica'].every(campo =>
    recibo[campo].trim().toUpperCase() === contenido[campo].trim().toUpperCase());
}

/** Dos partes distintas de un mismo recibo pagan las compras de dos personas: no se repiten. */
function mismoRecibo(recibo, contenido) {
  return mismaReferencia(recibo, contenido)
    && !(recibo.partes && recibo.partes === contenido.partes && recibo.parte !== contenido.parte);
}

function prepararAbonoInicial(filas, venta, recibo, reemplaza) {
  const mismo = filas.find(fila => fila.tipo === 'abono' && fila.estado !== 'conflicto' &&
    mismoRecibo(fila.contenido, recibo));
  const dependeDe = venta.operationId;
  const vinculado = mismo?.dependeDe === dependeDe || (reemplaza && mismo?.dependeDe === reemplaza);
  if (mismo && (mismo.estado !== 'borrador' || !vinculado)) {
    throw new ErrorOperacion('Este recibo ya está en otra venta. Mira en Sin enviar.');
  }
  return {
    ...mismo, tipo: 'abono', contenido: recibo, dependeDe, estado: venta.estado,
    operationId: mismo?.operationId ?? crypto.randomUUID(),
  };
}

export function mismaVenta(fila, contenido) {
  const paquetes = firmaPaquetes(contenido);
  return fila.tipo === 'venta' && fila.contenido.registro_id === contenido.registro_id
    && paquetes !== '' && firmaPaquetes(fila.contenido) === paquetes;
}

// La lectura y la reserva ocurren bajo el mismo bloqueo que usa la sincronización.
// Una segunda pestaña debe reconocer la última venta antes de iniciar otra igual.
// * confirmar: true envía ahora; 'al-conectar' la deja confirmada y sale sola cuando vuelva internet; false guarda un borrador.
export function prepararOperacion(actorId, datos, confirmar, anterior, abonoInicial) {
  return conCola(actorId, async () => {
    const filas = await listarBorradores(actorId);
    const original = filas.find(fila => fila.operationId === datos.operationId);
    if (original?.estado === 'sincronizado' && mismaVenta(original, datos.contenido)) return original;
    const revisarRevision = datos.tipo === 'venta' && original?.estado === 'conflicto' &&
      original.motivo === 'paquete-modificado' && mismaVenta(original, datos.contenido) &&
      firmaRevision(original.contenido) !== firmaRevision(datos.contenido);
    if (datos.operationId && !revisarRevision && (!original || original.tipo !== datos.tipo || original.estado !== 'borrador')) {
      throw new ErrorOperacion('Esta venta cambió. Mira en Sin enviar.');
    }
    const ventaVinculada = fila => fila.ventaId ?? filas.find(v => v.operationId === fila.dependeDe)?.resultado;
    if (original?.tipo === 'abono') {
      if (ventaVinculada(original) !== datos.ventaId ||
        (!datos.ventaId && (!original.dependeDe || datos.dependeDe !== original.dependeDe || confirmar))) {
        throw new ErrorOperacion('Revisa la venta de este pago.');
      }
      datos = { ...datos, dependeDe: original.dependeDe };
    }
    if (datos.dependeDe && !datos.ventaId && !filas.some(f => f.operationId === datos.dependeDe && f.tipo === 'venta' && f.estado === 'borrador')) {
      throw new ErrorOperacion('La venta cambió. Revisa su estado.');
    }
    const iguales = filas.filter(fila => datos.tipo === 'venta' ? mismaVenta(fila, datos.contenido)
      : fila.tipo === 'abono' && mismoRecibo(fila.contenido, datos.contenido));
    if (datos.tipo === 'abono' && iguales.some(fila => fila.estado !== 'conflicto' &&
      (ventaVinculada(fila) !== datos.ventaId || fila.dependeDe !== datos.dependeDe ||
        (fila !== original && Object.keys(datos.contenido).some(campo => fila.contenido[campo] !== datos.contenido[campo]))))) {
      throw new ErrorOperacion('Este recibo ya tiene otros datos en el dispositivo. Mira en Sin enviar.');
    }
    const pendiente = iguales.find(porResolver);
    if (pendiente) return pendiente;
    const ultima = iguales.filter(fila => fila.estado === 'sincronizado').sort((a, b) => b.actualizadaEn - a.actualizadaEn)[0];
    if (ultima && datos.tipo === 'abono') throw new ErrorOperacion('El recibo ya fue registrado. Consulta la venta.');
    if (ultima && ultima.operationId !== anterior) return ultima;
    const borrador = iguales.find(fila => fila.estado === 'borrador');
    if (borrador && original && borrador.operationId !== original.operationId) throw new ErrorOperacion('Ya existe otro borrador para esta selección.');
    if (revisarRevision && filas.some(fila => fila.dependeDe === original.operationId && (fila.estado !== 'borrador' || fila.intentos))) {
      throw new ErrorOperacion('Revisa los pagos de esta venta antes de usar el precio nuevo.');
    }
    const base = revisarRevision ? borrador : original ?? borrador;
    if (base && filas.some(fila => fila.dependeDe === base.operationId) && !mismaVenta(base, datos.contenido)) {
      throw new ErrorOperacion('Termina primero los pagos de esta venta. Después cambia la persona o el paquete.');
    }
    const fila = { ...base, ...datos, creadaEn: base?.creadaEn ?? Date.now(), operationId: base?.operationId ?? crypto.randomUUID(),
      estado: confirmar ? 'pendiente' : 'borrador' };
    const reemplaza = revisarRevision ? original.operationId : undefined;
    const recibo = fila.tipo === 'venta' && abonoInicial ? prepararAbonoInicial(filas, fila, abonoInicial, reemplaza) : undefined;
    await guardarBorrador(actorId, fila, reemplaza, recibo);
    if (confirmar === 'al-conectar') return { ...fila, abono: recibo };
    if (recibo) {
      if (!confirmar) return { ...fila, abono: recibo };
      const venta = await enviar(actorId, fila);
      const abono = venta.resultado ? await enviar(actorId, recibo, venta.resultado)
        : venta.estado === 'conflicto' ? { ...recibo, estado: 'borrador' } : recibo;
      return { ...venta, abono };
    }
    return confirmar && (!fila.dependeDe || fila.ventaId) ? enviar(actorId, fila, fila.ventaId) : fila;
  });
}

export async function sincronizarBorradores(actorId, automatico = false, soloId) {
  if (!navigator.onLine) return;
  return conCola(actorId, async () => {
    const filas = await listarBorradores(actorId);
    const ventas = new Map(filas.filter(fila => fila.tipo === 'venta' && fila.estado === 'sincronizado')
      .map(fila => [fila.operationId, fila.resultado]));
    const pendientes = filas.filter(fila => fila.tipo !== 'alta-operativa' && porResolver(fila)
      && (!soloId || fila.operationId === soloId)
      && (!automatico || (fila.intentos < 3 && fila.estado !== 'incierto')));
    pendientes.sort((a, b) => Number(resultadoIncierto(b)) - Number(resultadoIncierto(a)) ||
      Number(a.tipo === 'abono') - Number(b.tipo === 'abono') || a.creadaEn - b.creadaEn);
    let procesadas = 0;
    for (const fila of pendientes) {
      if (!navigator.onLine) break;
      const venta = fila.ventaId ?? ventas.get(fila.dependeDe);
      if (fila.tipo === 'abono' && !venta) continue;
      const resultado = await enviar(actorId, fila, venta);
      procesadas++;
      if (soloId) return resultado;
      if ([401, 403, 419].includes(resultado.codigo)) throw new ErrorSesion(resultado.codigo);
      if (fila.tipo === 'venta' && resultado.resultado) ventas.set(fila.operationId, resultado.resultado);
    }
    return procesadas;
  });
}
