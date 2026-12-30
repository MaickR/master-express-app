import { useState, type ComponentType, type FormEvent, type ReactNode } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CalendarCheck, CheckCheck, ChevronLeft, CircleHelp, Hourglass, Inbox, Link2, MessagesSquare, ThumbsDown, UserSearch } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import type { ErrorSesion } from '@/features/acceso/cliente-sesion';
import SolicitudesInstitucionales from '@/features/paneles/SolicitudesInstitucionales.jsx';
import TrabajoDeEventoJs from '@/features/taller/trabajo-de-evento';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { ListadosPorRevisar } from './admin-listados';
import { fechaLarga, hoyEnColombia, lasHoras } from './fechas';
import { Conversacion, Pedido } from './pedido';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from './peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, Campo, CampoCantidad, CampoFecha, CampoHora, CampoLista, CampoTexto, control, Dialogo, EstadoConsulta, SelectorVistas, Vacio } from './piezas';
import { serviciosDistintos } from './servicios-distintos';
import { bandeja, estadoDe, nombresServicios, respondePorCorreo, solicitudPorDecidir, tiposSolicitud, type SolicitudPorDecidir } from './solicitudes-contrato';

const RUTA = '/api/administracion/peticiones';
const CLAVE = 'peticiones-admin';
const TrabajoDeEvento = TrabajoDeEventoJs as unknown as ComponentType<{ actorId: number; eventoId: number; alCancelar?: boolean }>;
type Navegar = (destino: string, filtro?: string | Record<string, string>) => void;

export default function AdminSolicitudes({ actorId, navegar, inicial }: { actorId: number; navegar: Navegar; inicial?: string }) {
  const [seccion, elegirSeccion] = useState(inicial === 'registros' || inicial === 'listados' ? inicial : 'pedidos');
  const [abierta, abrir] = useState<number | null>(null);
  if (abierta !== null) return <Decidir key={abierta} id={abierta} actorId={actorId} navegar={navegar} volver={() => abrir(null)} />;
  return <section aria-label="Solicitudes de instituciones" className="grid gap-4">
    <EncabezadoOperativo titulo="Solicitudes de instituciones" icono={Inbox} ayuda={<AyudaModulo id="solicitudes" />}
      descripcion="Lo que piden los colegios y las universidades. Nada cambia hasta que lo apruebes." />
    <SelectorVistas etiqueta="Tipo de solicitud" modo="vista" actual={seccion} alElegir={elegirSeccion} opciones={[
      { id: 'pedidos', nombre: 'Graduaciones y cambios', icono: CalendarCheck }, { id: 'listados', nombre: 'Listados por revisar', icono: UserSearch }, { id: 'registros', nombre: 'Registros nuevos', icono: Building2 },
    ]} />
    <div key={seccion} className="aparece">{seccion === 'pedidos' ? <Pedidos actorId={actorId} abrir={abrir} /> : seccion === 'listados' ? <ListadosPorRevisar actorId={actorId} /> : <SolicitudesInstitucionales />}</div>
  </section>;
}

