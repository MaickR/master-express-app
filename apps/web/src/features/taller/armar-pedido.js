// Cuentas de la pantalla «Pedir prendas». El servidor las vuelve a comprobar al guardar.

const plegar = texto => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CO').trim();
const lista = new Intl.ListFormat('es-CO', { type: 'conjunction' });
export const enLista = partes => lista.format(partes);

/** «Talla M» dentro de una frase: talla M. */
export const tallaEnFrase = talla => talla ? talla[0].toLocaleLowerCase('es-CO') + talla.slice(1) : '';
export const nombrePrenda = ({ nombre, talla }) => nombre + (talla ? ', ' + tallaEnFrase(talla) : '');

/** Cada prenda con sus tallas. */
export function agrupar(prendas) {
  const grupos = new Map();
  for (const prenda of prendas) {
    if (!grupos.has(prenda.familia)) grupos.set(prenda.familia, { familia: prenda.familia, nombre: prenda.nombre, hace: prenda.hace, tallas: [] });
    grupos.get(prenda.familia).tallas.push(prenda);
  }
  return [...grupos.values()];
}

/** Las que se ven al abrir: lo pedido, lo que se vendió y lo que pidió la institución. Si nada coincide, todas. */
export function familiasDeInicio(familias, detalle) {
  const compradas = new Set(detalle.personas.flatMap(persona => persona.compro));
  const pedidas = detalle.ceremonia.pidio.map(uno => plegar(uno).replace(/s$/, ''));
  const propias = familias.filter(grupo => grupo.tallas.some(talla => talla.pedidas > 0) || compradas.has(grupo.familia)
    || pedidas.some(uno => plegar(grupo.nombre).startsWith(uno)));
  return (propias.length ? propias : familias).map(grupo => grupo.familia);
}

/** Lo guardado, listo para cambiarlo. «escritas» es el total pedido por cantidad cuando supera a los nombres. */
export function abrirBorrador(detalle) {
  const familiaDe = new Map(detalle.prendas.map(prenda => [prenda.articulo_id, prenda.familia]));
  const marcas = {};
  for (const persona of detalle.personas) for (const una of persona.prendas) {
    const familia = familiaDe.get(una.articulo_id);
    if (familia) (marcas[persona.registro_id] ??= {})[familia] = una.articulo_id;
  }
  const conNombre = contarNombres(detalle, marcas);
  const escritas = {};
  for (const { articulo_id: id, pedidas } of detalle.prendas) if (pedidas > (conNombre[id] ?? 0)) escritas[id] = String(pedidas);
  return { revision: detalle.pedido.revision, marcas, escritas };
}

/** Cuántas llevan nombre, por prenda y talla. */
export function contarNombres(detalle, marcas) {
  const total = {};
  for (const persona of detalle.personas) {
    for (const id of Object.values(marcas[persona.registro_id] ?? {})) {
      total[id] = (total[id] ?? 0) + (persona.prendas.find(una => una.articulo_id === id)?.cantidad ?? 1);
    }
  }
  return total;
}

/** Total por prenda y talla: los nombres se reparten dentro de la cantidad escrita y no suman dos veces. */
export function totales(detalle, borrador) {
  const conNombre = contarNombres(detalle, borrador.marcas);
  return Object.fromEntries(detalle.prendas.map(({ articulo_id: id, salieron_sin_nombre: sinNombre }) => {
    const nombres = conNombre[id] ?? 0;
    const escrita = borrador.escritas[id] ? Number(borrador.escritas[id]) : 0;
    return [id, { nombres, minimo: nombres + sinNombre, cantidad: Math.max(escrita, nombres + sinNombre), corta: escrita > 0 && escrita < nombres + sinNombre }];
  }));
}

/** El resumen de una prenda: cuántas van y cuántas no alcanzan en la bodega, por talla. */
export function resumir(grupo, cuentas) {
  const pedidas = grupo.tallas.reduce((suma, talla) => suma + cuentas[talla.articulo_id].cantidad, 0);
  const nombres = grupo.tallas.reduce((suma, talla) => suma + cuentas[talla.articulo_id].nombres, 0);
  const faltan = grupo.hace ? [] : grupo.tallas.map(talla => ({
    talla: talla.talla, contada: talla.contada, faltan: Math.max(0, cuentas[talla.articulo_id].cantidad - talla.salieron - (talla.alcanzan ?? 0)),
  })).filter(una => una.faltan > 0);
  return { pedidas, nombres, faltan };
}

export const fraseFaltan = (faltan, variasTallas = true) => (faltan.length === 1 && faltan[0].faltan === 1 ? 'Falta ' : 'Faltan ') + enLista(faltan.map(una => una.faltan + (variasTallas && una.talla ? ' de ' + tallaEnFrase(una.talla) : '')));

