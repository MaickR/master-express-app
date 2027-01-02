import { useId, useRef, useState } from 'react';
import { ArrowLeft, CalendarDays, CalendarCheck, PackageCheck, Scissors, Users } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { enLista, nombrePrenda, tallaEnFrase } from './armar-pedido';
import { esquemas, paginaDe } from './bodega-piezas';
import { Urgencia, Vacio } from './cliente-pedidos';
import { datosAutorizados, useTaller } from './cliente-taller';
import { Recuperacion, useOperacion } from './escritura-taller';
import { cuandoEs, Hecho, TarjetaDeCeremonia } from './listas-taller';
import { AvisoConsulta, Barra, control, etiqueta, primario, primarioTarjeta, secundario } from './piezas-taller';
import { comoVa, porPrenda, queSigue, textoAviso } from './tareas-taller';

const POR_PAGINA = 5;
const plano = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CO');
const reja = 'grid gap-3 md:grid-cols-2 xl:grid-cols-3';

/** Las que tienen prendas pedidas. Buscar aparece cuando hay más de una página. */
export function Proximas({ consulta, ceremonias, verCeremonia, titulo, submenu }) {
  const base = useId();
  const [q, buscar] = useState('');
  const todas = ceremonias?.filter(una => una.situacion !== 'pasada') ?? [];
  const filas = todas.filter(una => plano(una.institucion + ' ' + una.ceremonia).includes(plano(q.trim())));
  const { visibles, ...paginas } = usePaginas(filas, POR_PAGINA);
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Próximas ceremonias" icono={CalendarDays} ayuda={<AyudaModulo id="proximas-taller" />} descripcion="Qué necesita cada una y qué le falta." />
    {submenu}
    <AvisoConsulta consulta={consulta} />
    {todas.length > POR_PAGINA && <label className={etiqueta + ' max-w-md'} htmlFor={base}>Institución
      <input id={base} type="search" autoComplete="off" placeholder="Busca por nombre" className={control} value={q} onChange={evento => { buscar(evento.target.value); paginas.cambiar(1); }} /></label>}
    {ceremonias && filas.length === 0 && <Vacio>{q ? 'No hay ceremonias con ese nombre.' : 'No hay ceremonias con prendas pedidas. Cuando Administración pida prendas, aparecen aquí.'}</Vacio>}
    <div className={reja}>{visibles.map(una => <TarjetaDeCeremonia key={una.ceremonia_id} ceremonia={una} abrir={verCeremonia} className={primarioTarjeta} />)}</div>
    {filas.length > POR_PAGINA && <Paginador {...paginas} etiqueta="Páginas de ceremonias" />}
  </>;
}

export function Pasadas({ actorId, verCeremonia, titulo, submenu }) {
  const [pagina, cambiar] = useState(1);
  const consulta = useTaller(actorId, 'tablero', { vista: 'pasadas', page: pagina }, esquemas.tablero);
  const datos = datosAutorizados(consulta);
  const rango = datos?.meta && paginaDe({ ...datos.meta, per_page: POR_PAGINA });
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Ceremonias pasadas" icono={CalendarCheck} ayuda={<AyudaModulo id="pasadas-taller" />} descripcion="Las que ya se hicieron y lo que falta por volver." />
    {submenu}
    <AvisoConsulta consulta={consulta} />
    {datos?.data.length === 0 && <Vacio>Todavía no hay ceremonias pasadas con prendas.</Vacio>}
    <div className={reja}>{datos?.data.map(una => <TarjetaDeCeremonia key={una.ceremonia_id} ceremonia={una} abrir={verCeremonia} className={primarioTarjeta} />)}</div>
    {rango && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} {...rango} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias pasadas" cambiar={cambiar} />}
  </>;
}

// ---------------------------------------------------------------- Una ceremonia

const momento = { fecha: fechaColombiana, hora: valor => valor ? horaColombiana(valor) : 'sin hora', lugar: valor => valor || 'sin lugar' };

