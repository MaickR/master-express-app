import type { Linea } from '@/features/graduandos/fotos-contrato';
import { cn } from '@/shared/lib/utils';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

/** Lo escrito en un mensaje, en orden. Lo propio va a la derecha. */
export function Conversacion({ lineas, quien, propia }: { lineas: readonly Linea[]; quien: (linea: Linea) => string; propia: (linea: Linea) => boolean }) {
  return <ol aria-label="Conversación" className="grid max-w-3xl gap-3">{lineas.map((linea, indice) => <li key={indice} className={cn('grid w-[min(100%,34rem)] gap-1 rounded-xl border border-border p-4 text-base [overflow-wrap:anywhere]', propia(linea) ? 'justify-self-end bg-[hsl(var(--primary-suave))] text-[hsl(var(--primary-suave-foreground))]' : 'bg-card')}>
    <strong>{quien(linea)}{linea.accion === 'resuelve' && ' · Resuelto'}</strong>
    <p className="whitespace-pre-line">{linea.texto ?? 'Marcó el mensaje como resuelto.'}</p>
    <span className="text-sm opacity-80">{fechaColombiana(linea.en)}</span>
  </li>)}</ol>;
}
