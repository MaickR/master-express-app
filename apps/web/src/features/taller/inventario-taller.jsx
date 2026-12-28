import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Boxes, MapPin, PackageCheck, ScrollText } from 'lucide-react';
import { z } from 'zod';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { accesoRetirado, datosAutorizados, useTaller, validarCantidad } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';

const control = 'min-h-11 w-full rounded-md border bg-card px-3 text-base';
const primario = 'min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60';
const secundario = 'min-h-11 rounded-md border px-4 font-semibold disabled:opacity-60';
/** Opción de un grupo (pestaña, filtro o destinatario): la elegida se ve rellena y lo anuncia su atributo. */
export const claseOpcion = secundario + ' aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground';

// ---------------------------------------------------------------- Contratos

const n = z.number().int().nonnegative();
const libre = z.any();
const meta = z.object({ current_page: n, last_page: n, total: n, per_page: n });
const ubicacion = z.object({ id: n.positive(), nombre: z.string(), descripcion: z.string().nullable() });
const existencia = z.object({
  articulo_id: n.positive(), articulo: z.string(), referencia: z.string(), unidad: z.string(), admite_inventario: z.boolean(),
  modalidad: z.string(), retornable: z.boolean(), activo: z.boolean(), contada: z.boolean(), conteo_inicial_en: z.string().nullable(),
  revision: n.nullable(), aptas: n.nullable(), apartadas: n.nullable(), disponibles: z.number().int().nullable(), danadas: n.nullable(),
  por_inspeccionar: n.nullable(), prestadas: n.nullable(),
});
export const movimientoInventario = z.object({
  id: n.positive(), referencia: z.string(), tipo: z.string(), fecha: z.string(), actor: z.string(), articulo: z.string(),
  ubicacion: z.string(), cantidad: n, unidad: z.string(), condicion: z.string().nullable(), motivo: z.string(),
  ceremonia: z.string().nullable(), necesidad: z.string().nullable(), persona: z.string().nullable(),
  especificacion: libre, detalle: libre, saldo: libre,
});
export const custodiaInventario = z.object({
  id: n.positive(), revision: n.positive(), ceremonia: z.string(), ceremonia_id: n.positive(), necesidad: z.string(), articulo: z.string(),
  ubicacion: z.string(), ubicacion_id: n.positive(), persona: z.string().nullable(), prestadas: n, devueltas: n, pendientes: n, desde: z.string(),
});
export const incidenciaInventario = z.object({
  id: n.positive(), referencia: z.string(), tipo: z.enum(['dano', 'diferencia']), articulo: z.string(), ubicacion: z.string(),
  cantidad: n, descripcion: z.string(), actor: z.string(), fecha: z.string(),
});
const renglonFisico = z.object({
  id: n.positive(), revision: n.positive(), finalidad: z.string(), articulo: z.string(), articulo_id: n.positive(), articulo_activo: z.boolean(),
  modalidad: z.string(), retornable: z.boolean(), salida: z.enum(['prestamo', 'entrega']), unidad: z.string(), admite_inventario: z.boolean(),
  especificacion: libre, produccion: z.boolean(), confirmadas: n, listas: n, ingresadas: n, por_ingresar: n, apartadas: n, entregadas: n,
  prestadas: n, devueltas: n, pendientes_devolucion: n, por_cubrir: n, disponibles: z.number().int().nullable(), faltantes: n.nullable(),
  sin_contar: n, listas_sin_salida: n,
  ubicaciones: z.array(z.object({
    ubicacion_id: n.positive(), ubicacion: z.string(), contada: z.boolean(), disponibles: z.number().int().nullable(),
    libres: z.number().int().nullable(), restriccion: z.enum(['dano', 'otro_trabajo']).nullable(), revision: n.nullable(),
  })),
  apartados: z.array(z.object({
    id: n.positive(), revision: n.positive(), ubicacion_id: n.positive(), ubicacion: z.string(), autorizada: z.boolean(),
    cantidad: n, pendientes: n, entregadas: n, prestadas: n, liberadas: n,
  })),
  personas: z.array(z.object({ registro_id: n.positive(), nombre: z.string(), programa: z.string().nullable(), listas: n, salidas: n, distinguible: z.boolean() })),
  custodias: z.array(custodiaInventario),
  cancelada: z.boolean(),
});
export const esquemas = {
  ubicaciones: z.object({ generado_en: z.string(), data: z.array(ubicacion) }),
  existencias: z.object({ generado_en: z.string(), ubicacion: z.object({ id: n.positive(), nombre: z.string() }).nullable(), data: z.array(existencia), meta }),
  movimientos: z.object({ generado_en: z.string(), data: z.array(movimientoInventario), meta }),
  movimiento: z.object({ generado_en: z.string(), data: movimientoInventario }),
  custodias: z.object({ generado_en: z.string(), data: z.array(custodiaInventario) }),
  incidencias: z.object({ generado_en: z.string(), data: z.array(incidenciaInventario) }),
  ceremonia: z.object({ generado_en: z.string(), cancelada: z.boolean(), data: z.array(renglonFisico), incidencias: z.array(incidenciaInventario) }),
};

// ---------------------------------------------------------------- Lenguaje de Taller

export const tiposMovimiento = {
  conteo_inicial: 'Conteo inicial',
  entrada_material: 'Entrada de material',
  entrada_prendas: 'Entrada de prendas terminadas',
  entrada_produccion: 'Entrada desde producción',
  consumo: 'Consumo de material',
  apartado: 'Apartada para ceremonia',
  liberacion: 'Liberada de un apartado',
  entrega: 'Entrega definitiva',
  prestamo: 'Préstamo',
  devolucion: 'Devolución',
  dano: 'Separada por daño',
  inspeccion: 'Inspección',
};
const condiciones = { apta: 'Apta', danada: 'Dañada', por_inspeccionar: 'Por inspeccionar', mixta: 'Varias condiciones' };

function piezas(valor) {
  return valor === 1 ? '1 pieza' : `${valor} piezas`;
}

const cuantas = (valor, una, varias) => `${valor} ${valor === 1 ? una : varias}`;

function detalleCondicion(detalle) {
  if (!detalle || typeof detalle !== 'object') return '';
  const partes = [];
  if (detalle.aptas) partes.push(detalle.aptas === 1 ? '1 apta' : `${detalle.aptas} aptas`);
  if (detalle.danadas) partes.push(detalle.danadas === 1 ? '1 dañada' : `${detalle.danadas} dañadas`);
  if (detalle.por_inspeccionar) partes.push(`${detalle.por_inspeccionar} por inspeccionar`);
  return partes.join(', ');
}

export function paginaDe(meta) {
  const desde = meta.total === 0 ? null : (meta.current_page - 1) * meta.per_page + 1;
  return { desde, hasta: desde === null ? null : Math.min(meta.total, meta.current_page * meta.per_page) };
}

// ---------------------------------------------------------------- Piezas compartidas

// ! Las clases se escriben completas: Tailwind no genera las que se arman al ejecutar.
const tabla = {
  marco: 'block w-full min-[922px]:[@container(min-width:45rem)]:table min-[922px]:[@container(min-width:45rem)]:table-auto min-[922px]:[@container(min-width:45rem)]:border-separate min-[922px]:[@container(min-width:45rem)]:border-spacing-0 min-[922px]:[@container(min-width:45rem)]:rounded-xl min-[922px]:[@container(min-width:45rem)]:border min-[922px]:[@container(min-width:45rem)]:bg-card',
  cabecera: 'hidden text-xs text-muted-foreground min-[922px]:[@container(min-width:45rem)]:table-header-group',
  // * Con ancho de escritorio el encabezado queda fijo bajo la barra del panel al bajar.
  titulo: 'bg-muted p-3 align-bottom font-semibold first:rounded-tl-xl last:rounded-tr-xl min-[1280px]:sticky min-[1280px]:top-16 min-[1280px]:z-10',
  cuerpo: 'grid gap-3 min-[922px]:[@container(min-width:45rem)]:table-row-group',
  // * En tarjeta, las cifras van de a dos por línea (rótulo arriba, valor abajo) y el texto ocupa la línea completa.
  fila: 'grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border bg-card p-4 min-[922px]:[@container(min-width:45rem)]:table-row min-[922px]:[@container(min-width:45rem)]:border-0',
  celda: 'flex gap-x-2 gap-y-0.5 min-[922px]:[@container(min-width:45rem)]:table-cell min-[922px]:[@container(min-width:45rem)]:border-t min-[922px]:[@container(min-width:45rem)]:px-3 min-[922px]:[@container(min-width:45rem)]:py-3 min-[922px]:[@container(min-width:45rem)]:align-top',
  texto: ' col-span-2 flex-wrap items-center justify-between',
  numero: ' flex-col items-start justify-between tabular-nums min-[922px]:[@container(min-width:45rem)]:text-right',
  rotulo: 'text-xs text-muted-foreground min-[922px]:[@container(min-width:45rem)]:hidden',
  filaDetalle: 'block min-[922px]:[@container(min-width:45rem)]:table-row',
  celdaDetalle: 'block min-[922px]:[@container(min-width:45rem)]:table-cell min-[922px]:[@container(min-width:45rem)]:border-t min-[922px]:[@container(min-width:45rem)]:p-3',
};

/** Tabla en pantallas amplias; tarjetas con etiqueta por dato en pantallas angostas. */
export function TablaAdaptable({ etiqueta, columnas, filas, presentar, detalle }) {
  return <div className="max-w-full overflow-x-auto [container-type:inline-size] min-[1280px]:overflow-visible">
    <table aria-label={etiqueta} className={tabla.marco}>
      <thead className={tabla.cabecera}>
        <tr>{columnas.map(([nombre, numero]) => <th key={nombre} scope="col" className={tabla.titulo + (numero ? ' text-right' : ' text-left')}>{nombre}</th>)}</tr>
      </thead>
      <tbody className={tabla.cuerpo}>{filas.map(fila => {
        const desplegado = detalle?.(fila);
        return <Fragment key={fila.clave}>
          <tr className={tabla.fila}>
            {presentar(fila).map((valor, i) => <td key={columnas[i][0]} className={tabla.celda + (columnas[i][1] ? tabla.numero : tabla.texto)}>
              {columnas[i][0] && i > 0 && <span className={tabla.rotulo} aria-hidden="true">{columnas[i][0]}</span>}
              <div className="min-w-0 break-words">{valor}</div>
            </td>)}
          </tr>
          {desplegado && <tr className={tabla.filaDetalle}><td colSpan={columnas.length} className={tabla.celdaDetalle}>{desplegado}</td></tr>}
        </Fragment>;
      })}</tbody>
    </table>
  </div>;
}

