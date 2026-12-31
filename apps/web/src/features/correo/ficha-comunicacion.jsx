import { Eye, Mail } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

export default function FichaComunicacion({ titulo, estado, tono, fecha, referencia, correo, detalle, acciones }) {
  return <article className="flex min-w-0 flex-col rounded-xl border bg-card">
    <header className="flex flex-wrap items-start gap-3 p-4">
      <span className="panel-indicador__icono shrink-0"><Mail aria-hidden="true" className="size-4" /></span>
      <div className="min-w-0 flex-[1_1_9rem]">
        <h4 className="break-words font-heading font-semibold">{titulo}</h4>
      </div>
      <EstadoOperativo tono={tono}>{estado}</EstadoOperativo>
    </header>
    <dl className="grow space-y-1 px-4 pb-3 text-sm">
      <div><dt className="sr-only">Fecha</dt><dd className="text-muted-foreground"><time dateTime={fecha ?? undefined}>{fechaColombiana(fecha) || 'Fecha sin registrar'}</time></dd></div>
      <div><dt className="inline font-medium">Referencia </dt><dd className="inline text-muted-foreground">{referencia}</dd></div>
      {correo && <div><dt className="inline font-medium">Destinatario </dt><dd className="inline break-all text-muted-foreground">{correo}</dd></div>}
    </dl>
    <Dialog>
      <footer className="border-t p-3">
        <DialogTrigger asChild><Button type="button" variant="outline" className="sm:w-full"><Eye aria-hidden="true" /> Ver detalle</Button></DialogTrigger>
      </footer>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
        <DialogHeader><DialogTitle>{titulo}</DialogTitle><DialogDescription>Referencia {referencia}</DialogDescription></DialogHeader>
        <dl className="grid gap-3 rounded-lg border bg-muted/35 p-4 text-sm">
          <div><dt className="font-medium">Estado del mensaje</dt><dd className="mt-1"><EstadoOperativo tono={tono}>{estado}</EstadoOperativo></dd></div>
          <div><dt className="font-medium">Fecha</dt><dd>{fechaColombiana(fecha) || 'Sin registrar'}</dd></div>
          {correo && <div><dt className="font-medium">Destinatario</dt><dd className="break-all">{correo}</dd></div>}
        </dl>
        {detalle && <p className="text-sm text-muted-foreground">{detalle}</p>}
        {acciones}
      </DialogContent>
    </Dialog>
  </article>;
}
