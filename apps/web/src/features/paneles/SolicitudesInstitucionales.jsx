import { Paginador } from '@/shared/components/paginador';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Building2, Eye } from 'lucide-react';
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Button, buttonVariants } from "@/shared/ui/button";
import { useFiltrosAutomaticos } from "@/shared/hooks/usar-filtros-automaticos";
import { fechaColombiana } from "@/shared/utils/fecha-colombiana";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import {
  consultarSolicitudInstitucional, decidirSolicitudInstitucional, ErrorSesion,
  listarSolicitudesInstitucionales, mensajeSesion, reintentarAvisoInstitucional,
} from "@/features/acceso/cliente-sesion";

const filtros = [
  { id: "pendiente", etiqueta: "Pendientes" },
  { id: "aprobada", etiqueta: "Aprobadas" },
  { id: "rechazada", etiqueta: "Rechazadas" },
];
const decisionEstado = { pendiente: ['Pendiente', 'aviso'], aprobada: ['Aprobada', 'exito'], rechazada: ['Rechazada', 'error'] };
const avisoEstado = {
  pendiente: ['Correo pendiente de envío', 'aviso'],
  enviando: ['Correo en proceso', 'info'],
  enviada: ['Correo aceptado por el transporte', 'exito'],
  entregada: ['Correo entregado por el proveedor', 'exito'],
  fallida: ['Envío fallido o sin confirmar', 'error'],
};
const tipos = { colegio: "Colegio", universidad: "Universidad" };

function fecha(valor) {
  return fechaColombiana(valor) || "Sin fecha";
}

function textoAviso(estado) {
  if (estado === "enviada") return "La decisión quedó guardada y el servicio de correo aceptó el aviso.";
  if (estado === "enviando") return "La decisión quedó guardada. El aviso está en curso.";
  if (estado === "fallida") return "La decisión quedó guardada. El envío del aviso sigue sin confirmación.";
  if (estado === "pendiente") return "La decisión quedó guardada. El envío del aviso está pendiente.";
  return "La decisión quedó guardada.";
}

function mensajeError(error) {
  if (error instanceof ErrorSesion) {
    if (error.estado === 409 && error.aviso) return error.aviso;
    if (error.estado === 403) return "Tu cuenta no puede decidir solicitudes institucionales.";
    if (error.estado === 404) return "La solicitud ya no está disponible.";
    if (error.estado === 422) return "Revisa el motivo del rechazo. Debe ser un texto claro de 12 a 500 caracteres.";
  }
  return mensajeSesion(error);
}