/** Panel que se abre junto a la fila tocada: se lleva a la vista, recibe el foco y se puede cerrar. */
function Desplegado({ id, titulo, subtitulo, alCerrar, children }) {
  const marco = useRef(null);
  useEffect(() => {
    const elemento = marco.current;
    if (!elemento) return;
    const corto = elemento.getBoundingClientRect().height < window.innerHeight * 0.7;
    elemento.focus({ preventScroll: true });
    elemento.scrollIntoView({ block: corto ? 'center' : 'start' });
  }, []);
  return <div id={id} ref={marco} tabIndex={-1} role="group" aria-labelledby={id + '-titulo'} className="grid scroll-mt-20 gap-3 rounded-xl border-2 border-primary/40 bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 id={id + '-titulo'} className="font-heading text-lg font-semibold">{titulo}</h3>
        {subtitulo && <p className="text-sm">{subtitulo}</p>}
      </div>
      <button type="button" className={secundario} onClick={alCerrar}>Cerrar</button>
    </div>
    {children}
  </div>;
}

/** Devuelve el foco al botón que abrió el panel, cuando ya se retiró. */
function volverA(id) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

export function AvisoInventario({ consulta, vacio }) {
  const conexion = useEstadoConexion();
  // * Sin red la consulta queda en pausa, no en error: se avisa igual para no dejar «Consultando…» indefinido.
  if (!conexion.red && consulta.data) return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm">Sin conexión. Esta información puede estar desactualizada. Se consultó {fechaColombiana(consulta.data.generado_en)}</p>;
  if (!conexion.red) return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm">Sin conexión. Cuando vuelva la red se consulta de nuevo.</p>;
  if (consulta.isPending) return <p role="status">Consultando…</p>;
  if (consulta.isError) {
    if (accesoRetirado(consulta.error)) {
      const sesion = consulta.error instanceof ErrorSesion && [401, 403, 419].includes(consulta.error.estado);
      return <p role="alert" className="rounded-lg border border-error px-4 py-3">{sesion ? 'Tu sesión ya no está disponible. Vuelve a ingresar.' : 'Esa información ya no está en tu autorización.'}</p>;
    }
    const red = !navigator.onLine || (consulta.error instanceof ErrorSesion && consulta.error.estado === 0);
    // * Un 429 no es un fallo de conexión: se dice qué pasó y cuánto esperar; la consulta se repite sola.
    if (consulta.error instanceof ErrorSesion && consulta.error.estado === 429) {
      return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm">Hubo muchas consultas seguidas. Espera {consulta.error.espera ? `${Math.ceil(consulta.error.espera)} segundos` : 'un momento'}: se consultará de nuevo sin perder nada.</p>;
    }
    if (consulta.data) return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm">{red ? 'Sin conexión.' : 'No se pudo actualizar.'} Esta información puede estar desactualizada. Se consultó {fechaColombiana(consulta.data.generado_en)}</p>;
    return <div role="alert" className="rounded-lg border border-error px-4 py-3 text-sm">
      <p>{red ? 'Sin conexión. Cuando vuelva la red se consulta de nuevo.' : 'No se pudo consultar. Revisa la conexión y vuelve a intentar.'}</p>
      {!red && <button type="button" className={'mt-3 ' + secundario} onClick={() => void consulta.refetch()}>Reintentar</button>}
    </div>;
  }
  if (vacio) return <p className="rounded-xl border bg-card p-4">{vacio}</p>;
  return null;
}

function Indicador({ etiqueta, valor, tono, alAbrir }) {
  // * Un valor desconocido (consulta sin terminar, fallida o sin permiso) nunca se muestra como cero confirmado.
  const conocido = valor !== null && valor !== undefined;
  const clase = 'rounded-xl border bg-card p-4 text-left ' + (tono === 'aviso' && conocido && valor > 0 ? 'border-aviso' : '');
  const contenido = <>
    <span className="block text-sm text-muted-foreground">{etiqueta}</span>
    <span className="mt-1 block font-heading text-3xl font-bold tabular-nums">{conocido ? valor : <><span aria-hidden="true">—</span><span className="sr-only">Sin dato todavía</span></>}</span>
  </>;
  // * Una cifra solo es un botón cuando hay una lista a la cual llevar.
  if (alAbrir && conocido && valor > 0) return <button type="button" className={clase} onClick={alAbrir}>{contenido}<span className="mt-1 block text-sm font-semibold underline">Ver lista</span></button>;
  return <div className={clase}>{contenido}</div>;
}

/** Lleva a un apartado de la misma pantalla y deja el foco en su título. */
export function irA(id) {
  const destino = document.getElementById(id);
  if (!destino) return;
  destino.setAttribute('tabindex', '-1');
  destino.focus({ preventScroll: true });
  destino.scrollIntoView({ block: 'start' });
}

function ErrorCampo({ id, texto }) {
  if (!texto) return null;
  return <p id={id} className="text-sm font-semibold text-error">{texto}</p>;
}

/** Campo de cantidad: el error queda junto al campo y nada se omite en silencio. */
function CampoCantidad({ id, etiqueta, valor, alCambiar, error, ayuda }) {
  const errorId = id + '-error';
  const ayudaId = id + '-ayuda';
  return <label className="grid min-w-[min(100%,10rem)] flex-1 gap-1 text-sm font-semibold" htmlFor={id}>{etiqueta}
    <input id={id} inputMode="numeric" autoComplete="off" className={control} value={valor} onChange={evento => alCambiar(evento.target.value)}
      aria-invalid={Boolean(error)} aria-describedby={[error ? errorId : '', ayuda ? ayudaId : ''].filter(Boolean).join(' ') || undefined} />
    {ayuda && <span id={ayudaId} className="font-normal text-muted-foreground">{ayuda}</span>}
    <ErrorCampo id={errorId} texto={error} />
  </label>;
}

function CampoTexto({ id, etiqueta, valor, alCambiar, error, maximo = 180 }) {
  const errorId = id + '-error';
  return <label className="grid gap-1 text-sm font-semibold" htmlFor={id}>{etiqueta}
    <input id={id} className={control} value={valor} maxLength={maximo} autoComplete="off" onChange={evento => alCambiar(evento.target.value)}
      aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
    <ErrorCampo id={errorId} texto={error} />
  </label>;
}

/** Errores locales primero; después, los que devolvió el servidor para el mismo campo. */
function errorDe(locales, escritura, campo) {
  return locales[campo] || (escritura.campos?.[campo]?.[0] ?? '');
}

/** Formulario de un movimiento: estado controlado, validación local y la misma intención mientras sea incierta. */
function useFormulario(escritura, inicial) {
  const [valores, fijarValores] = useState(inicial);
  const [errores, fijarErrores] = useState({});
  useEffect(() => { if (escritura.recibo && !escritura.incierta) { fijarValores(inicial); fijarErrores({}); } }, [escritura.recibo]);
  return {
    valores, errores, fijarErrores,
    cambiar: (campo, valor) => {
      fijarValores(actual => ({ ...actual, [campo]: valor }));
      fijarErrores(actual => ({ ...actual, [campo]: '' }));
      if (escritura.recibo) escritura.limpiar();
    },
  };
}

function Seccion({ titulo, children, abierta = false }) {
  return <details className="rounded-xl border bg-card p-4" open={abierta}>
    <summary className="min-h-11 cursor-pointer py-2 font-semibold">{titulo}</summary>
    <div className="mt-3">{children}</div>
  </details>;
}

// ---------------------------------------------------------------- Inventario de Taller

const vistas = [
  { id: 'existencias', etiqueta: 'Existencias', icono: Boxes },
  { id: 'movimientos', etiqueta: 'Movimientos', icono: ScrollText },
  { id: 'ubicaciones', etiqueta: 'Ubicaciones', icono: MapPin },
];

export function InventarioTaller({ actorId, titulo, filtros, actualizar }) {
  const vista = vistas.some(item => item.id === filtros.vista) ? filtros.vista : 'existencias';
  const ubicaciones = useTaller(actorId, 'inventario/ubicaciones', {}, true, esquemas.ubicaciones);
  const lista = datosAutorizados(ubicaciones)?.data;
  const sinUbicaciones = lista?.length === 0;
  const abierto = filtros.articulo || filtros.movimiento;
  return <>
    {!abierto && <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Inventario" icono={Boxes} ayuda={<AyudaModulo id={vista + '-taller'} />}
      descripcion={vista === 'existencias' ? 'Cuántas piezas hay en cada ubicación y cuántas quedan disponibles.' : vista === 'movimientos' ? 'Todo lo que entró, salió, se apartó o volvió, con quién lo registró.' : 'Los lugares donde guardas prendas y materiales.'} />}
    {!abierto && <nav aria-label="Secciones del inventario" className="flex flex-wrap gap-2">
      {vistas.map(item => <button key={item.id} type="button" className={'inline-flex items-center gap-2 ' + claseOpcion} aria-current={item.id === vista ? 'page' : undefined}
        onClick={() => actualizar({ vista: item.id === 'existencias' ? '' : item.id, articulo: '', movimiento: '', q: '', tipo: '', pagina: '', de: '' })}>
        <item.icono className="size-4" aria-hidden="true" />{item.etiqueta}
      </button>)}
    </nav>}
    {!abierto && <AvisoInventario consulta={ubicaciones} vacio={sinUbicaciones ? 'Todavía no tienes ubicaciones autorizadas. Pide a Administración que te dé acceso a la ubicación donde vas a trabajar.' : ''} />}
    {lista && lista.length > 0 && <>
      {vista === 'existencias' && !filtros.articulo && <Existencias actorId={actorId} ubicaciones={lista} filtros={filtros} actualizar={actualizar} />}
      {vista === 'existencias' && filtros.articulo && <ArticuloInventario actorId={actorId} titulo={titulo} ubicaciones={lista} filtros={filtros} actualizar={actualizar} />}
      {vista === 'movimientos' && !filtros.movimiento && <Movimientos actorId={actorId} ubicaciones={lista} filtros={filtros} actualizar={actualizar} />}
      {vista === 'movimientos' && filtros.movimiento && <DetalleMovimiento actorId={actorId} titulo={titulo} id={filtros.movimiento} alVolver={() => actualizar({ movimiento: '' })} />}
      {vista === 'ubicaciones' && <TablaAdaptable etiqueta="Ubicaciones autorizadas" columnas={[['Ubicación'], ['Descripción']]}
        filas={lista.map(fila => ({ ...fila, clave: fila.id }))} presentar={fila => [<strong key="n">{fila.nombre}</strong>, fila.descripcion || 'Sin descripción']} />}
      {vista === 'ubicaciones' && <p className="text-sm text-muted-foreground">Administración crea las ubicaciones y te da acceso a cada una. Si falta una, pídesela.</p>}
    </>}
  </>;
}

