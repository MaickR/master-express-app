import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CircleSlash, ClipboardList, Scissors, TriangleAlert } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { cn } from '@/shared/lib/utils';
import { cuantoFalta, diasEntre, enLista, hoyEnBogota, nombrePrenda } from './armar-pedido';
import { contratos, Urgencia, useAdminTaller, Vacio } from './cliente-pedidos';
import { PedirPrendas } from './pedir-prendas';
import { AvisoConsulta, control, etiqueta, primario, secundario } from './piezas-taller';

const VACIOS = {
  falta: 'Todas las ceremonias próximas ya tienen su pedido.', taller: 'Todavía no hay pedidos en Taller. Empieza por «Falta pedir».',
  sin_prendas: 'No hay ceremonias próximas sin prendas.',
};
const personas = total => total === 1 ? '1 graduando' : `${total} graduandos`;

/** «7 de 10 listas», «Ya salieron» o cuántas faltan por volver. */
function comoVa(prenda) {
  if (prenda.por_volver > 0) return prenda.por_volver === 1 ? 'Falta 1 por volver' : `Faltan ${prenda.por_volver} por volver`;
  if (prenda.salieron >= prenda.pedidas) return prenda.salieron === 1 ? 'Ya salió' : 'Ya salieron';
  return prenda.faltan > 0 ? `${prenda.listas} de ${prenda.pedidas} listas` : prenda.pedidas === 1 ? '1 lista' : `${prenda.pedidas} listas`;
}

function Fila({ fila, vista, abrir }) {
  const dias = diasEntre(hoyEnBogota(), fila.fecha);
  const falta = vista !== 'taller';
  const perdidas = fila.prendas.reduce((suma, una) => suma + una.perdidas, 0);
  return <li className="grid items-center gap-x-6 gap-y-3 p-4 text-base lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_11rem]">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 font-heading text-lg font-semibold">{fila.ceremonia}</h2>
        {fila.cancelada ? <EstadoOperativo tono="error"><CircleSlash aria-hidden="true" />Cancelada</EstadoOperativo> : dias >= 0 && <Urgencia valor={fila.urgencia} />}
      </div>
      <p>{fila.institucion}</p>
      <p className="text-muted-foreground">{fechaColombiana(fila.fecha)}, {cuantoFalta(dias)}</p>
    </div>
    <div className="min-w-0">
      {falta ? <>
        <p className="font-semibold">{fila.graduandos > 0 ? personas(fila.graduandos) : fila.esperados ? `Se esperan ${personas(fila.esperados)}` : 'Todavía no hay graduandos'}</p>
        <p className="text-muted-foreground">{fila.pidio.length ? `La institución pidió ${enLista(fila.pidio)}.` : 'La institución no pidió prendas.'}</p>
      </> : <>
        <ul className="grid gap-1">{fila.prendas.map(prenda => <li key={prenda.articulo_id} className="flex flex-wrap justify-between gap-x-3">
          <span>{nombrePrenda(prenda)}</span><strong className={prenda.faltan > 0 || prenda.por_volver > 0 ? 'text-aviso' : ''}>{comoVa(prenda)}</strong></li>)}</ul>
        {perdidas > 0 && <p className="mt-1 text-error">{perdidas === 1 ? 'Se perdió 1 prenda.' : `Se perdieron ${perdidas} prendas.`}</p>}
        {fila.nuevos > 0 && <p className="mt-2 rounded-lg bg-info-suave p-2 text-info">{fila.nuevos === 1 ? 'Llegó 1 graduando' : `Llegaron ${fila.nuevos} graduandos`} después del último cambio.</p>}
      </>}
    </div>
    <button type="button" className={cn(falta ? primario : secundario, 'sm:w-full')} aria-label={`${falta ? 'Pedir prendas' : 'Ver pedido'} · ${fila.ceremonia}, ${fila.institucion}`} onClick={abrir}>{falta ? 'Pedir prendas' : 'Ver pedido'}</button>
  </li>;
}

