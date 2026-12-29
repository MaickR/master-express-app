import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Ban, CalendarCheck, CalendarDays, CalendarX2, ChevronLeft, History, Hourglass, Info, Pencil, Plus, Users } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { cuantasCeremonias, fechaLarga, horaCorta, hoyEnColombia } from './fechas';
import { ConfirmarListado } from './confirmar-listado';
import { ListaGraduandos } from './graduandos';
import { dondeYCuando } from './inicio';
import { ComoQueda } from './pedido';
import { enviar, useEnvio } from './peticiones-http';
import { AccionesEnvio, Avance, Aviso, AyudaModulo, Boton, Campo, CampoCantidad, CampoFecha, CampoHora, CampoLista, CampoTexto, Dialogo, EstadoConsulta, SelectorVistas, Vacio } from './piezas';
import { Filtros, Tarjeta, useConsulta, useRefrescar, type Portal } from './portal-comun';
import { agrupacion, estadosGraduacion, graduacion as contratoGraduacion, graduaciones, solicitudes, type DetalleGraduacion, type Movimiento } from './portal-contrato';
import { serviciosDistintos } from './servicios-distintos';
import { estadoDe, nombresServicios, respuestaSolicitud, type DetalleSolicitud } from './solicitudes-contrato';

const vistas = [
  { id: 'proximas', nombre: 'Próximas', icono: CalendarDays }, { id: 'revision', nombre: 'En revisión', icono: Hourglass },
  { id: 'realizadas', nombre: 'Realizadas', icono: CalendarCheck }, { id: 'canceladas', nombre: 'Canceladas', icono: CalendarX2 },
];

export function Graduaciones({ portal }: { portal: Portal }) {
  const { valor, actualizar } = portal;
  if (valor('graduacion')) return <FichaGraduacion portal={portal} id={valor('graduacion')} />;
  const vista = vistas.some(opcion => opcion.id === valor('vista')) ? valor('vista') : 'proximas';
  return <>
    <EncabezadoOperativo nivel={1} titulo="Graduaciones" icono={CalendarDays} referencia={portal.titulo} ayuda={<AyudaModulo id="graduaciones-institucion" />} descripcion="Las que vienen, las que pediste y las que ya pasaron."
      acciones={<Boton icono={Plus} onClick={() => actualizar({ pedir: 'nueva' })}>Pedir una graduación</Boton>} />
    <Listado portal={portal} vista={vista} />
  </>;
}

