import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';

export default function IndicadorDetallado({ titulo, valor, icono: Icono, descripcion, filas = [], accion, alAbrir }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className="panel-indicador min-h-11 text-left hover:border-primary focus-visible:outline-ring" type="button">
          {Icono && <span className="panel-indicador__icono"><Icono aria-hidden="true" className="size-[18px]" /></span>}
          <span className="mt-2 block text-sm text-muted-foreground">{titulo}</span>
          <strong className="block break-words font-heading text-lg tabular-nums">{valor}</strong>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
        <DialogTitle className="pr-8">{titulo}</DialogTitle>
        <DialogDescription>{descripcion}</DialogDescription>
        <dl className="space-y-2">{filas.map(([nombre, dato]) =>
          <div key={nombre} className="flex flex-wrap justify-between gap-2 border-b py-2">
            <dt>{nombre}</dt><dd className="break-words font-semibold">{dato ?? 'Sin información disponible'}</dd>
          </div>)}</dl>
        {alAbrir && <button type="button" className="min-h-11 text-left font-semibold underline" onClick={alAbrir}>{accion}</button>}
      </DialogContent>
    </Dialog>
  );
}