function SelectorUbicacion({ ubicaciones, valor, alCambiar, id }) {
  if (ubicaciones.length === 1) return <p className="font-semibold">Ubicación: {ubicaciones[0].nombre}</p>;
  return <label className="grid min-w-[min(100%,14rem)] gap-1 text-sm font-semibold" htmlFor={id}>Ubicación
    <select id={id} className={control} value={valor} onChange={evento => alCambiar(evento.target.value)}>
      {ubicaciones.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
    </select>
  </label>;
}

function celda(valor, fila) {
  return fila.contada ? <span className="tabular-nums">{valor}</span> : <span aria-hidden="true">—</span>;
}

function Existencias({ actorId, ubicaciones, filtros, actualizar }) {
  const elegida = ubicaciones.some(item => String(item.id) === filtros.ubicacion) ? filtros.ubicacion : String(ubicaciones[0].id);
  const consulta = useTaller(actorId, 'inventario/existencias', { ubicacion: elegida, q: filtros.q, page: filtros.pagina || '1' }, true, esquemas.existencias);
  const custodias = useTaller(actorId, 'inventario/custodias', { ubicacion: elegida }, true, esquemas.custodias);
  const incidencias = useTaller(actorId, 'inventario/incidencias', { ubicacion: elegida }, true, esquemas.incidencias);
  const datos = datosAutorizados(consulta);
  const prestadas = datosAutorizados(custodias)?.data ?? null;
  const lista = datosAutorizados(incidencias)?.data ?? null;
  // * Las incidencias llegan limitadas a 50 y las existencias por páginas: el indicador dice cuándo es solo una parte.
  const hayMasPaginas = datos ? datos.meta.last_page > 1 : false;
  const rango = datos ? paginaDe(datos.meta) : null;
  return <>
    <div className="flex flex-wrap items-end gap-3">
      <SelectorUbicacion id="ubicacion-existencias" ubicaciones={ubicaciones} valor={elegida} alCambiar={valor => actualizar({ ubicacion: valor, pagina: '' })} />
      <form className="flex min-w-[min(100%,18rem)] flex-1 flex-wrap items-end gap-3" onSubmit={evento => {
        evento.preventDefault();
        actualizar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), pagina: '' });
      }}>
        <label className="grid min-w-[min(100%,14rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-existencias">Prenda o material
          <input id="buscar-existencias" name="q" defaultValue={filtros.q} className={control} autoComplete="off" />
        </label>
        <button type="submit" className={secundario}>Buscar</button>
      </form>
    </div>
    <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
      <Indicador etiqueta="Prestadas, pendientes de devolución" valor={prestadas ? prestadas.reduce((suma, fila) => suma + fila.pendientes, 0) : null} tono="aviso" alAbrir={() => irA('titulo-prestadas')} />
      <Indicador etiqueta={lista && lista.length >= 50 ? 'Incidencias recientes (las 50 últimas)' : 'Incidencias registradas'} valor={lista ? lista.length : null} tono="aviso" alAbrir={() => irA('titulo-incidencias')} />
      <Indicador etiqueta={hayMasPaginas ? 'Sin conteo inicial en esta página' : filtros.q ? 'Sin conteo inicial en esta búsqueda' : 'Artículos sin conteo inicial'} valor={datos ? datos.data.filter(fila => !fila.contada && fila.admite_inventario).length : null} tono="aviso" />
    </div>
    <AvisoInventario consulta={consulta} vacio={datos?.data.length === 0 ? (filtros.q ? 'No hay artículos con ese nombre.' : 'Todavía no hay artículos. Se crean en Producción, en Artículos.') : ''} />
    {datos && datos.data.length > 0 && <TablaAdaptable etiqueta={'Existencias en ' + (datos.ubicacion?.nombre ?? '')}
      columnas={[['Artículo'], ['Aptas', true], ['Apartadas para ceremonias', true], ['Disponibles', true], ['Prestadas', true], ['Dañadas', true], ['Por inspeccionar', true], ['']]}
      filas={datos.data.map(fila => ({ ...fila, clave: fila.articulo_id }))}
      presentar={fila => [
        <div key="a"><strong className="block">{fila.articulo}</strong>
          <span className="block text-sm text-muted-foreground">{fila.referencia}</span>
          {!fila.contada && fila.admite_inventario && <EstadoOperativo tono="aviso" continuo>Sin conteo inicial</EstadoOperativo>}
          {!fila.admite_inventario && <EstadoOperativo continuo>Se mide en {fila.unidad}</EstadoOperativo>}
          {!fila.activo && <EstadoOperativo continuo>Inactivo</EstadoOperativo>}
        </div>,
        celda(fila.aptas, fila), celda(fila.apartadas, fila), fila.contada ? <strong className="tabular-nums">{fila.disponibles}</strong> : celda(null, fila),
        celda(fila.prestadas, fila), celda(fila.danadas, fila), celda(fila.por_inspeccionar, fila),
        <button key="b" type="button" className={fila.contada ? secundario : primario} aria-label={(fila.contada ? 'Abrir ' : 'Contar ') + fila.articulo}
          onClick={() => actualizar({ articulo: fila.articulo_id, ubicacion: elegida })}>{fila.contada ? 'Abrir' : 'Contar'}</button>,
      ]} />}
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={rango.desde} hasta={rango.hasta}
      ocupado={consulta.isFetching} etiqueta="Páginas de existencias" cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
    <section className="grid gap-3" aria-labelledby="titulo-prestadas">
      <h2 id="titulo-prestadas" className="scroll-mt-20 font-heading text-xl font-semibold">Prestadas, pendientes de devolución</h2>
      <AvisoInventario consulta={custodias} vacio={prestadas && prestadas.length === 0 ? 'No hay prendas prestadas pendientes de devolución en esta ubicación.' : ''} />
      {prestadas && prestadas.length > 0 && <ListaCustodias actorId={actorId} custodias={prestadas} />}
    </section>
    <section className="grid gap-3" aria-labelledby="titulo-incidencias">
      <h2 id="titulo-incidencias" className="scroll-mt-20 font-heading text-xl font-semibold">Incidencias</h2>
      <AvisoInventario consulta={incidencias} vacio={lista && lista.length === 0 ? 'No hay incidencias en esta ubicación.' : ''} />
      {lista && lista.length > 0 && <TablaIncidencias filas={lista} />}
    </section>
  </>;
}

export function TablaIncidencias({ filas }) {
  return <TablaAdaptable etiqueta="Incidencias" columnas={[['Constancia'], ['Fecha'], ['Tipo'], ['Artículo'], ['Cantidad', true], ['Descripción'], ['Registró']]}
    filas={filas.map(fila => ({ ...fila, clave: fila.id }))}
    presentar={fila => [fila.referencia, fechaColombiana(fila.fecha), fila.tipo === 'dano' ? 'Daño' : 'Diferencia', fila.articulo + ' · ' + fila.ubicacion, fila.cantidad, fila.descripcion, fila.actor]} />;
}

const paraQuien = custodia => custodia.persona ?? `Grupo de «${custodia.necesidad}»`;

/** Prestadas pendientes de devolución, con la devolución junto a su fila. */
export function ListaCustodias({ actorId, custodias, soloLectura = false }) {
  const [abierta, fijarAbierta] = useState(null);
  const base = useId();
  return <TablaAdaptable etiqueta="Prestadas, pendientes de devolución" columnas={[['Prenda'], ['Ceremonia'], ['Para'], ['Prestadas', true], ['Devueltas', true], ['Pendientes', true], ['Desde'], ...(soloLectura ? [] : [['']])]}
    filas={custodias.map(fila => ({ ...fila, clave: fila.id }))}
    presentar={fila => [
      <strong key="a">{fila.articulo}</strong>, fila.ceremonia, paraQuien(fila), fila.prestadas, fila.devueltas,
      <strong key="p">{fila.pendientes}</strong>, fechaColombiana(fila.desde),
      ...(soloLectura ? [] : [<button key="b" id={base + fila.id} type="button" className={claseOpcion} aria-expanded={abierta === fila.id}
        aria-label={'Registrar devolución de ' + fila.articulo + ' · ' + paraQuien(fila) + ' · ' + fila.ceremonia}
        onClick={() => fijarAbierta(actual => actual === fila.id ? null : fila.id)}>Registrar devolución</button>]),
    ]}
    detalle={soloLectura ? undefined : fila => fila.id === abierta && <Desplegado id={base + 'panel' + fila.id} titulo={'Devolución de ' + fila.articulo}
      subtitulo={resumirContexto(fila.ceremonia, paraQuien(fila), fila.pendientes === 1 ? '1 pendiente' : `${fila.pendientes} pendientes`)}
      alCerrar={() => { fijarAbierta(null); volverA(base + fila.id); }}>
      <Devolucion actorId={actorId} custodia={fila} />
    </Desplegado>} />;
}