export default function SolicitudesInstitucionales() {
  const activador = useRef(null);
  const [estado, establecerEstado] = useState("pendiente");
  const [pagina, establecerPagina] = useState(1);
  const [busqueda, establecerBusqueda] = useState("");
  const { formulario, modificado } = useFiltrosAutomaticos(({ buscar }) => {
    establecerBusqueda(buscar ?? "");
    establecerPagina(1);
  });
  const [seleccion, establecerSeleccion] = useState(null);
  const [confirmar, establecerConfirmar] = useState(false);
  const [rechazo, establecerRechazo] = useState(false);
  const [renovar, establecerRenovar] = useState(false);
  const [motivo, establecerMotivo] = useState("");
  const [errorMotivo, establecerErrorMotivo] = useState("");
  const [aviso, establecerAviso] = useState("");
  const cliente = useQueryClient();
  const lista = useQuery({
    queryKey: ["solicitudes-institucionales", estado, pagina, busqueda],
    queryFn: ({ signal }) => listarSolicitudesInstitucionales(estado, pagina, signal, busqueda),
    retry: false,
    refetchInterval: 20000,
  });
  const detalle = useQuery({
    queryKey: ["solicitud-institucional", seleccion],
    queryFn: ({ signal }) => consultarSolicitudInstitucional(seleccion, signal),
    enabled: seleccion !== null,
    retry: false,
  });
  const decision = useMutation({
    networkMode: "always",
    mutationFn: accion => decidirSolicitudInstitucional(accion.id, accion.tipo, accion.motivo),
    onSuccess: async resultado => {
      establecerAviso(textoAviso(resultado.data.notificacion?.estado));
      establecerConfirmar(false);
      establecerRechazo(false);
      establecerMotivo("");
      if (pagina > 1 && lista.data?.data.length === 1) establecerPagina(pagina - 1);
      await cliente.invalidateQueries({ queryKey: ["solicitudes-institucionales"] });
      await cliente.invalidateQueries({ queryKey: ["solicitud-institucional", resultado.data.id] });
    },
  });
  const reintento = useMutation({
    networkMode: "always",
    mutationFn: ({ id, renovacion }) => reintentarAvisoInstitucional(id, renovacion),
    onSuccess: async () => {
      establecerAviso("Se solicitó de nuevo el aviso, sin repetir la decisión.");
      await cliente.invalidateQueries({ queryKey: ["solicitud-institucional", seleccion] });
      await cliente.invalidateQueries({ queryKey: ["solicitudes-institucionales"] });
    },
  });
  const ocupado = decision.isPending || reintento.isPending;
  const visibles = lista.data?.data ?? [];
  const ficha = detalle.data?.data;
  const avisoVisible = ficha?.notificacion
    ? textoAviso(ficha.notificacion.estado)
    : aviso;

  const rechazar = () => {
    const limpio = motivo.trim();
    if (limpio.length < 12 || limpio.length > 500) {
      establecerErrorMotivo("Escribe un motivo claro, de 12 a 500 caracteres.");
      return;
    }
    if (seleccion === null) return;
    establecerErrorMotivo("");
    decision.mutate({ id: seleccion, tipo: "rechazo", motivo: limpio });
  };

  return (
    <section aria-label="Solicitudes institucionales" className="space-y-4">
      <EncabezadoOperativo titulo="Solicitudes institucionales" icono={Building2}
        descripcion="Revisa los datos de cada institución y consulta el estado de sus decisiones y avisos." />
      <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        {filtros.map(filtro => (
          <button key={filtro.id} type="button" aria-pressed={estado === filtro.id}
            className={buttonVariants({ variant: estado === filtro.id ? "default" : "outline" })}
            onClick={() => { establecerEstado(filtro.id); establecerPagina(1); establecerSeleccion(null); establecerAviso(""); }}>
            {filtro.etiqueta}
          </button>
        ))}
      </div>
      <form aria-label="Filtrar solicitudes" className="flex flex-wrap items-end gap-2" {...formulario}>
        <label className="grid w-full max-w-md gap-1 text-sm font-medium" htmlFor="buscar-solicitud">
        Buscar solicitudes
        <input id="buscar-solicitud" name="buscar" type="search" maxLength={160}
          placeholder="Institución, NIT, representante o correo"
          className="h-11 rounded-md border bg-background px-3 text-base" />
        </label>
        {modificado && <Button variant="outline" type="reset" className="min-h-11">Limpiar filtros</Button>}
      </form>
      </div>
      {lista.isError && <p role="alert">{mensajeError(lista.error)} <Button variant="outline" onClick={() => lista.refetch()}>Reintentar</Button></p>}
      <p role="status">{ocupado ? "Guardando la decisión…" : avisoVisible || (lista.isPending ? "Cargando solicitudes…" : "")}</p>
      {!lista.isFetching && lista.data && visibles.length === 0 && <p>No hay solicitudes para este filtro.</p>}
      {lista.data && <p className="text-sm text-muted-foreground">{lista.data.total} {lista.data.total === 1 ? "solicitud" : "solicitudes"}</p>}
      <ul className="grid gap-4 lg:grid-cols-2">
        {visibles.map(solicitud => {
          const [etiqueta, tono] = decisionEstado[solicitud.estado] ?? [solicitud.estado, 'neutro'];
          return <li key={solicitud.id} className="flex min-w-0 flex-col rounded-xl border bg-card">
            <header className="flex flex-wrap items-start gap-3 border-b bg-muted/30 p-4">
              <span className="panel-indicador__icono shrink-0"><Building2 className="size-4" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1 basis-32">
                <h3 className="break-words font-heading text-lg font-semibold">{solicitud.razon_social}</h3>
                <p className="text-sm text-muted-foreground">{[tipos[solicitud.tipo], solicitud.sede].filter(Boolean).join(' · ')}</p>
              </div>
              <EstadoOperativo tono={tono}>{etiqueta}</EstadoOperativo>
            </header>
            <dl className="grow space-y-2 p-4 text-sm">
              <div><dt className="text-muted-foreground">Representante</dt><dd className="break-words font-medium">{solicitud.representante}</dd></div>
              <div><dt className="text-muted-foreground">Correo</dt><dd className="[overflow-wrap:anywhere]">{solicitud.email}</dd></div>
              <div><dt className="text-muted-foreground">Solicitud recibida</dt><dd>{fecha(solicitud.creada_en)}</dd></div>
              {avisoEstado[solicitud.notificacion_estado] && <div><dt className="text-muted-foreground">Aviso de decisión</dt><dd>{avisoEstado[solicitud.notificacion_estado][0]}</dd></div>}
            </dl>
            <footer className="flex justify-end border-t px-3 py-2">
              <Button type="button" variant="ghost" className="min-h-11" aria-haspopup="dialog" aria-label={'Ver solicitud de ' + solicitud.razon_social}
                onClick={evento => { activador.current = evento.currentTarget; reintento.reset(); establecerSeleccion(solicitud.id); establecerAviso(""); }}>
                <Eye aria-hidden="true" /> Ver solicitud
              </Button>
            </footer>
          </li>;
        })}
      </ul>
      {lista.data && <Paginador pagina={pagina} ultima={lista.data.ultimaPagina} total={lista.data.total}
        desde={lista.data.desde} hasta={lista.data.hasta} ocupado={lista.isFetching} cambiar={establecerPagina} />}

      <Dialog open={seleccion !== null} onOpenChange={abierto => { if (!abierto && !ocupado) { establecerSeleccion(null); establecerAviso(""); } }}>
        <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl sm:max-w-2xl" onCloseAutoFocus={evento => { evento.preventDefault(); activador.current?.focus(); }}>
          <DialogHeader>
            <DialogTitle>Detalle de la solicitud</DialogTitle>
            <DialogDescription>{ficha?.razon_social ?? "Consulta la información y el estado de la solicitud."}</DialogDescription>
          </DialogHeader>
          {detalle.isPending && <p role="status">Cargando solicitud…</p>}
          {ficha && <Ficha detalle={ficha} />}
          {(detalle.isError || reintento.isError) && <p role="alert">{mensajeError(detalle.error || reintento.error)}</p>}
          <DialogFooter className="flex-wrap gap-2">
            {ficha?.estado === "pendiente" && (
              <>
                <button type="button" className={buttonVariants()} disabled={ocupado}
                  onClick={() => { decision.reset(); establecerConfirmar(true); }}>Aprobar</button>
                <button type="button" className={buttonVariants({ variant: "destructive" })} disabled={ocupado}
                  onClick={() => { decision.reset(); establecerMotivo(""); establecerRechazo(true); establecerErrorMotivo(""); }}>Rechazar</button>
              </>
            )}
            {ficha?.puede_renovar_activacion && <Button type="button" variant="outline" disabled={ocupado}
              onClick={() => establecerRenovar(true)}>Renovar enlace de activación</Button>}
            {ficha && (ficha.notificacion?.reintentable ?? ficha.notificacion?.estado === "pendiente") && (
              <button type="button" className={buttonVariants({ variant: "outline" })} disabled={ocupado}
                onClick={() => reintento.mutate({ id: seleccion })}>Reintentar aviso</button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {renovar && <ConfirmacionAccion abierta cambiar={establecerRenovar}
        titulo="Renovar enlace de activación" descripcion={'Se enviará un nuevo enlace al representante de ' + ficha?.razon_social + '.'}
        accion="Solicitar nuevo enlace" confirmar={() => reintento.mutate({ id: seleccion, renovacion: true })} />}

      <Dialog open={confirmar} onOpenChange={establecerConfirmar}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle>Aprobar solicitud</DialogTitle>
            <DialogDescription>Se creará el vínculo autorizado y se solicitará el envío del aviso. Esta acción no se puede repetir.</DialogDescription>
          </DialogHeader>
          {decision.isError && <p role="alert">{mensajeError(decision.error)}</p>}
          <DialogFooter className="gap-2">
            <button type="button" className={buttonVariants({ variant: "outline" })} disabled={ocupado}
              onClick={() => establecerConfirmar(false)}>Cancelar</button>
            <button type="button" className={buttonVariants()} disabled={ocupado || seleccion === null}
              onClick={() => decision.mutate({ id: seleccion, tipo: "aprobacion" })}>Confirmar aprobación</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rechazo} onOpenChange={establecerRechazo}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle>Rechazar solicitud</DialogTitle>
            <DialogDescription>Institución: {ficha?.razon_social}. El motivo se enviará por correo.</DialogDescription>
          </DialogHeader>
          <label className="grid gap-1 text-sm font-medium" htmlFor="motivo-rechazo">Motivo
            <textarea id="motivo-rechazo" value={motivo} required minLength={12} maxLength={500} rows={4}
              aria-invalid={Boolean(errorMotivo)} aria-describedby={errorMotivo ? 'error-motivo-rechazo' : undefined}
              className="min-h-24 rounded-md border bg-background px-3 py-2 text-base"
              onChange={evento => establecerMotivo(evento.target.value)} />
          </label>
          {errorMotivo && <p id="error-motivo-rechazo" role="alert" className="text-sm text-destructive">{errorMotivo}</p>}
          {decision.isError && <p role="alert">{mensajeError(decision.error)}</p>}
          <DialogFooter className="gap-2">
            <button type="button" className={buttonVariants({ variant: "outline" })} disabled={ocupado}
              onClick={() => establecerRechazo(false)}>Cancelar</button>
            <button type="button" className={buttonVariants({ variant: "destructive" })} disabled={ocupado}
              onClick={rechazar}>Confirmar rechazo</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Ficha({ detalle }) {
  const grupos = [
    ['Institución', [['Razón social', detalle.razon_social], ['Tipo', tipos[detalle.tipo]], ['NIT', detalle.nit], ['Sede', detalle.sede]]],
    ['Representante', [['Nombre', detalle.representante], ['Correo', detalle.email], ['Teléfono', detalle.telefono]]],
  ];
  return <div className="grid gap-3">
    {grupos.map(([titulo, filas]) => <section key={titulo} className="space-y-2 rounded-lg border bg-muted/25 p-3 sm:p-4">
      <h3 className="font-semibold">{titulo}</h3>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {filas.filter(([, valor]) => valor).map(([etiqueta, valor]) =>
          <div key={etiqueta} className="min-w-0 [overflow-wrap:anywhere]"><dt className="text-muted-foreground">{etiqueta}</dt><dd className="font-medium">{valor}</dd></div>)}
      </dl>
    </section>)}
    <SeguimientoSolicitud detalle={detalle} />
  </div>;
}

function SeguimientoSolicitud({ detalle }) {
  const decision = detalle.decision;
  const aviso = detalle.notificacion;
  const [estadoAviso, tipoAviso] = avisoEstado[aviso?.estado] ?? ['Correo pendiente de decisión', 'neutro'];
  const aprobada = detalle.estado === 'aprobada';
  const pasos = [
    ['Solicitud recibida', 'exito', fecha(detalle.creada_en)],
    decision
      ? [decisionEstado[detalle.estado][0], decisionEstado[detalle.estado][1], [
        fecha(decision.en), decision.responsable, decision.motivo,
      ].filter(Boolean).join(' · ')]
      : ['Pendiente de decisión', 'aviso'],
    [estadoAviso, tipoAviso, aviso?.detalle],
    aprobada && (detalle.activada_en
      ? ['Activación completada', 'exito', fecha(detalle.activada_en)]
      : detalle.requiere_activacion
        ? ['Activación pendiente', 'aviso', detalle.puede_renovar_activacion
          ? 'El enlace anterior venció. Puedes solicitar uno nuevo.'
          : 'El representante debe establecer su contraseña.']
        : ['Activación con cuenta existente', 'neutro']),
    aprobada && detalle.acceso_habilitado && ['Acceso habilitado', 'exito'],
  ];
  return <section className="space-y-3 rounded-lg border bg-card p-3 sm:p-4">
    <h3 className="font-semibold">Estado de la solicitud</h3>
    <ol className="space-y-3 border-l border-border pl-4">
      {pasos.filter(Boolean).map(([titulo, variante, descripcion]) => <li key={titulo} className="space-y-1">
        <EstadoOperativo tono={variante}>{titulo}</EstadoOperativo>
        {descripcion && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{descripcion}</p>}
      </li>)}
    </ol>
  </section>;
}