/** Qué cambió desde la última vez que Taller lo miró. «Entendido» lo da por visto si todavía no lo está. */
function QueCambio({ actorId, ceremonia, aviso, yaVisto }) {
  const operacion = useOperacion(actorId, 'ceremonia-' + ceremonia.ceremonia_id, 'visto', 'Ver un pedido');
  const { titulo, detalle } = textoAviso(aviso);
  const antes = aviso.antes ? ['fecha', 'hora', 'lugar'].filter(campo => aviso.cambios.includes(campo)) : [];
  return <div className="grid gap-3 rounded-xl bg-info-suave p-4 text-base text-info">
    <div><p className="aviso-linea font-semibold">{titulo}</p>{detalle && <p>{detalle}</p>}
      {antes.map(campo => <p key={campo}>Antes era {campo === 'hora' ? 'a las ' : campo === 'lugar' ? 'en ' : 'el '}{momento[campo](aviso.antes[campo])}. Ahora es {campo === 'hora' ? 'a las ' : campo === 'lugar' ? 'en ' : 'el '}{momento[campo](ceremonia[campo])}.</p>)}</div>
    {!yaVisto && !operacion.incierta && <button type="button" className={secundario + ' bg-card text-foreground sm:justify-self-start'} disabled={operacion.ocupada}
      onClick={() => operacion.guardar(`pedidos/${ceremonia.ceremonia_id}/visto`, { visto: aviso.visto }, { contexto: ceremonia.institucion, detalle: 'Ya no sale como nuevo.' })}>{operacion.ocupada ? 'Guardando…' : 'Entendido'}</button>}
    <Recuperacion escritura={operacion} />
  </div>;
}

const BOTONES = { hacer: 'Anotar terminadas', falta: 'Resolver', entregar: 'Entregar', recibir: 'Recibir' };

function FilaDePrenda({ prenda, ceremonia, abrir }) {
  const { texto, lleva, de } = comoVa(prenda, ceremonia.situacion);
  const sigue = queSigue(prenda, ceremonia.situacion);
  const tallas = prenda.tallas.filter(una => una.talla);
  return <li className="grid items-center gap-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_13rem]">
    <div className="min-w-0"><h3 className="text-lg font-semibold">{prenda.nombre}</h3>
      <p className="text-muted-foreground">{tallas.length ? enLista(tallas.map(una => `${una.pedidas} de ${tallaEnFrase(una.talla)}`)) : prenda.pedidas === 1 ? '1 pedida' : `${prenda.pedidas} pedidas`}</p></div>
    <div className="grid gap-1.5"><strong>{texto}</strong><Barra listas={lleva} total={de} /></div>
    {BOTONES[sigue] ? <button type="button" className={(sigue === 'entregar' ? secundario : primario) + ' sm:w-full'} aria-label={`${BOTONES[sigue]}: ${prenda.nombre}`}
      onClick={() => abrir({ tipo: sigue, ceremonia, familia: prenda.familia })}>{BOTONES[sigue]}</button>
      : sigue === 'esperar' ? <p>Todavía no están en la bodega: esperan a que vuelvan otras.</p> : prenda.salieron > 0 ? <Hecho>Terminado</Hecho> : null}
  </li>;
}

const ESTADOS = { entregada: ['exito', 'entregada'], terminada: ['exito', 'terminada'], por_hacer: ['aviso', 'falta hacer'], guardada: ['info', 'guardada'], por_entregar: ['neutro', 'por entregar'] };
const FILTROS = [['todos', 'Todos', Users], ['por_hacer', 'Falta hacer', Scissors], ['por_entregar', 'Falta entregar', PackageCheck]];
const NADIE = { todos: 'Todavía no hay graduandos con prendas.', por_hacer: 'Nadie tiene prendas por hacer.', por_entregar: 'Nadie tiene prendas por entregar.' };

/** Quién lleva qué, de diez en diez. Solo nombre y grupo. */
function Graduandos({ actorId, ceremoniaId }) {
  const [filtro, fijar] = useState({ ver: 'todos', page: 1 });
  const consulta = useTaller(actorId, 'pedidos/' + ceremoniaId, { ver: filtro.ver === 'todos' ? '' : filtro.ver, page: filtro.page === 1 ? '' : filtro.page }, esquemas.pedido);
  // * Mientras llega otra página se deja la anterior: la pantalla no salta.
  const ultimos = useRef(null);
  const datos = datosAutorizados(consulta) ?? (consulta.isPending ? ultimos.current : null);
  ultimos.current = datos;
  if (!datos) return <AvisoConsulta consulta={consulta} />;
  const { graduandos: { conteos, data, meta }, sin_nombre: sinNombre, ceremonia } = datos;
  if (conteos.todos === 0) return <Vacio>{sinNombre > 0 ? 'Este pedido se hizo por cantidad. Todavía no hay nombres.' : NADIE.todos}</Vacio>;
  return <>
    {ceremonia.situacion === 'proxima' && <SelectorVistas etiqueta="Qué graduandos ver" actual={filtro.ver} alElegir={ver => fijar({ ver, page: 1 })}
      opciones={FILTROS.filter(([id]) => id !== 'por_hacer' || ceremonia.prendas.some(una => una.hace)).map(([id, nombre, icono]) => ({ id, nombre, icono, cantidad: conteos[id] }))} />}
    {sinNombre > 0 && <p className="text-base text-muted-foreground">{sinNombre === 1 ? 'Además hay 1 prenda pedida sin nombre.' : `Además hay ${sinNombre} prendas pedidas sin nombre.`}</p>}
    {data.length === 0 ? <Vacio>{NADIE[filtro.ver]}</Vacio> : <div className="rounded-xl border bg-card text-base">
      <ul className="divide-y">{data.map(persona => <li key={persona.registro_id} className="grid items-center gap-2 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="min-w-0"><h3 className="font-semibold">{persona.nombre}</h3>{persona.grupo && <p className="text-muted-foreground">{persona.grupo}</p>}</div>
        <ul className="flex flex-wrap gap-2">{persona.prendas.map(una => <li key={una.renglon_id}><EstadoOperativo frase tono={ESTADOS[una.estado][0]}>{una.cantidad > 1 && una.cantidad + ' de '}{nombrePrenda(una)}: {ESTADOS[una.estado][1]}</EstadoOperativo></li>)}</ul>
      </li>)}</ul>
      {meta.last_page > 1 && <div className="border-t p-4"><Paginador pagina={meta.current_page} ultima={meta.last_page} total={meta.total} {...paginaDe(meta)} ocupado={consulta.isFetching} etiqueta="Páginas de graduandos" cambiar={page => fijar({ ...filtro, page })} /></div>}
    </div>}
  </>;
}

