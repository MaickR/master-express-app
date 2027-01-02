import { Home, PackageCheck, Scissors, TriangleAlert, Undo2 } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Metrica } from '@/shared/components/metrica';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { hoyEnBogota } from './armar-pedido';
import { Vacio } from './cliente-pedidos';
import { FilasDeTareas, TarjetaDeCeremonia } from './listas-taller';
import { AvisoConsulta, secundario, secundarioTarjeta } from './piezas-taller';
import { porPrenda } from './tareas-taller';

const LISTAS = [['hacer', 'Por hacer', Scissors], ['entregar', 'Por entregar', PackageCheck], ['recibir', 'Por recibir', Undo2], ['revisar', 'Por revisar', TriangleAlert]];

/** Lo que hay que hacer hoy. Si nadie ha elegido, abre la primera lista que tenga algo. */
export function Inicio({ actorId, nombre, consulta, ceremonias, tareas, lista, elegir, abrir, verCeremonia, titulo }) {
  const actual = LISTAS.some(([id]) => id === lista) ? lista : LISTAS.find(([id]) => tareas?.[id].length)?.[0] ?? 'hacer';
  const avisos = tareas?.revisar.filter(tarea => tarea.tipo === 'aviso').length ?? 0;
  const proximas = ceremonias?.filter(una => una.situacion === 'proxima' && porPrenda(una).some(prenda => prenda.pendientes > 0)).slice(0, 3) ?? [];
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={nombre ? `Hola, ${nombre}` : 'Hola'} icono={Home} ayuda={<AyudaModulo id="inicio-taller" />} descripcion={`Hoy es ${fechaColombiana(hoyEnBogota())}.`} />
    <AvisoConsulta consulta={consulta} />
    {tareas && <>
      {avisos > 0 && actual !== 'revisar' && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-info-suave p-4 text-base text-info">
        <span className="aviso-linea">{avisos === 1 ? 'Hay un pedido nuevo o con cambios.' : `Hay ${avisos} pedidos nuevos o con cambios.`}</span>
        <button type="button" className={secundario + ' bg-card text-foreground'} onClick={() => elegir('revisar')}>{avisos === 1 ? 'Verlo' : 'Verlos'}</button></div>}
      <h2 className="font-heading text-xl font-semibold">Lo que tienes que hacer</h2>
      <div role="group" aria-label="Qué quieres ver" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {LISTAS.map(([id, texto, Icono]) => <Metrica key={id} etiqueta={texto} icono={Icono} valor={tareas[id].length} seleccionada={id === actual} alAbrir={() => elegir(id)} />)}</div>
      <FilasDeTareas key={actual} actorId={actorId} tareas={tareas[actual]} abrir={abrir} etiqueta={LISTAS.find(([id]) => id === actual)[1]} vacio="No tienes nada pendiente aquí." />
      <h2 className="font-heading text-xl font-semibold">Próximo a entregar</h2>
      {proximas.length === 0 ? <Vacio>No hay ceremonias próximas con prendas por entregar.</Vacio>
        : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{proximas.map(una => <TarjetaDeCeremonia key={una.ceremonia_id} ceremonia={una} abrir={verCeremonia} className={secundarioTarjeta} />)}</div>}
    </>}
  </>;
}
