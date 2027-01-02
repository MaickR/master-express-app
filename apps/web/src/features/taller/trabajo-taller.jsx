import { CircleCheck, PackageCheck, Scissors, Undo2 } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { enLista, hoyEnBogota, nombrePrenda } from './armar-pedido';
import { Urgencia, Vacio } from './cliente-pedidos';
import { deQuien, FilasDeTareas, Hecho } from './listas-taller';
import { AvisoConsulta, Barra, Plegable, primario, secundario } from './piezas-taller';
import { contar, porPrenda } from './tareas-taller';

/** «Faltan 12 estolas azules para 2 ceremonias.» */
function cuantasFaltan(tareas) {
  const total = tareas.reduce((suma, { prenda }) => suma + prenda.faltan, 0);
  const nombres = new Set(tareas.map(({ prenda }) => prenda.nombre));
  const ceremonias = new Set(tareas.map(({ ceremonia }) => ceremonia.ceremonia_id)).size;
  return `${total === 1 ? 'Falta' : 'Faltan'} ${nombres.size === 1 ? contar(total, tareas[0].prenda.nombre) : `${total} prendas`} para ${ceremonias === 1 ? '1 ceremonia' : `${ceremonias} ceremonias`}.`;
}

/** Lo que se hace en Taller. Las mismas filas que «Por hacer» en Inicio, con cuántas van y cuántas hay que hacer por día. */
export function Produccion({ terminadas, consulta, ceremonias, tareas, abrir, titulo, submenu }) {
  const hechas = (ceremonias ?? []).filter(una => una.situacion === 'proxima').flatMap(ceremonia => ceremonia.prendas.filter(prenda => prenda.hace && prenda.faltan === 0)
    .map(prenda => ({ clave: 'lista-' + prenda.renglon_id, ceremonia, prenda })));
  const filas = terminadas ? hechas : tareas?.hacer ?? [];
  const { visibles, ...paginas } = usePaginas(filas, 5);
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={terminadas ? 'Prendas terminadas' : 'Prendas por hacer'} icono={terminadas ? CircleCheck : Scissors} ayuda={<AyudaModulo id={terminadas ? 'terminadas-taller' : 'por-hacer-taller'} />}
      descripcion={terminadas ? 'Las que ya están hechas para una ceremonia próxima.' : !tareas ? 'Lo que hay que hacer en Taller.' : filas.length ? cuantasFaltan(filas) : 'No falta ninguna prenda.'} />
    {submenu}
    <AvisoConsulta consulta={consulta} />
    {tareas && filas.length === 0 && <Vacio>{terminadas ? 'Todavía no hay prendas terminadas.' : 'No hay nada por hacer. Cuando Administración pida prendas, aparecen aquí.'}</Vacio>}
    {filas.length > 0 && <section aria-label={terminadas ? 'Prendas terminadas' : 'Prendas por hacer'} className="rounded-xl border bg-card text-base">
      <ul className="divide-y">{visibles.map(({ clave, ceremonia, prenda }) => <li key={clave} className="grid items-center gap-3 p-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_13rem]">
        <div className="grid min-w-0 gap-1"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="text-lg font-semibold">{nombrePrenda(prenda)}</h3>{terminadas ? <Hecho>Terminadas</Hecho> : <Urgencia valor={ceremonia.urgencia} />}</div>
          <p className="text-muted-foreground">{deQuien(ceremonia)}</p></div>
        <div className="grid gap-1.5"><strong>{prenda.listas} de {prenda.pedidas} {prenda.pedidas === 1 ? 'terminada' : 'terminadas'}</strong><Barra listas={prenda.listas} total={prenda.pedidas} />
          {!terminadas && <p>{ceremonia.lista_para < hoyEnBogota() ? `Debían estar listas el ${fechaColombiana(ceremonia.lista_para)}.`
            : ceremonia.lista_para === hoyEnBogota() ? 'Tienen que estar listas hoy.'
            : `Haciendo ${prenda.por_dia} por día están listas el ${fechaColombiana(ceremonia.lista_para)}.`}</p>}
          {terminadas && prenda.salieron > 0 && <p>{prenda.salieron === prenda.pedidas ? 'Ya se entregaron todas.' : `Ya se entregaron ${prenda.salieron}.`}</p>}</div>
        {!terminadas ? <button type="button" className={primario + ' sm:w-full'} aria-label={`Anotar terminadas: ${nombrePrenda(prenda)}, ${ceremonia.institucion}`} onClick={() => abrir({ tipo: 'hacer', ceremonia, renglon: prenda.renglon_id })}>Anotar terminadas</button>
          : prenda.salieron < prenda.pedidas && <button type="button" className={secundario + ' sm:w-full'} aria-label={`Corregir terminadas: ${nombrePrenda(prenda)}, ${ceremonia.institucion}`} onClick={() => abrir({ tipo: 'corregir', ceremonia, renglon: prenda.renglon_id })}>Corregir</button>}
      </li>)}</ul>
      {filas.length > 5 && <div className="border-t p-4"><Paginador {...paginas} etiqueta="Páginas de producción" /></div>}
    </section>}
  </>;
}

/** Lo que sale y lo que vuelve. */
export function Entregas({ actorId, recibir, consulta, ceremonias, tareas, abrir, titulo, submenu }) {
  const listas = new Set(tareas?.entregar.map(({ ceremonia }) => ceremonia.ceremonia_id));
  const incompletas = (ceremonias ?? []).filter(una => una.situacion === 'proxima' && !listas.has(una.ceremonia_id)).map(ceremonia => ({ ceremonia, hay: porPrenda(ceremonia).filter(una => una.entregables > 0) })).filter(({ hay }) => hay.length > 0);
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={recibir ? 'Por recibir' : 'Por entregar'} icono={recibir ? Undo2 : PackageCheck} ayuda={<AyudaModulo id={recibir ? 'por-recibir-taller' : 'por-entregar-taller'} />}
      descripcion={recibir ? 'Prendas prestadas que tienen que volver.' : 'Lo que ya está listo para salir.'} />
    {submenu}
    <AvisoConsulta consulta={consulta} />
    {tareas && <FilasDeTareas key={String(recibir)} actorId={actorId} tareas={recibir ? tareas.recibir : tareas.entregar} abrir={abrir} etiqueta={recibir ? 'Por recibir' : 'Por entregar'} vacio={recibir ? 'No falta nada por recibir.' : 'No hay nada listo para entregar.'} />}
    {!recibir && incompletas.length > 0 && <Plegable titulo={incompletas.length === 1 ? 'Hay 1 ceremonia incompleta' : `Hay ${incompletas.length} ceremonias incompletas`}>
      <ul className="divide-y text-base">{incompletas.map(({ ceremonia, hay }) => <li key={ceremonia.ceremonia_id} className="grid items-center gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0"><p className="font-semibold">Ya hay {enLista(hay.map(una => `${una.entregables} de ${contar(una.pendientes, una.nombre)}`))}</p><p className="text-muted-foreground">{deQuien(ceremonia)}</p></div>
        <button type="button" className={secundario} aria-label={`Entregar las que hay: ${ceremonia.institucion}`} onClick={() => abrir({ tipo: 'entregar', ceremonia })}>Entregar las que hay</button></li>)}</ul></Plegable>}
  </>;
}