// ---------------------------------------------------------------- Artículo en una ubicación

function ArticuloInventario({ actorId, titulo, ubicaciones, filtros, actualizar }) {
  const elegida = ubicaciones.some(item => String(item.id) === filtros.ubicacion) ? filtros.ubicacion : String(ubicaciones[0].id);
  const sitio = ubicaciones.find(item => String(item.id) === elegida);
  // * La fila sale de la misma consulta de existencias: no hay un recurso aparte que pueda contradecirla.
  const consulta = useTaller(actorId, 'inventario/existencias', { ubicacion: elegida, articulo: String(filtros.articulo) }, true, esquemas.existencias);
  const articulo = datosAutorizados(consulta)?.data.find(item => String(item.articulo_id) === String(filtros.articulo));
  const consumible = articulo?.modalidad === 'consumible';
  const elaborado = articulo && ['elaborado', 'personalizado'].includes(articulo.modalidad);
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={() => actualizar({ articulo: '' })}>Volver a existencias</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={articulo?.articulo ?? 'Artículo'} icono={PackageCheck} ayuda={<AyudaModulo id="existencias-taller" />}
      descripcion={articulo ? `${articulo.referencia} · ${sitio?.nombre ?? ''}` : 'Existencias de un artículo en una ubicación.'} />
    <AvisoInventario consulta={consulta} />
    {consulta.data && !articulo && <p role="alert" className="rounded-xl border bg-card p-4">Ese artículo no aparece en esta ubicación. Vuelve a existencias y búscalo por nombre.</p>}
    {articulo && <>
      {!articulo.admite_inventario && <p role="status" className="rounded-xl border bg-card p-4">Este artículo se mide en {articulo.unidad}. En esta fase el inventario solo registra piezas enteras.</p>}
      {articulo.admite_inventario && !articulo.contada && <>
        <p className="rounded-xl border border-aviso bg-aviso-suave p-4">Sin conteo inicial. Todavía no se sabe cuántas hay en {sitio?.nombre}. Cuéntalas y registra el resultado, aunque sea cero.</p>
        <ConteoInicial actorId={actorId} articulo={articulo} sitio={sitio} />
      </>}
      {articulo.admite_inventario && articulo.contada && <>
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
          <Indicador etiqueta="Aptas" valor={articulo.aptas} />
          <Indicador etiqueta="Apartadas para ceremonias" valor={articulo.apartadas} />
          <Indicador etiqueta="Disponibles" valor={articulo.disponibles} />
          <Indicador etiqueta="Prestadas" valor={articulo.prestadas} />
          <Indicador etiqueta="Dañadas" valor={articulo.danadas} tono="aviso" />
          <Indicador etiqueta="Por inspeccionar" valor={articulo.por_inspeccionar} tono="aviso" />
        </div>
        <p className="text-sm text-muted-foreground">Disponibles = aptas − apartadas para ceremonias. Las prestadas están fuera del almacén y no cuentan como existencia. Conteo inicial {fechaColombiana(articulo.conteo_inicial_en)}</p>
        {!articulo.activo && <p role="status" className="rounded-xl border bg-card p-4">Este artículo está inactivo: no admite entradas, apartados ni consumo. Puedes separar daños, inspeccionar y reportar diferencias.</p>}
        {articulo.activo && consumible && <Entrada actorId={actorId} articulo={articulo} sitio={sitio} tipo="material" principal />}
        {articulo.activo && !consumible && !elaborado && <Entrada actorId={actorId} articulo={articulo} sitio={sitio} tipo="prendas" principal />}
        {elaborado && <p className="rounded-xl border bg-card p-4">Esta prenda se elabora en Taller. Entra al inventario desde su trabajo de producción con «Llevar al inventario», para que no se cuente dos veces.</p>}
        {articulo.activo && consumible && <Seccion titulo="Registrar consumo"><Consumo actorId={actorId} articulo={articulo} sitio={sitio} /></Seccion>}
        <Seccion titulo="Separar por daño"><Dano actorId={actorId} articulo={articulo} sitio={sitio} /></Seccion>
        {articulo.por_inspeccionar > 0 && <Seccion titulo="Inspeccionar" abierta><Inspeccion actorId={actorId} articulo={articulo} sitio={sitio} /></Seccion>}
        <Seccion titulo="Reportar una diferencia"><Diferencia actorId={actorId} articulo={articulo} sitio={sitio} /></Seccion>
        <button type="button" className={secundario} onClick={() => actualizar({ vista: 'movimientos', articulo: '', de: articulo.articulo_id, q: '', tipo: '', pagina: '' })}>Ver movimientos de este artículo</button>
      </>}
    </>}
  </>;
}

