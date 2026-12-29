import { useEffect, useId, useRef, useState } from 'react';
import { Check, ImageOff, ImagePlus } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Boton } from '@/features/institucion/piezas';
import { cn } from '@/shared/lib/utils';
import { leerImagen, problemaDeImagen } from '@/shared/utils/leer-imagen';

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

/** Elegir o quitar una imagen JPG o PNG de hasta 5 MB. */
export function CampoImagen({ etiqueta, detalle, elegida, alCambiar, error, disabled = false }: {
  etiqueta: string; detalle: string; elegida: ImagenElegida | null; alCambiar: (imagen: ImagenElegida | null) => void; error?: string; disabled?: boolean;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [problema, avisar] = useState('');
  async function elegir(archivo: File | undefined) {
    if (!archivo) return;
    const malo = problemaDeImagen(archivo);
    avisar(malo);
    if (malo) { alCambiar(null); return; }
    try {
      const base64 = await leerImagen(archivo);
      alCambiar({ nombre: archivo.name, base64, vista: `data:${archivo.type};base64,${base64}` });
    } catch { avisar('No pudimos leer la imagen. Elige otra.'); }
  }
  const mensaje = problema || error;
  return <div className="grid gap-2">
    <input ref={entrada} id={id} type="file" accept="image/jpeg,image/png" tabIndex={-1} aria-hidden="true" className="sr-only"
      onChange={evento => { const archivo = evento.target.files?.[0]; evento.target.value = ''; void elegir(archivo); }} />
    <button type="button" disabled={disabled} onClick={() => entrada.current?.click()} aria-describedby={mensaje ? id + '-error' : undefined}
      className="grid min-h-28 w-full justify-items-center gap-1 rounded-xl border-2 border-dashed border-border bg-card p-4 text-center transition-colors hover:border-ring hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
      {elegida ? <img src={elegida.vista} alt="" className="max-h-40 rounded-lg bg-white object-contain" /> : <ImagePlus aria-hidden="true" className="size-7 text-[hsl(var(--interactivo))]" />}
      <strong className="inline-flex items-center gap-2 text-base">{elegida && <Check aria-hidden="true" className="size-5 text-exito" />}{elegida ? 'Imagen agregada' : etiqueta}</strong>
      <span className="text-base text-muted-foreground [overflow-wrap:anywhere]">{elegida ? 'Toca para cambiarla' : detalle}</span>
    </button>
    {elegida && <Boton variante="outline" disabled={disabled} onClick={() => { avisar(''); alCambiar(null); }}>Quitar la imagen</Boton>}
    {mensaje && <p id={id + '-error'} role="alert" className="text-sm font-medium text-error">{mensaje}</p>}
  </div>;
}
