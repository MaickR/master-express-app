import { AlertTriangle } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

/**
 * Una cifra con su nombre. Con alAbrir es un botón.
 * detalle dice qué cuenta. sinDato reemplaza la raya cuando se sabe por qué falta la cifra.
 * Seleccionada: borde dorado y fondo suave. Alerta: icono y color de aviso en la cifra. Son tratamientos distintos y pueden coincidir.
 */
export function Metrica({ etiqueta, valor, icono: Icono, alerta = false, seleccionada, actual, alAbrir, nota, detalle, sinDato, className }) {
  const conocido = valor !== null && valor !== undefined;
  const contenido = <>
    <span className="block text-sm text-muted-foreground">{etiqueta}{alerta && <span className="sr-only">. Requiere atención</span>}</span>
    <span className="mt-1 flex items-center justify-center gap-2">
      {alerta ? <AlertTriangle aria-hidden="true" className="size-5 shrink-0 text-aviso" />
        : Icono && <Icono aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />}
      <span className={cn('min-w-0 break-words font-heading text-2xl font-bold tabular-nums', alerta && 'text-aviso')}>
        {conocido ? valor : sinDato ? <span className="text-base font-semibold">{sinDato}</span> : <><span aria-hidden="true">—</span><span className="sr-only">Sin dato todavía</span></>}</span>
    </span>
    {detalle && <span className="mt-1 block text-sm leading-snug text-muted-foreground">{detalle}</span>}
    {nota && <span className="mt-1 block text-sm font-semibold underline">{nota}</span>}
  </>;
  const clase = cn('metrica flex flex-col justify-between', className);
  if (!alAbrir) return <div className={clase}>{contenido}</div>;
  return <button type="button" className={clase} onClick={alAbrir}
    aria-pressed={seleccionada === undefined ? undefined : seleccionada} aria-current={actual ? 'true' : undefined}>{contenido}</button>;
}

/** Cifras de consulta, sin acción, con la semántica de una lista de datos. */
export function ListaMetricas({ filas, className, etiqueta }) {
  return <dl aria-label={etiqueta} className={cn('grid gap-2 sm:gap-3', className)}>
    {filas.map(([nombre, valor]) => <div key={nombre} className="metrica flex flex-col justify-center">
      <dt className="text-xs text-muted-foreground sm:text-sm">{nombre}</dt>
      <dd className="mt-1 break-words font-heading text-lg font-bold tabular-nums sm:text-xl">{valor}</dd>
    </div>)}
  </dl>;
}
