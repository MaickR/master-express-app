const porId = (filas, id) => filas.find(fila => String(fila.id) === String(id));
const texto = valor => (valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CO');

const listar = (filas, pagina) => {
  const inicio = (pagina - 1) * 25;
  const data = filas.slice(inicio, inicio + 25);
  return { data, total: filas.length, last_page: Math.max(1, Math.ceil(filas.length / 25)),
    from: data.length ? inicio + 1 : null, to: data.length ? inicio + data.length : null };
};

const opcionesInstitucion = filas => [...new Map(filas.map(fila => [fila.institucion_id,
  { id: fila.institucion_id, nombre: fila.institucion }])).values()]
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-CO'));

const recursos = new Set(['ceremonias', 'ceremonia', 'graduandos', 'inscripcion', 'catalogo-vendedor', 'paquete-activo']);
export const tieneConsultaLocal = recurso => recursos.has(recurso);

export function consultarCopiaVendedor(copia, [recurso, filtro, pagina]) {
  switch (recurso) {
    case 'ceremonia': return porId(copia.ceremonias, filtro);
    case 'inscripcion': return porId(copia.inscripciones, filtro);
    case 'paquete-activo': return porId(copia.paquetes, filtro);
    default: break;
  }
  const { buscar, institucion_id, ceremonia_id, desde, hasta, programacion } = filtro;
  const coincide = (...valores) => !buscar || valores.some(valor => texto(valor).includes(texto(buscar.trim())));
  const institucion = fila => !institucion_id || String(fila.institucion_id) === institucion_id;
  if (recurso === 'ceremonias') {
    const filas = copia.ceremonias.filter(fila => programacion !== 'historica' && institucion(fila) &&
      (!desde || fila.fecha >= desde) && (!hasta || fila.fecha <= hasta) && coincide(fila.nombre, fila.institucion, fila.sede));
    return { ...listar(filas, pagina), opciones: { instituciones: opcionesInstitucion(copia.ceremonias) } };
  }
  if (recurso === 'graduandos') {
    const filas = copia.inscripciones.filter(fila => institucion(fila) &&
      (!ceremonia_id || String(fila.ceremonia_id) === ceremonia_id) && coincide(fila.nombre));
    return { ...listar(filas, pagina), opciones: {
      instituciones: opcionesInstitucion(copia.inscripciones), ceremonias: copia.ceremonias.filter(institucion),
    } };
  }
  const { data, ...meta } = listar(copia.paquetes.filter(fila => coincide(fila.nombre, fila.referencia)), pagina);
  return { data, meta };
}
