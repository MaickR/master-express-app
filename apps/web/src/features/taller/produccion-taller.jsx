import { AlertTriangle, Factory, Shirt } from 'lucide-react';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo, GrupoEtiquetas } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { datosAutorizados, useTaller } from './cliente-taller';
import { filtrosConCantidad } from './filtros-produccion';
import { accionDe, avance, AvisoConsulta, Barra, CifrasPrendas, comoSale, control, nombreArticulo, primario, primarioTarjeta, secundario } from './piezas-taller';
import { useRegreso } from './regreso-taller';

/** Situación de un trabajo en una palabra. La comparte la supervisión de Administración. */
export function SituacionTrabajo({ trabajo }) {
  const { pendientes, confirmadas } = trabajo.saldos;
  if (trabajo.situacion === 'cancelada') return <EstadoOperativo tono="error">Ceremonia cancelada</EstadoOperativo>;
  if (trabajo.situacion === 'realizada') return <EstadoOperativo>Ya pasó</EstadoOperativo>;
  if (trabajo.de_bodega) return <EstadoOperativo>Sale de la bodega</EstadoOperativo>;
  return <EstadoOperativo tono={pendientes > 0 ? 'info' : 'exito'}>{pendientes > 0 ? `${pendientes === 1 ? 'Falta' : 'Faltan'} ${pendientes} de ${confirmadas}` : 'Todo terminado'}</EstadoOperativo>;
}

export function AvisosTrabajo({ trabajo }) {
  const vigente = trabajo.situacion === 'vigente';
  const pendiente = vigente && trabajo.saldos.pendientes > 0;
  return <GrupoEtiquetas className="mt-4">
    {pendiente && trabajo.plazo_estado === 'vencido' && <EstadoOperativo tono="aviso">Ya pasó la fecha</EstadoOperativo>}
    {pendiente && trabajo.estimacion.riesgo_jornadas > 0 && <EstadoOperativo tono="aviso">Puede no alcanzar el tiempo</EstadoOperativo>}
    {vigente && trabajo.cambios.length > 0 && <EstadoOperativo tono="aviso">Algo cambió</EstadoOperativo>}
    {pendiente && trabajo.estimacion.estado !== 'calculada' && <EstadoOperativo>Falta calcular el tiempo</EstadoOperativo>}
  </GrupoEtiquetas>;
}

export function ColaProduccion({ actorId, filtros, alAbrir, alFiltrar, alPaginar, alVerPrendas, titulo, volvioDe }) {
  const consulta = useTaller(actorId, 'produccion', filtros, true);
  const datos = datosAutorizados(consulta);
  const opciones = filtrosConCantidad(datos?.conteos);
  const elegido = opciones.find(({ id }) => id === (filtros.vista || '')) ?? opciones[0];
  useRegreso(volvioDe && 'abrir-trabajo-' + volvioDe, Boolean(datos));
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Producción" icono={Factory} ayuda={<AyudaModulo id="produccion-taller" />}
      descripcion="Las prendas que se hacen y, al final, las que ya vienen hechas. Primero lo que falta terminar y es para antes." acciones={<button type="button" className={secundario} onClick={alVerPrendas}><Shirt aria-hidden="true" />Prendas</button>} />
    <CifrasPrendas datos={datos?.prendas} ambito={filtros.q ? `en lo que buscaste («${filtros.q}»)` : 'para tus ceremonias de hoy y las que vienen'} />
    <form className="panel-busqueda" onSubmit={evento => { evento.preventDefault(); alFiltrar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), pagina: '' }); }}>
      <label className="!text-base" htmlFor="buscar-produccion">Institución, ceremonia o prenda
        <input id="buscar-produccion" name="q" type="search" placeholder="Ejemplo: toga, Colegio San José" defaultValue={filtros.q || ''} className={control} autoComplete="off" />
      </label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <div className="grid gap-3">
      <SelectorVistas etiqueta="Qué trabajos ver" opciones={opciones} actual={elegido.id} alElegir={vista => alFiltrar({ vista, pagina: '' })} />
      <p key={elegido.id} role="status" className="aparece text-base text-muted-foreground">{elegido.explica}</p>
    </div>
    <AvisoConsulta consulta={consulta} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4 text-base">No hay trabajos en este grupo.</p>}
    <div key={elegido.id + datos?.current_page} className="aparece grid gap-3 lg:grid-cols-2">{datos?.data.map(trabajo => {
      const prisa = trabajo.situacion === 'vigente' && trabajo.saldos.pendientes > 0 && (trabajo.estimacion.riesgo_jornadas > 0 || trabajo.plazo_estado === 'vencido');
      const accion = accionDe(trabajo);
      return <article key={trabajo.id} className={'flex flex-col rounded-xl border bg-card p-4 text-base ' + (prisa ? 'border-aviso' : '')}>
        <EncabezadoTarjeta estado={<SituacionTrabajo trabajo={trabajo} />}>
          <h2 className="font-heading text-xl font-semibold">{nombreArticulo(trabajo)}</h2>
          {trabajo.articulo && <p className="text-muted-foreground">{trabajo.finalidad}</p>}
        </EncabezadoTarjeta>
        <p className="mt-2 break-words">{trabajo.ceremonia} · {trabajo.institucion}</p>
        <p className="mt-1 font-semibold">{trabajo.plazo ? `Para el ${fechaColombiana(trabajo.plazo)}` : `La ceremonia es el ${fechaColombiana(trabajo.fecha_ceremonia)}`}</p>
        {trabajo.de_bodega ? <p className="mt-3">Se {trabajo.saldos.confirmadas === 1 ? 'necesita' : 'necesitan'} {trabajo.saldos.confirmadas}. {comoSale(trabajo)}</p> : <div className="mt-3 grid gap-2">
          <Barra listas={trabajo.saldos.listas} total={trabajo.saldos.confirmadas ?? 0} />
          <p>{avance(trabajo.saldos)}</p>
        </div>}
        <AvisosTrabajo trabajo={trabajo} />
        {trabajo.avisos.map(aviso => <p key={aviso.id} className="mt-3 flex items-start gap-2"><AlertTriangle className="mt-1 size-4 shrink-0" aria-hidden="true" />Falta material: {aviso.texto}</p>)}
        <div className="mt-auto pt-4"><button type="button" id={'abrir-trabajo-' + trabajo.id} className={primarioTarjeta} aria-label={accion + ' · ' + trabajo.finalidad + ' · ' + trabajo.ceremonia} onClick={() => alAbrir(trabajo.id)}>{accion}</button></div>
      </article>;
    })}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de producción" cambiar={alPaginar} />}
  </>;
}
