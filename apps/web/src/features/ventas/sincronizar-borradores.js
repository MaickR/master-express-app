import { consultarSesion, ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { guardarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';

export async function sincronizarBorradores(actorId, automatico = false) {
  if (!navigator.onLine) return;
  if (!navigator.locks) throw new Error('La sincronización requiere un navegador compatible.');
  await navigator.locks.request('masterexpress-cola-' + actorId, { ifAvailable: true }, async cierre => {
    if (!cierre) return;
    const sesion = await consultarSesion(AbortSignal.timeout(12000));
    if (sesion.id !== actorId || !sesion.roles.includes('vendedor') || sesion.cambio_clave_pendiente) throw new ErrorSesion(403);
    const filas = await listarBorradores(actorId);
    const ventas = new Map(filas.filter(fila => fila.tipo === 'venta' && fila.estado === 'sincronizado')
      .map(fila => [fila.operationId, fila.resultado]));
    const pendientes = filas.filter(fila => ['pendiente', 'sincronizando', 'error'].includes(fila.estado)
      && (!automatico || fila.intentos < 3));
    pendientes.sort((primera, segunda) => Number(primera.tipo === 'abono') - Number(segunda.tipo === 'abono') || primera.creadaEn - segunda.creadaEn);
    for (const fila of pendientes) {
      if (!navigator.onLine) break;
      const venta = fila.ventaId ?? ventas.get(fila.dependeDe);
      if (fila.tipo === 'abono' && !venta) continue;
      await guardarBorrador(actorId, { ...fila, estado: 'sincronizando' });
      try {
        const signal = AbortSignal.timeout(15000);
        await solicitar('/sanctum/csrf-cookie', signal);
        const ruta = fila.tipo === 'venta' ? '/api/comercial/ventas' : '/api/comercial/ventas/' + venta + '/abonos';
        const respuesta = await solicitar(ruta, signal, { ...fila.contenido, operation_id: fila.operationId });
        const datos = await respuesta.json();
        const resultado = fila.tipo === 'venta' ? datos.venta_id : datos.abono_id;
        if (!resultado) throw new Error('Falta el identificador confirmado por el servidor.');
        await guardarBorrador(actorId, { ...fila, estado: 'sincronizado', resultado });
        if (fila.tipo === 'venta') ventas.set(fila.operationId, resultado);
      } catch (error) {
        const estado = error?.estado;
        await guardarBorrador(actorId, { ...fila, intentos: fila.intentos + 1, estado: [404, 409, 422].includes(estado) ? 'conflicto' : 'error' });
        if ([401, 403, 419].includes(estado)) throw error;
      }
    }
  });
}