function Listado({ portal, vista }: { portal: Portal; vista: string }) {
  const { valor, actualizar, institucion } = portal;
  const enRevision = vista === 'revision';
  const filtros = { buscar: valor('buscar'), sede_id: valor('sede'), anio: valor('anio') };
  const programadas = useConsulta(portal, '/graduaciones', graduaciones, { vista: enRevision ? 'proximas' : vista, ...filtros, page: enRevision ? 1 : valor('pagina') });
  const pedidas = useConsulta(portal, '/solicitudes', solicitudes, { vista: 'abiertas', tipo: 'graduacion', page: enRevision ? valor('pagina') : 1 });
  const conteos = { ...programadas.vigentes?.conteos, revision: pedidas.vigentes?.conteos.abiertas } as Record<string, number | undefined>;
  const anios = programadas.datos?.anios ?? [];
  const aplicados = [filtros.sede_id, filtros.anio].filter(Boolean).length;
  const { consulta, vigentes } = enRevision ? pedidas : programadas;
  return <>
    <div className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:p-4">
      <SelectorVistas etiqueta="Ver graduaciones" actual={vista} alElegir={id => actualizar({ vista: id === 'proximas' ? '' : id, pagina: '' })} opciones={vistas.map(opcion => ({ ...opcion, cantidad: conteos[opcion.id] }))} />
      {!enRevision && <Filtros etiqueta="Buscar graduaciones" buscar="Buscar por lugar o programa" indicacion="Busca por lugar o programa" valorBuscar={filtros.buscar} aplicados={aplicados}
        alCambiar={({ buscar, sede, anio }) => actualizar({ buscar, sede, anio, pagina: '' })}>
        {(institucion.sedes.length > 1 || anios.length > 1) && <>
          {institucion.sedes.length > 1 && <CampoLista etiqueta="Sede" name="sede" defaultValue={filtros.sede_id}><option value="">Todas las sedes</option>{institucion.sedes.map(sede => <option key={sede.id} value={sede.id}>{sede.nombre}</option>)}</CampoLista>}
          {anios.length > 1 && <CampoLista etiqueta="Año" name="anio" defaultValue={filtros.anio}><option value="">Todos los años</option>{anios.map(anio => <option key={anio}>{anio}</option>)}</CampoLista>}
        </>}
      </Filtros>}
    </div>
    <EstadoConsulta consulta={consulta} cargando="Buscando graduaciones…" />
    {vigentes && !vigentes.data.length && <Vacio icono={CalendarDays} titulo={filtros.buscar || aplicados ? 'Ninguna graduación con ese filtro' : { proximas: 'No tienes graduaciones próximas', revision: 'No tienes graduaciones en revisión', realizadas: 'Todavía no hay graduaciones realizadas', canceladas: 'No hay graduaciones canceladas' }[vista] ?? ''}>
      {vista === 'proximas' && Boolean(conteos.revision) && <Boton variante="outline" onClick={() => actualizar({ vista: 'revision' })}>Ver las que están en revisión</Boton>}
    </Vacio>}
    <ul key={vista} className="aparece grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {!enRevision && programadas.vigentes?.data.map(fila => {
        const estado = estadosGraduacion[fila.estado];
        return <TarjetaGraduacion key={fila.id} estado={estado} esquina={fila.sede} titulo={fechaLarga(fila.fecha)} detalle={dondeYCuando(fila)} accion={fila.estado === 'finalizado' ? 'Ver resumen' : 'Ver graduación'} abrir={() => portal.ir({ seccion: 'graduaciones', graduacion: fila.id })}>
          <Avance hay={fila.inscritos} esperados={fila.esperados} etiqueta="en el listado" />
        </TarjetaGraduacion>;
      })}
      {enRevision && pedidas.vigentes?.data.map(fila => {
        const borrador = fila.estado === 'borrador';
        return <TarjetaGraduacion key={fila.id} estado={estadoDe(fila)} esquina={borrador ? 'Sin enviar' : 'Solicitud ' + fila.numero} titulo={fechaLarga(fila.fecha) || 'Sin fecha todavía'}
          detalle={`${fila.lugar || 'Lugar por definir'}. ${cuantasCeremonias(fila.ceremonias)}.`} accion={borrador ? 'Seguir y enviar' : fila.estado === 'falta_dato' ? 'Responder' : 'Ver solicitud'}
          abrir={() => borrador ? actualizar({ pedir: fila.id }) : portal.ir({ seccion: 'solicitudes', solicitud: fila.id })}>
          <p className="text-base text-muted-foreground">{borrador ? 'Todavía no la has enviado' : fila.estado === 'falta_dato' ? 'Master Express espera tu respuesta' : 'Esperando respuesta de Master Express'}</p>
        </TarjetaGraduacion>;
      })}
    </ul>
    {vigentes && <Paginador pagina={vigentes.current_page} ultima={vigentes.last_page} total={vigentes.total} desde={vigentes.from} hasta={vigentes.to} ocupado={consulta.isFetching} cambiar={pagina => actualizar({ pagina: pagina > 1 ? pagina : '' })} />}
  </>;
}

type Estado = { nombre: string; tono: 'neutro' | 'exito' | 'aviso' | 'error' | 'info' };
function TarjetaGraduacion({ estado, esquina, titulo, detalle, accion, abrir, children }: { estado: Estado; esquina: string | null; titulo: string; detalle: string; accion: string; abrir: () => void; children: ReactNode }) {
  return <li className="grid content-between gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="grid gap-3">
      <EncabezadoTarjeta estado={esquina && <span className="text-sm text-muted-foreground">{esquina}</span>}><EstadoOperativo tono={estado.tono}>{estado.nombre}</EstadoOperativo></EncabezadoTarjeta>
      <h3 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{titulo}</h3>
      <p className="text-base [overflow-wrap:anywhere]">{detalle}</p>
      {children}
    </div>
    <Boton ancho aria-label={`${accion}: ${titulo}`} onClick={abrir}>{accion}</Boton>
  </li>;
}

const partes = [{ id: 'informacion', nombre: 'Información', icono: Info }, { id: 'graduandos', nombre: 'Graduandos', icono: Users }, { id: 'movimientos', nombre: 'Movimientos', icono: History }];

