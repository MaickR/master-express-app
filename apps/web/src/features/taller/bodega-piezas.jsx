import { z } from 'zod';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { identidad, prenda as prendaPedida, urgencia } from './cliente-pedidos';
import { Plegable } from './piezas-taller';

// ---------------------------------------------------------------- Contratos

const n = z.number().int().nonnegative();
const id = n.positive();
const libre = z.any();
const meta = z.object({ current_page: n, last_page: n, total: n, per_page: n });
const lugar = z.object({ id, nombre: z.string() });
const movimiento = z.object({
  id, referencia: z.string(), tipo: z.string(), fecha: z.string(), actor: z.string(), articulo: z.string(),
  ubicacion: z.string(), cantidad: n, unidad: z.string(), condicion: z.string().nullable(), motivo: z.string(),
  ceremonia: z.string().nullable(), necesidad: z.string().nullable(), persona: z.string().nullable(),
  especificacion: libre, detalle: libre, saldo: libre,
});
const incidencia = z.object({
  id, tipo: z.enum(['dano', 'diferencia', 'ajuste', 'arreglo', 'baja', 'perdida']), articulo_id: id, articulo: z.string(), ubicacion_id: id, ubicacion: z.string(),
  cantidad: n, descripcion: z.string(), actor: z.string(), fecha: z.string(),
});
const programacion = z.object({ fecha: z.string(), hora: z.string().nullable(), lugar: z.string().nullable(), cancelada: z.boolean() });
/** La misma ceremonia en Inicio, Producción, Entregas y su ficha, con las cuentas del servidor. */
const ceremonia = z.object({
  ceremonia_id: id, ceremonia: z.string(), institucion: z.string(), fecha: z.string(), hora: z.string().nullable(), lugar: z.string().nullable(),
  situacion: z.enum(['proxima', 'pasada', 'cancelada']), urgencia, dias: z.number().int(), lista_para: z.string(),
  prendas: z.array(prendaPedida.extend({ renglon_id: id, revision: id, entregables: n, volvieron: n, danadas: n, libres_en_bodega: n })),
  aviso: z.object({ tipo: z.enum(['nuevo', 'cambio']), cambios: z.array(z.enum(['prendas', 'fecha', 'hora', 'lugar', 'cancelada'])), antes: programacion.nullable(), visto: z.string() }).nullable(),
});
export const esquemas = {
  tablero: z.object({ generado_en: z.string(), data: z.array(ceremonia), meta: meta.omit({ per_page: true }).optional() }),
  pedido: z.object({
    generado_en: z.string(), ceremonia, sin_nombre: n,
    graduandos: z.object({
      conteos: z.object({ todos: n, por_hacer: n, por_entregar: n }), meta,
      data: z.array(z.object({ registro_id: id, nombre: z.string(), grupo: z.string().nullable(), prendas: z.array(z.object({
        renglon_id: id, nombre: z.string(), talla: z.string().nullable(), cantidad: n, estado: z.enum(['entregada', 'terminada', 'por_hacer', 'guardada', 'por_entregar']) })) })),
    }),
  }),
  bodega: z.object({
    generado_en: z.string(), lugares: z.array(lugar),
    data: z.array(z.object({
      ...identidad, activa: z.boolean(), material: z.boolean(), contada: z.boolean(), guardadas: n, pedidas: n, prestadas: n, danadas: n, por_revisar: n,
      lugares: z.array(lugar.extend({ contada: z.boolean(), revision: id.nullable(), guardadas: n, separadas: n, danadas: n, por_revisar: n })),
    })),
  }),
  movimientos: z.object({ generado_en: z.string(), data: z.array(movimiento), meta }),
  movimiento: z.object({ generado_en: z.string(), data: movimiento }),
  incidencias: z.object({ generado_en: z.string(), data: z.array(incidencia) }),
};

// ---------------------------------------------------------------- Lenguaje de la bodega

export const tiposMovimiento = {
  conteo_inicial: 'Primer conteo',
  entrada_material: 'Llegó material',
  entrada_prendas: 'Llegaron prendas',
  entrada_produccion: 'Se guardaron terminadas',
  apartado: 'Se separaron',
  liberacion: 'Dejaron de estar separadas',
  entrega: 'Se entregaron',
  prestamo: 'Se prestaron',
  devolucion: 'Volvieron',
  consumo: 'Se usó material',
  dano: 'Se dañaron',
  inspeccion: 'Se revisaron',
  ajuste: 'Se corrigió el conteo',
  arreglo: 'Se arreglaron',
  baja: 'Se dieron de baja',
  perdida: 'Se perdieron',
};

// * El historial guardado no se reescribe: las frases anteriores se muestran con las palabras de hoy.
const antes = [
  [/^Conteo inicial$/, 'Primer conteo'], [/^Inspección$/, 'Revisión de prendas'], [/^Apartado para /, 'Separadas para '],
  [/^Prendas listas de /, 'Prendas terminadas de '], [/^Devolución de /, 'Vuelven de '], [/^Devueltas con daño de /, 'Volvieron dañadas de '],
];
export const motivoClaro = motivo => antes.reduce((texto, [viejo, nuevo]) => texto.replace(viejo, nuevo), motivo ?? '');

export const piezas = valor => valor === 1 ? '1 pieza' : `${valor} piezas`;
export const cuantas = (valor, una, varias) => `${valor} ${valor === 1 ? una : varias}`;
const lista = new Intl.ListFormat('es-CO', { type: 'conjunction' });
export const enLista = partes => lista.format(partes.filter(Boolean));

export function comoEstan(detalle) {
  if (!detalle || typeof detalle !== 'object') return '';
  return enLista([
    detalle.aptas > 0 && `${detalle.aptas} bien`,
    detalle.danadas > 0 && cuantas(detalle.danadas, 'dañada', 'dañadas'),
    detalle.por_inspeccionar > 0 && `${detalle.por_inspeccionar} por revisar`,
  ]);
}

export function paginaDe(meta) {
  const desde = meta.total === 0 ? null : (meta.current_page - 1) * meta.per_page + 1;
  return { desde, hasta: desde === null ? null : Math.min(meta.total, meta.current_page * meta.per_page) };
}

// ---------------------------------------------------------------- Avisos

/** Daños y cuentas que no cuadran. */
function TablaIncidencias({ filas }) {
  return <TablaAdaptable etiqueta="Avisos de daños y diferencias" columnas={[['Aviso'], ['Prenda'], ['Cantidad', true], ['Qué pasó'], ['Lugar'], ['Fecha'], ['Quién avisó']]}
    filas={filas.map(fila => ({ ...fila, clave: fila.id }))}
    presentar={fila => [<strong key="t">{fila.tipo === 'diferencia' ? 'No cuadran las cuentas' : fila.tipo === 'dano' ? 'Daño' : tiposMovimiento[fila.tipo]}</strong>, fila.articulo, fila.cantidad, motivoClaro(fila.descripcion), fila.ubicacion, fechaColombiana(fila.fecha), fila.actor]} />;
}

/** Los avisos no son lo primero que se busca: van plegados. */
export function Avisos({ filas, id }) {
  if (!filas?.length) return null;
  return <Plegable id={id} titulo={`Daños y diferencias (${filas.length >= 50 ? 'los 50 últimos' : filas.length})`}><TablaIncidencias filas={filas} /></Plegable>;
}
