// Lo que Taller tiene que hacer, a partir del tablero del servidor. Aquí no se calculan cantidades: solo se agrupan y se nombran.
import { enLista, tallaEnFrase } from './armar-pedido.js';

const suma = (lista, campo) => lista.reduce((total, una) => total + una[campo], 0);

// ---------------------------------------------------------------- Nombres

// * Solo los colores y adjetivos de una palabra cambian en plural: «estolas azules», pero «estolas azul rey» y «togas vino tinto».
const ADJETIVOS = /^(negr[oa]|blanc[oa]|roj[oa]|amarill[oa]|morad[oa]|dorad[oa]|platead[oa]|azul|verde|gris|café|celeste|nuev[oa]|grande|pequeñ[oa]|larg[oa]|cort[oa])$/i;

function palabraEnPlural(palabra) {
  if (/[aeiouáéó]$/i.test(palabra)) return palabra + 's';
  if (/z$/i.test(palabra)) return palabra.slice(0, -1) + 'ces';
  if (/ón$/i.test(palabra)) return palabra.slice(0, -2) + 'ones';
  if (/^gris$/i.test(palabra)) return palabra + 'es';
  return /[sx]$/i.test(palabra) ? palabra : palabra + 'es';
}

const enFrase = nombre => /^\p{Lu}\p{Ll}/u.test(nombre) ? nombre[0].toLocaleLowerCase('es-CO') + nombre.slice(1) : nombre;

/** «Estola azul» en una frase, en plural: estolas azules. */
export function enPlural(nombre) {
  const [primera, ...resto] = enFrase(nombre).split(' ');
  return [palabraEnPlural(primera), ...(resto.length === 1 && ADJETIVOS.test(resto[0]) ? [palabraEnPlural(resto[0])] : resto)].join(' ');
}

/** «1 estola azul», «5 estolas azules». */
export const contar = (cantidad, nombre) => cantidad + ' ' + (cantidad === 1 ? enFrase(nombre) : enPlural(nombre));
/** Lo mismo, con su talla: «5 togas negras, talla M». */
export const contarPrenda = (cantidad, { nombre, talla }) => contar(cantidad, nombre) + (talla ? ', ' + tallaEnFrase(talla) : '');

// ---------------------------------------------------------------- Prendas de una ceremonia

/** Cada prenda de la ceremonia con la suma de sus tallas. */
export function porPrenda(ceremonia) {
  const grupos = new Map();
  for (const prenda of ceremonia.prendas) {
    if (!grupos.has(prenda.familia)) grupos.set(prenda.familia, []);
    grupos.get(prenda.familia).push(prenda);
  }
  return [...grupos.values()].map(tallas => {
    const [{ familia, nombre, hace, vuelve }] = tallas;
    const cifras = Object.fromEntries(['pedidas', 'listas', 'faltan', 'salieron', 'entregables', 'por_volver', 'volvieron', 'danadas', 'perdidas'].map(campo => [campo, suma(tallas, campo)]));
    const pendientes = cifras.pedidas - cifras.salieron;
    return { familia, nombre, hace, vuelve, tallas, ...cifras, pendientes, completa: pendientes > 0 && cifras.faltan === 0 && cifras.entregables === pendientes };
  });
}

/** Cómo va una prenda, en pocas palabras, y qué parte de la barra llena. */
export function comoVa(prenda, situacion) {
  const { pedidas, listas, faltan, salieron, por_volver: fuera, volvieron, danadas, perdidas, pendientes } = prenda;
  if (salieron > 0 && pendientes === 0) {
    if (fuera > 0) return { texto: fuera === 1 ? 'Falta 1 por volver' : `Faltan ${fuera} por volver`, lleva: salieron - fuera, de: salieron };
    if (!prenda.vuelve) return { texto: 'Todo entregado', lleva: salieron, de: salieron };
    return { texto: [volvieron > 0 && 'Ya volvieron', danadas > 0 && (danadas === 1 ? '1 dañada' : `${danadas} dañadas`), perdidas > 0 && (perdidas === 1 ? '1 perdida' : `${perdidas} perdidas`)].filter(Boolean).join(', '), lleva: salieron, de: salieron };
  }
  if (situacion !== 'proxima') return { texto: salieron > 0 ? `Salieron ${salieron} de ${pedidas}` : 'No se entregaron', lleva: salieron, de: pedidas };
  if (faltan > 0) return { texto: faltan === 1 ? `Falta 1 de ${pedidas}` : `Faltan ${faltan} de ${pedidas}`, lleva: listas, de: pedidas };
  return { texto: salieron > 0 ? `Salieron ${salieron} de ${pedidas}` : pedidas === 1 ? '1 lista' : `${pedidas} listas`, lleva: listas, de: pedidas };
}

/** La única acción que sigue para una prenda. */
export function queSigue(prenda, situacion) {
  if (situacion === 'proxima') {
    if (prenda.faltan > 0) return prenda.hace ? 'hacer' : 'falta';
    if (prenda.entregables > 0) return 'entregar';
    if (prenda.pendientes > 0) return 'esperar';
  }
  return prenda.por_volver > 0 ? 'recibir' : 'terminado';
}

// ---------------------------------------------------------------- Tareas

const ORDEN = { atrasado: 0, urgente: 1, pronto: 2, con_tiempo: 3 };
const COSAS = { fecha: 'la fecha', hora: 'la hora', lugar: 'el lugar', prendas: 'qué prendas lleva' };