function FichaGraduacion({ portal, id }: { portal: Portal; id: string }) {
  const { valor, actualizar, institucion } = portal;
  const [pidiendo, pedir] = useState<'cambio' | 'cancelacion' | null>(null);
  const { consulta, vigentes } = useConsulta(portal, '/graduaciones/' + id, contratoGraduacion);
  const datos = vigentes?.data;
  const parte = partes.some(opcion => opcion.id === valor('parte')) ? valor('parte') : 'informacion';
  const abierta = Boolean(datos);
  const titulo = portal.titulo;
  useEffect(() => { if (abierta) titulo.current?.focus(); }, [abierta, titulo]);
  const abrirSolicitud = (solicitud: number) => portal.ir({ seccion: 'solicitudes', solicitud });
  const agrupa = agrupacion(institucion.tipo);

  return <>
    <Boton variante="ghost" icono={ChevronLeft} className="justify-self-start sm:w-auto" onClick={() => portal.ir({ seccion: 'graduaciones', vista: datos?.estado === 'finalizado' ? 'realizadas' : datos?.estado === 'cancelado' ? 'canceladas' : '' })}>Graduaciones</Boton>
    <EstadoConsulta consulta={consulta} cargando="Abriendo la graduación…" />
    {datos && <>
      <EncabezadoOperativo nivel={1} titulo={fechaLarga(datos.fecha)} referencia={titulo} icono={CalendarDays}
        descripcion={[datos.sede, datos.lugar ?? 'Lugar por definir', datos.origen === 'institucion' ? 'La pidió tu institución' : 'Creada por Master Express'].filter(Boolean).join(' · ')}
        acciones={<EstadoOperativo tono={estadosGraduacion[datos.estado].tono}>{estadosGraduacion[datos.estado].nombre}</EstadoOperativo>} />
      <SelectorVistas etiqueta="Partes de la graduación" modo="vista" opciones={partes} actual={parte} alElegir={nueva => portal.ir({ seccion: 'graduaciones', graduacion: id, parte: nueva === 'informacion' ? '' : nueva })} />
      <div key={parte} className="aparece grid gap-4">
        {parte === 'informacion' && <>
          {datos.cambio_abierto && <div className="grid gap-3 rounded-xl bg-info-suave p-4 text-info sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <p className="text-base font-medium">{datos.cambio_abierto.tipo === 'cancelacion' ? 'Pediste cancelarla' : 'Hay un cambio en revisión'}. La graduación sigue igual hasta que Master Express responda.</p>
            <Boton variante="outline" className="text-foreground" onClick={() => abrirSolicitud(datos.cambio_abierto?.id ?? 0)}>Ver solicitud {datos.cambio_abierto.numero}</Boton>
          </div>}
          <ul className="grid gap-4 md:grid-cols-2">{datos.ceremonias.map(ceremonia => <li key={ceremonia.id}><Tarjeta titulo={ceremonia.nombre} className="h-full">
            <p className="text-base">{horaCorta(ceremonia.hora) || 'Hora por definir'}{ceremonia.lugar && ceremonia.lugar !== datos.lugar && ' · ' + ceremonia.lugar}</p>
            <p className="text-base text-muted-foreground">{agrupa.nombre}: {ceremonia.programas_previstos ?? (ceremonia.programas.join(', ') || 'por definir')}</p>
            {serviciosDistintos(ceremonia, datos) && <p className="text-base">Necesita algo distinto: <strong>{nombresServicios(ceremonia.servicios, ceremonia.servicio_otro) || 'ningún servicio'}</strong></p>}
            <Avance hay={ceremonia.inscritos} esperados={ceremonia.esperados} etiqueta="en el listado" />
          </Tarjeta></li>)}</ul>
          {datos.servicios && <Tarjeta titulo="Servicios"><p className="text-base">{datos.ceremonias.length > 1 ? 'Para el día: ' : ''}<strong>{nombresServicios(datos.servicios, datos.servicio_otro) || 'No se pidió ninguno'}</strong></p></Tarjeta>}
          {datos.estado === 'proximo' && !datos.cambio_abierto && <div className="acciones">
            <Boton variante="outline" icono={Pencil} onClick={() => pedir('cambio')}>Pedir un cambio</Boton>
            {institucion.nivel === 'principal' && <Boton variante="outline" icono={Ban} onClick={() => pedir('cancelacion')}>Pedir cancelación</Boton>}
          </div>}
        </>}
        {parte === 'graduandos' && <><ConfirmarListado portal={portal} graduacion={datos} /><ListaGraduandos portal={portal} evento={id} /></>}
        {parte === 'movimientos' && <Movimientos filas={datos.movimientos} abrir={abrirSolicitud} />}
      </div>
      {pidiendo && <PedirCambio portal={portal} graduacion={datos} tipo={pidiendo} cerrar={() => pedir(null)} alEnviar={solicitud => { pedir(null); actualizar({}); avisar.exito(`Enviamos tu solicitud para ${pidiendo === 'cancelacion' ? 'cancelar' : 'cambiar'} la graduación del ${fechaLarga(datos.fecha)}.`, `Es la número ${solicitud.numero}. Te respondemos aquí y a tu correo. Mientras tanto, la graduación sigue igual.`); }} />}
    </>}
  </>;
}

