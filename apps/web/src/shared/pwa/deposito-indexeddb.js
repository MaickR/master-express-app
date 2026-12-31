const NOMBRE = 'masterexpress-operacion';
const VERSION = 1;
const VIGENCIA = 24 * 60 * 60 * 1000;

function abrir() {
  return new Promise((resolver, rechazar) => {
    const peticion = indexedDB.open(NOMBRE, VERSION);
    peticion.onupgradeneeded = () => {
      const base = peticion.result;
      base.createObjectStore('instalacion').put(crypto.randomUUID(), 'id');
      base.createObjectStore('borradores', { keyPath: ['ambito', 'operationId'] }).createIndex('ambito', 'ambito');
      base.createObjectStore('consultas', { keyPath: ['ambito', 'clave'] }).createIndex('ambito', 'ambito');
    };
    peticion.onerror = () => rechazar(peticion.error);
    peticion.onblocked = () => rechazar(new Error('Cierra las otras ventanas para actualizar el almacenamiento.'));
    peticion.onsuccess = () => {
      peticion.result.onversionchange = () => peticion.result.close();
      resolver(peticion.result);
    };
  });
}

function ejecutar(base, almacen, modo, operar) {
  return new Promise((resolver, rechazar) => {
    const transaccion = base.transaction(almacen, modo, modo === 'readwrite' ? { durability: 'strict' } : {});
    const peticion = operar(transaccion.objectStore(almacen));
    transaccion.oncomplete = () => resolver(peticion.result);
    transaccion.onabort = () => rechazar(transaccion.error ?? new Error('Operación local interrumpida.'));
  });
}

async function enAmbito(cuenta, rol, operar) {
  if (!Number.isSafeInteger(cuenta) || cuenta < 1 || !['administrador', 'vendedor'].includes(rol)) throw new Error('Identidad local inválida.');
  const base = await abrir();
  try {
    const instalacion = await ejecutar(base, 'instalacion', 'readonly', almacen => almacen.get('id'));
    return await operar(base, instalacion + ':' + cuenta + ':' + rol);
  } finally {
    base.close();
  }
}

const formatoUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const idContexto = valor => typeof valor === 'string' && /^[1-9]\d{0,19}$/.test(valor);

function contenidoLocal(tipo, contenido) {
  if (tipo === 'alta-operativa') {
    const { ceremonia_id, paquetes, venceEn } = contenido ?? {};
    if (!idContexto(ceremonia_id) || !Number.isSafeInteger(venceEn) ||
      !Array.isArray(paquetes) || paquetes.length > 20 || !paquetes.every(idContexto) ||
      new Set(paquetes).size !== paquetes.length) throw new Error('Preparación local inválida.');
    return { ceremonia_id, paquetes, venceEn };
  }
  if (tipo === 'abono') {
    const { parte, partes } = contenido ?? {};
    const compartido = parte !== undefined || partes !== undefined;
    if (compartido && !(Number.isInteger(partes) && partes >= 2 && partes <= 20 && Number.isInteger(parte) && parte >= 1 && parte <= partes)) {
      throw new Error('Campo comercial inválido.');
    }
    return { ...Object.fromEntries(['importe_cop', 'serie', 'referencia_fisica', 'medio'].map(campo => {
      const valor = contenido?.[campo];
      if (typeof valor !== 'string' || valor.length > 64) throw new Error('Campo comercial inválido.');
      return [campo, valor];
    })), ...(compartido ? { parte, partes } : {}) };
  }
  const registro = contenido?.registro_id;
  if (typeof registro !== 'string' || registro.length > 64) throw new Error('Campo comercial inválido.');
  if (Array.isArray(contenido.lineas)) {
    if (contenido.lineas.length < 1 || contenido.lineas.length > 20) throw new Error('Campo comercial inválido.');
    const vistos = new Set();
    const lineas = contenido.lineas.map(linea => {
      const paquete = linea?.paquete_id;
      const revision = linea?.revision_paquete;
      if (typeof paquete !== 'string' || typeof revision !== 'string' || paquete.length > 64 || revision.length > 64 || vistos.has(paquete)) {
        throw new Error('Campo comercial inválido.');
      }
      vistos.add(paquete);
      return { paquete_id: paquete, revision_paquete: revision };
    });
    return { registro_id: registro, lineas };
  }
  return Object.fromEntries(['registro_id', 'paquete_id', 'revision_paquete'].map(campo => {
    const valor = contenido?.[campo];
    if (typeof valor !== 'string' || valor.length > 64) throw new Error('Campo comercial inválido.');
    return [campo, valor];
  }));
}
const estados = new Set(['borrador', 'pendiente', 'sincronizando', 'sincronizado', 'error', 'conflicto', 'incierto']);
const motivos = new Set(['paquete-modificado', 'paquete-retirado', 'ceremonia-cancelada', 'referencia-duplicada',
  'contenido-distinto', 'cuenta-diferente', 'importe-rechazado', 'paquete_repetido', 'pago_en_camino']);

