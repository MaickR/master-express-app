import type { ReactNode, RefObject } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { InicioPortal } from './portal-contrato';

export type Destino = Record<string, string | number | undefined>;
export type Portal = {
  actorId: number; inicio: InicioPortal; titulo: RefObject<HTMLHeadingElement>;
  /** Lo que dice la dirección. */
  valor: (clave: string) => string;
  /** Va a otra pantalla. Sin sección, al Inicio. */
  ir: (destino: Destino) => void;
  refrescar: () => void;
};
export const CLAVE_GRADUANDO = 'portal-graduando';

export function Volver({ children, alVolver }: { children: ReactNode; alVolver: () => void }) {
  return <button type="button" onClick={alVolver} className="-mb-2 inline-flex min-h-11 w-fit items-center gap-1 text-base font-semibold text-[hsl(var(--interactivo))] underline underline-offset-4">
    <ChevronLeft aria-hidden="true" className="size-5" />{children}
  </button>;
}
