// * Intenciones de Taller sin resultado confirmado. Se guardan antes de enviar para que una recarga
// * no cambie su identidad. Solo llevan ruta, intención, contenido operativo, descripción y un resumen
// * legible (qué se hizo, artículo, cantidad y destino): nunca credenciales. Se borran al conocer el resultado o al
// * dejar de comprobarlas; hasta entonces quedan en este navegador, sin vencimiento.

export const PREFIJO_PENDIENTE = 'me.taller.pendiente.v1|';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// ! Lo leído del navegador puede estar alterado: solo se admiten rutas de escritura de Taller.
const RUTA = /^\/api\/taller(\/[a-z0-9-]+)+$/;

function almacenLocal() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

// * La intención forma parte de la llave: dos ventanas no se pisan la una a la otra.
const llaveDe = (clave, intencion) => PREFIJO_PENDIENTE + clave + '|' + intencion;

/** Separa una llave guardada en la clave del formulario y su intención. */
export function partesDeLlave(llave) {
  if (typeof llave !== 'string' || !llave.startsWith(PREFIJO_PENDIENTE)) return null;
  const [clave, intencion, ...resto] = llave.slice(PREFIJO_PENDIENTE.length).split('|');
  return clave && UUID.test(intencion ?? '') && !resto.length ? { clave, intencion } : null;
}

const texto = valor => typeof valor === 'string' ? valor.slice(0, 300) : '';

function leer(almacen, llave) {
  const partes = partesDeLlave(llave);
  if (!partes) return null;
  try {
    const dato = JSON.parse(almacen.getItem(llave));
    const valido = dato && dato.intencion === partes.intencion && RUTA.test(dato.ruta)
      && dato.cuerpo && typeof dato.cuerpo === 'object' && dato.cuerpo.intencion === partes.intencion;
    return valido ? {
      clave: partes.clave, ruta: dato.ruta, intencion: dato.intencion, cuerpo: dato.cuerpo,
      descripcion: typeof dato.descripcion === 'string' ? dato.descripcion : '', creada: Number(dato.creada) || 0,
      contexto: texto(dato.contexto), titulo: texto(dato.titulo), detalle: texto(dato.detalle),
    } : null;
  } catch {
    return null;
  }
}

/** Pendientes cuya clave empieza por el prefijo dado (una cuenta o un formulario), de la más antigua a la más nueva. */
export function listarPendientes(prefijoClave, almacen = almacenLocal()) {
  try {
    const llaves = [];
    for (let i = 0; i < almacen.length; i++) {
      const llave = almacen.key(i);
      if (llave?.startsWith(PREFIJO_PENDIENTE + prefijoClave)) llaves.push(llave);
    }
    return llaves.map(llave => leer(almacen, llave)).filter(Boolean).sort((a, b) => a.creada - b.creada);
  } catch {
    return [];
  }
}

export function leerPendiente(clave, almacen = almacenLocal()) {
  return listarPendientes(clave + '|', almacen)[0] ?? null;
}

/** @returns {boolean} true solo si la intención quedó escrita y se puede volver a leer. */
export function guardarPendiente(clave, { ruta, intencion, cuerpo, descripcion, contexto, titulo, detalle }, almacen = almacenLocal()) {
  try {
    const llave = llaveDe(clave, intencion);
    const previa = leer(almacen, llave);
    almacen.setItem(llave, JSON.stringify({ ruta, intencion, cuerpo, descripcion, contexto, titulo, detalle, creada: previa?.creada || Date.now() }));
    return leer(almacen, llave) !== null;
  } catch {
    return false;
  }
}

export function quitarPendiente(clave, intencion, almacen = almacenLocal()) {
  try { almacen.removeItem(llaveDe(clave, intencion)); } catch { /* Si no se puede borrar, se volverá a comprobar: no duplica. */ }
}