/** Quién se puede marcar: su registro está confirmado y no ha recibido ya esa prenda. */
export const puedeMarcarse = persona => persona.impedimento === null;
export const yaSalio = (persona, grupo) => persona.prendas.some(una => una.salio && grupo.tallas.some(talla => talla.articulo_id === una.articulo_id));

/** Pone una talla, o ninguna, a varias personas. No toca a quien ya la recibió ni cambia la talla de quien ya tenía. */
export function marcarVarias(borrador, personas, grupo, articulo) {
  const marcas = { ...borrador.marcas };
  let cambiadas = 0;
  for (const persona of personas) {
    const actual = marcas[persona.registro_id]?.[grupo.familia] ?? null;
    if (yaSalio(persona, grupo) || (articulo ? actual !== null || !puedeMarcarse(persona) : actual === null)) continue;
    const suyas = { ...marcas[persona.registro_id] };
    if (articulo) suyas[grupo.familia] = articulo;
    else delete suyas[grupo.familia];
    marcas[persona.registro_id] = suyas;
    cambiadas++;
  }
  return [{ ...borrador, marcas }, cambiadas];
}

export function marcarUna(borrador, registro, familia, articulo) {
  const suyas = { ...borrador.marcas[registro] };
  if (articulo) suyas[familia] = articulo;
  else delete suyas[familia];
  return { ...borrador, marcas: { ...borrador.marcas, [registro]: suyas } };
}

/** Personas de la lista según lo que se busca. */
export function filtrar(detalle, borrador, { q, grupo, ver }) {
  const buscado = plegar(q);
  const lleva = persona => Object.keys(borrador.marcas[persona.registro_id] ?? {}).length > 0;
  return detalle.personas.filter(persona => plegar(persona.nombre).includes(buscado) && (!grupo || persona.grupo === grupo)
    && (!ver || (ver === 'sin' ? !lleva(persona) : ver === 'con' ? lleva(persona) : ver === 'nuevos' ? persona.llego_despues : persona.compro.includes(ver))));
}

/** Quienes compraron la prenda y todavía no la tienen marcada, y quienes la tienen marcada pero su venta se anuló. */
export function compradores(detalle, borrador, grupo) {
  const marcada = persona => borrador.marcas[persona.registro_id]?.[grupo.familia] !== undefined;
  return {
    porMarcar: detalle.personas.filter(persona => persona.compro.includes(grupo.familia) && !marcada(persona) && puedeMarcarse(persona)),
    yaNo: detalle.personas.filter(persona => persona.ya_no_compro.includes(grupo.familia) && marcada(persona) && !yaSalio(persona, grupo)),
  };
}

/** Lo que se envía: el pedido completo, con las prendas que se dejan de pedir en cero. */
export function cuerpoDelPedido(detalle, borrador) {
  const cuentas = totales(detalle, borrador);
  const registros = {};
  for (const [registro, suyas] of Object.entries(borrador.marcas)) {
    if (!detalle.personas.some(persona => persona.registro_id === Number(registro))) continue;
    for (const id of Object.values(suyas)) (registros[id] ??= []).push(Number(registro));
  }
  return {
    revision: borrador.revision,
    prendas: detalle.prendas.filter(prenda => cuentas[prenda.articulo_id].cantidad > 0)
      .map(({ articulo_id: id }) => ({ articulo_id: id, cantidad: cuentas[id].cantidad, registros: (registros[id] ?? []).sort((a, b) => a - b) })),
  };
}

export const mismoPedido = (a, b) => JSON.stringify(a.prendas) === JSON.stringify(b.prendas);

const PLAZOS = {
  atrasado: { tono: 'error', nombre: 'Atrasado' }, urgente: { tono: 'error', nombre: 'Urgente' },
  pronto: { tono: 'aviso', nombre: 'Pronto' }, con_tiempo: { tono: 'info', nombre: 'Con tiempo' },
};
export const plazo = urgencia => PLAZOS[urgencia];

/** Días entre dos fechas civiles. */
export const diasEntre = (desde, hasta) => Math.round((Date.parse(hasta + 'T00:00:00Z') - Date.parse(desde + 'T00:00:00Z')) / 864e5);
export const cuantoFalta = dias => dias < 0 ? (dias === -1 ? 'fue ayer' : `fue hace ${-dias} días`) : dias === 0 ? 'es hoy' : dias === 1 ? 'es mañana' : `faltan ${dias} días`;
export const hoyEnBogota = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(ahora);

/** «Pedido enviado. Taller ya lo puede ver.»: qué pasó y qué sigue. */
export function partirResumen(resumen, siguiente = '') {
  const corte = resumen.indexOf('. ');
  return corte < 0 ? [resumen.replace(/\.$/, ''), siguiente] : [resumen.slice(0, corte), resumen.slice(corte + 2)];
}