function filaBorrador(ambito, borrador) {
  const { operationId, tipo, estado, contenido, ventaId, dependeDe, resultado } = borrador;
  if (!formatoUuid.test(operationId) || !estados.has(estado) || !['venta', 'abono', 'alta-operativa'].includes(tipo)) throw new Error('Borrador inválido.');
  if ((ventaId && !formatoUuid.test(ventaId)) || (dependeDe && !formatoUuid.test(dependeDe)) ||
      (resultado && !formatoUuid.test(resultado))) throw new Error('Referencia comercial inválida.');
  return { ambito, operationId, tipo, estado, contenido: contenidoLocal(tipo, contenido), ventaId, dependeDe, resultado,
    codigo: Number.isInteger(borrador.codigo) ? borrador.codigo : undefined,
    motivo: motivos.has(borrador.motivo) ? borrador.motivo : undefined,
    creadaEn: borrador.creadaEn ?? Date.now(), actualizadaEn: Date.now(), intentos: borrador.intentos ?? 0 };
}

export function guardarBorrador(cuenta, borrador, reemplaza, abonoInicial) {
  if (abonoInicial && (borrador.tipo !== 'venta' || abonoInicial.tipo !== 'abono' ||
    abonoInicial.dependeDe !== borrador.operationId || abonoInicial.operationId === borrador.operationId)) {
    throw new Error('El abono inicial no está vinculado a esta venta.');
  }
  return enAmbito(cuenta, 'vendedor', (base, ambito) => ejecutar(base, 'borradores', 'readwrite', almacen => {
    const fila = filaBorrador(ambito, borrador);
    const vinculada = abonoInicial && filaBorrador(ambito, abonoInicial);
    const guardar = () => {
      if (vinculada) almacen.put(vinculada);
      return almacen.put(fila);
    };
    const rechazoVenta = fila.tipo === 'venta' && fila.estado === 'conflicto';
    if (!reemplaza && !rechazoVenta) return guardar();
    const lectura = almacen.index('ambito').getAll(ambito);
    lectura.onsuccess = () => {
      const relacionadas = lectura.result.filter(local => local.dependeDe === (reemplaza ?? fila.operationId));
      if (reemplaza && relacionadas.some(local => local.estado !== 'borrador' || local.intentos)) {
        almacen.transaction.abort();
        return;
      }
      for (const local of relacionadas) {
        if (reemplaza || (local.estado === 'pendiente' && !local.intentos)) {
          almacen.put({ ...local, estado: 'borrador', dependeDe: fila.operationId, actualizadaEn: fila.actualizadaEn });
        }
      }
      guardar();
    };
    return lectura;
  }));
}

export function listarBorradores(cuenta) {
  return enAmbito(cuenta, 'vendedor', (base, ambito) => ejecutar(base, 'borradores', 'readonly', almacen =>
    almacen.index('ambito').getAll(ambito)));
}

