import { avisar } from '@/shared/utils/avisar';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { AccionIcono, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { useContext, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Eye, Package, Pencil, Plus, Power } from "lucide-react";
import { ErrorSesion } from "@/features/acceso/cliente-sesion";
import { ContextoSesion } from "@/features/acceso/contexto-sesion";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { useFiltrosAutomaticos } from "@/shared/hooks/usar-filtros-automaticos";
import { fechaColombiana } from "@/shared/utils/fecha-colombiana";
import { Paginador } from "@/shared/components/paginador";
import { omitirTooltipAlRestaurarFoco } from "@/shared/ui/tooltip";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import EditorPaquete from "./editor-paquete";
import { cambiarEstadoPaquete, cuantasFotos, formatoCop, listarPaquetes, mensajePaquetes, retirarPaquete } from "./cliente-paquetes";

function escucharConexion(avisar) {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

const leerConexion = () => navigator.onLine;

function EstadoPaquete({ activo }) {
  return <EstadoOperativo tono={activo ? "exito" : "neutro"}>{activo ? "Activo" : "Inactivo"}</EstadoOperativo>;
}

function Accion({ icono: Icono, texto, nombre, alPulsar, inhabilitada }) {
  return <AccionIcono icono={Icono} etiqueta={texto} aria-label={`${texto}: ${nombre}`}
    aria-haspopup="dialog" onClick={alPulsar} disabled={inhabilitada} />;
}

function ConfirmarEstado({ paquete, retiro, papeleraDisponible, conectado, alCerrar, alRestaurarFoco, alGuardar, alFallar }) {
  const accion = retiro ? "Retirar" : paquete.activo ? "Desactivar" : "Activar";
  const cambio = useMutation({
    mutationFn: () => retiro ? retirarPaquete(paquete) : cambiarEstadoPaquete(paquete),
    retry: false,
    onSuccess: resultado => alGuardar(retiro
      ? resultado.en_papelera ? "Paquete retirado." : "Paquete inactivo."
      : paquete.activo ? "Paquete desactivado." : "Paquete activado.",
    retiro && resultado.en_papelera ? "Puedes restaurarlo desde Papelera." : retiro || paquete.activo ? "Ya no se ofrece. Lo encuentras en Inactivos." : "Los vendedores ya lo pueden ofrecer."),
    onError: alFallar,
  });

  return (
    <AlertDialog open onOpenChange={abierto => { if (!abierto && !cambio.isPending) alCerrar(); }}>
      <AlertDialogContent className="w-[calc(100%-1rem)] max-w-md rounded-lg p-4 sm:p-6" onCloseAutoFocus={alRestaurarFoco}>
        <AlertDialogHeader>
          <AlertDialogTitle>{accion} paquete</AlertDialogTitle>
          <AlertDialogDescription className="break-words">
            {retiro ? papeleraDisponible
              ? `«${paquete.nombre}» pasará a Papelera. Puedes restaurarlo como inactivo. Sus ventas y recibos se conservan.`
              : `«${paquete.nombre}» quedará inactivo y se podrá reactivar. Se conserva su historia comercial.` : paquete.activo
              ? `«${paquete.nombre}» dejará de ofrecerse hasta que decidas activarlo de nuevo.`
              : `«${paquete.nombre}» volverá a estar disponible en el catálogo activo.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {!conectado && <p role="status" className="text-sm text-aviso">Recupera la conexión para confirmar el cambio.</p>}
        {cambio.isError && <p role="alert" className="text-sm text-error">{mensajePaquetes(cambio.error)}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={cambio.isPending}>Cancelar</AlertDialogCancel>
          <Button type="button" variant={retiro || paquete.activo ? 'destructive' : 'default'} onClick={() => cambio.mutate()} disabled={!conectado || cambio.isPending}>
            {cambio.isPending ? "Guardando…" : accion}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function GestionPrecios({ actorId }) {
  const [filtros, setFiltros] = useState({});
  const [pagina, setPagina] = useState(1);
  const [dialogo, setDialogo] = useState(null);
  const encabezado = useRef(null);
  const activador = useRef(null);
  const sesion = useContext(ContextoSesion);
  const cliente = useQueryClient();
  const conectado = useSyncExternalStore(escucharConexion, leerConexion);
  const clave = ["catalogo-paquetes", actorId];
  const consulta = useQuery({
    queryKey: [...clave, pagina, filtros],
    queryFn: ({ signal }) => listarPaquetes(pagina, filtros, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    refetchInterval: 15000,
  });
  const accesoDenegado = consulta.error instanceof ErrorSesion && [401, 403].includes(consulta.error.estado);
  const listado = accesoDenegado ? undefined : consulta.data;
  const fechaConsulta = listado ? fechaColombiana(consulta.dataUpdatedAt) : null;
  const { formulario, modificado } = useFiltrosAutomaticos(nuevos => {
    setFiltros(nuevos);
    setPagina(1);
  });

  function abrir(evento, tipo, paquete) {
    activador.current = evento.currentTarget;
    setDialogo({ tipo, paquete });
  }

  function restaurarFoco(evento) {
    evento.preventDefault();
    requestAnimationFrame(() => {
      const control = activador.current;
      if (control?.isConnected && !control.disabled) {
        omitirTooltipAlRestaurarFoco(control);
        control.focus();
      } else {
        encabezado.current?.focus();
      }
    });
  }

  function alGuardar(mensaje, queSigue) {
    const cambiaListado = dialogo.tipo === "retiro" && listado?.papelera_disponible
      || ["retiro", "estado"].includes(dialogo.tipo) && filtros.estado;
    if (cambiaListado) activador.current = null;
    if (cambiaListado && listado?.data.length === 1 && pagina > 1) setPagina(pagina - 1);
    setDialogo(null);
    void cliente.invalidateQueries({ queryKey: clave });
    avisar.exito(mensaje, queSigue);
  }

  function alFallar(error) {
    if (!(error instanceof ErrorSesion)) return;
    if ([401, 403].includes(error.estado)) void sesion?.comprobar();
    if ([401, 403, 409].includes(error.estado)) void cliente.invalidateQueries({ queryKey: clave });
  }

  const opcionesDialogo = {
    conectado, alCerrar: () => setDialogo(null), alRestaurarFoco: restaurarFoco, alGuardar, alFallar,
  };

  return (
    <section aria-labelledby="catalogo-titulo" className="min-w-0 space-y-5">
      <EncabezadoOperativo ayuda={<AyudaModulo id="paquetes" />} id="catalogo-titulo" titulo="Paquetes" icono={Package} referencia={encabezado}
        descripcion="Administra los precios, componentes y disponibilidad del catálogo comercial."
        acciones={<Button type="button" onClick={evento => abrir(evento, "editor")}
          disabled={!conectado || !listado}><Plus aria-hidden="true" /> Nuevo paquete</Button>} />
      {listado && <p className="text-sm text-muted-foreground">{listado.meta.total} {listado.meta.total === 1 ? "paquete" : "paquetes"}</p>}

      {!conectado && <p role="status" className="rounded-md bg-aviso-suave p-3 text-sm text-aviso">
        Sin conexión. La información que sigue abierta puede estar desactualizada.
        {fechaConsulta && ` Última consulta: ${fechaConsulta}.`}
      </p>}
      <form aria-label="Filtrar paquetes" {...formulario}
        className="panel-filtros">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="catalogo-buscar">Buscar por nombre o referencia</Label>
          <Input id="catalogo-buscar" placeholder="Busca por nombre o referencia" name="buscar" maxLength={120} type="search" />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="catalogo-estado">Estado</Label>
          <select id="catalogo-estado" name="estado"
            className="campo-base">
            <option value="">Todos</option>
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
          </select>
        </div>
        {modificado && <Button type="reset" variant="outline">Limpiar filtros</Button>}
      </form>

      {consulta.isPending && consulta.fetchStatus !== "paused" && <p role="status" className="text-sm text-muted-foreground">Cargando paquetes…</p>}
      {consulta.isError && <div className="space-y-2">
        <p role="alert" className="text-sm text-error">{mensajePaquetes(consulta.error)}</p>
        <Button type="button" variant="outline" disabled={!conectado || consulta.isFetching}
          onClick={() => consulta.refetch()}>Volver a intentar</Button>
      </div>}
      {!consulta.isFetching && listado?.data.length === 0 && <Card>
        <CardContent className="p-6 text-center text-muted-foreground">
          <Package aria-hidden="true" className="mx-auto mb-2 size-7" />
          <p>{pagina > 1 || filtros.buscar || filtros.estado ? "No hay paquetes en esta página o con estos filtros." : "Todavía no hay paquetes en el catálogo."}</p>
        </CardContent>
      </Card>}
      {listado && (
        <ul aria-label="Paquetes del catálogo" className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {listado.data.map(paquete => (
            <li key={paquete.id} className="min-w-0">
              <Card className="h-full">
                <CardContent className="flex h-full flex-col p-0">
                  <header className="space-y-2 rounded-t-lg border-b bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="break-all text-xs font-medium">{paquete.referencia}</span>
                      <EstadoPaquete activo={paquete.activo} />
                    </div>
                    <h3 className="break-words font-heading font-semibold">{paquete.nombre}</h3>
                    <p className="break-words font-heading text-2xl font-bold tabular-nums">{formatoCop.format(paquete.precio)}</p>
                  </header>
                  <div className="grow p-4">
                    <p className="text-sm font-semibold">Componentes</p>
                    {paquete.componentes.length ? <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                      {paquete.componentes.slice(0, 3).map((componente, indice) =>
                        <li key={indice} className="break-words">{componente.cantidad} × {componente.nombre}</li>)}
                      {paquete.componentes.length > 3 && <li>+ {paquete.componentes.length - 3} en el detalle</li>}
                    </ul> : <p className="mt-1 text-sm text-muted-foreground">Sin componentes registrados.</p>}
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-sm"><div><dt className="text-muted-foreground">Fotos digitales</dt><dd className="font-semibold">{cuantasFotos(paquete.fotos_digitales)}</dd></div>
                      <div><dt className="text-muted-foreground">Fotos impresas</dt><dd className="font-semibold">{cuantasFotos(paquete.fotos_impresas)}</dd></div></dl>
                    {paquete.vende_portal && <p className="mt-2 text-sm font-semibold text-interactivo">Se vende en el portal</p>}
                  </div>
                  <footer className="flex flex-wrap justify-end gap-1 border-t px-2 py-1">
                    <Accion icono={Eye} texto="Ver detalle" nombre={paquete.nombre} alPulsar={evento => abrir(evento, "detalle", paquete)} />
                    <Accion icono={Pencil} texto="Editar" nombre={paquete.nombre} inhabilitada={!conectado}
                      alPulsar={evento => abrir(evento, "editor", paquete)} />
                    <Accion icono={Power} texto={paquete.activo ? "Desactivar" : "Activar"} nombre={paquete.nombre} inhabilitada={!conectado}
                      alPulsar={evento => abrir(evento, "estado", paquete)} />
                    {(paquete.activo || listado.papelera_disponible) && <Accion icono={Archive} texto="Retirar del catálogo" nombre={paquete.nombre} inhabilitada={!conectado}
                      alPulsar={evento => abrir(evento, "retiro", paquete)} />}
                  </footer>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {listado && <Paginador pagina={pagina} ultima={listado.meta.last_page} total={listado.meta.total}
        desde={listado.meta.from} hasta={listado.meta.to} ocupado={!conectado || consulta.isFetching} cambiar={setPagina} etiqueta="Páginas del catálogo" />}

      {!accesoDenegado && dialogo?.tipo === "editor" && <EditorPaquete paquete={dialogo.paquete} {...opcionesDialogo} />}
      {!accesoDenegado && ["estado", "retiro"].includes(dialogo?.tipo) &&
        <ConfirmarEstado paquete={dialogo.paquete} retiro={dialogo.tipo === "retiro"} papeleraDisponible={listado?.papelera_disponible} {...opcionesDialogo} />}
      {!accesoDenegado && dialogo?.tipo === "detalle" && <Dialog open onOpenChange={opcionesDialogo.alCerrar}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6"
          onCloseAutoFocus={restaurarFoco}>
          <DialogHeader className="min-w-0 pr-10">
            <DialogTitle className="break-words">{dialogo.paquete.nombre}</DialogTitle>
            <DialogDescription>Referencia: {dialogo.paquete.referencia}</DialogDescription>
          </DialogHeader>
          <div className="min-w-0 space-y-2">
            <div className="flex justify-end"><EstadoPaquete activo={dialogo.paquete.activo} /></div>
            <ul className="space-y-1 text-sm">{dialogo.paquete.componentes.map((c, i) => <li key={i} className="break-words">{c.cantidad} × {c.nombre} · {c.tipo === "producto" ? "Producto físico" : "Servicio"}</li>)}</ul>
            <p className="text-sm">Fotos digitales: {cuantasFotos(dialogo.paquete.fotos_digitales)} · Fotos impresas: {cuantasFotos(dialogo.paquete.fotos_impresas)}</p>
            <p className="text-sm">{dialogo.paquete.vende_portal ? "Se vende en el portal" : "No se vende en el portal"}</p>
            <p className="text-lg font-bold tabular-nums">{formatoCop.format(dialogo.paquete.precio)}</p>
            {dialogo.paquete.descripcion && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{dialogo.paquete.descripcion}</p>}
          </div>
        </DialogContent>
      </Dialog>}
    </section>
  );
}
