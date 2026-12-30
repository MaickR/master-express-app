import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, Clock, Upload } from 'lucide-react';
import { Boton, Plegable } from '@/features/institucion/piezas';
import { parametros } from '@/features/institucion/peticiones-http';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { cuantasDigitales, cuantasFotos, cuantasImpresas } from '@/features/graduandos/fotos-contrato';
import { avisar } from '@/shared/utils/avisar';
import { CLAVE_FOTOS, type CompraDeFotos } from './contrato';
import { descartar, reintentar, useSubidas, type Subida } from './subidas';

export type Destino = Record<string, string | number | undefined>;
/** La pantalla y sus filtros viven en la dirección: recargar o volver atrás los conserva. */
export function useDireccion(seccion: string) {
  const [direccion, fijar] = useSearchParams();
  return { valor: (clave: string) => direccion.get(clave) ?? '', pagina: Math.max(1, Number(direccion.get('page')) || 1), ir: (destino: Destino) => fijar(new URLSearchParams(parametros({ seccion, ...destino }))) };
}
export const consultaViva = { retry: false, networkMode: 'always', refetchInterval: 20000, refetchOnWindowFocus: 'always' } as const;

export function useRefrescarFotos() {
  const cliente = useQueryClient();
  return () => { for (const clave of [CLAVE_FOTOS, 'resumen-operativo']) void cliente.invalidateQueries({ queryKey: [clave] }); };
}

/** Qué compró y si está pagado, siempre junto a la persona. */
export function LoQueCompro({ compras }: { compras: readonly CompraDeFotos[] }) {
  if (compras.length === 0) return <EstadoOperativo>No compró</EstadoOperativo>;
  return <ul className="grid gap-2">{compras.map(una => <li key={una.venta_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
    <span className="min-w-0 [overflow-wrap:anywhere]"><strong>{una.paquetes.join(' y ')}</strong><span className="block text-muted-foreground">{queIncluye(una)}</span></span>
    <EstadoPago compra={una} />
  </li>)}</ul>;
}
export const queIncluye = (una: CompraDeFotos) => [una.digitales > 0 && cuantasDigitales(una.digitales), una.impresas > 0 && cuantasImpresas(una.impresas)].filter(Boolean).join(' y ') || (una.sin_definir ? 'El paquete no dice cuántas fotos trae' : 'No incluye fotos');
export const EstadoPago = ({ compra }: { compra: CompraDeFotos }) => compra.pagada ? <EstadoOperativo tono="exito"><Check aria-hidden="true" />Pagado</EstadoOperativo>
  : <EstadoOperativo tono="aviso"><Clock aria-hidden="true" />Debe {formatoCOP(compra.saldo)}</EstadoOperativo>;

const DICHO: Record<Subida['estado'], string> = { en_espera: 'En espera', subiendo: 'Subiendo', revisando: 'Revisando el archivo', lista: 'Subida', repetida: 'Ya la tenía', fallo: 'No subió' };

/** Cómo va la subida. Sigue aunque se abra otra persona u otra sección. */
export function AvanceDeSubida({ actorId, registroId }: { actorId: number; registroId?: number }) {
  const { subidas, activas, fallidas, listas } = useSubidas(actorId, registroId);
  const [visto, ocultar] = useState(0);
  if (subidas.length === 0 || (activas + fallidas === 0 && visto === subidas.length)) return null;
  const repetibles = subidas.filter(una => una.estado === 'fallo' && una.repetible).map(una => una.clave);
  const fallos = subidas.filter(una => una.estado === 'fallo');
  const parte = Math.round(subidas.reduce((suma, una) => suma + (una.estado === 'fallo' || una.estado === 'lista' || una.estado === 'repetida' ? 1 : una.avance * 0.9), 0) / subidas.length * 100);
  return <section aria-label="Subida de fotos" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
    <p role="status" className="flex items-center gap-2 text-lg font-semibold"><Upload aria-hidden="true" className="size-5 shrink-0 text-[hsl(var(--interactivo))]" />{activas > 0 ? `Subiendo ${Math.min(listas + 1, subidas.length)} de ${subidas.length}` : fallidas > 0 ? `${listas} de ${subidas.length} subieron` : `${cuantasFotos(listas)} ${listas === 1 ? 'subida' : 'subidas'}`}</p>
    {activas > 0 && <div role="progressbar" aria-label="Avance de la subida" aria-valuemin={0} aria-valuemax={100} aria-valuenow={parte} className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: parte + '%' }} /></div>}
    <p className="text-base text-muted-foreground">{activas > 0 ? 'No cierres la app. Puedes abrir otra pantalla mientras suben. Si se cae el internet, seguimos con las que falten.'
      : fallidas > 0 ? 'Revisa las que no subieron.' : 'Nadie las ve todavía. Revisa a cada persona y publica.'}</p>
    {fallos.length > 0 && <Plegable abierto titulo={fallos.length === 1 ? '1 foto no subió' : `${fallos.length} fotos no subieron`}>
      <ul className="grid max-h-72 gap-2 overflow-y-auto">{fallos.map(una => <li key={una.clave} className="text-base [overflow-wrap:anywhere]"><strong>{una.archivo.name}</strong>{registroId === undefined && ` · ${una.persona}`}<span className="block text-error">{una.motivo}</span></li>)}</ul>
    </Plegable>}
    {subidas.length > 1 && activas > 0 && <Plegable titulo="Ver cada archivo"><ul className="grid max-h-72 gap-1 overflow-y-auto">{subidas.map(una => <li key={una.clave} className="flex justify-between gap-3 text-base"><span className="min-w-0 [overflow-wrap:anywhere]">{una.archivo.name}</span>
      <span className="shrink-0 tabular-nums text-muted-foreground">{DICHO[una.estado]}{una.estado === 'subiendo' && ` ${Math.round(una.avance * 100)} %`}</span></li>)}</ul></Plegable>}
    {(repetibles.length > 0 || fallos.length > 0 || activas === 0) && <div className="acciones">
      {fallos.length > 0 && <Boton key="quitar" variante="outline" onClick={() => descartar(fallos.map(una => una.clave))}>Quitar de esta lista</Boton>}
      {repetibles.length > 0 && <Boton key="reintentar" onClick={() => reintentar(repetibles)}>Volver a intentar ({repetibles.length})</Boton>}
      {activas + fallos.length === 0 && <Boton key="cerrar" variante="outline" onClick={() => ocultar(subidas.length)}>Entendido</Boton>}
    </div>}
  </section>;
}



export function avisarReenvio(enCola: boolean, nombre: string) {
  if (enCola) avisar.exito('El correo quedó en cola.', `Sale en un momento para ${nombre}.`);
  else avisar.info(`${nombre} ya vio sus fotos.`, 'No hace falta enviarle el correo.');
}
