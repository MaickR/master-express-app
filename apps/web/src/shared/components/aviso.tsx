import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export const tonosAviso = {
  exito: { icono: CircleCheck, clase: 'border-exito/40 bg-exito-suave text-exito' },
  info: { icono: Info, clase: 'border-info/40 bg-info-suave text-info' },
  aviso: { icono: TriangleAlert, clase: 'border-aviso/40 bg-aviso-suave text-aviso' },
  error: { icono: CircleAlert, clase: 'border-error/40 bg-error-suave text-error' },
} as const;

/** Mensaje dentro de la página: color, icono y texto. Dice qué pasó y qué sigue. */
export function Aviso({ children, tono = 'error', className }: { children: ReactNode; tono?: keyof typeof tonosAviso; className?: string }) {
  const { icono: Icono, clase } = tonosAviso[tono];
  return <div role={tono === 'error' ? 'alert' : 'status'} className={cn('aparece flex items-start gap-2 rounded-lg border p-3 text-base font-medium', clase, className)}>
    <Icono aria-hidden="true" className="mt-0.5 size-5 shrink-0" /><div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
  </div>;
}
