import { avisar } from '@/shared/utils/avisar';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { AccionIcono, EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { listarInscritosEnCeremonia, mensajeGraduandos } from '@/features/graduandos/cliente-graduandos';
import { Paginador } from '@/shared/components/paginador';
import { useContext, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Ellipsis, Eye, GraduationCap, History, Link2, Pencil, Plus, Receipt, BarChart3 } from "lucide-react";
import { ContextoSesion } from "@/features/acceso/contexto-sesion";
import { ErrorSesion } from "@/features/acceso/cliente-sesion";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { useFiltrosAutomaticos } from "@/shared/hooks/usar-filtros-automaticos";
import { fechaColombiana, horaColombiana } from "@/shared/utils/fecha-colombiana";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import DatosEvento from "./datos-evento";
import { EditorEvento } from "./editor-evento";
import { serviciosDistintos } from '@/features/institucion/servicios-distintos';
import { nombresServicios } from '@/features/institucion/solicitudes-contrato';
import TrabajoDeEvento from "@/features/taller/trabajo-de-evento";
import { cancelarEvento, consultarEvento, consultarEventos, consultarInstituciones, mensajeEventos, nombreConSenas } from "./cliente-eventos";
import { CampoFecha } from '@/shared/components/campo-fecha';
import { SelectorVistas } from "@/shared/components/selector-vistas";

const estados = {
  proximo: { texto: "Próximo", estilo: "bg-info-suave text-info" },
  en_ejecucion: { texto: "En ejecución", estilo: "bg-aviso-suave text-aviso" },
  finalizado: { texto: "Finalizado", estilo: "bg-exito-suave text-exito" },
  cancelado: { texto: "Cancelado", estilo: "bg-error-suave text-error" },
};
const selector = "campo-base";

function escucharConexion(callback) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}
const leerConexion = () => navigator.onLine;
const opcionesConsulta = {
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
  gcTime: 0,
  retry: (fallos, error) => fallos < 1 && (!(error instanceof ErrorSesion) || error.estado === 0 || error.estado >= 500),
};

function EstadoConsulta({ consulta, alReintentar = consulta.refetch }) {
  if (consulta.isError) return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-error">{mensajeEventos(consulta.error)}</p>
      <Button type="button" variant="outline" onClick={() => alReintentar()}>Volver a intentar</Button>
    </div>
  );
  if (consulta.isPending && consulta.fetchStatus !== "paused") {
    return <p role="status" className="text-sm text-muted-foreground">Cargando programación…</p>;
  }
  return null;
}

