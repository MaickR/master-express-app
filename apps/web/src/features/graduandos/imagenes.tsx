import { useEffect, useId, useRef, useState } from 'react';
import { Check, FileText, ImageOff, ImagePlus } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Boton } from '@/features/institucion/piezas';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';
import { aligerarImagen, leerImagen, problemaDeImagen } from '@/shared/utils/leer-imagen';

/** `vista` queda vacía en un PDF: se muestra su nombre. */
export type ImagenElegida = { nombre: string; base64: string; vista: string };

/** Una imagen que solo se entrega con sesión: se pide como cualquier consulta y no queda en la caché del navegador. */
export function useImagenPrivada(ruta: string, clave: readonly unknown[]) {
  const consulta = useQuery({
    queryKey: ['imagen-privada', ...clave, ruta], retry: false, networkMode: 'always', staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => (await solicitar(ruta, signal)).blob(),
  });
  const [direccion, fijar] = useState('');
  useEffect(() => {
    if (!consulta.data) return;
    const nueva = URL.createObjectURL(consulta.data);
    fijar(nueva);
    return () => { fijar(''); URL.revokeObjectURL(nueva); };
  }, [consulta.data]);
  return { ...consulta, direccion };
}

export function ImagenPrivada({ ruta, clave, alt, className }: { ruta: string; clave: readonly unknown[]; alt: string; className?: string }) {
  const imagen = useImagenPrivada(ruta, clave);
  if (imagen.isError) return <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-border p-4 text-center">
    <ImageOff aria-hidden="true" className="size-7 text-muted-foreground" /><p role="alert" className="text-base">No pudimos mostrar la imagen.</p>
    <Boton variante="outline" onClick={() => void imagen.refetch()}>Volver a intentar</Boton>
  </div>;
  return imagen.direccion ? <img src={imagen.direccion} alt={alt} className={cn('rounded-xl border border-border bg-white object-contain', className)} />
    : <p role="status" className="rounded-xl bg-muted p-6 text-center text-base text-muted-foreground">Abriendo la imagen…</p>;
}

/** El comprobante de un pago: la foto a la vista o el PDF para abrir. */
export function ComprobantePrivado({ ruta, clave, esPdf, alt, className }: { ruta: string; clave: readonly unknown[]; esPdf: boolean; alt: string; className?: string }) {
  return esPdf ? <PdfPrivado ruta={ruta} clave={clave} /> : <ImagenPrivada ruta={ruta} clave={clave} alt={alt} className={className} />;
}

function PdfPrivado({ ruta, clave }: { ruta: string; clave: readonly unknown[] }) {
  const archivo = useImagenPrivada(ruta, clave);
  return <div className="grid justify-items-center gap-3 rounded-xl border border-border bg-muted p-6 text-center">
    <FileText aria-hidden="true" className="size-8 text-[hsl(var(--interactivo))]" />
    {archivo.isError ? <><p role="alert" className="text-base">No pudimos traer el PDF.</p><Boton variante="outline" onClick={() => void archivo.refetch()}>Volver a intentar</Boton></>
      : archivo.direccion ? <a href={archivo.direccion} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: 'outline' }), 'min-h-12 text-base')}>Abrir el PDF del comprobante</a>
        : <p role="status" className="text-base text-muted-foreground">Abriendo el PDF…</p>}
  </div>;
}

/** Elegir o quitar una imagen JPG o PNG de hasta 5 MB. Con `conPdf` también acepta un PDF. */
export function CampoImagen({ etiqueta, detalle, elegida, alCambiar, error, disabled = false, conPdf = false }: {
  etiqueta: string; detalle: string; elegida: ImagenElegida | null; alCambiar: (imagen: ImagenElegida | null) => void; error?: string; disabled?: boolean; conPdf?: boolean;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [problema, avisar] = useState('');
  async function elegir(original: File | undefined) {
    if (!original) return;
    const archivo = await aligerarImagen(original);
    const malo = problemaDeImagen(archivo, conPdf);
    avisar(malo);
    if (malo) { alCambiar(null); return; }
    try {
      const base64 = await leerImagen(archivo);
      alCambiar({ nombre: archivo.name, base64, vista: archivo.type === 'application/pdf' ? '' : `data:${archivo.type};base64,${base64}` });
    } catch { avisar('No pudimos leer el archivo. Elige otro.'); }
  }
  const mensaje = problema || error;
  return <div className="grid gap-2">
    <input ref={entrada} id={id} type="file" accept={conPdf ? 'image/jpeg,image/png,application/pdf' : 'image/jpeg,image/png'} tabIndex={-1} aria-hidden="true" className="sr-only"
      onChange={evento => { const archivo = evento.target.files?.[0]; evento.target.value = ''; void elegir(archivo); }} />
    <button type="button" disabled={disabled} onClick={() => entrada.current?.click()} onDragOver={evento => evento.preventDefault()}
      onDrop={evento => { evento.preventDefault(); void elegir(evento.dataTransfer.files[0]); }} aria-describedby={mensaje ? id + '-error' : undefined} aria-invalid={Boolean(mensaje)}
      className="grid min-h-28 w-full justify-items-center gap-1 rounded-xl border-2 border-dashed border-border bg-card p-4 text-center transition-colors hover:border-ring hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
      {elegida && !elegida.vista ? <FileText aria-hidden="true" className="size-7 text-[hsl(var(--interactivo))]" />
        : elegida ? <img src={elegida.vista} alt="" className="max-h-40 rounded-lg bg-white object-contain" /> : <ImagePlus aria-hidden="true" className="size-7 text-[hsl(var(--interactivo))]" />}
      <strong className="inline-flex items-center gap-2 text-base">{elegida && <Check aria-hidden="true" className="size-5 text-exito" />}{elegida ? conPdf ? 'Comprobante agregado' : 'Imagen agregada' : etiqueta}</strong>
      <span className="text-base text-muted-foreground [overflow-wrap:anywhere]">{elegida ? (elegida.vista ? '' : elegida.nombre + '. ') + 'Toca para cambiar' : detalle}</span>
    </button>
    {elegida && <Boton variante="outline" disabled={disabled} onClick={() => { avisar(''); alCambiar(null); }}>{conPdf ? 'Quitar el comprobante' : 'Quitar la imagen'}</Boton>}
    {mensaje && <p id={id + '-error'} role="alert" className="text-sm font-medium text-error">{mensaje}</p>}
  </div>;
}
