import { Factory } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { nombrePrenda } from './armar-pedido';
import { contratos, Terminadas, Urgencia, useAdminTaller, Vacio } from './cliente-pedidos';
import { AvisoConsulta, Barra, secundario } from './piezas-taller';

function ritmo(prenda, tarde) {
  if (prenda.faltan === 0) return 'No falta ninguna.';
  if (tarde) return `Ya debían estar listas. ${prenda.faltan === 1 ? 'Falta 1' : `Faltan ${prenda.faltan}`}.`;
  return `Haciendo ${prenda.por_dia} por día se llega a tiempo.`;
}

/** El mismo avance que ve Taller, solo para mirar. */
export default function ProduccionAdminTaller({ actorId, verPedido }) {
  const consulta = useAdminTaller(actorId, 'tablero', contratos.tablero);
  const filas = (consulta.datos?.data ?? []).flatMap(ceremonia => ceremonia.prendas.filter(prenda => prenda.hace)
    .map(prenda => ({ ceremonia, prenda, tarde: ceremonia.dias < 2, clave: ceremonia.ceremonia_id + '-' + prenda.articulo_id })));
  const { visibles, ...paginas } = usePaginas(filas, 5);
  return <section className="space-y-4">
    <EncabezadoOperativo nivel={1} titulo="Producción" icono={Factory} ayuda={<AyudaModulo id="produccion-admin-taller" />} descripcion="El mismo avance que ve Taller." />
    <AvisoConsulta consulta={consulta} />
    {consulta.datos && filas.length === 0 && <Vacio>No hay prendas por hacer. Cuando pidas prendas que hace Taller, aquí verás cómo van.</Vacio>}
    {visibles.length > 0 && <ul className="divide-y rounded-xl border bg-card text-base">{visibles.map(({ ceremonia, prenda, tarde, clave }) => <li key={clave} className="grid items-center gap-x-6 gap-y-3 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_11rem]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><h2 className="min-w-0 font-heading text-lg font-semibold">{nombrePrenda(prenda)}</h2>
          {prenda.faltan > 0 ? <Urgencia valor={ceremonia.urgencia} /> : <Terminadas />}</div>
        <p>{ceremonia.institucion}, {ceremonia.ceremonia}</p>
        <p className="text-muted-foreground">Listas para el {fechaColombiana(ceremonia.lista_para)}</p>
      </div>
      <div className="grid min-w-0 gap-2">
        <strong>{prenda.listas} de {prenda.pedidas} {prenda.pedidas === 1 ? 'terminada' : 'terminadas'}</strong>
        <Barra listas={prenda.listas} total={prenda.pedidas} />
        <p className={tarde && prenda.faltan > 0 ? 'text-error' : 'text-muted-foreground'}>{ritmo(prenda, tarde)}</p>
      </div>
      <button type="button" className={secundario + ' sm:w-full'} aria-label={`Ver pedido · ${ceremonia.ceremonia}, ${ceremonia.institucion}`} onClick={() => verPedido(ceremonia.ceremonia_id)}>Ver pedido</button>
    </li>)}</ul>}
    {filas.length > 0 && <Paginador {...paginas} etiqueta="Páginas de producción" />}
  </section>;
}
