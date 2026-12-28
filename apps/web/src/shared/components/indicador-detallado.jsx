import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { cn } from '@/shared/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';

export default function IndicadorDetallado({ titulo, valor, icono: Icono, descripcion, filas = [], accion, alAbrir, destacado = false }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className={cn('panel-indicador panel-indicador--accion min-h-11 w-full text-center focus-visible:outline-ring',
          destacado && 'border-primary/50 bg-[hsl(var(--primary-suave))] px-5 py-6 text-[hsl(var(--primary-suave-foreground))] sm:px-7')} type="button">
          <span className="relative flex min-h-4 items-start justify-center gap-2">
            {Icono && <span className="panel-indicador__icono"><Icono aria-hidden="true" className="size-[18px]" /></span>}
            <ArrowUpRight aria-hidden="true" className="absolute right-0 top-0 size-4 text-muted-foreground" />
          </span>
          <span className={cn('mt-2 block text-sm font-medium', destacado ? 'text-[hsl(var(--primary-suave-foreground))]' : 'text-muted-foreground')}>{titulo}</span>
          <strong className={cn('block break-words font-heading text-xl tabular-nums', destacado && 'my-1 text-2xl sm:text-4xl')}>{valor}</strong>
          {destacado && <span className="block text-sm">{descripcion}</span>}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
        <DialogTitle className="pr-8">{titulo}</DialogTitle>
        <DialogDescription>{descripcion}</DialogDescription>
        <dl className="space-y-2">{filas.map(([nombre, dato]) =>
          <div key={nombre} className="flex flex-wrap justify-between gap-2 border-b py-2">
            <dt>{nombre}</dt><dd className="break-words font-semibold">{dato ?? 'Sin información disponible'}</dd>
          </div>)}</dl>
        {alAbrir && <Button type="button" onClick={alAbrir}>{accion}</Button>}
      </DialogContent>
    </Dialog>
  );
}