export default function GestionEventos({ actorId, estadoInicial, ambitoInicial: ambito, navegar, regreso }) {
  // * «nueva» abre el alta con esa institución ya elegida; no es un filtro.
  const [{ nueva, ...contexto }] = useState(ambito ?? {});
  const ambitoInicial = ambito && contexto;
  const [vista, setVista] = useState(regreso?.vista ?? "activa");
  const [pagina, setPagina] = useState(1);
  const [filtros, setFiltros] = useState(() => regreso ? { evento_id: String(regreso.id) } : ambitoInicial ?? (estadoInicial ? { estado: estadoInicial } : {}));
  const [institucionVisible, escribirInstitucion] = useState(ambitoInicial?.institucion_id ?? "");
  const [estadoVisible, escribirEstado] = useState(estadoInicial ?? "");
  const { formulario, modificado, rangoInvalido, cancelarPendiente } = useFiltrosAutomaticos(nuevos => {
    setFiltros(nuevos);
    setPagina(1);
  });
  const consultaCliente = useQueryClient();
  const sesion = useContext(ContextoSesion);
  const conectado = useSyncExternalStore(escucharConexion, leerConexion);
  const encabezado = useRef(null);
  const clave = ["programacion", actorId];
  const consulta = useQuery({
    ...opcionesConsulta,
    queryKey: [...clave, "listado", vista, pagina, filtros],
    queryFn: ({ signal }) => consultarEventos(pagina, signal, { ...filtros, vista }),
  });
  const catalogo = useQuery({
    ...opcionesConsulta,
    queryKey: [...clave, "instituciones"],
    queryFn: ({ signal }) => consultarInstituciones(signal),
  });
  const listado = consulta.data;
  const sedes = catalogo.data?.filter(fila => !filtros.institucion_id || String(fila.id) === filtros.institucion_id)
    .flatMap(fila => fila.sedes.map(sede => ({ ...sede, etiqueta: filtros.institucion_id ? sede.nombre : fila.nombre + ' · ' + sede.nombre })));
  const revisarSesion = () => sesion?.comprobar();

  function actualizar(evento, mensaje, queSigue) {
    const claveDetalle = [...clave, "detalle", evento.id];
    if (consultaCliente.getQueryState(claveDetalle)) consultaCliente.setQueryData(claveDetalle, evento);
    void consultaCliente.invalidateQueries({ queryKey: clave });
    if (evento.estado === "cancelado" && pagina > 1 && listado?.eventos.length === 1) setPagina(pagina - 1);
    avisar.exito(mensaje, queSigue);
    if (evento.estado === "cancelado") setTimeout(() => encabezado.current?.focus(), 0);
  }

  function cambiarVista(siguiente) {
    if (siguiente === vista) return;
    cancelarPendiente();
    escribirEstado("");
    setVista(siguiente);
    setPagina(1);
    setFiltros(({ estado: _estado, ...otros }) => otros);
  }

  return (
    <div className="space-y-6">
      <EncabezadoOperativo ayuda={<AyudaModulo id="eventos" />} titulo="Eventos y ceremonias" icono={CalendarDays} referencia={encabezado}
        descripcion="Organiza la programación, consulta los horarios y revisa el historial de eventos."
        acciones={<EditorEvento institucionInicial={nueva && contexto.institucion_id} datosCeremonias={listado?.datosCeremonias} catalogo={catalogo} conectado={conectado} clave={clave} alGuardar={actualizar} alVencerSesion={revisarSesion}>
          <Button type="button"><Plus aria-hidden="true" /> Crear evento</Button>
        </EditorEvento>} />
      {!conectado && <p role="status" className="rounded-md bg-aviso-suave p-3 text-sm text-aviso">Sin conexión. Puedes consultar la información que ya está abierta. Conéctate para actualizarla o guardar cambios.</p>}
      <SelectorVistas etiqueta="Programación de eventos" actual={vista} alElegir={cambiarVista}
        opciones={[{ id: "activa", nombre: "Programación activa", icono: CalendarDays }, { id: "historial", nombre: "Historial", icono: History }]} />
      <form aria-label="Filtrar eventos" {...formulario} onChange={evento => {
        if (evento.target.name === "institucion_id") {
          escribirInstitucion(evento.target.value);
          evento.currentTarget.elements.sede_id.value = "";
        }
        formulario.onChange(evento);
      }} onReset={() => { escribirEstado(""); escribirInstitucion(""); formulario.onReset(); }}
        className="panel-filtros items-start">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="eventos-buscar">Institución, ceremonia o lugar</Label>
          <Input id="eventos-buscar" placeholder="Busca por nombre o lugar" name="buscar" type="search" maxLength={120} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="eventos-institucion">Institución</Label>
          <select id="eventos-institucion" name="institucion_id" className={selector} value={institucionVisible} disabled={!catalogo.data}>
            <option value="">Todas</option>
            {catalogo.data?.map(opcion => <option key={opcion.id} value={opcion.id}>{nombreConSenas(opcion)}</option>)}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="eventos-sede">Sede</Label>
          <select id="eventos-sede" name="sede_id" className={selector} disabled={!sedes?.length}>
            <option value="">Todas</option>
            {sedes?.map(sede => <option key={sede.id} value={sede.id}>{sede.etiqueta}</option>)}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="eventos-estado">Estado</Label>
          <select id="eventos-estado" name="estado" className={selector} value={estadoVisible}
            onChange={evento => escribirEstado(evento.target.value)}>
            <option value="">Todos</option>
            {(vista === "activa" ? ["proximo", "en_ejecucion"] : ["finalizado", "cancelado"])
              .map(estado => <option key={estado} value={estado}>{estados[estado].texto}</option>)}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="eventos-desde">Desde</Label>
          <CampoFecha id="eventos-desde" name="desde" />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="eventos-hasta">Hasta</Label>
          <CampoFecha id="eventos-hasta" name="hasta"
            aria-invalid={rangoInvalido || undefined} aria-describedby={rangoInvalido ? "eventos-error-rango" : undefined} />
          {rangoInvalido && <p id="eventos-error-rango" role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
        </div>
        <div className="self-end empty:hidden">
          {(modificado || filtros.estado || filtros.evento_id || filtros.institucion_id) && <Button type="reset" variant="outline">Limpiar filtros</Button>}
        </div>
      </form>
      {filtros.evento_id && <p className="text-sm text-muted-foreground">Mostrando el evento desde el que abriste la consulta.</p>}
      <EstadoConsulta consulta={consulta} alReintentar={() => consulta.error?.estado === 401 ? revisarSesion() : consulta.refetch()} />
      {catalogo.isError && listado && (
        <p role="alert" className="text-sm text-error">No se pudo cargar el filtro de instituciones. <button type="button" className="underline" onClick={() => catalogo.refetch()}>Volver a cargar</button></p>
      )}
      {!consulta.isFetching && listado?.eventos.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="p-8 text-center">
            <CalendarDays aria-hidden="true" className="mx-auto mb-3 size-8 text-muted-foreground" />
            <p className="font-semibold">No hay eventos para esta consulta.</p>
          </CardContent>
        </Card>
      )}
      {listado && <p aria-live="polite" className="text-sm text-muted-foreground">{listado.total} {listado.total === 1 ? "evento" : "eventos"}</p>}
      <ul className="grid min-w-0 gap-4 lg:grid-cols-2">
        {listado?.eventos.map(evento => (
          <li key={evento.id}><TarjetaEvento evento={evento} hoy={listado.fechaOperativa} clave={clave} catalogo={catalogo}
            conectado={conectado} navegar={navegar} regreso={filtros.evento_id && regreso?.id === evento.id ? regreso : undefined} alGuardar={actualizar} alVencerSesion={revisarSesion} /></li>
        ))}
      </ul>
      {listado && <Paginador pagina={pagina} hayMas={listado.hayMas} total={listado.total}
        desde={listado.desde} hasta={listado.hasta} ocupado={consulta.isFetching} cambiar={setPagina} etiqueta="Páginas de eventos" />}
    </div>
  );
}