function ConteoInicial({ actorId, articulo, sitio }) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${articulo.articulo_id}`, 'conteo', 'Registrar el conteo inicial');
  const formulario = useFormulario(escritura, { aptas: '', danadas: '', por_inspeccionar: '' });
  const { valores, cambiar } = formulario;
  const base = useId();
  const enviar = evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const errores = {};
    const cuerpo = { articulo_id: articulo.articulo_id, ubicacion_id: sitio.id };
    for (const campo of ['aptas', 'danadas', 'por_inspeccionar']) {
      const resultado = validarCantidad(valores[campo], { requerida: true, cero: true });
      if (resultado.error) errores[campo] = resultado.error === 'Escribe la cantidad.' ? 'Escribe la cantidad. Si no hay, escribe 0.' : resultado.error;
      else cuerpo[campo] = resultado.valor;
    }
    formulario.fijarErrores(errores);
    if (Object.keys(errores).length) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/inventario/conteos', cuerpo,
      contexto: resumirContexto(articulo.articulo, piezas(cuerpo.aptas + cuerpo.danadas + cuerpo.por_inspeccionar), sitio.nombre) });
  };
  const total = ['aptas', 'danadas', 'por_inspeccionar'].map(campo => validarCantidad(valores[campo], { cero: true }).valor).reduce((suma, valor) => valor === null || suma === null ? null : suma + valor, 0);
  return <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={enviar} noValidate aria-busy={escritura.ocupada}>
    <h2 className="font-heading text-lg font-semibold">Registrar el conteo inicial</h2>
    <p className="text-sm">Cuenta las piezas de {articulo.articulo} que hay en {sitio.nombre}. El conteo inicial se registra una sola vez; los cambios posteriores son movimientos.</p>
    <div className="flex flex-wrap gap-3">
      <CampoCantidad id={base + 'aptas'} etiqueta="Aptas para usar" valor={valores.aptas} alCambiar={valor => cambiar('aptas', valor)} error={errorDe(formulario.errores, escritura, 'aptas')} />
      <CampoCantidad id={base + 'danadas'} etiqueta="Dañadas" valor={valores.danadas} alCambiar={valor => cambiar('danadas', valor)} error={errorDe(formulario.errores, escritura, 'danadas')} />
      <CampoCantidad id={base + 'inspeccion'} etiqueta="Por inspeccionar" valor={valores.por_inspeccionar} alCambiar={valor => cambiar('por_inspeccionar', valor)} error={errorDe(formulario.errores, escritura, 'por_inspeccionar')} />
    </div>
    <p role="status" className="text-sm">{total === null ? 'Escribe las tres cantidades. Si no hay, escribe 0.' : total === 0 ? `Registrarás que verificaste y no hay ninguna en ${sitio.nombre}.` : `Registrarás ${piezas(total)} en ${sitio.nombre}.`}</p>
    <button type="submit" className={primario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Registrar conteo inicial'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Entrada({ actorId, articulo, sitio, tipo, principal }) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${articulo.articulo_id}`, 'entrada-' + tipo, tipo === 'material' ? 'Registrar entrada de material' : 'Registrar entrada de prendas terminadas');
  const formulario = useFormulario(escritura, { cantidad: '', motivo: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  return <form className="grid gap-3 rounded-xl border bg-card p-4" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const cantidad = validarCantidad(valores.cantidad);
    const errores = { cantidad: cantidad.error, motivo: valores.motivo.trim() ? '' : 'Escribe de dónde llega.' };
    formulario.fijarErrores(errores);
    if (errores.cantidad || errores.motivo) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/inventario/entradas', cuerpo: {
      tipo, articulo_id: articulo.articulo_id, ubicacion_id: sitio.id, cantidad: cantidad.valor, motivo: valores.motivo.trim(),
    }, contexto: resumirContexto(articulo.articulo, piezas(cantidad.valor), sitio.nombre) });
  }}>
    <h2 className="font-heading text-lg font-semibold">{tipo === 'material' ? 'Entrada de material' : 'Entrada de prendas terminadas'}</h2>
    <p className="text-sm">{tipo === 'material' ? 'Registra el material que acaba de llegar.' : 'Registra prendas que llegan listas y no se elaboraron en Taller.'} Entran como aptas a {sitio.nombre}.</p>
    <div className="flex flex-wrap gap-3">
      <CampoCantidad id={base + 'cantidad'} etiqueta="Cantidad" valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)} error={errorDe(formulario.errores, escritura, 'cantidad')} />
    </div>
    <CampoTexto id={base + 'motivo'} etiqueta="¿De dónde llega?" valor={valores.motivo} alCambiar={valor => cambiar('motivo', valor)} error={errorDe(formulario.errores, escritura, 'motivo')} />
    <button type="submit" className={(principal ? primario : secundario) + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Registrar entrada'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Consumo({ actorId, articulo, sitio }) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${articulo.articulo_id}`, 'consumo', 'Registrar consumo de material');
  const formulario = useFormulario(escritura, { cantidad: '', motivo: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  return <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const cantidad = validarCantidad(valores.cantidad);
    const errores = { cantidad: cantidad.error || (cantidad.valor > articulo.disponibles ? `Solo hay ${articulo.disponibles} disponibles.` : ''), motivo: valores.motivo.trim() ? '' : 'Escribe para qué se usa.' };
    formulario.fijarErrores(errores);
    if (errores.cantidad || errores.motivo) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/inventario/consumos', cuerpo: {
      revision: articulo.revision, articulo_id: articulo.articulo_id, ubicacion_id: sitio.id, cantidad: cantidad.valor, motivo: valores.motivo.trim(),
    }, contexto: resumirContexto(articulo.articulo, piezas(cantidad.valor), sitio.nombre) });
  }}>
    <p className="text-sm">Solo materiales. Hay {unidadesDisponibles(articulo.disponibles)}.</p>
    <CampoCantidad id={base + 'cantidad'} etiqueta="Cantidad usada" valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)} error={errorDe(formulario.errores, escritura, 'cantidad')} />
    <CampoTexto id={base + 'motivo'} etiqueta="¿Para qué se usó?" valor={valores.motivo} alCambiar={valor => cambiar('motivo', valor)} error={errorDe(formulario.errores, escritura, 'motivo')} />
    <button type="submit" className={secundario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Registrar consumo'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Dano({ actorId, articulo, sitio }) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${articulo.articulo_id}`, 'dano', 'Separar piezas por daño');
  const formulario = useFormulario(escritura, { cantidad: '', motivo: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  return <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const cantidad = validarCantidad(valores.cantidad);
    const errores = { cantidad: cantidad.error || (cantidad.valor > articulo.disponibles ? `Solo hay ${articulo.disponibles} aptas sin apartar.` : ''), motivo: valores.motivo.trim() ? '' : 'Describe el daño.' };
    formulario.fijarErrores(errores);
    if (errores.cantidad || errores.motivo) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/inventario/danos', cuerpo: {
      revision: articulo.revision, articulo_id: articulo.articulo_id, ubicacion_id: sitio.id, cantidad: cantidad.valor, motivo: valores.motivo.trim(),
    }, contexto: resumirContexto(articulo.articulo, piezas(cantidad.valor), sitio.nombre) });
  }}>
    <p className="text-sm">Pasa piezas aptas sin apartar a dañadas. No se dan de baja: quedan separadas y con una incidencia. Si la dañada está apartada, libera primero ese apartado.</p>
    <CampoCantidad id={base + 'cantidad'} etiqueta="Piezas dañadas" valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)} error={errorDe(formulario.errores, escritura, 'cantidad')} />
    <CampoTexto id={base + 'motivo'} etiqueta="¿Qué daño tiene?" valor={valores.motivo} alCambiar={valor => cambiar('motivo', valor)} error={errorDe(formulario.errores, escritura, 'motivo')} />
    <button type="submit" className={secundario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Separar por daño'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Inspeccion({ actorId, articulo, sitio }) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${articulo.articulo_id}`, 'inspeccion', 'Registrar una inspección');
  const formulario = useFormulario(escritura, { aptas: '', danadas: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  return <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const aptas = validarCantidad(valores.aptas, { requerida: false, cero: true });
    const danadas = validarCantidad(valores.danadas, { requerida: false, cero: true });
    const suma = (aptas.valor ?? 0) + (danadas.valor ?? 0);
    const errores = { aptas: aptas.error || (!aptas.error && !danadas.error && suma === 0 ? 'Indica cuántas quedaron aptas o dañadas.' : '') || (suma > articulo.por_inspeccionar ? `Solo hay ${articulo.por_inspeccionar} por inspeccionar.` : ''), danadas: danadas.error };
    formulario.fijarErrores(errores);
    if (errores.aptas || errores.danadas) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/inventario/inspecciones', cuerpo: {
      revision: articulo.revision, articulo_id: articulo.articulo_id, ubicacion_id: sitio.id, aptas: aptas.valor ?? 0, danadas: danadas.valor ?? 0,
    }, contexto: resumirContexto(articulo.articulo, piezas(suma), sitio.nombre) });
  }}>
    <p className="text-sm">Hay {articulo.por_inspeccionar} por inspeccionar. Indica cómo quedaron.</p>
    <div className="flex flex-wrap gap-3">
      <CampoCantidad id={base + 'aptas'} etiqueta="Quedaron aptas" valor={valores.aptas} alCambiar={valor => cambiar('aptas', valor)} error={errorDe(formulario.errores, escritura, 'aptas')} />
      <CampoCantidad id={base + 'danadas'} etiqueta="Quedaron dañadas" valor={valores.danadas} alCambiar={valor => cambiar('danadas', valor)} error={errorDe(formulario.errores, escritura, 'danadas')} />
    </div>
    <button type="submit" className={secundario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Registrar inspección'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Diferencia({ actorId, articulo, sitio }) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${articulo.articulo_id}`, 'diferencia', 'Reportar una diferencia');
  const formulario = useFormulario(escritura, { cantidad: '', descripcion: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  return <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const cantidad = validarCantidad(valores.cantidad);
    const errores = { cantidad: cantidad.error, descripcion: valores.descripcion.trim() ? '' : 'Describe la diferencia.' };
    formulario.fijarErrores(errores);
    if (errores.cantidad || errores.descripcion) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/inventario/diferencias', cuerpo: {
      articulo_id: articulo.articulo_id, ubicacion_id: sitio.id, cantidad: cantidad.valor, descripcion: valores.descripcion.trim(),
    }, contexto: resumirContexto(articulo.articulo, piezas(cantidad.valor), sitio.nombre) });
  }}>
    <p className="text-sm">Si lo que cuentas no coincide con lo registrado, déjalo anotado. El saldo no cambia: la corrección la decide Administración.</p>
    <CampoCantidad id={base + 'cantidad'} etiqueta="Piezas de diferencia" valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)} error={errorDe(formulario.errores, escritura, 'cantidad')} />
    <CampoTexto id={base + 'descripcion'} etiqueta="¿Qué encontraste?" maximo={240} valor={valores.descripcion} alCambiar={valor => cambiar('descripcion', valor)} error={errorDe(formulario.errores, escritura, 'descripcion')} />
    <button type="submit" className={secundario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Reportar diferencia'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

// ---------------------------------------------------------------- Movimientos

export function TablaMovimientos({ filas, alAbrir }) {
  return <TablaAdaptable etiqueta="Movimientos" columnas={[['Constancia'], ['Fecha'], ['Movimiento'], ['Artículo'], ['Cantidad', true], ['Detalle'], ['Registró']]}
    filas={filas.map(fila => ({ ...fila, clave: fila.id }))}
    presentar={fila => [
      alAbrir ? <button key="r" type="button" className="min-h-11 font-semibold underline" aria-label={'Ver constancia ' + fila.referencia} onClick={() => alAbrir(fila.id)}>{fila.referencia}</button> : fila.referencia,
      fechaColombiana(fila.fecha), tiposMovimiento[fila.tipo] ?? 'Movimiento', fila.articulo + ' · ' + fila.ubicacion, fila.cantidad,
      [fila.motivo, fila.ceremonia, fila.persona && !fila.motivo.endsWith(fila.persona) ? fila.persona : null, detalleCondicion(fila.detalle)].filter(Boolean).join(' · '), fila.actor,
    ]} />;
}

function Movimientos({ actorId, ubicaciones, filtros, actualizar }) {
  const consulta = useTaller(actorId, 'inventario/movimientos', {
    ubicacion: filtros.ubicacion, tipo: filtros.tipo, q: filtros.q, articulo: filtros.de, page: filtros.pagina || '1',
  }, true, esquemas.movimientos);
  const datos = datosAutorizados(consulta);
  const rango = datos ? paginaDe(datos.meta) : null;
  const [masFiltros, fijarMasFiltros] = useState(false);
  const activos = [filtros.tipo, ubicaciones.length > 1 ? filtros.ubicacion : ''].filter(Boolean).length;
  const extra = 'gap-1 text-sm font-semibold sm:grid ' + (masFiltros ? 'grid' : 'hidden');
  return <>
    {filtros.de && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-primary/40 bg-card p-4">
      <p className="font-semibold">Solo movimientos de {datos?.data[0]?.articulo ?? 'el artículo elegido'}</p>
      <button type="button" className={secundario} onClick={() => actualizar({ de: '', pagina: '' })}>Ver todos los movimientos</button>
    </div>}
    <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={evento => {
      evento.preventDefault();
      actualizar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), pagina: '' });
    }}>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="buscar-movimientos">Artículo, motivo o persona
        <input id="buscar-movimientos" name="q" defaultValue={filtros.q} className={control} autoComplete="off" />
      </label>
      <button type="button" className={secundario + ' sm:hidden'} aria-expanded={masFiltros} onClick={() => fijarMasFiltros(valor => !valor)}>{masFiltros ? 'Ocultar filtros' : 'Más filtros' + (activos ? ` (${activos})` : '')}</button>
      <label className={extra} htmlFor="tipo-movimientos">Movimiento
        <select id="tipo-movimientos" className={control} value={filtros.tipo} onChange={evento => actualizar({ tipo: evento.target.value, pagina: '' })}>
          <option value="">Todos</option>
          {Object.entries(tiposMovimiento).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
        </select>
      </label>
      {ubicaciones.length > 1 && <label className={extra} htmlFor="ubicacion-movimientos">Ubicación
        <select id="ubicacion-movimientos" className={control} value={filtros.ubicacion} onChange={evento => actualizar({ ubicacion: evento.target.value, pagina: '' })}>
          <option value="">Todas</option>
          {ubicaciones.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </label>}
      <div className="flex items-end"><button type="submit" className={secundario}>Buscar</button></div>
    </form>
    <AvisoInventario consulta={consulta} vacio={datos?.data.length === 0 ? (filtros.q || filtros.tipo ? 'No hay movimientos con esos datos.' : 'Todavía no hay movimientos registrados.') : ''} />
    {datos && datos.data.length > 0 && <TablaMovimientos filas={datos.data} alAbrir={id => actualizar({ movimiento: id })} />}
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={rango.desde} hasta={rango.hasta}
      ocupado={consulta.isFetching} etiqueta="Páginas de movimientos" cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
    <p className="text-sm text-muted-foreground">El historial no se edita ni se borra. Si algo quedó mal, repórtalo como diferencia desde el artículo.</p>
  </>;
}

function DetalleMovimiento({ actorId, titulo, id, alVolver }) {
  const consulta = useTaller(actorId, 'inventario/movimientos/' + id, {}, true, esquemas.movimiento);
  const fila = datosAutorizados(consulta)?.data;
  const saldo = fila?.saldo;
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a movimientos</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila ? `Constancia ${fila.referencia}` : 'Constancia'} icono={ScrollText} ayuda={<AyudaModulo id="movimientos-taller" />}
      descripcion={fila ? `${tiposMovimiento[fila.tipo] ?? 'Movimiento'} · ${fechaColombiana(fila.fecha)}` : 'Detalle de un movimiento.'} />
    <AvisoInventario consulta={consulta} />
    {fila && <dl className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
      {[
        ['Artículo', fila.articulo], ['Ubicación', fila.ubicacion], ['Cantidad', `${fila.cantidad} ${fila.cantidad === 1 ? fila.unidad : fila.unidad === 'pieza' ? 'piezas' : fila.unidad}`],
        ['Condición', fila.condicion ? (detalleCondicion(fila.detalle) || condiciones[fila.condicion]) : 'Sin condición'], ['Motivo', fila.motivo],
        ['Ceremonia', fila.ceremonia], ['Necesidad', fila.necesidad], ['Graduando', fila.persona], ['Registró', fila.actor],
      ].filter(([, valor]) => valor).map(([etiqueta, valor]) => <div key={etiqueta}><dt className="text-sm text-muted-foreground">{etiqueta}</dt><dd className="font-semibold break-words">{valor}</dd></div>)}
    </dl>}
    {saldo && typeof saldo === 'object' && <section aria-labelledby="titulo-saldo" className="grid gap-3">
      <h2 id="titulo-saldo" className="font-heading text-lg font-semibold">Saldo después de este movimiento</h2>
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
        <Indicador etiqueta="Aptas" valor={saldo.aptas ?? null} />
        <Indicador etiqueta="Apartadas para ceremonias" valor={saldo.apartadas ?? null} />
        <Indicador etiqueta="Disponibles" valor={saldo.disponibles ?? null} />
        <Indicador etiqueta="Prestadas" valor={saldo.prestadas ?? null} />
        <Indicador etiqueta="Dañadas" valor={saldo.danadas ?? null} />
        <Indicador etiqueta="Por inspeccionar" valor={saldo.por_inspeccionar ?? null} />
      </div>
    </section>}
  </>;
}

