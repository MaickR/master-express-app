const porId = (filas, id) => filas.find(fila => String(fila.id) === String(id));
const texto = valor => (valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CO');

const listar = (filas, pagina, tamano = 25) => {
  const inicio = (pagina - 1) * tamano;
  const data = filas.slice(inicio, inicio + tamano);
  return { data, total: filas.length, last_page: Math.max(1, Math.ceil(filas.length / tamano)),
    from: data.length ? inicio + 1 : null, to: data.length ? inicio + data.length : null };
};

const opcionesInstitucion = filas => [...new Map(filas.map(fila => [fila.institucion_id,
  { id: fila.institucion_id, nombre: fila.institucion }])).values()]
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-CO'));

const relojBogota = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function proximasGuardadas(ceremonias, ahora) {
  const partes = Object.fromEntries(relojBogota.formatToParts(ahora).map(({ type, value }) => [type, value]));
  const fecha = `${partes.year}-${partes.month}-${partes.day}`;
  const hora = `${partes.hour}:${partes.minute}:${partes.second}`;
  // La descarga ya viene ordenada por fecha, hora, orden de ceremonia e identificador.
  return ceremonias.filter(fila => fila.fecha > fecha ||
    (fila.fecha === fecha && fila.hora && fila.hora.padEnd(8, ':00') >= hora))
    .map(fila => fila.fecha === fecha ? { ...fila, estado: 'en_ejecucion' } : fila);
}

function programacionGuardada(copia, ahora) {
  return { programacion: {
    ceremonias_activas: copia.ceremonias.length,
    inscripciones_atendibles: copia.inscripciones.filter(fila => fila.comercializable !== false).length,
    proxima_ceremonia: proximasGuardadas(copia.ceremonias, ahora)[0] ?? null,
  } };
}

const recursos = new Set(['panel-vendedor', 'ceremonias', 'ceremonia', 'graduandos', 'inscripcion', 'catalogo-vendedor', 'catalogo-completo', 'paquete-activo', 'paquetes-carrito']);
export const tieneConsultaLocal = recurso => recursos.has(recurso);

export function consultarCopiaVendedor(copia, [recurso, filtro, pagina], ahora = new Date()) {
  switch (recurso) {
    case 'panel-vendedor': return programacionGuardada(copia, ahora);
    case 'ceremonia': return porId(copia.ceremonias, filtro);
    case 'inscripcion': return porId(copia.inscripciones, filtro);
    case 'paquete-activo': return porId(copia.paquetes, filtro);
    case 'catalogo-completo': return copia.paquetes;
    case 'paquetes-carrito': return String(filtro).split(',').filter(Boolean).map(id => porId(copia.paquetes, id) ?? null);
    default: break;
  }
  const { buscar, institucion_id, ceremonia_id, desde, hasta, programacion } = filtro;
  const coincide = (...valores) => !buscar || valores.some(valor => texto(valor).includes(texto(buscar.trim())));
  const institucion = fila => !institucion_id || String(fila.institucion_id) === institucion_id;
  if (recurso === 'ceremonias') {
    const base = programacion === 'proxima' ? proximasGuardadas(copia.ceremonias, ahora) : copia.ceremonias;
    const filas = base.filter(fila => !['historica', 'pasada'].includes(programacion) && institucion(fila) &&
      (!desde || fila.fecha >= desde) && (!hasta || fila.fecha <= hasta) && coincide(fila.nombre, fila.institucion, fila.sede));
    return { ...listar(filas, pagina, filtro.por_pagina ?? 25), opciones: { instituciones: opcionesInstitucion(copia.ceremonias) } };
  }
  if (recurso === 'graduandos') {
    const filas = copia.inscripciones.filter(fila => institucion(fila) &&
      (!ceremonia_id || String(fila.ceremonia_id) === ceremonia_id) && coincide(fila.nombre));
    return { ...listar(filas, pagina, filtro.por_pagina ?? 25), opciones: {
      instituciones: opcionesInstitucion(copia.inscripciones), ceremonias: copia.ceremonias.filter(institucion),
    } };
  }
  const { data, ...meta } = listar(copia.paquetes.filter(fila => coincide(fila.nombre, fila.referencia)), pagina);
  return { data, meta };
}
