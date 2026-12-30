import { useEffect, useRef, useState, type ComponentProps, type ComponentType, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { direccionDeArchivo } from '@/features/acceso/cliente-sesion';
import { cn } from '@/shared/lib/utils';
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog';

type Suelto = Record<string, unknown> & { children?: ReactNode };
const Ventana = Dialog as ComponentType<Suelto>;
const Contenido = DialogContent as unknown as ComponentType<Suelto>;
const Titulo = DialogTitle as unknown as ComponentType<Suelto>;

/**
 * Una foto privada. La API revisa el permiso en cada pedido y lleva a un enlace que vence, así que no se guarda la dirección:
 * si falla, «Volver a intentar» pide otro.
 */
export function FotoPrivada({ ruta, alt, className, ...props }: { ruta: string; alt: string } & Omit<ComponentProps<'img'>, 'src'>) {
  const [intento, repetir] = useState(0);
  const [fallo, marcar] = useState(false);
  useEffect(() => { marcar(false); }, [ruta]);
  if (fallo) return <span className="grid size-full place-content-center justify-items-center gap-1 bg-muted p-2 text-center text-sm text-foreground">
    <ImageOff aria-hidden="true" className="size-6 text-muted-foreground" />
    <span role="status">No se pudo abrir la foto.</span>
    {/* Es un span porque la miniatura completa puede ser un botón. */}
    <span role="button" tabIndex={0} className="grid min-h-11 place-items-center font-semibold underline underline-offset-4"
      onClick={evento => { evento.stopPropagation(); marcar(false); repetir(intento + 1); }}
      onKeyDown={evento => { if (evento.key === 'Enter' || evento.key === ' ') { evento.preventDefault(); evento.stopPropagation(); marcar(false); repetir(intento + 1); } }}>Volver a intentar</span>
  </span>;
  return <img key={intento} src={direccionDeArchivo(ruta) + (intento ? '?intento=' + intento : '')} alt={alt} loading="lazy" decoding="async" draggable={false} className={cn('bg-muted', className)} onError={() => marcar(true)} {...props} />;
}

/** Fotos a pantalla completa. Se pasan con el dedo, con las flechas del teclado o con los botones. */
export function Visor<T extends { id: number }>({ fotos, abierta, cerrar, ruta, nombre, acciones }: {
  fotos: readonly T[]; /** Cuál se abre; null, cerrado. */ abierta: number | null; cerrar: () => void; ruta: (foto: T) => string; nombre: string; acciones?: (foto: T, lugar: number) => ReactNode;
}) {
  const visible = abierta !== null && fotos.length > 0;
  return <Ventana open={visible} onOpenChange={(valor: boolean) => { if (!valor) cerrar(); }}>
    <Contenido aria-describedby={undefined} className="visor left-0 top-0 flex h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-[#111318] p-0 text-white motion-reduce:animate-none sm:rounded-none">
      {visible && <Tira fotos={fotos} inicial={Math.min(abierta, fotos.length - 1)} ruta={ruta} nombre={nombre} acciones={acciones} />}
    </Contenido>
  </Ventana>;
}

function Tira<T extends { id: number }>({ fotos, inicial, ruta, nombre, acciones }: { fotos: readonly T[]; inicial: number; ruta: (foto: T) => string; nombre: string; acciones?: (foto: T, lugar: number) => ReactNode }) {
  const tira = useRef<HTMLDivElement>(null);
  const [actual, fijar] = useState(inicial);
  const lugar = Math.min(actual, fotos.length - 1);
  useEffect(() => {
    const nodo = tira.current;
    if (!nodo) return;
    nodo.scrollLeft = inicial * nodo.clientWidth;
    nodo.focus({ preventScroll: true });
    // Al girar el celular, la misma foto sigue a la vista.
    let ancho = nodo.clientWidth;
    const observador = new ResizeObserver(() => {
      if (nodo.clientWidth === ancho || !ancho) return;
      nodo.scrollLeft = Math.round(nodo.scrollLeft / ancho) * nodo.clientWidth;
      ancho = nodo.clientWidth;
    });
    observador.observe(nodo);
    return () => observador.disconnect();
  }, [inicial]);
  const ir = (destino: number) => {
    const nodo = tira.current;
    nodo?.scrollTo({ left: Math.max(0, Math.min(fotos.length - 1, destino)) * nodo.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const alTeclear = (evento: KeyboardEvent) => {
    if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return;
    evento.preventDefault();
    ir(lugar + (evento.key === 'ArrowRight' ? 1 : -1));
  };
  const foto = fotos[lugar];
  return <>
    <Titulo className="visor__titulo" aria-live="polite">Foto {lugar + 1} de {fotos.length}</Titulo>
    <div ref={tira} role="group" aria-label={nombre} tabIndex={0} className="visor__tira" onKeyDown={alTeclear}
      onScroll={evento => { const nodo = evento.currentTarget; if (nodo.clientWidth) fijar(Math.round(nodo.scrollLeft / nodo.clientWidth)); }}>
      {fotos.map((una, indice) => <div key={una.id} className="visor__foto">
        {/* Solo la que se mira y sus vecinas: veinte fotos a la vez gastan los datos del celular. */}
        {Math.abs(indice - lugar) <= 1 && <FotoPrivada ruta={ruta(una)} alt={`${nombre}, foto ${indice + 1}`} loading="eager" className="max-h-full max-w-full bg-transparent object-contain" />}
      </div>)}
    </div>
    <div className="visor__pie">
      <button type="button" aria-label="Foto anterior" disabled={lugar === 0} onClick={() => ir(lugar - 1)} className="visor__paso"><ChevronLeft aria-hidden="true" /></button>
      <div key={foto.id} className="acciones min-w-0 flex-1 justify-center">{acciones?.(foto, lugar)}</div>
      <button type="button" aria-label="Foto siguiente" disabled={lugar === fotos.length - 1} onClick={() => ir(lugar + 1)} className="visor__paso"><ChevronRight aria-hidden="true" /></button>
    </div>
  </>;
}
