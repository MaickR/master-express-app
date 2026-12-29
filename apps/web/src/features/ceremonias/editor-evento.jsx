import { useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ErrorSesion } from "@/features/acceso/cliente-sesion";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { Textarea } from "@/shared/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { actualizarEvento, camposAlta, crearEvento, mensajeEventos, nombreConSenas } from "./cliente-eventos";
import { CampoCantidad } from "@/shared/components/campo-numerico";
import { CampoHora } from "@/shared/components/campo-hora";
import { CampoFecha } from "@/shared/components/campo-fecha";

const formatoOperativo = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short" });
export const fechaOperativa = (ahora = new Date()) => formatoOperativo.format(ahora);
const estiloSelector = "campo-base";

export function EditorEvento({ evento, ceremoniaId, ayuda, aviso, datosCeremonias, catalogo, conectado, clave, alGuardar, alVencerSesion, institucionInicial, children }) {
  const [abierto, setAbierto] = useState(Boolean(institucionInicial));
  const [institucion, setInstitucion] = useState(institucionInicial ?? "");
  const [repetida, setRepetida] = useState(null);
  const [sede, setSede] = useState("");
  const [cantidad, setCantidad] = useState(1);
  const [errores, setErrores] = useState({});
  const [edicion, setEdicion] = useState(evento);
  const operacion = useRef(null);
  const procesando = useRef(false);
  const opciones = catalogo.data ?? [];
  const sedes = opciones.find(opcion => String(opcion.id) === institucion)?.sedes ?? [];
  const formulario = useRef(null);
  const consultaCliente = useQueryClient();
  const guardado = useMutation({
    mutationFn: datos => evento ? actualizarEvento(evento.id, datos) : crearEvento(datos),
    networkMode: "always",
    gcTime: 0,
  });

  function alternar(valor) {
    if (procesando.current) return;
    setAbierto(valor);
    if (valor) {
      setInstitucion("");
      setSede("");
      setCantidad(1);
      setErrores({});
      setRepetida(null);
      setEdicion(evento);
      guardado.reset();
    }
  }

  function marcar(campos) {
    setErrores(campos);
    formulario.current?.elements.namedItem(Object.keys(campos)[0])?.focus();
  }

  async function guardar(e, otraMismoDia = false) {
    e.preventDefault();
    if (!conectado || procesando.current) return;
    setRepetida(null);
    const datos = new FormData(formulario.current);
    const leer = campo => String(datos.get(campo) ?? "").trim();
    const fecha = ceremoniaId ? edicion.fecha : leer("fecha");
    const leerParticulares = sufijo => {
      const previstos = leer('previstos-ceremonia-' + sufijo);
      return {
        lugar: leer('lugar-ceremonia-' + sufijo) || null,
        graduandos_previstos: previstos === '' ? null : Number(previstos),
        programas_previstos: leer('programas-ceremonia-' + sufijo) || null,
        responsable: leer('responsable-ceremonia-' + sufijo) || null,
        observaciones: leer('observaciones-ceremonia-' + sufijo) || null,
      };
    };
    const instante = new Date(fecha + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !Number.isFinite(instante.getTime()) || instante.toISOString().slice(0, 10) !== fecha) {
      marcar({ fecha: "Ingresa una fecha válida." });
      return;
    }
    if (fecha < fechaOperativa()) {
      marcar({ fecha: "Selecciona hoy o una fecha futura en Colombia." });
      return;
    }
    if (!formulario.current.reportValidity()) return;
    setErrores({});
    let entrada = { fecha, lugar: leer("lugar") || null };
    if (ceremoniaId) {
      const nombre = leer("nombre-" + ceremoniaId);
      if (!nombre) {
        marcar({ ["nombre-" + ceremoniaId]: "Ingresa el nombre de la ceremonia." });
        return;
      }
      entrada = { revision: edicion.revision, ceremonias: [{
        id: ceremoniaId, nombre, hora: leer("hora-" + ceremoniaId) || null,
        ...(edicion.datos_ceremonias_habilitados && leerParticulares(ceremoniaId)),
      }] };
    } else if (evento) {
      const previstos = leer("previstos");
      entrada = {
        ...entrada, revision: edicion.revision,
        graduandos_previstos: previstos === "" ? null : Number(previstos),
        responsable: leer("responsable") || null, observaciones: leer("observaciones") || null,
      };
    } else {
      const ceremonias = Array.from({ length: cantidad }, (_, indice) => ({
        nombre: leer("nueva-ceremonia-" + indice) || null, hora: leer("nueva-hora-" + indice) || null,
        ...(datosCeremonias && leerParticulares("alta-" + indice)),
      }));
      const alta = { ...entrada, institucion_id: Number(institucion), sede_id: Number(sede), numero_ceremonias: cantidad, ceremonias, ...(otraMismoDia ? { confirmar_repetida: true } : {}) };
      const huella = JSON.stringify(alta);
      if (operacion.current && operacion.current.huella !== huella) {
        marcar({ general: "Ya se envió un intento sin confirmación. Revisa la lista y vuelve a ingresar los datos originales para reintentar." });
        return;
      }
      operacion.current ??= { huella, id: crypto.randomUUID() };
      entrada = { ...alta, operation_id: operacion.current.id };
    }
    procesando.current = true;
    try {
      const actualizado = await guardado.mutateAsync(entrada);
      operacion.current = null;
      setAbierto(false);
      alGuardar(actualizado, ceremoniaId ? "Ceremonia actualizada." : evento ? "Evento actualizado." : "Evento creado.", evento ? "Todos los roles ya ven los datos nuevos. Si cambió la fecha, la hora o el lugar, avisamos por correo a la institución." : "Ya aparece en la programación. Puedes inscribir graduandos.");
    } catch (error) {
      if (error instanceof ErrorSesion) {
        if (error.estado === 401) alVencerSesion();
        if (error.estado === 422) {
          operacion.current = null;
          const mensajes = { fecha: "Revisa la fecha operativa en Colombia.", institucion: "Selecciona una institución vigente.", sede: "Selecciona una sede de la institución.", lugar: "Ingresa un lugar de hasta 255 caracteres.", numCer: "Selecciona entre una y seis ceremonias." };
          const campos = error.campos.map(campo => camposAlta[campo]).filter(Boolean);
          marcar(Object.fromEntries(campos.map(campo => [campo, mensajes[campo]])));
        }
        if (error.estado === 409) {
          if (!evento) operacion.current = null;
          if (error.codigo === "graduacion_repetida") setRepetida(error.datos.evento);
          void consultaCliente.invalidateQueries({ queryKey: clave });
        }
      }
    } finally {
      procesando.current = false;
    }
  }

  const avisoCampo = nombre => errores[nombre] && <p id={nombre + "-error"} role="alert" className="text-sm text-error">{errores[nombre]}</p>;
  const atributos = nombre => errores[nombre] ? { "aria-invalid": true, "aria-describedby": nombre + "-error" } : {};

  return (
    <Dialog open={abierto} onOpenChange={alternar}>
      {ayuda ? <TooltipProvider delayDuration={300}><Tooltip>
        <TooltipTrigger asChild><DialogTrigger asChild>{children}</DialogTrigger></TooltipTrigger>
        <TooltipContent>{ayuda}</TooltipContent>
      </Tooltip></TooltipProvider> : <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="pr-10">
          <DialogTitle className="flex items-center gap-2"><CalendarDays aria-hidden="true" className="size-5 shrink-0 text-primary" />{ceremoniaId ? "Editar ceremonia" : evento ? "Editar evento" : "Nuevo evento de graduación"}</DialogTitle>
          <DialogDescription>{evento ? evento.institucion.nombre : "Selecciona la institución y la sede donde se realizará el evento."}</DialogDescription>
        </DialogHeader>
        {!evento && catalogo.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-error">{mensajeEventos(catalogo.error)}</p>
            <Button variant="outline" type="button" onClick={() => catalogo.refetch()}>Volver a cargar instituciones</Button>
          </div>
        )}
        {aviso}
        <form ref={formulario} className="space-y-4" noValidate onSubmit={guardar}>
          <fieldset disabled={guardado.isPending} className="min-w-0 space-y-4">
            {!evento && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="institucion">Institución</Label>
                  <select required id="institucion" name="institucion" className={estiloSelector} value={institucion} {...atributos("institucion")}
                    onChange={e => { setInstitucion(e.target.value); setSede(""); }}>
                    <option value="">{catalogo.isPending ? "Cargando instituciones…" : "Selecciona una institución"}</option>
                    {opciones.map(opcion => <option key={opcion.id} value={opcion.id}>{nombreConSenas(opcion)}</option>)}
                  </select>
                  {!catalogo.isPending && !catalogo.isError && opciones.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay instituciones disponibles para programar.</p>}
                  {avisoCampo("institucion")}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sede">Sede</Label>
                  <select required id="sede" name="sede" className={estiloSelector} value={sede} disabled={!institucion || sedes.length === 0}
                    onChange={e => setSede(e.target.value)} {...atributos("sede")}>
                    <option value="">{institucion && sedes.length === 0 ? "Sin sedes disponibles" : "Selecciona una sede"}</option>
                    {sedes.map(opcion => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}
                  </select>
                  {avisoCampo("sede")}
                </div>
              </>
            )}
            {!ceremoniaId && <>
              <div className="space-y-1">
                <Label htmlFor="fecha">Fecha en Colombia</Label>
                <CampoFecha id="fecha" name="fecha" required min={fechaOperativa()} defaultValue={edicion?.fecha} {...atributos("fecha")} />
                {avisoCampo("fecha")}
              </div>
              <div className="space-y-1">
                <Label htmlFor="lugar">Lugar</Label>
                <Input id="lugar" placeholder="Escribe el lugar" name="lugar" maxLength={255} defaultValue={edicion?.lugar ?? ""} {...atributos("lugar")} />
                {avisoCampo("lugar")}
              </div>
            </>}
            {evento ? (
              <>
                {!ceremoniaId && <>
                  <div className="space-y-1">
                    <Label htmlFor="previstos">Graduandos previstos</Label>
                    <CampoCantidad id="previstos" placeholder="Escribe la cantidad" name="previstos" maximo={4294967295} defaultValue={edicion.graduandos_previstos ?? ""} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="responsable">Responsable operativo del evento</Label>
                    <Input id="responsable" placeholder="Escribe el nombre" name="responsable" maxLength={120} defaultValue={edicion.responsable ?? ""} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="observaciones">Observaciones de operación</Label>
                    <Textarea id="observaciones" placeholder="Escribe lo que el equipo debe saber" name="observaciones" maxLength={2000} defaultValue={edicion.observaciones ?? ""} />
                  </div>
                </>}
                {ceremoniaId && edicion.ceremonias.filter(fila => fila.id === ceremoniaId).map(ceremonia => (
                  <fieldset key={ceremonia.id} className="min-w-0 space-y-2 rounded-md border border-border p-3">
                    <legend className="px-1 text-sm font-semibold">Ceremonia {ceremonia.orden}</legend>
                    <Label htmlFor={"nombre-" + ceremonia.id}>Nombre</Label>
                    <Input id={"nombre-" + ceremonia.id} placeholder="Escribe el nombre de la ceremonia" name={"nombre-" + ceremonia.id} required maxLength={255} defaultValue={ceremonia.nombre}
                      {...atributos("nombre-" + ceremonia.id)} />
                    {avisoCampo("nombre-" + ceremonia.id)}
                    <Label htmlFor={"hora-" + ceremonia.id}>Hora</Label>
                    <CampoHora id={"hora-" + ceremonia.id} name={"hora-" + ceremonia.id} defaultValue={ceremonia.hora?.slice(0, 5) ?? ""} />
                    {edicion.datos_ceremonias_habilitados && <DatosParticulares sufijo={ceremonia.id} datos={ceremonia} />}
                  </fieldset>
                ))}
              </>
            ) : (
              <div className="space-y-1">
                <Label htmlFor="numCer">Número de ceremonias</Label>
                <select id="numCer" name="numCer" className={estiloSelector} {...atributos("numCer")} value={cantidad}
                  onChange={evento => { atributos("numCer").onChange?.(evento); setCantidad(Number(evento.target.value)); }}>
                  {[1, 2, 3, 4, 5, 6].map(numero => <option key={numero} value={numero}>{numero}</option>)}
                </select>
                {avisoCampo("numCer")}
                {Array.from({ length: cantidad }, (_, indice) => <fieldset key={indice} className="min-w-0 space-y-2 rounded-md border p-3">
                  <legend className="px-1 text-sm font-semibold">Ceremonia {indice + 1}</legend>
                  <Label htmlFor={"nueva-ceremonia-" + indice}>Nombre</Label>
                  <Input id={"nueva-ceremonia-" + indice} name={"nueva-ceremonia-" + indice} maxLength={255} placeholder="Escribe el nombre de la ceremonia" />
                  <Label htmlFor={"nueva-hora-" + indice}>Hora (opcional)</Label>
                  <CampoHora id={"nueva-hora-" + indice} name={"nueva-hora-" + indice} />
                  {datosCeremonias && <DatosParticulares sufijo={"alta-" + indice} />}
                </fieldset>)}
              </div>
            )}
          </fieldset>
          {(!conectado || errores.general || guardado.isError) && (
            <p role="alert" className="rounded-md bg-error-suave p-3 text-sm text-error">
              {!conectado ? "Recupera la conexión para guardar el evento." : errores.general || mensajeEventos(guardado.error)}
            </p>
          )}
          {repetida && <div className="aparece grid gap-2 rounded-md border bg-card p-3 text-sm">
            <p>Ese día ya está programada {repetida.lugar ? "en " + repetida.lugar : "sin lugar definido"}: {repetida.ceremonias?.join(", ")}.</p>
            <Button type="button" className="min-h-11" disabled={guardado.isPending} onClick={e => guardar(e, true)}>Sí, es otra: crearla</Button>
          </div>}
          <div className="acciones">
            <Button type="button" variant="outline" className="min-h-11" disabled={guardado.isPending} onClick={() => alternar(false)}>{repetida ? "No, es la misma" : "Cerrar"}</Button>
            <Button type="submit" className="min-h-11" disabled={guardado.isPending || !conectado || (!evento && !sede)}>
              {guardado.isPending ? "Guardando…" : evento ? "Guardar cambios" : "Crear evento"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DatosParticulares({ sufijo, datos }) {
  const campo = nombre => nombre + '-ceremonia-' + sufijo;
  return <div className="grid gap-2">
    <Label htmlFor={campo('lugar')}>Lugar o auditorio de la ceremonia</Label>
    <Input id={campo('lugar')} placeholder="Escribe el lugar" name={campo('lugar')} maxLength={255} defaultValue={datos?.lugar ?? ''} />
    <Label htmlFor={campo('previstos')}>Graduandos previstos en esta ceremonia</Label>
    <CampoCantidad id={campo('previstos')} placeholder="Escribe la cantidad" name={campo('previstos')} maximo={4294967295} defaultValue={datos?.graduandos_previstos ?? ''} />
    <Label htmlFor={campo('programas')}>Grados o programas</Label>
    <Input id={campo('programas')} placeholder="Escribe los grados o programas" name={campo('programas')} maxLength={255} defaultValue={datos?.programas_previstos ?? ''} />
    <Label htmlFor={campo('responsable')}>Responsable operativo de la ceremonia</Label>
    <Input id={campo('responsable')} placeholder="Escribe el nombre" name={campo('responsable')} maxLength={120} defaultValue={datos?.responsable ?? ''}
      aria-describedby={campo('ayuda-responsable')} />
    <p id={campo('ayuda-responsable')} className="text-xs text-muted-foreground">Nombre para coordinar la ceremonia. No concede acceso.</p>
    <Label htmlFor={campo('observaciones')}>Observaciones de la ceremonia</Label>
    <Textarea id={campo('observaciones')} placeholder="Escribe lo que el equipo debe saber" name={campo('observaciones')} maxLength={2000} defaultValue={datos?.observaciones ?? ''} />
  </div>;
}
