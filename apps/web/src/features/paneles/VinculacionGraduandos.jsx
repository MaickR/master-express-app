import { Paginador } from '@/shared/components/paginador';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Link2 } from 'lucide-react';
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/shared/ui/badge";
import { fechaColombiana } from "@/shared/utils/fecha-colombiana";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
  anularVinculoGraduando, corregirVinculoGraduando, ErrorSesion, listarCuentasGraduando,
  listarGraduandosOperativos, mensajeSesion, vincularGraduando,
} from "@/features/acceso/cliente-sesion";

function fecha(valor) {
  return fechaColombiana(valor) || "Sin fecha";
}

function normalizar(valor) {
  return valor.trim().toLocaleLowerCase("es-CO").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");
}

function avisosDeRevision(graduando, cuenta) {
  if (!graduando || !cuenta) return [];
  const avisos = [];
  if (normalizar(graduando.nombre_completo) !== normalizar(cuenta.nombre)) {
    avisos.push("El nombre de la cuenta y el del graduando no coinciden. Revisa el correo y el registro antes de confirmar la vinculación.");
  }
  if (graduando.homonimo) {
    avisos.push("Hay otro graduando con el mismo nombre. No se fusionan personas: el acceso queda en el identificador seleccionado.");
  }
  return avisos;
}

function motivoValido(valor) {
  const limpio = valor.trim();
  return limpio.length >= 12 && limpio.length <= 500 && /\p{L}/u.test(limpio);
}

function mensajeError(error) {
  if (error instanceof ErrorSesion) {
    if (error.aviso) return error.aviso;
    if (error.estado === 401) return "Tu sesión terminó. Inicia sesión de nuevo.";
    if (error.estado === 403) return "Tu cuenta no puede corregir esta vinculación.";
    if (error.estado === 404) return "El graduando o la cuenta ya no está disponible.";
    if (error.estado === 422) return "Revisa el motivo y los identificadores seleccionados.";
  }
  return mensajeSesion(error);
}

