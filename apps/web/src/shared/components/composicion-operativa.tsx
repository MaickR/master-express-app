import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip';
import { buttonVariants } from '@/shared/ui/button';
import { cn } from '@/shared/lib/utils';

export function EncabezadoOperativo({ titulo, descripcion, icono: Icono, acciones, ayuda, nivel = 2, id, referencia }: {
  titulo: string; descripcion: string; icono?: LucideIcon; acciones?: ReactNode; ayuda?: ReactNode; nivel?: 1 | 2; id?: string; referencia?: Ref<HTMLHeadingElement>;
}) {
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border border-l-4 border-l-primary bg-card p-4 sm:p-6">
    <div className="flex min-w-0 grow flex-wrap items-center gap-3 sm:gap-4">
      {Icono && <span className="panel-indicador__icono shrink-0"><Icono aria-hidden="true" className="size-5" /></span>}
      <div className="min-w-[min(100%,10rem)] flex-1">
        <Titulo id={id} ref={referencia} data-titulo-operativo tabIndex={-1} className="min-w-0 max-w-full hyphens-auto [overflow-wrap:anywhere] font-heading text-2xl font-bold tracking-tight sm:text-3xl">{contenidoConAyuda(titulo, ayuda)}</Titulo>
        {descripcion ? <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{descripcion}</p> : null}
      </div>
    </div>
    {acciones && <div className="flex w-full flex-wrap items-center gap-2 empty:hidden sm:w-auto">{acciones}</div>}
  </header>;
}

/** Mantiene la ayuda en la última palabra del título para que no quede sola en otra fila. */
export function contenidoConAyuda(titulo: string, ayuda?: ReactNode) {
  if (!ayuda) return titulo;
  const texto = titulo.trimEnd();
  const corte = texto.lastIndexOf(' ');
  const inicio = corte > 0 ? texto.slice(0, corte + 1) : '';
  const cierre = corte > 0 ? texto.slice(corte + 1) : texto;
  return <>{inicio}<span className="inline-block max-w-full">{cierre}{ayuda}</span></>;
}

export function AvatarIniciales({ nombre, nombres, apellidos, className }: {
  nombre: string; nombres?: string | null; apellidos?: string | null; className?: string;
}) {
  const partes = nombres && apellidos ? [nombres, apellidos] : nombre.trim().split(/\s+/u).slice(0, 2);
  const iniciales = partes.map(parte => Array.from(parte)[0]).join('').toLocaleUpperCase('es-CO');
  return <span aria-hidden="true" className={cn('grid size-11 shrink-0 place-items-center rounded-full bg-[hsl(var(--primary-suave))] font-semibold text-[hsl(var(--primary-suave-foreground))]', className)}>{iniciales || '—'}</span>;
}

/** Estado corto: una sola línea. Una frase explicativa usa frase para poder partirse. */
export function EstadoOperativo({ children, tono = 'neutro', frase = false }: {
  children: ReactNode; tono?: 'neutro' | 'exito' | 'aviso' | 'error' | 'info'; frase?: boolean;
}) {
  const colores = {
    neutro: 'bg-muted text-foreground', exito: 'bg-exito-suave text-exito', aviso: 'bg-aviso-suave text-aviso',
    error: 'bg-error-suave text-error', info: 'bg-info-suave text-info',
  };
  return <span className={cn('inline-flex w-fit max-w-full items-center justify-center gap-1 rounded-full px-2.5 py-1 text-center text-xs font-semibold [overflow-wrap:normal] [&>svg]:size-4 [&>svg]:shrink-0', frase ? 'rounded-xl' : 'shrink-0 whitespace-nowrap', colores[tono])}>{children}</span>;
}

/** Título de una tarjeta con su estado general arriba a la derecha, en la misma fila. */
export function EncabezadoTarjeta({ children, estado, className }: { children: ReactNode; estado?: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-start justify-between gap-x-3 gap-y-2', className)}>
    <div className="min-w-0 flex-[1_1_9rem] [overflow-wrap:anywhere]">{children}</div>
    {estado}
  </div>;
}

/** Etiquetas secundarias: juntas y centradas bajo los datos. No ocupa espacio si no hay ninguna. */
export function GrupoEtiquetas({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center justify-center gap-2 empty:hidden', className)}>{children}</div>;
}

export function AccionIcono({ etiqueta, icono: Icono, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  etiqueta: string; icono: LucideIcon;
}) {
  return <TooltipProvider delayDuration={300}>
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" {...props} aria-label={props['aria-label'] ?? etiqueta}
          className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'text-foreground hover:bg-accent focus-visible:ring-ring', className)}>
          <Icono aria-hidden="true" className="size-[18px]" />
        </button>
      </TooltipTrigger>
      <TooltipContent>{etiqueta}</TooltipContent>
    </Tooltip>
  </TooltipProvider>;
}
