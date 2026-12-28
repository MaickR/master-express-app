import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ListFilter, MessageCircle } from 'lucide-react';
import type { z } from 'zod';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';
import { accesoPerdido, leer, parametros } from './peticiones-http';
import { Boton, control, Plegable } from './piezas';
import type { Contexto } from './portal-contrato';

export type Portal = {
  actorId: number; institucion: Contexto; titulo: RefObject<HTMLHeadingElement>; ruta: string;
  /** Lo que dice la dirección. */
  valor: (clave: string) => string;
  /** Cambia algo de esta pantalla. */
  actualizar: (cambios: Valores) => void;
  /** Va a otra pantalla sin arrastrar filtros. */
  ir: (destino: Valores) => void;
};
export type Valores = Record<string, string | number | undefined>;
export const CLAVE_PORTAL = 'portal-institucion';

/** Una consulta del portal. Al cambiar el filtro, lo anterior no se muestra como si fuera lo nuevo. */
export function useConsulta<T extends z.ZodTypeAny>(portal: Portal, camino: string, contrato: T, filtros: Valores = {}, activa = true) {
  const consulta = useQuery({
    queryKey: [CLAVE_PORTAL, portal.actorId, portal.institucion.id, camino, filtros],
    queryFn: ({ signal }): Promise<z.infer<T>> => { const texto = parametros(filtros); return leer(portal.ruta + camino + (texto && '?' + texto), contrato, signal); },
    enabled: activa, retry: false, networkMode: 'always', refetchInterval: 30000, refetchOnWindowFocus: 'always', placeholderData: keepPreviousData,
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  return { consulta, datos, vigentes: consulta.isPlaceholderData ? undefined : datos };
}

export function useRefrescar(portal: Portal) {
  const cliente = useQueryClient();
  return () => cliente.invalidateQueries({ queryKey: [CLAVE_PORTAL, portal.actorId] });
}

/** Buscador a la vista y lo demás en «Filtros». Un filtro con una sola opción no aparece. */
export function Filtros({ etiqueta, buscar, ejemplo, valorBuscar, aplicados, children, alCambiar }: {
  etiqueta: string; buscar: string; ejemplo: string; valorBuscar: string; aplicados: number; children?: ReactNode; alCambiar: (valores: Record<string, string>) => void;
}) {
  const [version, reiniciar] = useState(0);
  const { formulario, cancelarPendiente } = useFiltrosAutomaticos(alCambiar);
  const abierto = useRef(aplicados > 0);
  return <form key={version} aria-label={etiqueta} className="grid gap-3" {...formulario}>
    <div className="panel-busqueda">
      <label>{buscar}<input name="buscar" type="search" maxLength={120} defaultValue={valorBuscar} placeholder={'Ejemplo: ' + ejemplo} className={control} /></label>
      {(valorBuscar || aplicados > 0) && <Boton variante="outline" onClick={() => { cancelarPendiente(); alCambiar({}); reiniciar(version + 1); }}>Limpiar filtros</Boton>}
    </div>
    {children && <Plegable abierto={abierto.current} titulo={<span className="inline-flex items-center gap-2"><ListFilter aria-hidden="true" className="size-5" />Filtros{aplicados > 0 && <span className="pestana-cantidad">{aplicados}</span>}</span>}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </Plegable>}
  </form>;
}

/** El camino de un formulario por pasos. */
export function Pasos({ nombres, actual }: { nombres: readonly string[]; actual: number }) {
  return <ol aria-label="Pasos" className="grid grid-cols-[repeat(auto-fit,minmax(4rem,1fr))] gap-2">{nombres.map((nombre, indice) => <li key={nombre} aria-current={indice === actual ? 'step' : undefined}
    className={cn('grid justify-items-center gap-1 border-t-4 pt-2 text-center text-sm transition-colors duration-300', indice <= actual ? 'border-primary font-semibold' : 'border-border text-muted-foreground')}>
    <span aria-hidden="true" className="flex h-5 items-center">{indice < actual ? <Check className="size-4 text-exito" /> : indice + 1}</span>
    <span className="text-xs sm:text-sm">{nombre}{indice < actual && <span className="sr-only">, listo</span>}</span>
  </li>)}</ol>;
}

export const Tarjeta = ({ titulo, children, className }: { titulo?: string; children: ReactNode; className?: string }) =>
  <section aria-label={titulo} className={cn('grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5', className)}>
    {titulo && <h3 className="font-heading text-lg font-semibold">{titulo}</h3>}{children}
  </section>;

/** Solo aparece cuando Master Express tiene un número para las instituciones. */
export function EnlaceWhatsApp({ portal, texto }: { portal: Portal; texto: string }) {
  if (!portal.institucion.whatsapp) return null;
  return <a href={`https://wa.me/${portal.institucion.whatsapp}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"
    className={cn(buttonVariants({ variant: 'outline' }), 'min-h-12 w-full text-base sm:w-auto')}><MessageCircle aria-hidden="true" className="size-5" />Escribir por WhatsApp</a>;
}