function Pedidos({ actorId, abrir }: { actorId: number; abrir: (id: number) => void }) {
  const [vista, cambiarVista] = useState('por_decidir');
  const [pagina, cambiarPagina] = useState(1);
  const [buscar, cambiarBusqueda] = useState('');
  const { formulario, modificado } = useFiltrosAutomaticos(({ buscar: texto = '' }: Record<string, string>) => { cambiarBusqueda(texto); cambiarPagina(1); });
  const consulta = useQuery({
    queryKey: [CLAVE, actorId, vista, pagina, buscar], queryFn: ({ signal }) => leer(`${RUTA}?${parametros({ vista, buscar, page: pagina })}`, bandeja, signal),
    placeholderData: keepPreviousData, retry: false, refetchInterval: 20000,
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  return <div className="grid gap-4">
    <div className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:p-4">
      <SelectorVistas etiqueta="Estado de las solicitudes" actual={vista} alElegir={id => { cambiarVista(id); cambiarPagina(1); }} opciones={[
        { id: 'por_decidir', nombre: 'Por decidir', icono: Inbox, cantidad: datos?.conteos.por_decidir },
        { id: 'esperando', nombre: 'Esperan un dato', icono: Hourglass, cantidad: datos?.conteos.esperando },
        { id: 'resueltas', nombre: 'Resueltas', icono: CheckCheck, cantidad: datos?.conteos.resueltas },
      ]} />
      <form aria-label="Buscar solicitudes" className="panel-busqueda" {...formulario}>
        <label>Buscar por institución o número<input name="buscar" type="search" maxLength={120} placeholder="Busca por institución o número" className={control} /></label>
        {modificado && <Boton variante="outline" type="reset">Limpiar filtros</Boton>}
      </form>
    </div>
    <EstadoConsulta consulta={consulta} cargando="Buscando solicitudes…" />
    {datos && !datos.data.length && <Vacio icono={Inbox} titulo={modificado ? 'Ninguna solicitud con ese filtro' : vista === 'por_decidir' ? 'Estás al día. No hay nada por decidir.' : 'Todavía no hay solicitudes aquí'} />}
    <ul key={vista} className="aparece grid gap-4 md:grid-cols-2 xl:grid-cols-3">{datos?.data.map(solicitud => {
      const estado = estadoDe(solicitud);
      return <li key={solicitud.id} className="grid content-between gap-4 rounded-xl border border-border bg-card p-4">
        <div className="grid gap-2">
          <EncabezadoTarjeta estado={<span className="text-sm text-muted-foreground">Solicitud {solicitud.numero}</span>}>
            <EstadoOperativo tono={estado.tono}>{solicitud.estado === 'en_revision' ? 'Por decidir' : estado.nombre}</EstadoOperativo>
          </EncabezadoTarjeta>
          <h3 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{tiposSolicitud[solicitud.tipo]}</h3>
          <p className="text-base font-medium">{solicitud.institucion.nombre}{solicitud.sede && ' · ' + solicitud.sede}</p>
          {solicitud.fecha && <p className="text-base">{fechaLarga(solicitud.fecha)}</p>}
          <p className="text-sm text-muted-foreground">Enviada el {fechaColombiana(solicitud.enviada_en)}</p>
        </div>
        <Boton ancho variante={solicitud.estado === 'en_revision' ? 'default' : 'outline'} aria-label={'Revisar solicitud ' + solicitud.numero} onClick={() => abrir(solicitud.id)}>
          {solicitud.estado === 'en_revision' ? 'Revisar' : 'Ver solicitud'}
        </Boton>
      </li>;
    })}</ul>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={cambiarPagina} ocupado={consulta.isFetching} />}
  </div>;
}

const Tarjeta = ({ titulo, children }: { titulo: string; children: ReactNode }) =>
  <section aria-label={titulo} className="grid content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"><h3 className="font-heading text-lg font-semibold">{titulo}</h3>{children}</section>;

const aprobar: Record<string, string> = {
  graduacion: 'Aprobar y programar', cambio: 'Aprobar el cambio', cancelacion: 'Aprobar y cancelar la graduación', correccion: 'Aprobar y corregir',
  consulta: 'Responder', representante: 'Aprobar e invitar', retiro: 'Aprobar y quitar', traslado: 'Aprobar y mover',
};

function Decidir({ id, actorId, navegar, volver }: { id: number; actorId: number; navegar: Navegar; volver: () => void }) {
  const cliente = useQueryClient();
  const [accion, elegir] = useState<'aprobar' | 'preguntar' | 'rechazar' | null>(null);
  const [unir, elegirUnir] = useState<number | null>(null);
  const consulta = useQuery({
    queryKey: [CLAVE, actorId, 'detalle', id], queryFn: ({ signal }) => leer(`${RUTA}/${id}`, solicitudPorDecidir, signal), retry: false,
    // * Con un formulario abierto no se cambia lo que la persona está leyendo; al guardar se comprueba otra vez.
    refetchInterval: accion ? false : 20000, refetchOnWindowFocus: accion ? false : 'always',
  });
  const solicitud = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  function decidida(respuesta: { data: SolicitudPorDecidir }, quePaso: string, queSigue: string) {
    cliente.setQueryData([CLAVE, actorId, 'detalle', id], respuesta);
    for (const clave of [CLAVE, 'eventos', 'instituciones-admin', 'resumen-operativo']) void cliente.invalidateQueries({ queryKey: [clave] });
    elegir(null);
    elegirUnir(null);
    avisar.exito(quePaso, queSigue);
  }
  if (!solicitud) return <div className="grid gap-4"><Boton variante="ghost" icono={ChevronLeft} className="justify-self-start" onClick={volver}>Solicitudes</Boton><EstadoConsulta consulta={consulta} cargando="Abriendo la solicitud…" /></div>;
  const estado = estadoDe(solicitud);
  const abierta = solicitud.estado === 'en_revision' || solicitud.estado === 'falta_dato';
  const cancelada = solicitud.actual?.estado === 'cancelado';

  return <section aria-label={'Solicitud ' + solicitud.numero} className="aparece grid gap-4">
    <Boton variante="ghost" icono={ChevronLeft} className="justify-self-start" onClick={volver}>Solicitudes</Boton>
    <EncabezadoOperativo titulo={tiposSolicitud[solicitud.tipo]} icono={CalendarCheck}
      descripcion={`Solicitud ${solicitud.numero} · ${solicitud.institucion.nombre}${solicitud.institucion.nit ? ' · NIT ' + solicitud.institucion.nit : ''}`} />
    <div className="flex flex-wrap items-center gap-3"><EstadoOperativo tono={estado.tono}>{estado.nombre}</EstadoOperativo>
      <p className="text-base text-muted-foreground">La envió {solicitud.autor.nombre} el {fechaColombiana(solicitud.enviada_en)}</p></div>
    <EstadoConsulta consulta={consulta} cargando="" />
    {abierta && solicitud.cambio_desde_envio && <Aviso tono="aviso">La graduación cambió después de que enviaron esta solicitud. «Como está hoy» muestra lo que había al enviarla; abajo ves cómo está ahora.</Aviso>}

    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Tarjeta titulo="Lo que piden">
        <Pedido tipo={solicitud.tipo} datos={solicitud.datos} antes={solicitud.antes} sede={solicitud.sede} agrupa={solicitud.institucion.tipo === 'colegio' ? 'Grado y grupo' : 'Programa'} />
        <p className="text-sm text-muted-foreground">Contacto de quien la envió: {[solicitud.autor.correo, solicitud.autor.telefono].filter(Boolean).join(' · ')}</p>
      </Tarjeta>
      <div className="grid gap-4">
        {solicitud.actual && solicitud.impacto && <Tarjeta titulo="La graduación hoy">
          <p className="text-base font-semibold">{fechaLarga(solicitud.actual.fecha)}{cancelada && ' · Cancelada'}</p>
          <p className="text-base">{[solicitud.actual.sede, solicitud.actual.lugar ?? 'Sin lugar', lasHoras(solicitud.actual.ceremonias.map(fila => fila.hora))].filter(Boolean).join(' · ')}</p>
          <p className="text-base">Hay <strong>{solicitud.impacto.inscritos}</strong> {solicitud.impacto.inscritos === 1 ? 'graduando inscrito' : 'graduandos inscritos'} y <strong>{solicitud.impacto.ventas}</strong> {solicitud.impacto.ventas === 1 ? 'venta' : 'ventas'}.</p>
          {abierta && solicitud.evento_id && ['cambio', 'cancelacion'].includes(solicitud.tipo) && <TrabajoDeEvento actorId={actorId} eventoId={solicitud.evento_id} alCancelar={solicitud.tipo === 'cancelacion'} />}
          <Boton variante="outline" onClick={() => navegar('eventos', { evento_id: String(solicitud.evento_id) })}>Ver el evento</Boton>
        </Tarjeta>}
        {abierta && ['graduacion', 'cambio'].includes(solicitud.tipo) && <Tarjeta titulo="Ese día ya hay">
          {!solicitud.ese_dia.length && <p className="text-base text-muted-foreground">Nada programado en esas fechas.</p>}
          <ul className="grid gap-3">{solicitud.ese_dia.map(otro => <li key={otro.id} className="grid gap-2 rounded-lg border border-border p-3">
            <p className="text-base"><strong>{otro.institucion}</strong>{otro.misma_institucion && <span className="text-aviso"> · es esta misma institución</span>}
              <span className="block text-muted-foreground">{[fechaLarga(otro.fecha), otro.sede, otro.lugar ?? 'Sin lugar', lasHoras(otro.horas)].filter(Boolean).join(' · ')}</span></p>
            {otro.misma_institucion && solicitud.tipo === 'graduacion' && <Boton variante="outline" icono={Link2} onClick={() => { elegirUnir(otro.id); elegir('aprobar'); }}>Es la misma: unir la solicitud</Boton>}
          </li>)}</ul>
        </Tarjeta>}
        {solicitud.mensajes.length > 0 && <Tarjeta titulo="Conversación"><Conversacion mensajes={solicitud.mensajes} lado="master_express" /></Tarjeta>}
        {!abierta && <Tarjeta titulo={estado.nombre}>
          {solicitud.respuesta && <p className="whitespace-pre-line text-base">{solicitud.respuesta}</p>}
          <p className="text-base text-muted-foreground">{solicitud.decidida_por ? `La decidió ${solicitud.decidida_por} el ` : 'La institución la retiró el '}{fechaColombiana(solicitud.decidida_en)}</p>
        </Tarjeta>}
        {solicitud.aviso === 'fallido' && <Aviso tono="aviso">El correo no salió. La institución ve la respuesta en su portal; si es urgente, llámala.</Aviso>}
      </div>
    </div>

    {abierta && <section aria-label="Qué decides" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <h3 className="font-heading text-lg font-semibold">¿Qué decides?</h3>
      <div className="acciones">
        <Boton icono={CalendarCheck} disabled={cancelada && solicitud.tipo !== 'consulta'} onClick={() => { elegirUnir(null); elegir('aprobar'); }}>{aprobar[solicitud.tipo]}</Boton>
        <Boton variante="outline" icono={CircleHelp} onClick={() => elegir('preguntar')}>Pedir un dato</Boton>
        {solicitud.tipo !== 'consulta' && <Boton variante="outline" icono={ThumbsDown} onClick={() => elegir('rechazar')}>No aprobar</Boton>}
      </div>
    </section>}
    {accion === 'aprobar' && <Aprobar solicitud={solicitud} unirA={unir} cerrar={() => elegir(null)} recargar={() => { elegir(null); void consulta.refetch(); }} alLograr={decidida} />}
    {(accion === 'preguntar' || accion === 'rechazar') && <Escribir accion={accion} solicitud={solicitud} cerrar={() => elegir(null)} alLograr={decidida} />}
  </section>;
}

type AlLograr = (respuesta: { data: SolicitudPorDecidir }, quePaso: string, queSigue: string) => void;

/** Qué pasó y qué sigue, según lo que se aprobó. */
function logrado(tipo: SolicitudPorDecidir['tipo'], unida: boolean): [string, string] {
  switch (tipo) {
    case 'graduacion': return unida ? ['Unimos la solicitud.', 'La institución ya ve la graduación que estaba programada.'] : ['Aprobamos la graduación.', 'Ya está programada para todos. La institución recibe el aviso y puede subir su listado.'];
    case 'cambio': return ['Aprobamos el cambio.', 'La graduación ya quedó con los datos nuevos.'];
    case 'cancelacion': return ['Cancelamos la graduación.', 'La institución recibe el aviso. Las ventas y los pagos se conservan.'];
    case 'correccion': return ['Aprobamos la corrección.', 'Los datos de la institución ya cambiaron.'];
    case 'representante': return ['Aprobamos al representante.', 'Recibe un correo para crear su contraseña.'];
    case 'retiro': return ['Quitamos a la persona del listado.', 'La institución lo ve en su portal.'];
    case 'traslado': return ['Movimos a la persona de ceremonia.', 'La institución lo ve en su portal. Si tenía una venta, revisa en Asignaciones quién la atiende ahora.'];
    case 'consulta': return ['Enviamos tu respuesta.', 'La institución la lee en su portal.'];
  }
}

function Escribir({ accion, solicitud, cerrar, alLograr }: { accion: 'preguntar' | 'rechazar'; solicitud: SolicitudPorDecidir; cerrar: () => void; alLograr: AlLograr }) {
  const [texto, escribir] = useState('');
  const [falta, marcar] = useState('');
  const envio = useEnvio<{ data: SolicitudPorDecidir }>();
  const pregunta = accion === 'preguntar';
  const donde = respondePorCorreo(solicitud.tipo) ? 'en su portal y en su correo' : 'en su portal';
  const campo = pregunta ? 'texto' : 'motivo';
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (texto.trim().length < 5) { marcar(pregunta ? 'Escribe qué dato falta.' : 'Escribe por qué no se aprueba.'); return; }
    void envio.enviar({ [campo]: texto.trim() }, cuerpo => enviar(`${RUTA}/${solicitud.id}/${pregunta ? 'pregunta' : 'rechazo'}`, cuerpo, solicitudPorDecidir, [campo]),
      respuesta => pregunta ? alLograr(respuesta, 'Enviamos tu pregunta.', `La institución la recibe ${donde}. Te avisamos aquí cuando responda.`)
        : alLograr(respuesta, 'La solicitud quedó sin aprobar.', `La institución recibe el motivo ${donde}.`));
  }
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={pregunta ? 'Pedir un dato' : 'No aprobar'}
    descripcion={pregunta ? 'La solicitud sigue abierta mientras responden.' : `La institución lee este mensaje ${donde}.`}>
    <form noValidate className="grid gap-4" onSubmit={guardar}>
      <CampoTexto etiqueta="Escribe el mensaje para la institución" maxLength={1000} value={texto} disabled={envio.ocupado || envio.incierto}
        indicacion={pregunta ? 'Escribe qué dato falta' : 'Escribe por qué no se aprueba'}
        error={falta || envio.errores[campo]} onChange={evento => { escribir(evento.target.value); marcar(''); }} />
      <AccionesEnvio envio={envio} accion={pregunta ? 'Enviar pregunta' : 'No aprobar'} ocupadoTexto="Enviando…" cancelar={cerrar} peligro={!pregunta} />
    </form>
  </Dialogo>;
}