const acciones: Record<string, string> = {
  creada: 'creó la graduación', pedida: 'pidió la graduación', cambiada: 'cambió la graduación', cancelada: 'canceló la graduación', unida: 'unió la solicitud con esta graduación',
  cambio_pedida: 'pidió un cambio', cancelacion_pedida: 'pidió cancelarla', solicitud_retirada: 'retiró su solicitud', aprobada: 'aprobó lo pedido', no_aprobada: 'no aprobó lo pedido',
};
const personas = (cuantas: number) => cuantas === 1 ? 'un graduando' : `${cuantas} graduandos`;
function queHizo({ accion, cantidad, ceremonia }: Movimiento): string {
  const cuantos = personas(cantidad ?? 0);
  switch (accion) {
    case 'listado_agregado': return `agregó ${cuantos} a ${ceremonia}`;
    case 'listado_corregido': return `corrigió ${cuantos} de ${ceremonia}`;
    case 'listado_movido': return `movió ${cuantos} a ${ceremonia}`;
    case 'listado_quitado': return `quitó ${cuantos} de ${ceremonia}`;
    case 'listado_confirmado': return `confirmó el listado con ${cuantos}`;
    default: return acciones[accion] ?? 'hizo un cambio';
  }
}

function Movimientos({ filas, abrir }: { filas: readonly Movimiento[]; abrir: (id: number) => void }) {
  return <ol className="grid gap-3">{filas.map(fila => <li key={fila.id} className="grid gap-3 rounded-xl border border-border bg-card p-4">
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <p className="text-base"><strong>{fila.quien}</strong> {queHizo(fila)}<span className="block text-sm text-muted-foreground">{fechaColombiana(fila.fecha)}</span></p>
      {fila.peticion && <Boton variante="outline" onClick={() => abrir(fila.peticion?.id ?? 0)}>Ver solicitud {fila.peticion.numero}</Boton>}
    </div>
    {fila.detalle.length > 0 && <ComoQueda cambios={fila.detalle} titulos={['Antes', 'Después']} />}
  </li>)}</ol>;
}