export default function VinculacionGraduandos({ actorId, navegar, estadoInicial = "" }) {
  const [pagina, establecerPagina] = useState(1);
  const [paginaCuentas, establecerPaginaCuentas] = useState(1);
  const [busqueda, establecerBusqueda] = useState("");
  const [estadoVinculo, establecerEstadoVinculo] = useState(estadoInicial);
  const [busquedaCuenta, establecerBusquedaCuenta] = useState("");
  const [busquedaEnCurso, escribirBusqueda] = useState("");
  const [cuentaEnCurso, escribirCuenta] = useState("");
  useEffect(() => {
    const espera = setTimeout(() => { establecerBusqueda(busquedaEnCurso.trim()); establecerPagina(1); }, 300);
    return () => clearTimeout(espera);
  }, [busquedaEnCurso]);
  useEffect(() => {
    const espera = setTimeout(() => { establecerBusquedaCuenta(cuentaEnCurso.trim()); establecerPaginaCuentas(1); }, 300);
    return () => clearTimeout(espera);
  }, [cuentaEnCurso]);
  const [graduando, establecerGraduando] = useState(null);
  const [cuentaId, establecerCuentaId] = useState("");
  const [confirmar, establecerConfirmar] = useState(false);
  const [modo, establecerModo] = useState("vincular");
  const [motivo, establecerMotivo] = useState("");
  const [errorMotivo, establecerErrorMotivo] = useState("");
  const [anular, establecerAnular] = useState(null);
  const [resultado, establecerResultado] = useState(null);
  const activadorRevision = useRef(null);
  const filtroGraduandos = useRef(null);
  const cliente = useQueryClient();
  const lista = useQuery({
    queryKey: ["vinculos-graduandos", actorId, pagina, busqueda, estadoVinculo],
    queryFn: ({ signal }) => listarGraduandosOperativos(pagina, signal, busqueda.trim(), estadoVinculo),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
  const cuentas = useQuery({
    queryKey: ["cuentas-graduando", actorId, paginaCuentas, busquedaCuenta],
    queryFn: ({ signal }) => listarCuentasGraduando(paginaCuentas, signal, busquedaCuenta.trim()),
    enabled: graduando !== null,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
  const cerrarDialogos = async () => {
    establecerConfirmar(false);
    establecerAnular(null);
    establecerGraduando(null);
    establecerCuentaId("");
    establecerMotivo("");
    establecerErrorMotivo("");
    await cliente.invalidateQueries({ queryKey: ["vinculos-graduandos"] });
    await cliente.invalidateQueries({ queryKey: ["cuentas-graduando"] });
    await cliente.invalidateQueries({ queryKey: ["gestion-graduandos"] });
  };
  const correccion = useMutation({
    mutationFn: () => corregirVinculoGraduando(graduando.vinculo.id, Number(cuentaId), motivo.trim()),
    onSuccess: async (respuesta) => {
      establecerResultado({
        id: respuesta.data.id,
        cuenta: respuesta.data.cuenta,
        graduando: respuesta.data.graduando,
        decidida_en: respuesta.data.decidida_en,
        anterior: respuesta.anterior,
      });
      await cerrarDialogos();
    },
  });
  const anulacion = useMutation({
    mutationFn: () => anularVinculoGraduando(anular.vinculo.id, motivo.trim()),
    onSuccess: async (respuesta) => {
      establecerResultado({
        id: respuesta.data.id,
        anulado: true,
        cuenta: { id: respuesta.data.cuenta_id, nombre: respuesta.data.cuenta_nombre },
      });
      await cerrarDialogos();
    },
  });
    const vinculacion = useMutation({
    mutationFn: () => vincularGraduando(graduando.id, Number(cuentaId)),
    onSuccess: async (respuesta) => {
      establecerResultado(respuesta.data);
      await cerrarDialogos();
    },
  });
  const visibles = lista.data?.data ?? [];
  const cuentasVisibles = cuentas.data?.data ?? [];
  const cuenta = cuentasVisibles.find(item => String(item.id) === cuentaId)
    ?? (cuentas.data?.data ?? []).find(item => String(item.id) === cuentaId);
  const avisos = avisosDeRevision(graduando, cuenta);
  const ocupado = vinculacion.isPending || correccion.isPending || anulacion.isPending;
  const errorActivo = vinculacion.error || correccion.error || anulacion.error;

  function preparar(item, siguienteModo, activador) {
    activadorRevision.current = activador;
    establecerModo(siguienteModo);
    establecerGraduando(item);
    establecerCuentaId("");
    establecerPaginaCuentas(1);
    establecerBusquedaCuenta("");
    escribirCuenta("");
    establecerMotivo("");
    establecerErrorMotivo("");
    establecerConfirmar(false);
    vinculacion.reset();
    correccion.reset();
  }

  function pedirConfirmacion() {
    if (modo === "corregir" && !motivoValido(motivo)) {
      establecerErrorMotivo("Escribe el motivo con un texto claro de al menos 12 caracteres.");
      return;
    }
    establecerErrorMotivo("");
    establecerConfirmar(true);
  }

  function pedirAnulacion() {
    if (!motivoValido(motivo)) {
      establecerErrorMotivo("Escribe el motivo con un texto claro de al menos 12 caracteres.");
      return;
    }
    establecerErrorMotivo("");
    anulacion.mutate();
  }

  return (
    <section aria-label="Vinculación de cuentas de graduandos" className="space-y-4">
      <EncabezadoOperativo titulo="Vinculación de cuentas de graduandos" icono={Link2}
        descripcion="Vincula una cuenta de acceso con la identidad del graduando. Las inscripciones y las asignaciones de vendedores se gestionan por separado." />
      <div className="grid items-end gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_auto]">
      <label className="grid max-w-md gap-1 text-sm font-medium" htmlFor="buscar-graduando-operativo">
        Buscar graduando
        <input ref={filtroGraduandos} id="buscar-graduando-operativo" type="search" maxLength={150} value={busquedaEnCurso} onChange={evento => escribirBusqueda(evento.target.value)}
          placeholder="Nombre o documento"
          className="h-11 rounded-md border border-input bg-background px-3 text-base" />
      </label>
      <label className="grid max-w-md gap-1 text-sm font-medium" htmlFor="estado-vinculo-graduando">
        Estado de vinculación
        <select id="estado-vinculo-graduando" value={estadoVinculo}
          onChange={evento => { establecerEstadoVinculo(evento.target.value); establecerPagina(1); }}
          className="h-11 rounded-md border border-input bg-background px-3 text-base">
          <option value="">Todos</option>
          <option value="activa">Con vínculo activo</option>
          <option value="sin_vinculo">Sin vínculo activo</option>
        </select>
      </label>

      {(busquedaEnCurso || estadoVinculo) && <Button type="button" variant="outline" className="min-h-11" onClick={() => {
        escribirBusqueda(""); establecerBusqueda(""); establecerEstadoVinculo(""); establecerPagina(1);
      }}>Limpiar filtros</Button>}

      </div>

      {(lista.isError || (errorActivo && !confirmar && !anular)) && (
        <p role="alert" className="text-sm text-destructive">{mensajeError(lista.error || errorActivo)}</p>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {lista.isPending ? "Cargando graduandos…" : ""}
        {resultado?.anulado && !lista.isPending
          ? 'La cuenta perdió el acceso al perfil operativo. Las inscripciones se conservan.'
          : ""}
        {resultado && !resultado.anulado && !lista.isPending
          ? `${resultado.cuenta.nombre} ya tiene acceso al perfil de ${resultado.graduando.nombre_completo}.`
          : ""}
      </p>
      {lista.data?.total > 0 && <p className="text-sm text-muted-foreground">{lista.data.total} graduandos</p>}
      {!lista.isFetching && lista.data && visibles.length === 0 && (
        <p className="text-sm text-muted-foreground">No hay graduandos operativos para este filtro.</p>
      )}

      <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {visibles.map(item => (
          <li key={item.id}>
            <Card className="h-full overflow-hidden shadow-none">
              <CardHeader className="space-y-2 border-b bg-muted/35 p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <AvatarIniciales nombre={item.nombre_completo} />
                  <CardTitle className="min-w-0 flex-1 font-heading text-lg leading-snug [overflow-wrap:anywhere]">
                    {item.nombre_completo}
                  </CardTitle>
                  <EstadoOperativo tono={item.vinculo ? "exito" : "aviso"}>{item.vinculo ? "Vinculada" : "Sin vínculo"}</EstadoOperativo>
                </div>
                <CardDescription className="space-y-1 text-sm">
                  <span className="block">Documento <strong className="font-medium text-foreground">{item.documento ?? "No registrado"}</strong></span>
                  {item.homonimo && <Badge variant="secondary">Nombre compartido</Badge>}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 p-4 sm:p-5">
                <h3 className="text-sm font-semibold">Inscripciones en ceremonias</h3>
                {item.inscripciones?.length > 0 ? <ul aria-label="Inscripciones" className="space-y-1 text-sm text-muted-foreground">
                  {item.inscripciones.map(fila => <li key={fila.id} className="rounded-lg border p-3">
                    <dl className="grid gap-x-3 gap-y-1 sm:grid-cols-2">
                      {[['Institución', fila.institucion], ['Evento', fila.evento], ['Ceremonia', fila.ceremonia],
                        ['Programa', fila.programa ?? 'Sin registrar'], ['Fecha del evento', fecha(fila.fecha)]]
                        .filter(([, dato]) => dato).map(([etiqueta, dato]) => <div key={etiqueta} className="[overflow-wrap:anywhere]">
                          <dt>{etiqueta}</dt><dd className="font-medium text-foreground">{dato}</dd>
                        </div>)}
                    </dl>
                  </li>)}
                  {item.inscripciones_total > item.inscripciones.length && <li>{item.inscripciones_total - item.inscripciones.length} inscripciones anteriores</li>}
                </ul> : <p className="text-sm text-muted-foreground">Sin inscripciones registradas</p>}
                {navegar && <Button type="button" variant="outline" className="min-h-11 whitespace-normal"
                  onClick={() => navegar('registros', { graduando_id: String(item.id) })}>Gestionar inscripciones</Button>}
                {item.vinculo ? (
                  <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                    <div className="text-sm leading-relaxed [overflow-wrap:anywhere]">
                      <h4 className="font-semibold">Cuenta de acceso</h4>
                      <p>{item.vinculo.cuenta_nombre ?? "Sin nombre registrado"}</p>
                      {item.vinculo.cuenta_correo && <p>{item.vinculo.cuenta_correo}</p>}
                      <p className="text-muted-foreground">Vinculada el {fecha(item.vinculo.decidida_en)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" className="min-h-11 h-auto whitespace-normal" onClick={evento => preparar(item, "corregir", evento.currentTarget)}>
                        Corregir vínculo
                      </Button>
                      <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal"
                        onClick={() => { establecerAnular(item); establecerMotivo(""); establecerErrorMotivo(""); anulacion.reset(); }}>
                        Anular vínculo
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button type="button" className="min-h-11 h-auto whitespace-normal" onClick={evento => preparar(item, "vincular", evento.currentTarget)}>
                    Vincular cuenta de acceso
                  </Button>
                )}
                {item.anteriores?.length > 0 && (
                  <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Consultar historial de vínculos</summary>
                  <ul className="space-y-2 border-t border-border pt-3 text-sm text-muted-foreground">
                    {item.anteriores.map(anterior => (
                      <li key={anterior.id} className="[overflow-wrap:anywhere]">
                        {`Vínculo anterior anulado · ${anterior.cuenta_nombre ?? "Cuenta sin nombre registrado"} · ${fecha(anterior.anulado_en)}. ${anterior.motivo ?? ""}`}
                      </li>
                    ))}
                  </ul></details>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      {lista.data && <Paginador pagina={pagina} hayMas={lista.data.hayMas} total={lista.data.total}
        desde={lista.data.desde} hasta={lista.data.hasta} ocupado={lista.isFetching} cambiar={establecerPagina} />}

      <Dialog open={graduando !== null} onOpenChange={abierto => { if (!abierto && !ocupado) establecerGraduando(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={evento => {
          evento.preventDefault();
          const destino = activadorRevision.current?.isConnected ? activadorRevision.current : filtroGraduandos.current;
          destino?.focus({ preventScroll: true });
        }}>
          <DialogHeader>
            <DialogTitle>{modo === "corregir" ? "Corregir vinculación" : "Revisar identidades"}</DialogTitle>
            <DialogDescription>
              {modo === "corregir"
                ? "La cuenta anterior pierde el acceso al confirmar. Las inscripciones, ceremonias y pagos permanecen donde están."
                : "Elige una cuenta elegible y compara los identificadores. El servidor vuelve a autorizar la decisión."}
            </DialogDescription>
          </DialogHeader>
          {graduando && (
            <div className="space-y-4 text-sm">
              <p className="[overflow-wrap:anywhere]">
                <span className="font-medium text-foreground">{graduando.nombre_completo}</span>
                {graduando.documento && ' · Documento ' + graduando.documento}
              </p>
              {modo === "corregir" && graduando.vinculo && (
                <p className="rounded-md border border-border bg-muted p-3 [overflow-wrap:anywhere]">
                  {`Cuenta actual · ${graduando.vinculo.cuenta_nombre ?? 'Nombre sin registrar'}. Al confirmar, esa cuenta perderá el acceso.`}
                </p>
              )}
              <label className="grid gap-1 font-medium" htmlFor="buscar-cuenta-graduando">
                Buscar cuenta
                <input id="buscar-cuenta-graduando" type="search" maxLength={150} value={cuentaEnCurso}
                  onChange={evento => { escribirCuenta(evento.target.value); establecerCuentaId(""); }}
                  placeholder="Nombre o correo"
                  className="h-11 rounded-md border border-input bg-background px-3 text-base font-normal" />
              </label>
              {cuentas.isPending && <p role="status">Cargando cuentas…</p>}
              {cuentas.isError && <p role="alert" className="text-destructive">{mensajeError(cuentas.error)}</p>}
              {cuentas.data && cuentasVisibles.length === 0 && (
                <p>No hay cuentas de Graduando elegibles para esta búsqueda. Una cuenta elegible está activa, tiene el correo verificado y todavía no tiene vinculación.</p>
              )}
              <fieldset className="space-y-2">
                <legend className="sr-only">Cuenta de Graduando</legend>
                {cuentasVisibles.map(item => (
                  <label key={item.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border p-3">
                    <input className="mt-1 size-4" type="radio" name="cuenta-graduando" value={item.id}
                      checked={cuentaId === String(item.id)} onChange={() => establecerCuentaId(String(item.id))} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="block font-medium">{item.nombre}</span>
                      <span className="block text-muted-foreground">{item.correo}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              {modo === "corregir" && (
                <label className="grid gap-1 font-medium" htmlFor="motivo-correccion">
                  Motivo de la corrección
                  <textarea id="motivo-correccion" value={motivo} onChange={evento => establecerMotivo(evento.target.value)}
                    required minLength={12} maxLength={500} rows={3}
                    className="rounded-md border border-input bg-background px-3 py-2 text-base font-normal" />
                  {errorMotivo && <span className="font-normal text-destructive">{errorMotivo}</span>}
                </label>
              )}
              {avisos.length > 0 && (
                <ul className="space-y-2 rounded-md border border-border bg-muted p-3 text-muted-foreground">
                  {avisos.map(aviso => <li key={aviso}>{aviso}</li>)}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="min-h-11" disabled={paginaCuentas === 1 || cuentas.isPending}
                  onClick={() => establecerPaginaCuentas(actual => Math.max(1, actual - 1))}>Anterior</Button>
                <Button type="button" variant="outline" className="min-h-11" disabled={!cuentas.data?.hayMas || cuentas.isPending}
                  onClick={() => establecerPaginaCuentas(actual => actual + 1)}>Siguiente</Button>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" className="min-h-11" disabled={!cuenta || ocupado} onClick={pedirConfirmacion}>
              {modo === "corregir" ? "Revisar la corrección" : "Revisar y confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmar} onOpenChange={abierto => { if (!ocupado) establecerConfirmar(abierto); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{modo === "corregir" ? "Confirmar la corrección" : "Confirmar vinculación"}</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2 [overflow-wrap:anywhere]">
              <span className="block">
                {cuenta?.nombre} ({cuenta?.correo}) tendrá acceso al perfil de {graduando?.nombre_completo}.
              </span>
              {modo === "corregir" && (
                <span className="block">
                  {`La cuenta de ${graduando?.vinculo?.cuenta_nombre ?? 'la persona vinculada'} pierde acceso. Las inscripciones quedan en sus ceremonias.`}
                </span>
              )}
              {avisos.map(aviso => <span key={aviso} className="block">{aviso}</span>)}
              {modo === "vincular" && <span className="block">Esta acción no modifica inscripciones ni pagos.</span>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {errorActivo && <p role="alert" className="text-sm text-destructive">{mensajeError(errorActivo)}</p>}
          <p role="status" className="text-sm text-muted-foreground">{ocupado ? "Guardando la decisión…" : ""}</p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={ocupado}>Volver</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" disabled={ocupado || !cuenta} onClick={evento => {
              evento.preventDefault();
              if (modo === "corregir") correccion.mutate();
              else vinculacion.mutate();
            }}>
              {modo === "corregir" ? "Confirmar corrección" : "Confirmar vinculación"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={anular !== null} onOpenChange={abierto => { if (!abierto && !ocupado) establecerAnular(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anular vinculación</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {`La cuenta de ${anular?.vinculo?.cuenta_nombre ?? 'la persona vinculada'} perderá el acceso al registro de ${anular?.nombre_completo ?? 'este graduando'}. Las inscripciones se conservan.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="grid gap-1 text-sm font-medium" htmlFor="motivo-anulacion">
            Motivo de la anulación
            <textarea id="motivo-anulacion" value={motivo} onChange={evento => establecerMotivo(evento.target.value)}
              required minLength={12} maxLength={500} rows={3}
              className="rounded-md border border-input bg-background px-3 py-2 text-base font-normal" />
            {errorMotivo && <span className="font-normal text-destructive">{errorMotivo}</span>}
          </label>
          {anulacion.isError && <p role="alert" className="text-sm text-destructive">{mensajeError(anulacion.error)}</p>}
          <p role="status" className="text-sm text-muted-foreground">{anulacion.isPending ? "Anulando la vinculación…" : ""}</p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={ocupado}>Volver</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" disabled={ocupado} onClick={evento => {
              evento.preventDefault();
              pedirAnulacion();
            }}>
              Confirmar anulación
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
