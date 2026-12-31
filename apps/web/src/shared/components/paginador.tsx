import { useState } from 'react';
import { buttonVariants } from '@/shared/ui/button';

type Paginas = {
  pagina: number;
  ultima?: number;
  hayMas?: boolean;
  total?: number;
  desde?: number | null;
  hasta?: number | null;
  cambiar: (pagina: number) => void;
  ocupado?: boolean;
  etiqueta?: string;
};

export function Paginador({ pagina, ultima, hayMas = ultima !== undefined && pagina < ultima,
  total, desde, hasta, cambiar, ocupado = false, etiqueta = 'Paginación de resultados' }: Paginas) {
  const estilo = buttonVariants({ variant: 'outline' });
  const navegable = pagina > 1 || hayMas;
  if (!navegable && !total) return null;

  return <nav aria-label={etiqueta} className="grid grid-cols-2 items-center gap-2 text-sm sm:flex sm:flex-wrap">
    {total !== undefined && desde != null && hasta != null &&
      <span role="status" className="col-span-2 text-center text-muted-foreground sm:basis-full sm:text-left">{desde}–{hasta} de {total}</span>}
    {navegable && <>
      <button type="button" className={estilo} disabled={ocupado || pagina <= 1} onClick={() => cambiar(pagina - 1)}>Anterior</button>
      <span aria-current="page" className="order-first col-span-2 text-center sm:order-none">Página {pagina}{ultima !== undefined ? ' de ' + ultima : ''}</span>
      <button type="button" className={estilo} disabled={ocupado || !hayMas} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
    </>}
  </nav>;
}

/** Pagina una lista que ya está completa en el navegador. Si la lista se acorta, vuelve a la última página que existe. */
export function usePaginas<T>(lista: readonly T[], porPagina: number) {
  const [pedida, cambiar] = useState(1);
  const total = lista.length;
  const ultima = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(pedida, ultima);
  const inicio = (pagina - 1) * porPagina;
  return { visibles: lista.slice(inicio, inicio + porPagina), pagina, ultima, total, desde: total ? inicio + 1 : null, hasta: total ? Math.min(total, inicio + porPagina) : null, cambiar };
}
