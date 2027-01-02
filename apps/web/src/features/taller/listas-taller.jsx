import { CircleCheck } from 'lucide-react';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { cuantoFalta } from './armar-pedido';
import { Urgencia, Vacio } from './cliente-pedidos';
import { Recuperacion, useOperacion } from './escritura-taller';
import { primario } from './piezas-taller';
import { comoVa, porPrenda } from './tareas-taller';

const POR_PAGINA = 5;

/** «Colegio Monteclaro · 18 de enero de 2027, faltan 9 días». */
export const deQuien = ({ institucion, fecha, dias, situacion }) => `${institucion} · ${fechaColombiana(fecha)}, ${situacion === 'cancelada' ? 'cancelada' : cuantoFalta(dias)}`;
export const cuandoEs = ({ ceremonia, hora, lugar }) => [ceremonia, hora && horaColombiana(hora), lugar].filter(Boolean).join(' · ');

/** «Ver pedido» deja anotado que Taller se enteró y abre la ceremonia con lo que cambió. */
function VerPedido({ actorId, ceremonia, abrir }) {
  const operacion = useOperacion(actorId, 'ceremonia-' + ceremonia.ceremonia_id, 'visto', 'Ver un pedido', () => abrir({ tipo: 'ver', ceremonia }));
  return <div className="grid gap-2 sm:justify-items-end">
    {!operacion.incierta && <button type="button" className={primario} disabled={operacion.ocupada} aria-label={`Ver pedido de ${ceremonia.institucion}`}
      onClick={() => operacion.guardar(`pedidos/${ceremonia.ceremonia_id}/visto`, { visto: ceremonia.aviso.visto }, { contexto: ceremonia.institucion, detalle: 'Mira qué prendas lleva.' })}>{operacion.ocupada ? 'Abriendo…' : 'Ver pedido'}</button>}
    <Recuperacion escritura={operacion} /></div>;
}

/** Una fila por tarea: qué hay que hacer, para quién, para cuándo y un solo botón. */
export function FilasDeTareas({ actorId, tareas, abrir, vacio, etiqueta }) {
  const { visibles, ...paginas } = usePaginas(tareas, POR_PAGINA);
  if (tareas.length === 0) return <Vacio>{vacio}</Vacio>;
  return <section aria-label={etiqueta} className="rounded-xl border bg-card text-base">
    <ul className="divide-y">{visibles.map(tarea => <li key={tarea.clave} className="grid items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="grid min-w-0 gap-1"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="text-lg font-semibold">{tarea.titulo}</h3>{tarea.ceremonia.situacion === 'cancelada' ? <EstadoOperativo tono="error">Cancelada</EstadoOperativo> : <Urgencia valor={tarea.urgencia} />}</div>
        <p>{tarea.detalle}</p><p className="text-muted-foreground">{deQuien(tarea.ceremonia)}</p></div>
      {tarea.tipo === 'aviso' ? <VerPedido actorId={actorId} ceremonia={tarea.ceremonia} abrir={abrir} />
        : <button type="button" className={primario} aria-label={`${tarea.boton}: ${tarea.titulo}, ${tarea.ceremonia.institucion}`} onClick={() => abrir(tarea)}>{tarea.boton}</button>}
    </li>)}</ul>
    {tareas.length > POR_PAGINA && <div className="border-t p-4"><Paginador {...paginas} etiqueta={'Páginas de ' + etiqueta.toLocaleLowerCase('es-CO')} /></div>}
  </section>;
}

/** Cada prenda de la ceremonia y cómo va, en una línea. */
function ResumenDePrendas({ ceremonia }) {
  return <ul className="divide-y text-base">{porPrenda(ceremonia).map(una => <li key={una.familia} className="flex items-baseline justify-between gap-3 py-2">
    <span className="min-w-0">{una.nombre}</span><strong className="text-right">{comoVa(una, ceremonia.situacion).texto}</strong></li>)}</ul>;
}

export function TarjetaDeCeremonia({ ceremonia, abrir, className }) {
  const { situacion } = ceremonia;
  const boton = situacion === 'proxima' && ceremonia.prendas.some(una => una.faltan > 0) ? 'Ver qué falta' : 'Ver la ceremonia';
  return <article className="tarjeta gap-3 rounded-xl border bg-card p-4 text-base">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">{situacion === 'proxima' ? <Urgencia valor={ceremonia.urgencia} /> : situacion === 'cancelada' && <EstadoOperativo tono="error">Cancelada</EstadoOperativo>}
      <strong>{fechaColombiana(ceremonia.fecha)}</strong></div>
    <div><h3 className="text-lg font-semibold">{ceremonia.institucion}</h3><p className="text-muted-foreground">{cuandoEs(ceremonia)}</p></div>
    <ResumenDePrendas ceremonia={ceremonia} />
    <div className="pie-tarjeta"><button type="button" className={className} aria-label={`${boton}: ${ceremonia.institucion}, ${ceremonia.ceremonia}`} onClick={() => abrir(ceremonia.ceremonia_id)}>{boton}</button></div>
  </article>;
}

/** Ya no hay nada que hacer con esa prenda. */
export const Hecho = ({ children }) => <EstadoOperativo tono="exito"><CircleCheck aria-hidden="true" />{children}</EstadoOperativo>;