// ---------------------------------------------------------------- Prendas físicas de una ceremonia

function sinDato(texto) {
  return <><span aria-hidden="true">—</span><span className="sr-only">{texto}</span></>;
}

export function PrendasFisicas({ actorId, ceremoniaId, ceremonia, alAbrirTrabajo, alContar }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inventario', {}, Boolean(ceremoniaId), esquemas.ceremonia);
  const datos = datosAutorizados(consulta);
  const [abierta, fijarAbierta] = useState(null);
  const base = useId();
  const filas = datos?.data.filter(fila => fila.admite_inventario) ?? [];
  const sinUbicaciones = datos && filas.length > 0 && filas[0].ubicaciones.length === 0;
  const prestamos = filas.flatMap(fila => fila.custodias);
  // * Una ceremonia cancelada no tiene nada por cubrir ni faltantes: solo lo confirmado y lo que falta cerrar.
  const vigente = !datos?.cancelada;
  const disponibles = fila => fila.disponibles === null
    ? <span className="text-sm font-semibold">Sin contar</span>
    : <>{fila.disponibles}{fila.sin_contar > 0 && <span className="block text-xs text-muted-foreground">{fila.sin_contar === 1 ? '1 ubicación sin contar' : `${fila.sin_contar} ubicaciones sin contar`}</span>}
      {fila.ubicaciones.some(sitio => sitio.restriccion) && <span className="block text-xs text-muted-foreground">Solo de este trabajo</span>}</>;
  return <section className="grid gap-3" aria-labelledby="titulo-prendas-fisicas">
    <h2 id="titulo-prendas-fisicas" className="flex scroll-mt-20 items-center font-heading text-xl font-semibold">Prendas físicas<AyudaModulo id="prendas-ceremonia-taller" /></h2>
    <AvisoInventario consulta={consulta} vacio={datos && filas.length === 0 ? 'Esta ceremonia todavía no tiene necesidades confirmadas en piezas.' : ''} />
    {datos?.cancelada && <p role="status" className="rounded-lg border border-error px-4 py-3">La ceremonia está cancelada: no se aparta, no se entrega ni se presta. Las devoluciones siguen permitidas.</p>}
    {sinUbicaciones && <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3">No tienes ubicaciones autorizadas. Pide a Administración acceso a la ubicación de donde salen las prendas.</p>}
    {filas.length > 0 && <TablaAdaptable etiqueta="Prendas físicas de la ceremonia"
      columnas={[['Prenda'], [vigente ? 'Necesarias' : 'Confirmadas', true], ['Apartadas para ceremonias', true], ['Entregadas', true], ['Prestadas, pendientes de devolución', true], vigente && ['Por cubrir', true], ['Disponibles', true], vigente && ['Faltantes', true], ['']].filter(Boolean)}
      filas={filas.map(fila => ({ ...fila, clave: fila.id }))}
      presentar={fila => [
        <div key="p"><strong className="block">{fila.articulo}</strong><span className="block text-sm text-muted-foreground">{fila.finalidad}</span></div>,
        fila.confirmadas, fila.apartadas, fila.entregadas, fila.pendientes_devolucion, vigente && fila.por_cubrir, <div key="d">{disponibles(fila)}</div>,
        vigente && (fila.faltantes === null ? sinDato('Sin contar') : fila.faltantes > 0 ? <strong key="f" className="text-error">{fila.faltantes}</strong> : 0),
        <button key="b" id={base + fila.id} type="button" className={claseOpcion} aria-expanded={abierta === fila.id}
          aria-label={'Gestionar ' + fila.articulo + ' de ' + fila.finalidad} onClick={() => fijarAbierta(actual => actual === fila.id ? null : fila.id)}>Gestionar</button>,
      ].filter(valor => valor !== false)}
      detalle={fila => fila.id === abierta && <Desplegado id={base + 'panel' + fila.id} titulo={fila.articulo + ' · ' + fila.finalidad} subtitulo={ceremonia}
        alCerrar={() => { fijarAbierta(null); volverA(base + fila.id); }}>
        <DetallePrendaFisica actorId={actorId} fila={fila} ceremonia={ceremonia} cancelada={datos.cancelada} alAbrirTrabajo={alAbrirTrabajo} alContar={alContar} />
      </Desplegado>} />}
    {prestamos.length > 0 && <>
      <h3 id="titulo-prestamos-ceremonia" className="scroll-mt-20 font-heading text-lg font-semibold">Prestadas, pendientes de devolución</h3>
      <ListaCustodias actorId={actorId} custodias={prestamos} />
    </>}
    {datos?.incidencias.length > 0 && <Seccion titulo={`Incidencias de la ceremonia (${datos.incidencias.length})`}><TablaIncidencias filas={datos.incidencias} /></Seccion>}
  </section>;
}

function DetallePrendaFisica({ actorId, fila, ceremonia, cancelada, alAbrirTrabajo, alContar }) {
  const conPendientes = fila.apartados.filter(apartado => apartado.pendientes > 0);
  const porContar = fila.ubicaciones.filter(sitio => !sitio.contada);
  return <>
    <p className="text-sm">{cancelada ? `Se habían confirmado ${fila.confirmadas}.` : fila.confirmadas === 1 ? 'Se necesita 1.' : `Se necesitan ${fila.confirmadas}.`} Apartadas para ceremonias {fila.apartadas}, entregadas {fila.entregadas}, prestadas {fila.prestadas} (devueltas {fila.devueltas}).{!cancelada && (fila.por_cubrir === 1 ? ' Falta 1 por cubrir.' : ` Faltan ${fila.por_cubrir} por cubrir.`)}</p>
    {fila.produccion && <p className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
      <span>Producción: {fila.listas === 1 ? '1 lista' : `${fila.listas} listas`}, {fila.ingresadas} ya en el inventario.{fila.por_ingresar > 0 ? ` Sin llevar al inventario: ${fila.por_ingresar}.` : ''}</span>
      {alAbrirTrabajo && <button type="button" className="min-h-11 font-semibold underline" onClick={() => alAbrirTrabajo(fila.id)}>{fila.por_ingresar > 0 ? 'Llevarlas al inventario' : 'Ver trabajo'}</button>}
    </p>}
    {porContar.length > 0 && alContar && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-aviso bg-aviso-suave p-3 text-sm">
      <p>Sin contar todavía: no se sabe cuántas hay.</p>
      {porContar.map(sitio => <button key={sitio.ubicacion_id} type="button" className={secundario} onClick={() => alContar(fila.articulo_id, sitio.ubicacion_id)}>Contar en {sitio.ubicacion}</button>)}
    </div>}
    {!cancelada && !fila.articulo_activo && <p role="status" className="text-sm">El artículo está inactivo: no se puede apartar más.</p>}
    {!cancelada && fila.articulo_activo && fila.por_cubrir > 0 && <Apartar actorId={actorId} fila={fila} ceremonia={ceremonia} />}
    {!cancelada && fila.por_cubrir === 0 && <p role="status" className="text-sm font-semibold">Esta necesidad ya está cubierta.</p>}
    {conPendientes.map(apartado => <Apartado key={apartado.id} actorId={actorId} fila={fila} ceremonia={ceremonia} apartado={apartado} cancelada={cancelada} alAbrirTrabajo={alAbrirTrabajo} />)}
    {fila.custodias.length > 0 && <button type="button" className="min-h-11 justify-self-start font-semibold underline" onClick={() => irA('titulo-prestamos-ceremonia')}>Ir a las devoluciones pendientes</button>}
  </>;
}

const unidadesDisponibles = valor => valor === 1 ? '1 disponible' : `${valor} disponibles`;

/** Por qué hay menos para este trabajo que piezas libres en la ubicación. */
function textoRestriccion(sitio) {
  if (!sitio?.restriccion) return '';
  const libres = sitio.libres === 1 ? 'hay 1 libre' : `hay ${sitio.libres} libres`;
  const usables = sitio.disponibles === 0 ? 'ninguna se puede usar en este trabajo' : `para este trabajo solo ${sitio.disponibles === 1 ? 'se puede usar 1' : `se pueden usar ${sitio.disponibles}`}`;
  return `En ${sitio.ubicacion} ${libres}, pero ${usables}: ${sitio.restriccion === 'dano' ? 'se separaron piezas por daño sin saber de qué trabajo eran.' : 'las demás no son de este trabajo y la prenda es personalizada.'}`;
}

function Apartar({ actorId, fila, ceremonia }) {
  const opciones = fila.ubicaciones.filter(item => item.contada);
  const escritura = useEscritura(actorId, 'renglon-' + fila.id, 'apartar', 'Apartar prendas para la ceremonia');
  const formulario = useFormulario(escritura, { cantidad: '', ubicacion: String(opciones.find(item => item.disponibles > 0)?.ubicacion_id ?? opciones[0]?.ubicacion_id ?? '') });
  const base = useId();
  const { valores, cambiar } = formulario;
  const sitio = opciones.find(item => String(item.ubicacion_id) === valores.ubicacion);
  if (fila.ubicaciones.length === 0) return null;
  if (opciones.length === 0) return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave p-3 text-sm">Esta prenda no tiene conteo inicial en tus ubicaciones. Regístralo en Inventario antes de apartar.</p>;
  const maximo = Math.min(fila.por_cubrir, Math.max(0, sitio?.disponibles ?? 0));
  return <form className="grid gap-3 rounded-lg border p-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada || !sitio) return;
    const cantidad = validarCantidad(valores.cantidad);
    const errores = { cantidad: cantidad.error || (cantidad.valor > fila.por_cubrir ? `Solo faltan ${fila.por_cubrir} por cubrir.` : cantidad.valor > sitio.disponibles ? `Solo hay ${sitio.disponibles} disponibles en ${sitio.ubicacion}.` : '') };
    formulario.fijarErrores(errores);
    if (errores.cantidad) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id + '/apartados', cuerpo: { revision: sitio.revision, ubicacion_id: sitio.ubicacion_id, cantidad: cantidad.valor },
      contexto: resumirContexto(fila.articulo, piezas(cantidad.valor), ceremonia, fila.finalidad, 'desde ' + sitio.ubicacion) });
  }}>
    <h4 className="font-semibold">Apartar para esta ceremonia</h4>
    <p className="text-sm">Apartar reserva la prenda para esta necesidad. Sigue en el almacén hasta que se entregue o se preste.</p>
    <div className="flex flex-wrap items-start gap-3">
      {opciones.length > 1 ? <label className="grid min-w-[min(100%,12rem)] flex-1 gap-1 text-sm font-semibold" htmlFor={base + 'ubicacion'}>Desde
        <select id={base + 'ubicacion'} className={control} value={valores.ubicacion} onChange={evento => cambiar('ubicacion', evento.target.value)}>
          {opciones.map(item => <option key={item.ubicacion_id} value={item.ubicacion_id}>{item.ubicacion} · {unidadesDisponibles(item.disponibles)}</option>)}
        </select>
      </label> : <p className="text-sm font-semibold">Desde {sitio?.ubicacion}: {unidadesDisponibles(sitio?.disponibles ?? 0)}</p>}
      <CampoCantidad id={base + 'cantidad'} etiqueta="Cantidad a apartar" valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)}
        error={errorDe(formulario.errores, escritura, 'cantidad')} ayuda={maximo > 0 ? `Puedes apartar hasta ${maximo}.` : 'No hay disponibles en esta ubicación.'} />
    </div>
    {sitio?.restriccion && <p className="text-sm">{textoRestriccion(sitio)}</p>}
    {maximo > 0 && maximo < fila.por_cubrir && <p className="text-sm">Si apartas {maximo}, {fila.por_cubrir - maximo === 1 ? 'queda 1 como faltante' : `quedan ${fila.por_cubrir - maximo} como faltantes`}.</p>}
    <button type="submit" className={primario + ' justify-self-start'} disabled={escritura.ocupada || maximo === 0}>{escritura.ocupada ? 'Registrando…' : 'Apartar'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Apartado({ actorId, fila, ceremonia, apartado, cancelada, alAbrirTrabajo }) {
  const prestamo = fila.salida === 'prestamo';
  return <div className="grid gap-3 rounded-lg border p-3">
    <p className="font-semibold">{[cuantas(apartado.pendientes, 'apartada', 'apartadas') + ' en ' + apartado.ubicacion, apartado.entregadas && cuantas(apartado.entregadas, 'entregada', 'entregadas'), apartado.prestadas && cuantas(apartado.prestadas, 'prestada', 'prestadas'), apartado.liberadas && cuantas(apartado.liberadas, 'liberada', 'liberadas')].filter(Boolean).join(' · ')}</p>
    {!apartado.autorizada && <p role="status" className="text-sm">Ya no tienes acceso a {apartado.ubicacion}. Pide a Administración el acceso para despachar o liberar.</p>}
    {apartado.autorizada && !cancelada && <Salida actorId={actorId} fila={fila} ceremonia={ceremonia} apartado={apartado} prestamo={prestamo} alAbrirTrabajo={alAbrirTrabajo} />}
    {apartado.autorizada && <Seccion titulo="Liberar apartadas"><Liberar actorId={actorId} fila={fila} ceremonia={ceremonia} apartado={apartado} /></Seccion>}
  </div>;
}

function Salida({ actorId, fila, ceremonia, apartado, prestamo, alAbrirTrabajo }) {
  // * Una entrega no vuelve: antes de registrarla se muestra qué, cuánto, en qué ceremonia y para quién.
  const [porConfirmar, fijarPorConfirmar] = useState(null);
  const escritura = useEscritura(actorId, 'apartado-' + apartado.id, 'salida', prestamo ? 'Prestar prendas' : 'Entregar prendas');
  const personas = fila.personas.filter(persona => persona.listas - persona.salidas > 0);
  const formulario = useFormulario(escritura, { destino: fila.listas_sin_salida > 0 || personas.length === 0 ? 'grupo' : 'persona', persona: '', cantidad: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  const elegida = personas.find(persona => String(persona.registro_id) === valores.persona);
  const limite = valores.destino === 'grupo' ? fila.listas_sin_salida : elegida ? elegida.listas - elegida.salidas : 0;
  const maximo = Math.min(apartado.pendientes, limite);
  const verbo = prestamo ? 'Prestar' : 'Entregar';
  if (fila.listas_sin_salida === 0 && personas.length === 0) {
    return <div className="grid justify-items-start gap-2">
      <p role="status" className="text-sm">{fila.produccion || fila.listas > 0 ? 'No hay prendas marcadas como listas sin despachar. Registra primero la preparación en Producción.' : 'Para despachar, primero marca en Producción cuántas quedaron preparadas.'}</p>
      {alAbrirTrabajo && <button type="button" className={secundario} onClick={() => alAbrirTrabajo(fila.id)}>Preparar en Producción</button>}
    </div>;
  }
  return <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const cantidad = validarCantidad(valores.cantidad);
    const errores = {
      persona: valores.destino === 'persona' && !elegida ? 'Elige el graduando.' : elegida && !elegida.distinguible ? 'Hay otra persona con el mismo nombre en esta ceremonia. Resuélvelo con Administración antes de despachar.' : '',
      cantidad: cantidad.error || (cantidad.valor > maximo ? `Solo puedes ${verbo.toLowerCase()} ${maximo}.` : ''),
    };
    formulario.fijarErrores(errores);
    if (errores.persona || errores.cantidad) return;
    const destino = valores.destino === 'persona' ? 'a ' + elegida.nombre + (elegida.programa ? ` (${elegida.programa})` : '') : `al grupo de «${fila.finalidad}»`;
    const solicitud = { ruta: '/api/taller/apartados/' + apartado.id + '/salidas', cuerpo: {
      revision: apartado.revision, cantidad: cantidad.valor, registro_id: valores.destino === 'persona' ? elegida.registro_id : null,
    }, contexto: resumirContexto(fila.articulo, piezas(cantidad.valor), ceremonia, 'para ' + destino) };
    if (prestamo) { void escritura.enviar.mutate(solicitud); return; }
    fijarPorConfirmar({ solicitud, texto: `Vas a entregar ${piezas(cantidad.valor)} de ${fila.articulo} ${destino}, en «${ceremonia}». La entrega es definitiva: no vuelve al inventario y no se puede deshacer.` });
  }}>
    <h4 className="font-semibold">{prestamo ? 'Prestar (vuelve después de la ceremonia)' : 'Entregar (es definitiva)'}</h4>
    <p className="text-sm">{prestamo ? 'Esta prenda se presta. Queda pendiente de devolución hasta que vuelva.' : 'Esta prenda se entrega y no vuelve al inventario.'}</p>
    {fila.listas_sin_salida > 0 && personas.length > 0 && <fieldset className="flex flex-wrap gap-2"><legend className="mb-1 text-sm font-semibold">Para</legend>
      <button type="button" className={claseOpcion} aria-pressed={valores.destino === 'grupo'} onClick={() => cambiar('destino', 'grupo')}>El grupo</button>
      <button type="button" className={claseOpcion} aria-pressed={valores.destino === 'persona'} onClick={() => cambiar('destino', 'persona')}>Un graduando</button>
    </fieldset>}
    {valores.destino === 'grupo' && <p className="text-sm">Del grupo hay {fila.listas_sin_salida === 1 ? '1 preparada' : `${fila.listas_sin_salida} preparadas`} sin despachar.</p>}
    {valores.destino === 'persona' && <label className="grid gap-1 text-sm font-semibold" htmlFor={base + 'persona'}>Graduando
      <select id={base + 'persona'} className={control} value={valores.persona} onChange={evento => cambiar('persona', evento.target.value)}
        aria-invalid={Boolean(errorDe(formulario.errores, escritura, 'persona'))} aria-describedby={errorDe(formulario.errores, escritura, 'persona') ? base + 'persona-error' : undefined}>
        <option value="">Elige el graduando</option>
        {personas.map(persona => <option key={persona.registro_id} value={persona.registro_id}>{persona.nombre}{persona.programa ? ` · ${persona.programa}` : ''}{persona.distinguible ? '' : ' · nombre repetido'} · {persona.listas - persona.salidas === 1 ? '1 preparada' : `${persona.listas - persona.salidas} preparadas`}</option>)}
      </select>
      <ErrorCampo id={base + 'persona-error'} texto={errorDe(formulario.errores, escritura, 'persona')} />
    </label>}
    <CampoCantidad id={base + 'cantidad'} etiqueta={'Cantidad a ' + verbo.toLowerCase()} valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)}
      error={errorDe(formulario.errores, escritura, 'cantidad')} ayuda={maximo > 0 ? `Hasta ${maximo}: lo apartado y preparado.` : ''} />
    <button type="submit" className={primario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : verbo}</button>
    <Recuperacion escritura={escritura} />
    <ConfirmacionAccion abierta={porConfirmar !== null} cambiar={abierta => { if (!abierta) fijarPorConfirmar(null); }} titulo="Confirmar entrega definitiva"
      descripcion={porConfirmar?.texto ?? ''} accion="Entregar" confirmar={() => { void escritura.enviar.mutate(porConfirmar.solicitud); fijarPorConfirmar(null); }} />
  </form>;
}

