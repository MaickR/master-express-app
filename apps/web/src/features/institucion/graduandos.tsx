import { useState } from 'react';
import { ArrowRightLeft, CalendarDays, Download, FileUp, FileWarning, GraduationCap, Pencil, UserMinus, UserPlus, Users } from 'lucide-react';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { descargarGraduandos } from './descargas';
import { fechaLarga, horaCorta } from './fechas';
import { mensajeInstitucion } from './peticiones-http';
import { Aviso, AyudaModulo, Boton, CampoLista, EstadoConsulta, SelectorVistas, Vacio } from './piezas';
import { Filtros, useConsulta, type Portal } from './portal-comun';
import { agrupacion, graduandos, type Inscrito } from './portal-contrato';
import { AgregarGraduando, CorregirGraduando, MoverGraduando, QuitarGraduando, type CeremoniaAbierta } from './un-graduando';

export function Graduandos({ portal }: { portal: Portal }) {
  return <>
    <EncabezadoOperativo nivel={1} titulo="Graduandos" icono={Users} referencia={portal.titulo} ayuda={<AyudaModulo id="graduandos-institucion" />} descripcion="Quiénes están en el listado de tus ceremonias." />
    <ListaGraduandos portal={portal} />
  </>;
}

type QueHacer = 'corregir' | 'mover' | 'quitar';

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
  // * Con pocas ceremonias se eligen arriba, sin abrir los filtros.
  const enPestanas = elegida && elegida.ceremonias.length > 1 && elegida.ceremonias.length < 4 ? elegida.ceremonias : [];
  const [haciendo, hacer] = useState<{ que: 'agregar' } | { que: QueHacer; inscrito: Inscrito } | null>(null);
  const [descarga, avisarDescarga] = useState<{ ocupada: boolean; error: string }>({ ocupada: false, error: '' });
  // * Laravel solo trae aquí graduaciones de hoy en adelante, que son las que admiten cambios.
  const proximas = filtros.momento === 'realizadas' ? [] : datos?.graduaciones ?? [];
  const todas: CeremoniaAbierta[] = proximas.flatMap(fila => fila.ceremonias.map(ceremonia => ({ ...ceremonia, fecha: fila.fecha, sede: fila.sede })));
  const abiertas = filtros.evento_id ? todas.filter(fila => proximas.some(una => String(una.id) === filtros.evento_id && una.ceremonias.some(suya => suya.id === fila.id))) : todas;

  async function descargar() {
    avisarDescarga({ ocupada: true, error: '' });
    try {
      await descargarGraduandos(portal, filtros);
      avisarDescarga({ ocupada: false, error: '' });
    } catch (error) { avisarDescarga({ ocupada: false, error: mensajeInstitucion(error) }); }
  }

  return <>
    {(abiertas.length > 0 || Boolean(vigentes?.total)) && <div className="acciones">
      {abiertas.length > 0 && <>
        <Boton variante={evento && vigentes?.total ? 'outline' : 'default'} icono={FileUp} onClick={() => actualizar({ subir: filtros.ceremonia_id || (abiertas.length === 1 ? abiertas[0].id : 'elegir') })}>Subir el listado</Boton>
        <Boton variante="outline" icono={UserPlus} onClick={() => hacer({ que: 'agregar' })}>Agregar graduando</Boton>
      </>}
      {Boolean(vigentes?.total) && <Boton variante="outline" icono={Download} disabled={descarga.ocupada} onClick={() => void descargar()}>{descarga.ocupada ? 'Preparando…' : 'Descargar'}</Boton>}
    </div>}
    {datos && !abiertas.length && filtros.momento !== 'realizadas' && (evento
      ? <Aviso tono="info">Esta graduación ya pasó o se canceló. Su listado queda como está y no recibe cambios.</Aviso>
      : <Vacio icono={CalendarDays} titulo="Todavía no puedes subir el listado">
        <p>«Subir el listado» y «Agregar graduando» aparecen cuando Master Express aprueba una graduación.</p>
        <Boton onClick={() => portal.ir({ seccion: 'graduaciones', vista: 'revision' })}>Ver las que están en revisión</Boton>
      </Vacio>)}
    {descarga.error && <Aviso>{descarga.error}</Aviso>}
    <div className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:p-4">
      <SelectorVistas etiqueta="Ver graduandos" actual={filtros.pendiente || (enPestanas.length ? filtros.ceremonia_id : '')} alElegir={id => actualizar({ pagina: '', ...(id === 'documento' ? { pendiente: id } : { pendiente: '', ...(enPestanas.length ? { ceremonia: id } : {}) }) })} opciones={[
        { id: '', nombre: 'Todos', icono: Users, cantidad: filtros.ceremonia_id ? undefined : vigentes?.conteos.todos }, ...enPestanas.map(fila => ({ id: String(fila.id), nombre: fila.nombre, icono: GraduationCap, cantidad: filtros.ceremonia_id === String(fila.id) ? vigentes?.conteos.todos : undefined })), { id: 'documento', nombre: 'Falta documento', icono: FileWarning, cantidad: vigentes?.conteos.sin_documento },
      ]} />
      <Filtros etiqueta="Buscar graduandos" buscar="Buscar por nombre" indicacion="Busca por nombre" valorBuscar={filtros.buscar} aplicados={aplicados} alCambiar={nuevos => actualizar({
        buscar: nuevos.buscar, programa: nuevos.programa, pagina: '',
        // * Una ceremonia pertenece a su graduación: al cambiarla, la anterior ya no aplica.
        ceremonia: (nuevos.evento ?? '') === valor('evento') || evento ? nuevos.ceremonia ?? (enPestanas.length ? filtros.ceremonia_id : '') : '', ...(evento ? {} : { evento: nuevos.evento, momento: nuevos.momento }),
      })}>
        {(!evento || ((elegida?.ceremonias.length ?? 0) > 1 && !enPestanas.length) || (datos?.programas.length ?? 0) > 1) && <>
          {!evento && <CampoLista etiqueta="Cuándo" name="momento" defaultValue={filtros.momento}><option value="">Graduaciones que vienen</option><option value="realizadas">Graduaciones realizadas</option></CampoLista>}
          {!evento && datos && datos.graduaciones.length > 1 && <CampoLista etiqueta="Graduación" name="evento" defaultValue={filtros.evento_id}><option value="">Todas</option>
            {datos.graduaciones.map(fila => <option key={fila.id} value={fila.id}>{[fechaLarga(fila.fecha), fila.sede].filter(Boolean).join(' · ')}</option>)}</CampoLista>}
          {elegida && elegida.ceremonias.length > 1 && !enPestanas.length && <CampoLista key={'ceremonia' + elegida.id} etiqueta="Ceremonia" name="ceremonia" defaultValue={filtros.ceremonia_id}><option value="">Todas</option>
            {elegida.ceremonias.map(fila => <option key={fila.id} value={fila.id}>{[fila.nombre, horaCorta(fila.hora)].filter(Boolean).join(' · ')}</option>)}</CampoLista>}
          {datos && datos.programas.length > 1 && <CampoLista etiqueta={agrupa.nombre} name="programa" defaultValue={filtros.programa}><option value="">{agrupa.plural}</option>
            {datos.programas.map(programa => <option key={programa}>{programa}</option>)}</CampoLista>}
        </>}
      </Filtros>
    </div>
    <EstadoConsulta consulta={consulta} cargando="Buscando graduandos…" />
    {vigentes && !vigentes.data.length && <Vacio icono={Users} titulo={filtrado ? 'Ningún graduando con ese filtro' : 'Todavía no hay graduandos en el listado'} />}
    {vigentes && vigentes.data.length > 0 && <ul className="aparece grid gap-3 lg:grid-cols-2">{vigentes.data.map(fila => <FilaGraduando key={fila.id} fila={fila} conCeremonia={!filtros.ceremonia_id} conFecha={!evento && !filtros.evento_id && (datos?.graduaciones.length ?? 0) > 1}
      alHacer={fila.editable ? que => hacer({ que, inscrito: fila }) : undefined} puedeMover={todas.some(una => una.id !== fila.ceremonia.id)} />)}</ul>}
    {vigentes && <Paginador pagina={vigentes.current_page} ultima={vigentes.last_page} total={vigentes.total} desde={vigentes.from} hasta={vigentes.to} ocupado={consulta.isFetching} cambiar={pagina => actualizar({ pagina: pagina > 1 ? pagina : '' })} />}
    {haciendo?.que === 'agregar' && <AgregarGraduando portal={portal} ceremonias={abiertas} elegida={filtros.ceremonia_id} programas={datos?.programas ?? []} cerrar={() => hacer(null)} />}
    {haciendo?.que === 'corregir' && <CorregirGraduando portal={portal} inscrito={haciendo.inscrito} programas={datos?.programas ?? []} cerrar={() => hacer(null)} />}
    {haciendo?.que === 'mover' && <MoverGraduando portal={portal} inscrito={haciendo.inscrito} destinos={todas.filter(una => una.id !== haciendo.inscrito.ceremonia.id)} cerrar={() => hacer(null)} />}
    {haciendo?.que === 'quitar' && <QuitarGraduando portal={portal} inscrito={haciendo.inscrito} cerrar={() => hacer(null)} />}
  </>;
}

function FilaGraduando({ fila, conCeremonia, conFecha, alHacer, puedeMover }: { fila: Inscrito; conCeremonia: boolean; conFecha: boolean; alHacer?: (que: QueHacer) => void; puedeMover: boolean }) {
  return <li className="grid grid-cols-[auto_minmax(0,1fr)] content-between items-center gap-3 rounded-xl border border-border bg-card p-4">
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
    {alHacer && <div className="col-span-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <Boton ancho variante="outline" icono={Pencil} aria-label={(fila.documento ? 'Corregir a ' : 'Completar a ') + fila.nombre} onClick={() => alHacer('corregir')}>{fila.documento ? 'Corregir' : 'Completar'}</Boton>
      {puedeMover && <Boton ancho variante="outline" className="order-last col-span-2 sm:order-none sm:col-span-1" icono={ArrowRightLeft} aria-label={'Mover de ceremonia a ' + fila.nombre} onClick={() => alHacer('mover')}>Mover de ceremonia</Boton>}
      <Boton ancho variante="outline" className={puedeMover ? undefined : 'sm:col-span-2'} icono={UserMinus} aria-label={'Quitar a ' + fila.nombre} onClick={() => alHacer('quitar')}>Quitar</Boton>
    </div>}
  </li>;
}
