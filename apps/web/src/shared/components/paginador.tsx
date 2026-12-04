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
  const estilo = buttonVariants({ variant: 'outline', className: 'min-h-11' });
  const navegable = pagina > 1 || hayMas;
  if (!navegable && !total) return null;

  return <nav aria-label={etiqueta} className="flex flex-wrap items-center gap-2 text-sm">
    {total !== undefined && desde != null && hasta != null &&
      <span role="status" className="basis-full text-muted-foreground">{desde}–{hasta} de {total}</span>}
    {navegable && <>
      <button type="button" className={estilo} disabled={ocupado || pagina <= 1} onClick={() => cambiar(pagina - 1)}>Anterior</button>
      <span aria-current="page">Página {pagina}{ultima !== undefined ? ' de ' + ultima : ''}</span>
      <button type="button" className={estilo} disabled={ocupado || !hayMas} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
    </>}
  </nav>;
}