export function FichaDeCeremonia({ actorId, ceremoniaId, avisoVisto, abrir, volver, titulo }) {
  const consulta = useTaller(actorId, 'pedidos/' + ceremoniaId, { ver: '', page: '' }, esquemas.pedido);
  const ceremonia = datosAutorizados(consulta)?.ceremonia;
  const prendas = ceremonia ? porPrenda(ceremonia) : [];
  const proxima = ceremonia?.situacion === 'proxima';
  // * Si ninguna prenda ofrece «Entregar» pero ya hay algunas, se pueden entregar las que hay.
  const parciales = proxima && prendas.some(una => una.entregables > 0) && !prendas.some(una => queSigue(una, 'proxima') === 'entregar');
  const aviso = ceremonia?.aviso ?? avisoVisto;
  return <>
    <button type="button" className={secundario + ' sm:justify-self-start'} onClick={() => volver(ceremonia?.situacion)}><ArrowLeft aria-hidden="true" />Volver a Ceremonias</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={ceremonia?.institucion ?? 'Ceremonia'} icono={CalendarDays} ayuda={<AyudaModulo id="ficha-taller" />}
      descripcion={ceremonia ? `${fechaColombiana(ceremonia.fecha)} · ${cuandoEs(ceremonia)}` : 'Qué prendas lleva.'} />
    <AvisoConsulta consulta={consulta} noExiste="Esta ceremonia ya no está o tu cuenta no puede verla. Vuelve a Ceremonias." />
    {ceremonia && <>
      {aviso && <QueCambio key={aviso.visto} actorId={actorId} ceremonia={ceremonia} aviso={aviso} yaVisto={!ceremonia.aviso} />}
      {ceremonia.situacion === 'cancelada' && !aviso?.cambios.includes('cancelada') && <p className="rounded-xl bg-aviso-suave p-4 text-base text-aviso">Esta ceremonia está cancelada. No hay que hacer ni entregar nada. Lo prestado sí se recibe.</p>}
      <div className="flex flex-wrap items-center gap-3"><h2 className="font-heading text-xl font-semibold">{proxima ? 'Qué falta para esta ceremonia' : 'Las prendas de esta ceremonia'}</h2>{proxima && <Urgencia valor={ceremonia.urgencia} />}</div>
      {proxima && prendas.some(una => una.pendientes > 0) && <p className="text-base">Todo debe estar listo el <strong>{fechaColombiana(ceremonia.lista_para)}</strong>.</p>}
      {prendas.length === 0 ? <Vacio>Ya no se pide ninguna prenda para esta ceremonia.</Vacio>
        : <ul className="divide-y rounded-xl border bg-card text-base">{prendas.map(una => <FilaDePrenda key={una.familia} prenda={una} ceremonia={ceremonia} abrir={abrir} />)}</ul>}
      {parciales && <button type="button" className={secundario + ' sm:justify-self-start'} onClick={() => abrir({ tipo: 'entregar', ceremonia })}><PackageCheck aria-hidden="true" />Entregar las que ya hay</button>}
      {prendas.length > 0 && <><h2 className="font-heading text-xl font-semibold">Graduandos</h2><Graduandos actorId={actorId} ceremoniaId={ceremoniaId} /></>}
    </>}
  </>;
}