/** Qué dice un aviso de pedido. */
export function textoAviso(aviso) {
  if (aviso.cambios.includes('cancelada')) return aviso.antes?.cancelada ? { titulo: 'La ceremonia vuelve a hacerse', detalle: 'Mira qué prendas lleva y prepáralas.' } : { titulo: 'Se canceló la ceremonia', detalle: 'Ya no hay que hacer ni entregar nada.' };
  if (aviso.tipo === 'nuevo') return { titulo: 'Llegó un pedido nuevo', detalle: '' };
  return { titulo: 'Cambió el pedido', detalle: `Cambió ${enLista(aviso.cambios.map(cual => COSAS[cual]))}.` };
}

/** Las cuatro listas de Inicio. Producción y Entregas muestran las mismas filas, así las cifras siempre coinciden. */
export function tareasDe(ceremonias) {
  const tareas = { hacer: [], entregar: [], recibir: [], revisar: [] };
  for (const ceremonia of ceremonias) {
    const { ceremonia_id: id, situacion, aviso, urgencia } = ceremonia;
    const agregar = (lista, tipo, resto) => tareas[lista].push({ clave: [tipo, id, resto.renglon ?? resto.familia ?? ''].join('-'), tipo, ceremonia, urgencia, ...resto });
    const prendas = porPrenda(ceremonia);
    if (aviso) {
      const { titulo, detalle } = textoAviso(aviso);
      agregar('revisar', 'aviso', { titulo, detalle: detalle || enLista(prendas.map(una => contar(una.pedidas, una.nombre))) + '.', boton: 'Ver pedido' });
    }
    if (situacion === 'proxima') {
      for (const una of ceremonia.prendas) {
        if (!una.hace || una.faltan === 0) continue;
        agregar('hacer', 'hacer', { renglon: una.renglon_id, prenda: una, titulo: 'Hacer ' + contarPrenda(una.faltan, una),
          detalle: una.listas === 0 ? 'Ninguna terminada todavía.' : `Ya hay ${una.listas} de ${una.pedidas} terminadas.`, boton: 'Anotar terminadas' });
      }
      const completas = prendas.filter(una => una.completa);
      if (completas.length) agregar('entregar', 'entregar', { titulo: 'Entregar ' + enLista(completas.map(una => contar(una.entregables, una.nombre))),
        detalle: prendas.every(una => una.completa || una.pendientes === 0) ? 'Ya está todo listo para salir.' : 'Ya se pueden entregar. Lo demás todavía no está listo.', boton: 'Entregar' });
      for (const una of prendas) {
        if (una.hace || una.faltan === 0) continue;
        const cortas = una.tallas.filter(talla => talla.faltan > 0);
        const tallas = cortas.map(talla => talla.talla).filter(Boolean).map(tallaEnFrase);
        agregar('revisar', 'falta', { familia: una.familia, titulo: `${una.faltan === 1 ? 'Falta' : 'Faltan'} ${contar(una.faltan, una.nombre)}`,
          detalle: (tallas.length ? `No alcanzan las guardadas de ${enLista(tallas)}.` : 'No alcanzan las guardadas.') + (cortas.every(talla => talla.contada) ? '' : ' Todavía no se han contado en la bodega.'), boton: 'Resolver' });
      }
    }
    for (const una of prendas) {
      if (una.por_volver === 0) continue;
      const vuelven = una.volvieron + una.danadas;
      // * Lo prestado para una ceremonia que todavía no se hace no corre prisa.
      agregar('recibir', 'recibir', { familia: una.familia, urgencia: situacion === 'proxima' ? 'con_tiempo' : urgencia, titulo: 'Recibir ' + contar(una.por_volver, una.nombre),
        detalle: `${una.salieron === 1 ? 'Se prestó 1' : `Se prestaron ${una.salieron}`} y ${vuelven === 0 ? 'no ha vuelto ninguna' : vuelven === 1 ? 'ya volvió 1' : `ya volvieron ${vuelven}`}.`, boton: 'Recibir' });
    }
  }
  // * sort conserva el orden del servidor, que ya va por fecha.
  for (const lista of Object.values(tareas)) lista.sort((a, b) => ORDEN[a.urgencia] - ORDEN[b.urgencia]);
  return tareas;
}

// ---------------------------------------------------------------- Direcciones

/** A qué pantalla lleva una dirección, también las guardadas antes de este menú. */
export function pantallaDe(leer) {
  const [seccion, vista] = [leer('seccion'), leer('vista')];
  const ceremonia = /^[1-9]\d*$/.test(leer('ceremonia')) ? leer('ceremonia') : '';
  if (seccion === 'inventario' || seccion === 'bodega' || (seccion === 'produccion' && vista === 'articulos')) {
    if (leer('recibir')) return { seccion: 'entregas', vista: 'por-recibir' };
    if (leer('movimiento') || ['movimientos', 'historial'].includes(vista)) return { seccion: 'bodega', vista: 'movimientos', movimiento: leer('movimiento') };
    if (['lista', 'prendas', 'articulos'].includes(vista)) return { seccion: 'bodega', vista: 'lista' };
    return { seccion: 'bodega', vista: vista === 'danadas' ? vista : '' };
  }
  if (seccion === 'produccion') return leer('trabajo') ? { seccion, vista: '', trabajo: leer('trabajo') } : { seccion, vista: ['terminadas', 'listas'].includes(vista) ? 'terminadas' : '' };
  if (seccion === 'entregas') return { seccion, vista: vista === 'por-recibir' ? vista : '' };
  if (seccion === 'ceremonias') return ceremonia ? { seccion, vista: '', ceremonia } : { seccion, vista: vista === 'pasadas' || leer('programacion') === 'historica' ? 'pasadas' : '' };
  return { seccion: '', vista: '' };
}