function ListaPedidos({ actorId, elegida, elegir, abrir }) {
  const [filtros, fijar] = useState({ q: '', page: 1 });
  const { formulario } = useFiltrosAutomaticos(({ q = '' }) => fijar({ q, page: 1 }));
  const primera = useAdminTaller(actorId, 'pedidos', contratos.pedidos, { vista: elegida || 'falta', ...filtros }, { placeholderData: antes => antes });
  const conteos = primera.datos?.conteos;
  // * Si ya no falta pedir nada, abre en lo que está en Taller.
  const vista = elegida || 'falta';
  const saltado = useRef(Boolean(elegida));
  useEffect(() => {
    if (saltado.current || !conteos) return;
    saltado.current = true;
    if (conteos.falta === 0 && conteos.taller > 0) elegir('taller');
  }, [conteos, elegir]);
  const { datos } = primera;
  const viejo = primera.isPlaceholderData;
  return <>
    <EncabezadoOperativo nivel={1} titulo="Pedidos de prendas" icono={ClipboardList} ayuda={<AyudaModulo id="pedidos-taller" />} descripcion="Qué prendas lleva cada ceremonia y cómo van." />
    <SelectorVistas etiqueta="Qué ceremonias ver" actual={vista} alElegir={id => { saltado.current = true; fijar({ ...filtros, page: 1 }); elegir(id); }} opciones={[
      { id: 'falta', nombre: 'Falta pedir', icono: TriangleAlert, cantidad: conteos?.falta }, { id: 'taller', nombre: 'En Taller', icono: Scissors, cantidad: conteos?.taller },
      { id: 'sin_prendas', nombre: 'No pidieron prendas', icono: CircleSlash, cantidad: conteos?.sin_prendas },
    ]} />
    <form {...formulario} className="rounded-xl border bg-card p-4">
      <label className={etiqueta} htmlFor="buscar-pedido">Institución o ceremonia
        <input id="buscar-pedido" name="q" type="search" autoComplete="off" placeholder="Busca por nombre" className={control + ' max-w-xl'} />
      </label>
    </form>
    <AvisoConsulta consulta={primera} />
    {datos && !viejo && (datos.data.length === 0 ? <Vacio>{filtros.q ? 'No hay ceremonias con ese nombre aquí.' : VACIOS[vista]}</Vacio>
      : <ul className="divide-y rounded-xl border bg-card">{datos.data.map(fila => <Fila key={fila.ceremonia_id} fila={fila} vista={vista} abrir={() => abrir(fila.ceremonia_id)} />)}</ul>)}
    {datos && !viejo && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={datos.meta.total ? (datos.meta.current_page - 1) * 5 + 1 : null}
      hasta={datos.meta.total ? (datos.meta.current_page - 1) * 5 + datos.data.length : null} etiqueta="Páginas de pedidos" cambiar={page => fijar({ ...filtros, page })} />}
  </>;
}

/** Pedidos de prendas: el listado y, al abrir una ceremonia, su pedido. Los dos viven en la dirección. */
export default function PedidosAdminTaller({ actorId, irABodega }) {
  const [parametros, fijarParametros] = useSearchParams();
  const ceremonia = /^[1-9]\d*$/.test(parametros.get('ceremonia') ?? '') ? parametros.get('ceremonia') : null;
  const vista = ['falta', 'taller', 'sin_prendas'].includes(parametros.get('vista') ?? '') ? parametros.get('vista') : '';
  const cambiar = (cambios, opciones) => {
    const nuevos = new URLSearchParams(parametros);
    for (const [clave, valor] of Object.entries(cambios)) if (valor) nuevos.set(clave, String(valor)); else nuevos.delete(clave);
    fijarParametros(nuevos, opciones);
  };
  const marco = useRef(null);
  useEffect(() => { if (ceremonia) window.scrollTo(0, 0); marco.current?.querySelector('[data-titulo-operativo]')?.focus({ preventScroll: true }); }, [ceremonia]);
  return <section ref={marco} className="space-y-4">
    {ceremonia ? <PedirPrendas key={ceremonia} actorId={actorId} ceremoniaId={ceremonia} volver={destino => cambiar({ ceremonia: '', ...(destino ? { vista: destino } : {}) })} irABodega={irABodega} />
      : <ListaPedidos actorId={actorId} elegida={vista} elegir={id => cambiar({ vista: id }, { replace: true })} abrir={id => cambiar({ ceremonia: id })} />}
  </section>;
}