export function eliminarBorrador(cuenta, id) {
  return enAmbito(cuenta, 'vendedor', (base, ambito) => new Promise((resolver, rechazar) => {
    const tx = base.transaction('borradores', 'readwrite');
    const almacen = tx.objectStore('borradores');
    const filas = almacen.index('ambito').getAll(ambito);
    let dependencias = false;
    filas.onsuccess = () => {
      dependencias = filas.result.some(fila => fila.dependeDe === id && fila.estado !== 'sincronizado');
      const actual = filas.result.find(fila => fila.operationId === id);
      const sinEnviar = actual?.dependeDe && actual.estado === 'pendiente' && !actual.intentos;
      if (actual && !sinEnviar && !['borrador', 'sincronizado', 'conflicto'].includes(actual.estado)) {
        rechazar(new Error('Resuelve primero el envío pendiente.'));
        return;
      }
      if (!dependencias) almacen.delete([ambito, id]);
    };
    tx.oncomplete = () => dependencias ? rechazar(new Error('Hay abonos pendientes vinculados a esta venta.')) : resolver();
    tx.onabort = () => rechazar(tx.error);
  }));
}

export function guardarConsultaAdministrativa(cuenta, resumen, agenda = [], catalogo = []) {
  const campos = {
    graduandos: resumen.graduandos?.total, colaboradores: resumen.colaboradores?.total, eventos: resumen.eventos?.total,
    proximos: resumen.eventos?.proximos, ceremonias: resumen.eventos?.ceremonias, paquetes: resumen.paquetes,
  };
  const datos = Object.fromEntries(Object.entries(campos).filter(([, valor]) => Number.isSafeInteger(valor) && valor >= 0));
  return enAmbito(cuenta, 'administrador', (base, ambito) => ejecutar(base, 'consultas', 'readwrite', almacen =>
    almacen.put({ ambito, clave: 'operacion', datos, sincronizadaEn: Date.now(),
      agenda: agenda.slice(0, 25).map(evento => ({ fecha: evento.fecha, institucion: evento.institucion.nombre,
        sede: evento.sede?.nombre ?? '', ceremonias: evento.numero_ceremonias })),
      catalogo: catalogo.slice(0, 25).map(paquete => ({ referencia: paquete.referencia, nombre: paquete.nombre, precio: paquete.precio })),
    })));
}

export async function leerConsultaAdministrativa(cuenta) {
  const copia = await enAmbito(cuenta, 'administrador', (base, ambito) => ejecutar(base, 'consultas', 'readonly', almacen =>
    almacen.get([ambito, 'operacion'])));
  if (!copia) return null;
  return { ...copia, vencida: Date.now() - copia.sincronizadaEn >= VIGENCIA };
}

const claveVendedor = 'programacion-activa-v1';

export function guardarCopiaVendedor(cuenta, datos, signal) {
  return enAmbito(cuenta, 'vendedor', (base, ambito) => ejecutar(base, 'consultas', 'readwrite', almacen => {
    signal.throwIfAborted();
    const sincronizadaEn = Date.now();
    const copia = { ...datos, ambito, clave: claveVendedor, sincronizadaEn, venceEn: sincronizadaEn + VIGENCIA };
    almacen.put(copia);
    return { result: copia };
  }));
}

export function leerCopiaVendedor(cuenta) {
  return enAmbito(cuenta, 'vendedor', (base, ambito) => ejecutar(base, 'consultas', 'readonly', almacen =>
    almacen.get([ambito, claveVendedor])));
}

export function limpiarConsultas(cuenta, rol = 'administrador') {
  return enAmbito(cuenta, rol, (base, ambito) => ejecutar(base, 'consultas', 'readwrite', almacen =>
    almacen.delete([ambito, rol === 'vendedor' ? claveVendedor : 'operacion'])));
}
