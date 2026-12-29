import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { CampoCantidad } from "@/shared/components/campo-numerico";
import { CampoImporte } from "@/shared/components/campo-importe";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { ErrorSesion } from "@/features/acceso/cliente-sesion";
import { formatoCop, guardarPaquete, mensajePaquetes, precioValido, referenciaValida } from "./cliente-paquetes";

const mensajes = {
  referencia: "Usa una referencia única. Puede ser PREMIUM001.",
  nombre: "Ingresa un nombre de hasta 120 caracteres.",
  descripcion: "Usa hasta 1.000 caracteres.",
  precio: "Ingresa un entero de 0 a 4.294.967.295, sin separadores.",
};

export default function EditorPaquete({ paquete, conectado, alCerrar, alRestaurarFoco, alGuardar, alFallar }) {
  const [errores, setErrores] = useState({});
  const [referenciaVisible, cambiarReferencia] = useState(paquete?.referencia ?? "");
  const [precio, setPrecio] = useState(paquete ? String(paquete.precio) : "");
  const formulario = useRef(null);
  const [componentes, setComponentes] = useState(paquete?.componentes ?? []);
  const envio = useMutation({
    mutationFn: ({ datos, referencia }) => guardarPaquete(datos, referencia, paquete),
    retry: false,
    onSuccess: () => alGuardar(paquete ? "Paquete actualizado." : "Paquete creado.", paquete ? "Las ventas nuevas usan estos datos. Las anteriores no cambian." : "Los vendedores ya lo pueden ofrecer si está activo."),
    onError: error => {
      alFallar(error);
      if (!(error instanceof ErrorSesion) || error.estado !== 422) return;
      const campos = error.campos.filter(campo => Object.hasOwn(mensajes, campo));
      setErrores(Object.fromEntries(campos.map(campo => [
        campo, campo === "referencia" ? "Esta referencia ya está en uso o no es válida." : mensajes[campo],
      ])));
      formulario.current?.elements.namedItem(campos[0])?.focus();
    },
  });

  function enviar(evento) {
    evento.preventDefault();
    if (!conectado || envio.isPending) return;
    envio.reset();
    const valores = new FormData(evento.currentTarget);
    const referencia = valores.get("referencia")?.trim() ?? "";
    const nombre = valores.get("nombre").trim();
    const descripcion = valores.get("descripcion").trim();
    const invalidos = {};
    if (!paquete && !referenciaValida.test(referencia)) invalidos.referencia = mensajes.referencia;
    if (!nombre || nombre.length > 120) invalidos.nombre = mensajes.nombre;
    if (descripcion.length > 1000) invalidos.descripcion = mensajes.descripcion;
    if (!precioValido(precio)) invalidos.precio = mensajes.precio;
    if (componentes.some(c => !c.nombre.trim() || c.nombre.length > 120 || !/^[0-9]{1,7}$/.test(String(c.cantidad)) || Number(c.cantidad) < 1 || Number(c.cantidad) > 1000000)) {
      invalidos.componentes = "Revisa los nombres y cantidades enteras de 1 a 1.000.000.";
    }
    setErrores(invalidos);
    const primerError = Object.keys(invalidos)[0];
    if (primerError) {
      evento.currentTarget.elements.namedItem(primerError)?.focus();
      return;
    }
    envio.mutate({ datos: { nombre, descripcion: descripcion || null, precio, componentes: componentes.map(c => ({ ...c, nombre: c.nombre.trim(), cantidad: Number(c.cantidad) })) }, referencia });
  }

  function atributos(campo) {
    return {
      id: `paquete-${campo}`, name: campo, "aria-invalid": Boolean(errores[campo]),
      "aria-describedby": errores[campo] ? `paquete-error-${campo}` : undefined,
      onChange: () => {
        if (errores[campo]) setErrores(anterior => ({ ...anterior, [campo]: undefined }));
      },
    };
  }

  function actualizarReferencia(valor) {
    cambiarReferencia(valor);
    if (errores.referencia) setErrores(anterior => ({ ...anterior, referencia: undefined }));
  }

  const errorCampo = campo => errores[campo] && <p id={`paquete-error-${campo}`} className="text-sm text-error" role="alert">{errores[campo]}</p>;

  return (
    <Dialog open onOpenChange={abierto => { if (!abierto && !envio.isPending) alCerrar(); }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6"
        onCloseAutoFocus={alRestaurarFoco}>
        <DialogHeader className="pr-10">
          <DialogTitle>{paquete ? "Editar paquete" : "Crear paquete"}</DialogTitle>
          <DialogDescription>Completa los datos comerciales del paquete.</DialogDescription>
        </DialogHeader>
        <form ref={formulario} noValidate onSubmit={enviar} className="min-w-0 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="paquete-nombre">Nombre</Label>
            <Input {...atributos("nombre")} placeholder="Escribe el nombre del paquete" required maxLength={120} className="min-h-11" defaultValue={paquete?.nombre} />
            {errorCampo("nombre")}
          </div>
          <div className="space-y-1">
            <Label htmlFor="paquete-referencia">Referencia</Label>
            <Input {...atributos("referencia")} placeholder="Escribe un código corto" required maxLength={40} readOnly={Boolean(paquete)}
              aria-describedby={errores.referencia ? "paquete-error-referencia" : "paquete-ayuda-referencia"}
              className="min-h-11" value={referenciaVisible} onChange={evento => actualizarReferencia(evento.target.value)} />
            <p id="paquete-ayuda-referencia" className="text-xs text-muted-foreground">Usa una referencia única. Puede ser PREMIUM001.</p>
            {!paquete && <Button type="button" variant="outline" className="min-h-11" onClick={() => {
              const base = String(new FormData(formulario.current).get('nombre') ?? '').normalize('NFD')
                .replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'PAQ';
              const sufijo = Array.from(crypto.getRandomValues(new Uint8Array(4)), byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
              actualizarReferencia(base + sufijo);
            }}>Sugerir referencia</Button>}
            {errorCampo("referencia")}
          </div>
          <div className="space-y-1">
            <Label htmlFor="paquete-precio">Precio</Label>
            <CampoImporte {...atributos("precio")} placeholder="Escribe el precio" required
              aria-describedby={errores.precio ? "paquete-error-precio" : "paquete-ayuda-precio"}
              className="min-h-11" value={precio} cambiar={valor => {
                atributos("precio").onChange();
                setPrecio(valor);
              }} />
            <p id="paquete-ayuda-precio" className="text-xs text-muted-foreground">
              {precioValido(precio) ? formatoCop.format(Number(precio)) : "Digita el valor en pesos enteros, sin separadores."}
            </p>
            {errorCampo("precio")}
          </div>
          <div className="space-y-1">
            <Label htmlFor="paquete-descripcion">Descripción (opcional)</Label>
            <Textarea {...atributos("descripcion")} placeholder="Escribe qué incluye" rows={2} maxLength={1000} defaultValue={paquete?.descripcion ?? ""} />
            {errorCampo("descripcion")}
          </div>
          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Productos y servicios incluidos</legend>
            {componentes.map((componente, indice) => (
              <div key={indice} className="grid min-w-0 gap-2 rounded-md border border-border p-2">
                <label className="text-sm">Tipo
                  <select aria-label={'Tipo del componente ' + (indice + 1)} className="campo-base"
                    value={componente.tipo} onChange={e => setComponentes(componentes.map((c, i) => i === indice ? { ...c, tipo: e.target.value } : c))}>
                    <option value="producto">Producto físico</option><option value="servicio">Servicio</option>
                  </select>
                </label>
                <label className="text-sm">Nombre
                  <Input aria-label={'Nombre del componente ' + (indice + 1)} placeholder="Escribe el nombre" maxLength={120} value={componente.nombre}
                    onChange={e => setComponentes(componentes.map((c, i) => i === indice ? { ...c, nombre: e.target.value } : c))} className="min-h-11" />
                </label>
                <label className="text-sm">Cantidad
                  <CampoCantidad aria-label={'Cantidad del componente ' + (indice + 1)} placeholder="Cantidad" value={componente.cantidad}
                    onChange={e => setComponentes(componentes.map((c, i) => i === indice ? { ...c, cantidad: e.target.value } : c))} className="min-h-11" />
                </label>
                <Button type="button" variant="outline" className="min-h-11" onClick={() => setComponentes(componentes.filter((_, i) => i !== indice))}>Quitar componente {indice + 1}</Button>
              </div>
            ))}
            {errorCampo("componentes")}
            <Button type="button" variant="outline" className="min-h-11" disabled={componentes.length >= 50}
              onClick={() => setComponentes([...componentes, { tipo: "producto", nombre: "", cantidad: "1" }])}>Agregar componente</Button>
          </fieldset>
          {!conectado && <p role="status" className="text-sm text-aviso">Recupera la conexión para guardar.</p>}
          {envio.isError && <p role="alert" className="text-sm text-error">{mensajePaquetes(envio.error)}</p>}
          <div className="acciones">
            <Button type="button" variant="outline" className="min-h-11" disabled={envio.isPending} onClick={alCerrar}>Cancelar</Button>
            <Button type="submit" className="min-h-11" disabled={!conectado || envio.isPending}>
              {envio.isPending ? "Guardando…" : paquete ? "Guardar cambios" : "Crear paquete"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