type FilaCeremonia = { id?: number; nombre: string; hora: string; graduandos_previstos: string; programas_previstos: string; responsable: string; distintos?: string };
const filaVacia = (indice: number): FilaCeremonia => ({ nombre: 'Ceremonia ' + (indice + 1), hora: '', graduandos_previstos: '', programas_previstos: '', responsable: '' });

/** El formulario de evento ya lleno con lo pedido, para ajustarlo antes de confirmar. */
function Aprobar({ solicitud, unirA, cerrar, recargar, alLograr }: {
  solicitud: SolicitudPorDecidir; unirA: number | null; cerrar: () => void; recargar: () => void; alLograr: AlLograr;
}) {
  const { tipo, datos, actual } = solicitud;
  const conPrograma = (tipo === 'graduacion' && unirA === null) || tipo === 'cambio';
  // Lo pedido va encima de lo que hay ahora: lo que cambió Administración entretanto no se pierde.
  const pedido = (campo: string, ceremonia: number | null | undefined, ahora: string | number | null | undefined) =>
    datos.cambios?.find(cambio => cambio.campo === campo && cambio.ceremonia_id === (ceremonia ?? null))?.despues ?? ahora ?? '';
  const [fecha, fijarFecha] = useState(String(tipo === 'cambio' ? pedido('fecha', null, actual?.fecha) : datos.fecha ?? ''));
  const [lugar, fijarLugar] = useState(String(tipo === 'cambio' ? pedido('lugar', null, actual?.lugar) : datos.lugar ?? ''));
  const [sede, elegirSede] = useState(String(solicitud.sede_id ?? ''));
  const [ceremonias, fijarCeremonias] = useState<FilaCeremonia[]>(tipo === 'cambio'
    ? (actual?.ceremonias ?? []).map(fila => ({
      id: fila.id, nombre: fila.nombre ?? '', hora: String(pedido('hora', fila.id, fila.hora)), responsable: '',
      graduandos_previstos: String(pedido('graduandos_previstos', fila.id, fila.graduandos_previstos)), programas_previstos: String(pedido('programas_previstos', fila.id, fila.programas_previstos)),
    })) : (datos.ceremonias ?? []).map((fila, indice) => ({
      ...filaVacia(indice), nombre: fila.nombre || 'Ceremonia ' + (indice + 1), hora: fila.hora ?? '', graduandos_previstos: String(fila.graduandos_previstos ?? ''), programas_previstos: fila.programas_previstos ?? '',
      ...(serviciosDistintos(fila, datos) ? { distintos: nombresServicios(fila.servicios, fila.servicio_otro) || 'ningún servicio' } : {}),
    })));
  const [mensaje, escribir] = useState('');
  const [comprobacion, comprobar] = useState('');
  const [faltas, marcar] = useState<Record<string, string>>({});
  const [repetida, avisarRepetida] = useState<{ lugar?: string | null; ceremonias?: string[] } | null>(null);
  const [cambio, avisarCambio] = useState('');
  const envio = useEnvio<{ data: SolicitudPorDecidir }>((error: ErrorSesion) => {
    if (error.codigo === 'graduacion_repetida') { avisarRepetida((error.datos.evento as { lugar?: string | null; ceremonias?: string[] } | undefined) ?? {}); return true; }
    if (error.codigo === 'graduacion_cambio') { avisarCambio(error.aviso); return true; }
    return false;
  });
  const quieto = envio.ocupado || envio.incierto;
  const cambiarFila = (indice: number, campo: keyof FilaCeremonia, valor: string) => {
    fijarCeremonias(filas => filas.map((fila, posicion) => posicion === indice ? { ...fila, [campo]: valor } : fila));
    marcar(({ [`ceremonia-${indice}`]: _, ...resto }) => resto);
  };
  const cuantas = (cantidad: number) => fijarCeremonias(filas => Array.from({ length: cantidad }, (_, indice) => filas[indice] ?? filaVacia(indice)));

  function guardar(evento?: FormEvent, esOtra = false) {
    evento?.preventDefault();
    const vacios: Record<string, string> = {};
    if (conPrograma) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < hoyEnColombia()) vacios.fecha = 'Elige hoy o una fecha futura.';
      if (tipo === 'graduacion' && !sede) vacios.sede = 'Elige la sede.';
      ceremonias.forEach((fila, indice) => { if (!fila.nombre.trim()) vacios['ceremonia-' + indice] = 'Escribe el nombre de la ceremonia.'; });
    }
    if (tipo === 'consulta' && mensaje.trim().length < 2) vacios.mensaje = 'Escribe la respuesta.';
    if (tipo === 'representante' && comprobacion.trim().length < 10) vacios.comprobacion = 'Escribe cómo lo comprobaste, con al menos 10 letras.';
    marcar(vacios);
    if (Object.keys(vacios).length) return;
    avisarRepetida(null);
    const filas = ceremonias.map(fila => ({
      ...(fila.id ? { id: fila.id } : {}), nombre: fila.nombre.trim(), hora: fila.hora || null, programas_previstos: fila.programas_previstos.trim() || null,
      graduandos_previstos: fila.graduandos_previstos === '' ? null : Number(fila.graduandos_previstos), ...(fila.responsable.trim() ? { responsable: fila.responsable.trim() } : {}),
    }));
    const programa = { fecha, lugar: lugar.trim() || null, ceremonias: filas };
    const cuerpo = {
      ...(mensaje.trim() ? { mensaje: mensaje.trim() } : {}),
      ...(tipo === 'representante' ? { comprobacion: comprobacion.trim() } : {}),
      ...(tipo === 'cancelacion' ? { revision: actual?.revision } : {}),
      ...(unirA !== null ? { unir_a: unirA } : {}),
      ...(tipo === 'cambio' ? { evento: { revision: actual?.revision, ...programa } } : {}),
      ...(tipo === 'graduacion' && unirA === null ? { evento: { sede_id: Number(sede), numero_ceremonias: filas.length, ...programa }, ...(esOtra ? { confirmar_repetida: true } : {}) } : {}),
    };
    void envio.enviar(cuerpo, listo => enviar(`${RUTA}/${solicitud.id}/aprobacion`, listo, solicitudPorDecidir, ['mensaje', 'comprobacion', 'evento.fecha', 'evento.sede_id', 'evento.lugar']),
      respuesta => alLograr(respuesta, ...logrado(tipo, unirA !== null)));
  }

  if (cambio) return <Dialogo abierto cerrar={recargar} titulo="La graduación cambió"><Aviso tono="aviso">{cambio}</Aviso><Boton onClick={recargar} className="sm:justify-self-end">Ver cómo está hoy</Boton></Dialogo>;
  return <Dialogo abierto amplio={conPrograma} cerrar={cerrar} bloqueado={envio.ocupado} titulo={unirA !== null ? 'Unir con la que ya existe' : aprobar[tipo]}
    descripcion={unirA !== null ? 'No se crea otra graduación. La institución ve la que ya estaba programada.'
      : conPrograma ? 'Revisa y ajusta lo que haga falta. Así la verán todos.'
        : tipo === 'cancelacion' ? 'La graduación queda cancelada para todos los roles. Las ventas y los pagos no se borran.' : tipo === 'representante' ? 'Le llega un correo para crear su contraseña.' : undefined}>
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      {conPrograma && <>
        <div className="grid gap-4 sm:grid-cols-2">
          {tipo === 'graduacion' && <CampoLista etiqueta="Sede" value={sede} disabled={quieto} error={faltas.sede ?? envio.errores['evento.sede_id']} onChange={evento => elegirSede(evento.target.value)}>
            <option value="" className="texto-indicacion">Elige la sede</option>{solicitud.institucion.sedes.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
          </CampoLista>}
          <CampoFecha etiqueta="Fecha" valor={fecha} min={hoyEnColombia()} disabled={quieto} error={faltas.fecha ?? envio.errores['evento.fecha']}
            alCambiar={valor => { fijarFecha(valor); marcar(({ fecha: _, ...resto }) => resto); }} />
          <Campo etiqueta="Lugar" opcional indicacion="Escribe el lugar" maxLength={255} value={lugar} disabled={quieto} onChange={evento => fijarLugar(evento.target.value)} />
          {tipo === 'graduacion' && <CampoLista etiqueta="Ceremonias" value={ceremonias.length} disabled={quieto} onChange={evento => cuantas(Number(evento.target.value))}>
            {[1, 2, 3, 4, 5, 6].map(cantidad => <option key={cantidad} value={cantidad}>{cantidad}</option>)}
          </CampoLista>}
        </div>
        {tipo === 'graduacion' && <p className="text-base">Servicios para el día: <strong>{nombresServicios(datos.servicios, datos.servicio_otro) || 'ninguno'}</strong></p>}
        {ceremonias.map((fila, indice) => <fieldset key={fila.id ?? indice} className="grid min-w-0 gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
          <legend className="px-1 font-semibold">Ceremonia {indice + 1}</legend>
          {fila.distintos && <p className="text-base sm:col-span-2">Necesita algo distinto: <strong>{fila.distintos}</strong></p>}
          <Campo etiqueta="Nombre" maxLength={255} value={fila.nombre} disabled={quieto} error={faltas['ceremonia-' + indice]} onChange={evento => cambiarFila(indice, 'nombre', evento.target.value)} />
          <CampoHora etiqueta="Hora" opcional valor={fila.hora} disabled={quieto} alCambiar={hora => cambiarFila(indice, 'hora', hora)} />
          <CampoCantidad etiqueta="Graduandos esperados" opcional maximo={5000} value={fila.graduandos_previstos} disabled={quieto} alCambiar={cuantos => cambiarFila(indice, 'graduandos_previstos', cuantos)} />
          <Campo etiqueta={solicitud.institucion.tipo === 'colegio' ? 'Grado y grupo' : 'Programa'} opcional maxLength={255} indicacion={solicitud.institucion.tipo === 'colegio' ? 'Escribe los grados' : 'Escribe los programas'} value={fila.programas_previstos} disabled={quieto} onChange={evento => cambiarFila(indice, 'programas_previstos', evento.target.value)} />
          {tipo === 'graduacion' && <Campo className="sm:col-span-2" etiqueta="Responsable de Master Express" opcional maxLength={120} indicacion="Escribe el nombre" ayuda="Es interno: la institución no lo ve." value={fila.responsable} disabled={quieto} onChange={evento => cambiarFila(indice, 'responsable', evento.target.value)} />}
        </fieldset>)}
      </>}
      {tipo === 'representante' && <CampoTexto etiqueta="¿Cómo comprobaste que trabaja ahí?" indicacion="Escribe cómo lo comprobaste" ayuda="No sirve el teléfono que vino en la solicitud." maxLength={500}
        value={comprobacion} disabled={quieto} error={faltas.comprobacion ?? envio.errores.comprobacion} onChange={evento => { comprobar(evento.target.value); marcar({}); }} />}
      <CampoTexto etiqueta={tipo === 'consulta' ? 'Tu respuesta' : 'Mensaje para la institución'} opcional={tipo !== 'consulta'} maxLength={1000} indicacion={tipo === 'consulta' ? 'Escribe la respuesta' : 'Escribe el mensaje'}
        value={mensaje} disabled={quieto} error={faltas.mensaje ?? envio.errores.mensaje} onChange={evento => { escribir(evento.target.value); marcar(({ mensaje: _, ...resto }) => resto); }} />
      {repetida && <div role="alert" className="aparece grid gap-3 rounded-xl bg-aviso-suave p-4 text-base text-aviso">
        <p className="font-semibold">Ya hay una ese día{repetida.lugar && ' en ' + repetida.lugar}. ¿Es otra?</p>
        <Boton key="otra" variante="outline" icono={MessagesSquare} disabled={envio.ocupado} onClick={() => guardar(undefined, true)}>Sí, es otra: programarla</Boton>
      </div>}
      <AccionesEnvio envio={envio} accion={unirA !== null ? 'Unir la solicitud' : tipo === 'consulta' ? 'Enviar respuesta' : aprobar[tipo]} cancelar={cerrar} textoCancelar={tipo === 'cancelacion' ? 'Volver' : 'Cancelar'} deshabilitado={Boolean(repetida)} peligro={tipo === 'cancelacion' || tipo === 'retiro'} />
    </form>
  </Dialogo>;
}
