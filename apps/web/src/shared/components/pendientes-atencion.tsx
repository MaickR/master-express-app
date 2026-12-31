import { useId, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CircleAlert, CircleCheck, Clock3, Info, type LucideIcon } from 'lucide-react';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { cn } from '@/shared/lib/utils';

/** Rojo: hay alguien esperando algo que ya pagó, o se vence un plazo. Naranja: alguien espera una respuesta. Azul: conviene mirarlo, sin prisa. */
export type Prioridad = 'urgente' | 'importante' | 'normal';

export type Pendiente = {
  clave: string; prioridad: Prioridad; titulo: string; detalle?: ReactNode;
  /** Cuántos hay. Con 0 o sin dato, la fila no sale. Omítala en una tarea única. */ cantidad?: number | null;
  /** Un valor en dinero u otro dato corto, a la derecha. */ dato?: ReactNode;
  icono?: LucideIcon; destino?: string; estado?: unknown; alAbrir?: () => void;
};

const ORDEN: readonly Prioridad[] = ['urgente', 'importante', 'normal'];
const PRIORIDADES: Record<Prioridad, { nombre: string; icono: LucideIcon; franja: string; tinte: string }> = {
  urgente: { nombre: 'Urgente', icono: CircleAlert, franja: 'border-l-error', tinte: 'bg-error-suave text-error' },
  importante: { nombre: 'Importante', icono: Clock3, franja: 'border-l-aviso', tinte: 'bg-aviso-suave text-aviso' },
  normal: { nombre: 'Por revisar', icono: Info, franja: 'border-l-info', tinte: 'bg-info-suave text-info' },
};

/** Lo que hay por hacer, de lo más urgente a lo menos, de cinco en cinco. Igual en todos los roles. */
export function PendientesAtencion({ pendientes, titulo = 'Pendientes de atención', vacio = 'Estás al día. No tienes nada pendiente.', aviso, lateral, referencia, porPagina = 5 }: {
  pendientes: readonly Pendiente[]; titulo?: string; vacio?: string; /** Mientras consulta o si algo no se pudo consultar. Impide decir «Estás al día». */ aviso?: ReactNode;
  lateral?: ReactNode; referencia?: Ref<HTMLHeadingElement>; porPagina?: number;
}) {
  const id = useId();
  const filas = pendientes.filter(({ cantidad }) => cantidad === undefined || (cantidad ?? 0) > 0)
    .sort((una, otra) => ORDEN.indexOf(una.prioridad) - ORDEN.indexOf(otra.prioridad));
  const { visibles, ...paginas } = usePaginas(filas, porPagina);
  return <section aria-labelledby={id} className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} ref={referencia} tabIndex={-1} className="scroll-mt-24 font-heading text-lg font-semibold">{titulo}</h2>
      {lateral && <span className="text-sm text-muted-foreground">{lateral}</span>}
    </div>
    {filas.length > 0 && <ul className="grid gap-2">{visibles.map(fila => <li key={fila.clave}><Fila {...fila} /></li>)}</ul>}
    {filas.length === 0 && !aviso && <p role="status" className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
      <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-exito" />{vacio}</p>}
    {aviso && <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{aviso}</p>}
    {filas.length > porPagina && <Paginador {...paginas} etiqueta={'Páginas de ' + titulo.toLocaleLowerCase('es-CO')} />}
  </section>;
}

function Fila({ prioridad, titulo, detalle, cantidad, dato, icono, destino, estado, alAbrir }: Pendiente) {
  const { nombre, icono: Simbolo, franja, tinte } = PRIORIDADES[prioridad];
  const Icono = icono ?? Simbolo;
  const clase = cn('grid min-h-16 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-l-4 border-border bg-card p-3 text-left transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-4', franja);
  const contenido = <>
    <span className={cn('grid size-10 place-items-center rounded-lg', tinte)}><Icono aria-hidden="true" className="size-5" /></span>
    <span className="min-w-0 [overflow-wrap:anywhere]">
      <span className={cn('mb-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', tinte)}><Simbolo aria-hidden="true" className="size-3.5" />{nombre}</span>
      <span className="block font-semibold leading-snug">{titulo}</span>
      {detalle && <span className="mt-0.5 block text-sm text-muted-foreground">{detalle}</span>}
      {dato && <span className="mt-1 block font-semibold tabular-nums sm:hidden">{dato}</span>}
    </span>
    <span className="flex items-center gap-2">
      {dato && <strong className="hidden tabular-nums sm:block">{dato}</strong>}
      {cantidad !== undefined && <strong className={cn('min-w-8 rounded-full px-2 py-1 text-center tabular-nums', tinte)}>{(cantidad ?? 0).toLocaleString('es-CO')}</strong>}
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    </span>
  </>;
  return destino ? <Link to={destino} state={estado} onClick={alAbrir} className={clase}>{contenido}</Link>
    : <button type="button" onClick={alAbrir} className={clase}>{contenido}</button>;
}
