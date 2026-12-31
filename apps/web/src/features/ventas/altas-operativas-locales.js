import { consultarSesion, ErrorSesion, leerCsrf, solicitar } from '@/features/acceso/cliente-sesion';
import { guardarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';
import { conCola, ErrorOperacion } from './sincronizar-borradores';

const ruta = '/api/comercial/inscripciones/alta-operativa';
const campos = ['nombres', 'apellidos', 'tipo_documento', 'numero_documento', 'correo', 'telefono', 'ceremonia_id'];

export function prepararAltaLocal(cuenta, copia, ceremoniaId, paquetes) {
  const ceremonia_id = String(ceremoniaId);
  return conCola(cuenta, async () => {
    if (!copia || copia.cuenta !== cuenta || Date.now() >= copia.venceEn ||
      !copia.ceremonias.some(c => c.autorizacion === 'ceremonia' && String(c.id) === ceremonia_id)) {
      throw new ErrorOperacion('Conéctate a internet para comprobar esta ceremonia.');
    }
    const filas = await listarBorradores(cuenta);
    if (filas.some(f => f.tipo === 'alta-operativa' && f.estado !== 'sincronizado' &&
      f.contenido.ceremonia_id === ceremonia_id && f.contenido.paquetes.join(',') === paquetes.join(',') &&
      (f.estado !== 'borrador' || f.contenido.venceEn > Date.now()))) {
      throw new ErrorOperacion('Ya anotaste un registro para esta ceremonia. Continúa en Sin enviar.');
    }
    await guardarBorrador(cuenta, { tipo: 'alta-operativa', estado: 'borrador', operationId: crypto.randomUUID(),
      contenido: { ceremonia_id, paquetes, venceEn: copia.venceEn } });
  });
}

async function recuperarEnServidor(cuenta, fila, signal) {
  const consulta = new URLSearchParams({ ceremonia_id: fila.contenido.ceremonia_id, cuenta_consulta: cuenta });
  const respuesta = await solicitar(ruta + '/' + fila.operationId + '?' + consulta, signal);
  return (await respuesta.json()).alta;
}

export function recuperarAltaLocal(cuenta, fila, signal) {
  return conCola(cuenta, async () => {
    const vigente = (await listarBorradores(cuenta)).find(f => f.operationId === fila.operationId && f.tipo === 'alta-operativa');
    if (!vigente) throw new ErrorOperacion('Este registro ya no está guardado en el equipo.');
    const alta = await recuperarEnServidor(cuenta, vigente, signal);
    signal.throwIfAborted();
    if (alta) await guardarBorrador(cuenta, { ...vigente, estado: 'sincronizado' });
    return alta;
  });
}

export function enviarAltaOperativa(cuenta, cuerpo, fila) {
  const ejecutar = async () => {
    const signal = AbortSignal.timeout(16000);
    await solicitar('/sanctum/csrf-cookie', signal);
    const csrf = leerCsrf();
    const sesion = await consultarSesion(signal);
    if (sesion.id !== cuenta || !sesion.roles.includes('vendedor') || sesion.cambio_clave_pendiente) throw new ErrorSesion(403);
    if (!fila) return (await solicitar(ruta, signal, cuerpo, campos, csrf)).json();
    const vigente = (await listarBorradores(cuenta)).find(f => f.operationId === fila.operationId && f.tipo === fila.tipo);
    if (!vigente || vigente.contenido.ceremonia_id !== String(cuerpo.ceremonia_id)) {
      throw new ErrorOperacion('Revisa la ceremonia antes de continuar.');
    }
    const confirmada = await recuperarEnServidor(cuenta, vigente, signal);
    if (confirmada) {
      await guardarBorrador(cuenta, { ...vigente, estado: 'sincronizado' });
      return confirmada;
    }
    const enviando = { ...vigente, estado: 'sincronizando', intentos: vigente.intentos + 1 };
    await guardarBorrador(cuenta, enviando);
    try {
      const resultado = await (await solicitar(ruta, signal, { ...cuerpo, operation_id: vigente.operationId }, campos, csrf)).json();
      await guardarBorrador(cuenta, { ...enviando, estado: 'sincronizado' });
      return resultado;
    } catch (error) {
      // Una pregunta o un dato por corregir no guardó nada: sigue siendo un borrador.
      const estado = (error.estado === 422 || error.codigo) && vigente.estado === 'borrador' ? 'borrador' : 'incierto';
      await guardarBorrador(cuenta, { ...enviando, estado });
      throw error;
    }
  };
  return fila ? conCola(cuenta, ejecutar) : ejecutar();
}
