import { Check, Clock, Search, ShoppingBag, TriangleAlert } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, leer } from '@/features/institucion/peticiones-http';
import { AyudaModulo, Boton, EstadoConsulta, Vacio } from '@/features/institucion/piezas';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { comprasPortal, type Compras, type Venta } from './compras-contrato';
import { CLAVE_GRADUANDO, type Portal } from './portal-comun';

const icono = 'mt-0.5 size-5 shrink-0 text-exito';

export function useCompras(portal: Portal) {
  const consulta = useQuery({
    queryKey: [CLAVE_GRADUANDO, portal.actorId, 'compras'], queryFn: ({ signal }) => leer('/api/mi-graduacion/compras', comprasPortal, signal),
    enabled: portal.inicio.union === 'unida', retry: false, networkMode: 'always', refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  return { consulta, compras: accesoPerdido(consulta.error) ? undefined : consulta.data?.data };
}

export function MiCompra({ portal }: { portal: Portal }) {
  const { consulta, compras } = useCompras(portal);
  return <>
    <EncabezadoOperativo nivel={1} titulo="Mi compra" referencia={portal.titulo} ayuda={<AyudaModulo id="compra-graduando" />} descripcion="Lo que compraste, lo que has pagado y lo que falta." />
    {portal.inicio.union !== 'unida' ? <section className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <p className="text-base">Primero une tu cuenta a tu graduación. Después verás tu compra aquí.</p>
      <div className="acciones"><Boton icono={Search} onClick={() => portal.ir({ buscar: 1 })}>Buscar mi graduación</Boton></div>
    </section> : <>
      <EstadoConsulta consulta={consulta} cargando="Buscando tu compra…" />
      {compras && (compras.disponible ? <Lista compras={compras} /> : <Vacio icono={ShoppingBag} titulo="Tu compra todavía no se puede ver aquí">Master Express la mostrará cuando abra las ventas.</Vacio>)}
    </>}
  </>;
}

function Lista({ compras }: { compras: Compras }) {
  return compras.ventas.length === 0
    ? <Vacio icono={ShoppingBag} titulo="Todavía no tienes una compra">Cuando compres un paquete con Master Express, lo verás aquí con tus abonos y tu saldo.</Vacio>
    : <>{compras.ventas.map(venta => <Compra key={venta.id} venta={venta} varias={new Set(compras.ventas.map(una => una.ceremonia.id)).size > 1} />)}</>;
}

export const EstadoDePago = ({ saldo }: { saldo: string }) => BigInt(saldo) > 0n
  ? <EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta por pagar</EstadoOperativo>
  : <EstadoOperativo tono="exito"><Check aria-hidden="true" />Pagada</EstadoOperativo>;

export const Incluye = ({ contenido }: { contenido: readonly { nombre: string; cantidad: number }[] }) => contenido.length === 0 ? null
  : <ul className="grid gap-2 text-base sm:grid-cols-2">{contenido.map((uno, indice) => <li key={indice} className="flex min-w-0 gap-3 [overflow-wrap:anywhere]">
    <Check aria-hidden="true" className={icono} /><span>{uno.cantidad > 1 ? uno.cantidad + ' ' : ''}{uno.nombre}</span>
  </li>)}</ul>;

export function Dinero({ total, pagado, saldo }: { total: string; pagado: string; saldo: string }) {
  const parte = BigInt(total) > 0n ? Number(BigInt(pagado) * 100n / BigInt(total)) : 100;
  return <div className="grid gap-3">
    <dl className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
      {([['Total', total], ['Pagado', pagado], ['Saldo', saldo]] as const).map(([titulo, valor]) =>
        <div key={titulo} className="flex items-baseline justify-between gap-3 bg-card p-3 sm:grid sm:justify-start sm:gap-1 sm:p-4">
          <dt className="text-base text-muted-foreground">{titulo}</dt><dd className="font-heading text-xl font-bold tabular-nums">{formatoCOP(valor)}</dd>
        </div>)}
    </dl>
    <div role="progressbar" aria-label="Pagado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={parte} aria-valuetext={`Pagado ${parte} por ciento`} className="h-2.5 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-[hsl(var(--exito))] transition-[width] duration-500" style={{ width: parte + '%' }} />
    </div>
  </div>;
}

function Compra({ venta, varias }: { venta: Venta; varias: boolean }) {
  const nombre = venta.paquetes.map(paquete => paquete.nombre).join(' y ');
  return <article aria-label={`Compra ${venta.folio ?? ''}`} className="grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{nombre}</h2>
        <p className="text-base text-muted-foreground">Compra {venta.folio} · {fechaLarga(venta.fecha)}</p>
        {varias && <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{venta.ceremonia.institucion}, {venta.ceremonia.nombre}</p>}</div>
      <EstadoDePago saldo={venta.saldo} />
    </header>
    {venta.paquetes.map((paquete, indice) => <div key={indice} className="grid gap-2">
      {venta.paquetes.length > 1 && <h3 className="text-base font-semibold">{paquete.nombre}</h3>}
      <Incluye contenido={paquete.contenido} />
    </div>)}
    <Dinero {...venta} />
    <section aria-label={`Abonos de ${venta.folio ?? 'la compra'}`} className="grid gap-2">
      <h3 className="text-base font-semibold">Abonos</h3>
      {venta.abonos.length === 0 ? <p className="text-base text-muted-foreground">Todavía no hay abonos.</p>
        : <ul className="divide-y divide-border">{venta.abonos.map((abono, indice) => <li key={indice} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="min-w-0"><strong className="block text-base tabular-nums">{formatoCOP(abono.valor)}</strong>
            <span className="text-base text-muted-foreground [overflow-wrap:anywhere]">{fechaLarga(abono.fecha)} · {abono.medio}</span></span>
          {abono.estado === 'confirmado' ? <EstadoOperativo tono="exito"><Check aria-hidden="true" />Confirmado</EstadoOperativo>
            : <EstadoOperativo tono="info"><Clock aria-hidden="true" />Por confirmar</EstadoOperativo>}
        </li>)}</ul>}
      {venta.abonos.some(abono => abono.estado === 'por_confirmar') && <p className="text-base text-muted-foreground">Tu saldo baja cuando Master Express confirme el abono.</p>}
    </section>
  </article>;
}

/** El saldo en Inicio. */
export function ResumenCompra({ portal }: { portal: Portal }) {
  const { compras } = useCompras(portal);
  if (!compras?.disponible || compras.ventas.length === 0) return null;
  const saldo = compras.ventas.reduce((suma, venta) => suma + BigInt(venta.saldo), 0n).toString();
  const deben = compras.ventas.filter(venta => venta.saldo !== '0');
  return <section aria-labelledby="resumen-compra" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="resumen-compra" className="font-heading text-xl font-semibold">Mi compra</h2><EstadoDePago saldo={saldo} /></div>
    <p className="font-heading text-3xl font-bold tabular-nums">{saldo === '0' ? 'Al día' : formatoCOP(saldo)}</p>
    <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{deben.length === 0 ? 'No debes nada.' : 'Saldo de ' + (deben.length > 1 ? 'tus compras' : deben[0].paquetes.map(paquete => paquete.nombre).join(' y '))}</p>
    <div className="acciones"><Boton variante={deben.length > 0 ? 'default' : 'outline'} icono={ShoppingBag} onClick={() => portal.ir({ seccion: 'compra' })}>Ver mi compra</Boton></div>
  </section>;
}