function TarjetaEvento({ evento, hoy, clave, catalogo, conectado, navegar, regreso, alGuardar, alVencerSesion }) {
  const [abierto, setAbierto] = useState(Boolean(regreso));
  const [ceremoniaId, elegirCeremonia] = useState(regreso?.ceremoniaId ?? null);
  const detalle = useQuery({
    ...opcionesConsulta,
    queryKey: [...clave, "detalle", evento.id],
    queryFn: ({ signal }) => consultarEvento(evento.id, signal),
    enabled: abierto,
  });
  const datos = detalle.data;
  const ceremonia = datos?.ceremonias.find(fila => fila.id === ceremoniaId) ?? datos?.ceremonias[0];
  const contexto = ceremonia && {
    institucion_id: String(evento.institucion.id),
    evento_id: String(evento.id),
    ceremonia_id: String(ceremonia.id),
  };
  const editable = datos?.estado === 'proximo' || datos?.estado === 'en_ejecucion';
  function abrirConsulta(destino, filtros = contexto) {
    navegar(destino, filtros, {
      id: evento.id, ceremoniaId: ceremonia.id, vista: editable ? 'activa' : 'historial',
    }, {
      institucion_id: evento.institucion.nombre,
      evento_id: [fechaColombiana(evento.fecha), evento.sede?.nombre].filter(Boolean).join(' · '),
      ceremonia_id: ceremonia.nombre,
    });
  }
  const dias = Math.round((Date.parse(evento.fecha) - Date.parse(hoy)) / 86400000);
  const tipo = { colegio: "Colegio", universidad: "Universidad" }[evento.institucion.tipo] ?? evento.institucion.tipo;
  const estado = estados[evento.estado];
  return (
    <Card className="h-full overflow-hidden transition-shadow hover:shadow-md">
      <CardContent className="flex h-full flex-col p-0">
        <header className="flex items-start gap-3 border-b bg-muted/35 p-4 sm:p-5">
          <span className="panel-indicador__icono shrink-0"><GraduationCap aria-hidden="true" className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-heading text-lg font-bold">{evento.institucion.nombre}</h3>
            <p className="break-words text-sm text-muted-foreground">{[evento.sede?.nombre, tipo].filter(Boolean).join(' · ')}</p>
          </div>
          <Badge variant="outline" className={"shrink-0 whitespace-nowrap border-transparent " + estado.estilo}>{estado.texto}</Badge>
        </header>
        <div className="grow space-y-2 p-4 sm:px-5">
          <DatosEvento fecha={evento.fecha} lugar={evento.lugar} />
          {evento.estado === "proximo" && <p className="text-xs font-medium text-muted-foreground">{dias === 1 ? "Mañana" : "En " + dias + " días"}</p>}
          {evento.estado === "en_ejecucion" && <p className="text-xs font-medium text-muted-foreground">Hoy</p>}
        </div>
        <Dialog open={abierto} onOpenChange={valor => { setAbierto(valor); if (!valor) elegirCeremonia(null); }}>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 sm:px-5">
            <span className="text-sm font-medium">{evento.numero_ceremonias} {evento.numero_ceremonias === 1 ? "ceremonia" : "ceremonias"}</span>
            <DialogTrigger asChild><Button type="button" variant="outline">
              <Eye aria-hidden="true" /> Ver detalles
            </Button></DialogTrigger>
          </footer>
          <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto rounded-lg">
          <DialogHeader className="min-w-0 pr-8">
            <DialogTitle className="break-words">{evento.institucion.nombre}</DialogTitle>
            <DialogDescription>Consulta el evento y la programación de sus ceremonias.</DialogDescription>
          </DialogHeader>
          {abierto && <EstadoConsulta consulta={detalle} />}
          {abierto && detalle.fetchStatus === "paused" && !datos && <p role="status">Conéctate para consultar los detalles.</p>}
          {abierto && datos && (
            <>
              <section className="space-y-3 rounded-lg border bg-card p-3 sm:p-4">
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Datos generales del evento</h3>
                  {editable && <div className="flex flex-wrap gap-2">
                    <EditorEvento evento={datos} catalogo={catalogo} conectado={conectado} clave={clave} alGuardar={alGuardar} alVencerSesion={alVencerSesion}
                      aviso={<TrabajoDeEvento actorId={clave[1]} eventoId={datos.id} />}>
                      <Button type="button" variant="outline">Editar evento</Button>
                    </EditorEvento>
                    {datos.estado === "proximo" && <ConfirmarCancelacion evento={datos} actorId={clave[1]} conectado={conectado} alGuardar={alGuardar} alVencerSesion={alVencerSesion} />}
                  </div>}
                </header>
                <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ['Institución', datos.institucion.nombre], ['Sede', datos.sede?.nombre],
                    ['Fecha', fechaColombiana(datos.fecha)], ['Lugar', datos.lugar], ['Estado', estados[datos.estado].texto],
                    ['Responsable operativo', datos.responsable], ['Ceremonias', datos.numero_ceremonias],
                    ['Graduandos previstos', datos.graduandos_previstos], ['Inscripciones', datos.total_inscripciones],
                    ...(datos.servicios ? [['Servicios para el día', nombresServicios(datos.servicios, datos.servicio_otro) || 'Ninguno']] : []),
                    ['Origen', datos.peticion ? 'La pidió la institución (solicitud ' + datos.peticion.numero + ')' : 'La creó Master Express'],
                    ...(datos.cancelado_en ? [['Fecha de cancelación', fechaColombiana(datos.cancelado_en)]] : []),
                  ].map(([etiqueta, valor]) => <div key={etiqueta} className="min-w-0">
                    <dt className="text-muted-foreground">{etiqueta}</dt><dd className="break-words font-medium">{valor ?? 'Sin registrar'}</dd>
                  </div>)}
                  {datos.observaciones && <div className="min-w-0 sm:col-span-2"><dt className="text-muted-foreground">Observaciones</dt>
                    <dd className="whitespace-pre-wrap break-words">{datos.observaciones}</dd></div>}
                </dl>
              </section>
              {ceremonia && <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(9rem,0.7fr)]">
                <label className="grid gap-1 text-sm sm:hidden">Ceremonia
                  <select className={selector} value={ceremonia.id} onChange={e => elegirCeremonia(Number(e.target.value))}>
                    {datos.ceremonias.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
                  </select>
                </label>
                <div className="min-w-0 space-y-2 break-words rounded-lg border border-primary/30 bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))]" aria-live="polite">
                    <h3 className="font-heading text-lg font-bold">{ceremonia.nombre}</h3>
                    <dl className="grid gap-2 border-t border-primary/25 pt-3 text-sm">
                      <div><dt className="font-semibold">Horario</dt><dd>{ceremonia.hora ? <time dateTime={ceremonia.hora}>{horaColombiana(ceremonia.hora)}</time> : "Por definir"}</dd></div>
                      <div><dt className="font-semibold">Graduandos inscritos</dt><dd>{ceremonia.graduandos_vinculados}</dd></div>
                      <div><dt className="font-semibold">Programas de las inscripciones</dt><dd>{ceremonia.programas?.length ? ceremonia.programas.join(", ") : "Sin programas registrados"}</dd></div>
                      {serviciosDistintos(ceremonia, datos) && <div><dt className="font-semibold">Necesita algo distinto</dt><dd>{nombresServicios(ceremonia.servicios, ceremonia.servicio_otro) || 'Ningún servicio'}</dd></div>}
                      {datos.datos_ceremonias_habilitados && <>
                        <div><dt className="font-semibold">Lugar o auditorio</dt><dd>{ceremonia.lugar ?? 'Sin registrar'}</dd></div>
                        <div><dt className="font-semibold">Graduandos previstos</dt><dd>{ceremonia.graduandos_previstos ?? 'Sin registrar'}</dd></div>
                        {ceremonia.programas_previstos && <div><dt className="font-semibold">Grados o programas previstos</dt><dd>{ceremonia.programas_previstos}</dd></div>}
                        <div><dt className="font-semibold">Responsable operativo de la ceremonia</dt><dd>{ceremonia.responsable ?? 'Sin registrar'}</dd></div>
                        {ceremonia.observaciones && <div><dt className="font-semibold">Observaciones de la ceremonia</dt><dd className="whitespace-pre-wrap">{ceremonia.observaciones}</dd></div>}
                      </>}
                    </dl>
                    <InscritosCeremonia key={ceremonia.id} ceremoniaId={ceremonia.id} clave={clave} />
                </div>
                <div className="hidden max-h-56 flex-col gap-1 overflow-y-auto sm:flex" role="group" aria-label="Ceremonias">
                  {datos.ceremonias.map(fila => <button key={fila.id} type="button" aria-pressed={fila.id === ceremonia.id}
                    className="pestana !justify-start !whitespace-normal break-words text-left"
                    onClick={() => elegirCeremonia(fila.id)}><GraduationCap aria-hidden="true" />{fila.nombre}</button>)}
                </div>
              </div>}
              {ceremonia && <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-card p-2" role="group" aria-label="Acciones de la ceremonia">
                {editable && <EditorEvento evento={datos} ceremoniaId={ceremonia.id} catalogo={catalogo} conectado={conectado}
                  ayuda="Editar ceremonia" clave={clave} alGuardar={alGuardar} alVencerSesion={alVencerSesion}>
                  <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Editar ceremonia">
                    <Pencil aria-hidden="true" />
                  </Button>
                </EditorEvento>}
                {navegar && <>
                  <AccionIcono etiqueta="Gestionar graduandos" icono={GraduationCap} onClick={() => abrirConsulta('registros')} />
                  <AccionIcono etiqueta="Gestionar asignaciones" icono={Link2}
                    onClick={() => abrirConsulta('asignaciones', { ...contexto, programacion: editable ? 'activa' : 'historica' })} />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="ml-auto size-11"
                      aria-label="Más consultas de la ceremonia"><Ellipsis aria-hidden="true" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => abrirConsulta('gastos')}><Receipt aria-hidden="true" /> Consultar gastos</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => abrirConsulta('reportes')}><BarChart3 aria-hidden="true" /> Ver informe de gastos</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>}
              </div>}
            </>
          )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function InscritosCeremonia({ ceremoniaId, clave }) {
  const [pagina, cambiarPagina] = useState(1);
  const consulta = useQuery({
    queryKey: [...clave, 'inscritos', ceremoniaId, pagina],
    queryFn: ({ signal }) => listarInscritosEnCeremonia(ceremoniaId, pagina, signal),
    retry: false, gcTime: 0,
  });
  return <div className="space-y-2 border-t border-primary/25 pt-3 text-sm">
    <h4 className="font-semibold">Graduandos inscritos</h4>
    {consulta.isPending && <p role="status">Consultando inscripciones…</p>}
    {consulta.isError && <p role="alert">{mensajeGraduandos(consulta.error)} <Button type="button" variant="outline"
      onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {consulta.data && <>
      {consulta.data.data.length ? <ul className="max-h-36 space-y-1 overflow-y-auto">
        {consulta.data.data.map(fila => <li key={fila.id} className="break-words">{fila.graduando.nombre_completo}
          {fila.programa_academico && ' · ' + fila.programa_academico}</li>)}
      </ul> : <p>Sin inscripciones autorizadas en esta página.</p>}
      <Paginador pagina={pagina} hayMas={consulta.data.links.next !== null} total={consulta.data.meta?.total} desde={consulta.data.meta?.from} hasta={consulta.data.meta?.to} cambiar={cambiarPagina} />
    </>}
  </div>;
}

function ConfirmarCancelacion({ evento, actorId, conectado, alGuardar, alVencerSesion }) {
  const [abierto, setAbierto] = useState(false);
  const procesando = useRef(false);
  const cancelacion = useMutation({ mutationFn: () => cancelarEvento(evento.id), networkMode: "always", gcTime: 0 });

  async function confirmar() {
    if (!conectado || procesando.current) return;
    procesando.current = true;
    try {
      const actualizado = await cancelacion.mutateAsync();
      setAbierto(false);
      alGuardar(actualizado, "Evento cancelado.", "Lo encuentras en Historial. Las ventas y los pagos no se borraron.");
    } catch (error) {
      if (error instanceof ErrorSesion && error.estado === 401) alVencerSesion();
    } finally {
      procesando.current = false;
    }
  }

  return (
    <AlertDialog open={abierto} onOpenChange={valor => {
      if (procesando.current) return;
      if (valor) cancelacion.reset();
      setAbierto(valor);
    }}>
      <AlertDialogTrigger asChild><Button type="button" variant="outline" className="min-h-11 text-error">Cancelar evento</Button></AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <AlertDialogHeader>
          <AlertDialogTitle>¿Cancelar este evento?</AlertDialogTitle>
          <AlertDialogDescription>El evento pasará al historial. Sus ceremonias e inscripciones se conservarán y se cerrarán nuevas inscripciones. Avisamos por correo a los representantes de la institución que tengan acceso y a los graduandos con cuenta.</AlertDialogDescription>
        </AlertDialogHeader>
        <TrabajoDeEvento actorId={actorId} eventoId={evento.id} alCancelar />
        {(!conectado || cancelacion.isError) && <p role="alert" className="text-sm text-error">{!conectado ? "Recupera la conexión para confirmar la cancelación." : mensajeEventos(cancelacion.error)}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={cancelacion.isPending}>Volver</AlertDialogCancel>
          <Button type="button" variant="destructive" className="min-h-11 whitespace-normal" disabled={!conectado || cancelacion.isPending} onClick={confirmar}>
            {cancelacion.isPending ? "Cancelando…" : "Confirmar cancelación"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