/** Solo viaja lo que cambió. Pedir la cancelación o un cambio no toca la graduación. */
function PedirCambio({ portal, graduacion, tipo, cerrar, alEnviar }: { portal: Portal; graduacion: DetalleGraduacion; tipo: 'cambio' | 'cancelacion'; cerrar: () => void; alEnviar: (solicitud: DetalleSolicitud) => void }) {
  const refrescar = useRefrescar(portal);
  // * La consulta sigue viva detrás: el formulario conserva la graduación que la persona estaba leyendo.
  const [base] = useState(graduacion);
  const [fecha, fijarFecha] = useState(base.fecha);
  const [lugar, fijarLugar] = useState(base.lugar ?? '');
  const [ceremonias, fijarCeremonias] = useState(base.ceremonias.map(fila => ({ id: fila.id, nombre: fila.nombre, hora: fila.hora ?? '', cuantos: String(fila.esperados ?? ''), programas: fila.programas_previstos ?? '' })));
  const [mensaje, escribir] = useState('');
  const [faltas, marcar] = useState<Record<string, string>>({});
  const envio = useEnvio<{ data: DetalleSolicitud }>();
  const agrupa = agrupacion(portal.institucion.tipo);
  const cancelar = tipo === 'cancelacion';
  const editar = (indice: number, campo: 'hora' | 'cuantos' | 'programas', dato: string) => fijarCeremonias(filas => filas.map((fila, posicion) => posicion === indice ? { ...fila, [campo]: dato } : fila));

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    const datos: Record<string, unknown> = { evento_id: base.id };
    const vacios: Record<string, string> = {};
    if (!cancelar) {
      datos.evento_revision = base.revision;
      if (fecha !== base.fecha) { if (fecha < hoyEnColombia()) vacios.fecha = 'Elige hoy o una fecha futura.'; else datos.fecha = fecha; }
      if (lugar.trim() && lugar.trim() !== base.lugar) datos.lugar = lugar.trim();
      const cambiadas = ceremonias.flatMap((fila, indice) => {
        const previa = base.ceremonias[indice];
        const cambio = {
          ...(fila.hora && fila.hora !== previa.hora ? { hora: fila.hora } : {}), ...(fila.cuantos && Number(fila.cuantos) !== previa.esperados ? { graduandos_previstos: Number(fila.cuantos) } : {}),
          ...(fila.programas.trim() && fila.programas.trim() !== previa.programas_previstos ? { programas_previstos: fila.programas.trim() } : {}),
        };
        return Object.keys(cambio).length ? [{ id: fila.id, ...cambio }] : [];
      });
      if (cambiadas.length) datos.ceremonias = cambiadas;
      if (!Object.keys(vacios).length && Object.keys(datos).length === 2 && mensaje.trim().length < 5) vacios.mensaje = 'Cambia algún dato o cuéntanos qué necesitas.';
    } else if (mensaje.trim().length < 5) vacios.mensaje = 'Escribe por qué la cancelan.';
    marcar(vacios);
    if (Object.keys(vacios).length) return;
    if (mensaje.trim()) datos.mensaje = mensaje.trim();
    void envio.enviar({ tipo, datos }, cuerpo => enviar(portal.ruta + '/solicitudes', cuerpo, respuestaSolicitud, ['datos.fecha', 'datos.lugar', 'datos.mensaje']), respuesta => { void refrescar(); alEnviar(respuesta.data); });
  }
  const error = (campo: string) => faltas[campo] ?? envio.errores['datos.' + campo];

  return <Dialogo abierto amplio={!cancelar} cerrar={cerrar} bloqueado={envio.ocupado} titulo={cancelar ? 'Pedir cancelación' : 'Pedir un cambio'} descripcion="La graduación sigue igual hasta que Master Express responda.">
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      <fieldset disabled={envio.ocupado || envio.incierto} className="grid min-w-0 gap-5">
        {!cancelar && <>
          <p className="text-base text-muted-foreground">Cambia solo lo que necesitas. Lo demás queda como está.</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <CampoFecha etiqueta="Fecha" valor={base.fecha} min={hoyEnColombia()} alCambiar={fijarFecha} error={error('fecha')} />
            <Campo etiqueta="Lugar" indicacion="Escribe el lugar" maxLength={255} value={lugar} onChange={evento => fijarLugar(evento.target.value)} error={error('lugar')} />
          </div>
          {ceremonias.map((fila, indice) => <fieldset key={fila.id} className="grid min-w-0 gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
            <legend className="px-1 text-base font-semibold">{fila.nombre}</legend>
            <CampoHora etiqueta="Hora" valor={fila.hora} alCambiar={hora => editar(indice, 'hora', hora)} />
            <CampoCantidad etiqueta="Cuántos graduandos" maximo={5000} value={fila.cuantos} alCambiar={cuantos => editar(indice, 'cuantos', cuantos)} />
            <Campo className="sm:col-span-2" etiqueta={agrupa.nombre} indicacion={agrupa.indicacion} maxLength={255} value={fila.programas} onChange={evento => editar(indice, 'programas', evento.target.value)} />
          </fieldset>)}
        </>}
        <CampoTexto etiqueta={cancelar ? '¿Por qué la cancelan?' : 'Cuéntanos qué necesitas'} opcional={!cancelar} maxLength={1000} value={mensaje} onChange={evento => { escribir(evento.target.value); marcar({}); }} error={error('mensaje')}
          indicacion={cancelar ? 'Escribe el motivo' : 'Escribe qué necesitas'} />
        {cancelar && graduacion.inscritos > 0 && <Aviso tono="aviso">Hay {graduacion.inscritos} graduandos en el listado. Master Express revisa lo que ya está en marcha antes de responder.</Aviso>}
      </fieldset>
      <AccionesEnvio envio={envio} accion="Enviar solicitud" ocupadoTexto="Enviando…" cancelar={cerrar} textoCancelar={cancelar ? 'Volver' : 'Cancelar'} peligro={cancelar} />
    </form>
  </Dialogo>;
}
