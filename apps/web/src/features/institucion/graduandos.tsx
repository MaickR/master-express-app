import { FileWarning, Users } from 'lucide-react';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { fechaLarga, horaCorta } from './fechas';
import { AyudaModulo, CampoLista, EstadoConsulta, SelectorVistas, Vacio } from './piezas';
import { Filtros, useConsulta, type Portal } from './portal-comun';
import { agrupacion, graduandos, type Inscrito } from './portal-contrato';

export function Graduandos({ portal }: { portal: Portal }) {
  return <>
    <EncabezadoOperativo nivel={1} titulo="Graduandos" icono={Users} referencia={portal.titulo} ayuda={<AyudaModulo id="graduandos-institucion" />} descripcion="Quiénes están en el listado de tus ceremonias." />
    <ListaGraduandos portal={portal} />
  </>;
}

/** El mismo listado en su sección y dentro de una graduación. */
export function ListaGraduandos({ portal, evento }: { portal: Portal; evento?: string }) {
  const { valor, actualizar, institucion } = portal;
  const filtros = {
    momento: evento ? '' : valor('momento'), evento_id: evento ?? valor('evento'), ceremonia_id: valor('ceremonia'),
    programa: valor('programa'), pendiente: valor('pendiente'), buscar: valor('buscar'),
  };
  const { consulta, datos, vigentes } = useConsulta(portal, '/graduandos', graduandos, { ...filtros, page: valor('pagina') });
  const agrupa = agrupacion(institucion.tipo);
  const elegida = datos?.graduaciones.find(fila => String(fila.id) === filtros.evento_id) ?? (datos?.graduaciones.length === 1 ? datos.graduaciones[0] : undefined);
  const aplicados = [filtros.momento, !evento && filtros.evento_id, filtros.ceremonia_id, filtros.programa].filter(Boolean).length;
  const filtrado = aplicados > 0 || Boolean(filtros.buscar || filtros.pendiente);

  return <>
    <div className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:p-4">
      <SelectorVistas etiqueta="Ver graduandos" actual={filtros.pendiente} alElegir={pendiente => actualizar({ pendiente, pagina: '' })} opciones={[
        { id: '', nombre: 'Todos', icono: Users, cantidad: vigentes?.conteos.todos }, { id: 'documento', nombre: 'Falta documento', icono: FileWarning, cantidad: vigentes?.conteos.sin_documento },
      ]} />
      <Filtros etiqueta="Buscar graduandos" buscar="Buscar por nombre" ejemplo="Valentina Ruiz" valorBuscar={filtros.buscar} aplicados={aplicados} alCambiar={nuevos => actualizar({
        buscar: nuevos.buscar, programa: nuevos.programa, pagina: '',
        // * Una ceremonia pertenece a su graduación: al cambiarla, la anterior ya no aplica.
        ceremonia: (nuevos.evento ?? '') === valor('evento') || evento ? nuevos.ceremonia : '', ...(evento ? {} : { evento: nuevos.evento, momento: nuevos.momento }),
      })}>
        {(!evento || (elegida?.ceremonias.length ?? 0) > 1 || (datos?.programas.length ?? 0) > 1) && <>
          {!evento && <CampoLista etiqueta="Cuándo" name="momento" defaultValue={filtros.momento}><option value="">Graduaciones que vienen</option><option value="realizadas">Graduaciones realizadas</option></CampoLista>}
          {!evento && datos && datos.graduaciones.length > 1 && <CampoLista etiqueta="Graduación" name="evento" defaultValue={filtros.evento_id}><option value="">Todas</option>
            {datos.graduaciones.map(fila => <option key={fila.id} value={fila.id}>{[fechaLarga(fila.fecha), fila.sede].filter(Boolean).join(' · ')}</option>)}</CampoLista>}
          {elegida && elegida.ceremonias.length > 1 && <CampoLista key={'ceremonia' + elegida.id} etiqueta="Ceremonia" name="ceremonia" defaultValue={filtros.ceremonia_id}><option value="">Todas</option>
            {elegida.ceremonias.map(fila => <option key={fila.id} value={fila.id}>{[fila.nombre, horaCorta(fila.hora)].filter(Boolean).join(' · ')}</option>)}</CampoLista>}
          {datos && datos.programas.length > 1 && <CampoLista etiqueta={agrupa.nombre} name="programa" defaultValue={filtros.programa}><option value="">{agrupa.plural}</option>
            {datos.programas.map(programa => <option key={programa}>{programa}</option>)}</CampoLista>}
        </>}
      </Filtros>
    </div>
    <EstadoConsulta consulta={consulta} cargando="Buscando graduandos…" />
    {vigentes && !vigentes.data.length && <Vacio icono={Users} titulo={filtrado ? 'Ningún graduando con ese filtro' : 'Todavía no hay graduandos en el listado'} />}
    {vigentes && vigentes.data.length > 0 && <ul className="aparece grid gap-3 lg:grid-cols-2">{vigentes.data.map(fila => <FilaGraduando key={fila.id} fila={fila} conCeremonia={!filtros.ceremonia_id} conFecha={!evento && !filtros.evento_id && (datos?.graduaciones.length ?? 0) > 1} />)}</ul>}
    {vigentes && <Paginador pagina={vigentes.current_page} ultima={vigentes.last_page} total={vigentes.total} desde={vigentes.from} hasta={vigentes.to} ocupado={consulta.isFetching} cambiar={pagina => actualizar({ pagina: pagina > 1 ? pagina : '' })} />}
  </>;
}

function FilaGraduando({ fila, conCeremonia, conFecha }: { fila: Inscrito; conCeremonia: boolean; conFecha: boolean }) {
  return <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border border-border bg-card p-4">
    <AvatarIniciales nombre={fila.nombre} />
    <div className="grid min-w-0 gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 text-base font-semibold [overflow-wrap:anywhere]">{fila.nombre}</h3>
        <EstadoOperativo tono={fila.documento ? 'exito' : 'aviso'}>{fila.documento ? 'Listo' : 'Falta documento'}</EstadoOperativo>
      </div>
      <p className="text-base text-muted-foreground">{[fila.programa, fila.documento ? 'Documento •••• ' + fila.documento.terminacion : 'Sin documento'].filter(Boolean).join(' · ')}</p>
      {(conCeremonia || conFecha) && <p className="text-sm text-muted-foreground">{[conCeremonia && fila.ceremonia.nombre, conFecha && fechaLarga(fila.evento.fecha)].filter(Boolean).join(' · ')}</p>}
      {fila.agregado_por === 'master_express' && <p className="text-sm text-muted-foreground">Agregado por Master Express</p>}
    </div>
  </li>;
}