function Liberar({ actorId, fila, ceremonia, apartado }) {
  const escritura = useEscritura(actorId, 'apartado-' + apartado.id, 'liberar', 'Liberar prendas apartadas');
  const formulario = useFormulario(escritura, { cantidad: '', motivo: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  return <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const cantidad = validarCantidad(valores.cantidad);
    const errores = { cantidad: cantidad.error || (cantidad.valor > apartado.pendientes ? `Solo quedan ${apartado.pendientes} apartadas.` : ''), motivo: valores.motivo.trim() ? '' : 'Escribe por qué se liberan.' };
    formulario.fijarErrores(errores);
    if (errores.cantidad || errores.motivo) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/apartados/' + apartado.id + '/liberacion', cuerpo: { revision: apartado.revision, cantidad: cantidad.valor, motivo: valores.motivo.trim() },
      contexto: resumirContexto(fila.articulo, piezas(cantidad.valor), ceremonia, apartado.ubicacion) });
  }}>
    <p className="text-sm">Las liberadas vuelven a estar disponibles para otras ceremonias. Lo entregado o prestado no cambia.</p>
    <CampoCantidad id={base + 'cantidad'} etiqueta="Cantidad a liberar" valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)} error={errorDe(formulario.errores, escritura, 'cantidad')} />
    <CampoTexto id={base + 'motivo'} etiqueta="¿Por qué se liberan?" valor={valores.motivo} alCambiar={valor => cambiar('motivo', valor)} error={errorDe(formulario.errores, escritura, 'motivo')} />
    <button type="submit" className={secundario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Liberar'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Devolucion({ actorId, custodia }) {
  const escritura = useEscritura(actorId, 'custodia-' + custodia.id, 'devolucion', 'Registrar una devolución');
  const formulario = useFormulario(escritura, { aptas: '', danadas: '', por_inspeccionar: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  const leidas = ['aptas', 'danadas', 'por_inspeccionar'].map(campo => validarCantidad(valores[campo], { requerida: false, cero: true }));
  const suma = leidas.reduce((total, item) => total + (item.valor ?? 0), 0);
  return <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const [aptas, danadas, inspeccion] = leidas;
    const errores = {
      aptas: aptas.error || (!aptas.error && !danadas.error && !inspeccion.error && suma === 0 ? 'Indica cuántas vuelven y en qué condición.' : '') || (suma > custodia.pendientes ? `Solo ${custodia.pendientes === 1 ? 'queda 1 pendiente' : `quedan ${custodia.pendientes} pendientes`} de devolución.` : ''),
      danadas: danadas.error, por_inspeccionar: inspeccion.error,
    };
    formulario.fijarErrores(errores);
    if (errores.aptas || errores.danadas || errores.por_inspeccionar) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/custodias/' + custodia.id + '/devoluciones', cuerpo: {
      revision: custodia.revision, aptas: aptas.valor ?? 0, danadas: danadas.valor ?? 0, por_inspeccionar: inspeccion.valor ?? 0,
    }, contexto: resumirContexto(custodia.articulo, piezas(suma), custodia.ceremonia, paraQuien(custodia)) });
  }}>
    <p className="text-sm">Cuenta lo que vuelve según su condición; deja en blanco lo que no aplique. Las dañadas no suman a las disponibles.</p>
    <div className="flex flex-wrap gap-3">
      <CampoCantidad id={base + 'aptas'} etiqueta="Vuelven aptas" valor={valores.aptas} alCambiar={valor => cambiar('aptas', valor)} error={errorDe(formulario.errores, escritura, 'aptas')} />
      <CampoCantidad id={base + 'danadas'} etiqueta="Vuelven dañadas" valor={valores.danadas} alCambiar={valor => cambiar('danadas', valor)} error={errorDe(formulario.errores, escritura, 'danadas')} />
      <CampoCantidad id={base + 'inspeccion'} etiqueta="Por inspeccionar" valor={valores.por_inspeccionar} alCambiar={valor => cambiar('por_inspeccionar', valor)} error={errorDe(formulario.errores, escritura, 'por_inspeccionar')} />
    </div>
    <p role="status" className="text-sm">{suma > 0 && suma <= custodia.pendientes ? `${suma === 1 ? 'Se recibirá 1' : `Se recibirán ${suma}`}. ${custodia.pendientes - suma === 1 ? 'Quedará 1 pendiente' : `Quedarán ${custodia.pendientes - suma} pendientes`}.` : ''}</p>
    <button type="submit" className={primario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Registrar devolución'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

// ---------------------------------------------------------------- Producción → inventario

/** Lleva prendas listas de un trabajo al inventario. Nunca ocurre sola al terminar la producción. */
export function LlevarAlInventario({ actorId, trabajo }) {
  const consulta = useTaller(actorId, 'ceremonias/' + trabajo.ceremonia_id + '/inventario', {}, true, esquemas.ceremonia);
  const fila = datosAutorizados(consulta)?.data.find(item => item.id === trabajo.id);
  const escritura = useEscritura(actorId, 'renglon-' + trabajo.id, 'ingreso', 'Llevar prendas listas al inventario');
  const opciones = fila?.ubicaciones.filter(item => item.contada) ?? [];
  const formulario = useFormulario(escritura, { cantidad: '', ubicacion: '' });
  const base = useId();
  const { valores, cambiar } = formulario;
  if (!fila || !fila.produccion || !fila.admite_inventario) return null;
  const ubicacionElegida = valores.ubicacion || String(opciones[0]?.ubicacion_id ?? '');
  return <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby={base + 'titulo'}>
    <h2 id={base + 'titulo'} className="font-heading text-lg font-semibold">Llevar al inventario</h2>
    <p className="text-sm">{fila.listas === 1 ? '1 lista' : `${fila.listas} listas`} en producción, {fila.ingresadas} ya en el inventario. {fila.por_ingresar > 0 ? `Puedes llevar ${fila.por_ingresar}.` : 'No hay listas pendientes de llevar.'}</p>
    {fila.ubicaciones.length === 0 && <p role="status" className="text-sm">No tienes ubicaciones autorizadas. Pide a Administración acceso a la ubicación donde se guardan.</p>}
    {fila.ubicaciones.length > 0 && opciones.length === 0 && <p role="status" className="text-sm">Esta prenda no tiene conteo inicial en tus ubicaciones. Regístralo en Inventario, aunque sea cero, antes de llevar prendas.</p>}
    {fila.por_ingresar > 0 && opciones.length > 0 && <form className="grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
      evento.preventDefault();
      if (escritura.ocupada) return;
      const cantidad = validarCantidad(valores.cantidad);
      const errores = { cantidad: cantidad.error || (cantidad.valor > fila.por_ingresar ? `Solo hay ${fila.por_ingresar === 1 ? '1 lista que todavía no está' : `${fila.por_ingresar} listas que todavía no están`} en el inventario.` : '') };
      formulario.fijarErrores(errores);
      if (errores.cantidad) return;
      void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id + '/ingresos', cuerpo: { revision: fila.revision, ubicacion_id: Number(ubicacionElegida), cantidad: cantidad.valor },
        contexto: resumirContexto(fila.articulo, piezas(cantidad.valor), trabajo.ceremonia, 'a ' + (opciones.find(item => String(item.ubicacion_id) === ubicacionElegida)?.ubicacion ?? '')) });
    }}>
      <div className="flex flex-wrap items-start gap-3">
        {opciones.length > 1 ? <label className="grid min-w-[min(100%,12rem)] flex-1 gap-1 text-sm font-semibold" htmlFor={base + 'ubicacion'}>Ubicación
          <select id={base + 'ubicacion'} className={control} value={ubicacionElegida} onChange={evento => cambiar('ubicacion', evento.target.value)}>
            {opciones.map(item => <option key={item.ubicacion_id} value={item.ubicacion_id}>{item.ubicacion}</option>)}
          </select>
        </label> : <p className="text-sm font-semibold">A {opciones[0].ubicacion}</p>}
        <CampoCantidad id={base + 'cantidad'} etiqueta="Cantidad" valor={valores.cantidad} alCambiar={valor => cambiar('cantidad', valor)} error={errorDe(formulario.errores, escritura, 'cantidad')} />
      </div>
      <button type="submit" className={secundario + ' justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Llevar al inventario'}</button>
    </form>}
    <Recuperacion escritura={escritura} />
    {fila.listas > 0 && <p className="text-sm text-muted-foreground"><AlertTriangle className="me-1 inline size-4" aria-hidden="true" />Una prenda lista no entra sola al inventario ni está entregada.</p>}
  </section>;
}
