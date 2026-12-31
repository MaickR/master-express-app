import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';

/**
 * En el celular un formulario de filtros ocupa toda la pantalla y la lista queda escondida.
 * Va como segundo hijo de `.panel-filtros`: deja a la vista el primer campo y guarda los demás. En pantallas más anchas no se ve.
 */
export function PlegarFiltros({ activos = 0 }: { activos?: number }) {
  const [abiertos, abrir] = useState(false);
  return <button type="button" className={cn(buttonVariants({ variant: 'outline' }), 'plegar-filtros min-h-11 sm:hidden')} aria-expanded={abiertos} onClick={() => abrir(!abiertos)}>
    <SlidersHorizontal aria-hidden="true" />{abiertos ? 'Ocultar filtros' : 'Más filtros'}{!abiertos && activos > 0 ? ` (${activos})` : ''}</button>;
}
