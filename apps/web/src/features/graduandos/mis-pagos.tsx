import { Check, Clock, Landmark, ReceiptText } from 'lucide-react';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { fechaLarga } from '@/features/institucion/fechas';
import { Boton, Vacio } from '@/features/institucion/piezas';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { enCamino, nombreDeVenta, porPagar, type Compras, type Destino } from './compras-contrato';
import { AvisosDePago, ConCompras, PagosEnCamino, TituloCompra, TodaviaNoSePaga, useCompras } from './mis-paquetes';
import { Corregir, Enviado, Pagar } from './pagar';
import type { Portal } from './portal-comun';

/** Pagar, corregir y avisar viven en la dirección: al volver de la app del banco siguen ahí. */
export function Pagos({ portal }: { portal: Portal }) {
  const { compras } = useCompras(portal);
  const abierta = compras?.disponible ? compras : undefined;
  if (abierta && portal.valor('pagar')) return <Pagar portal={portal} compras={abierta} />;
  if (abierta && portal.valor('corregir')) return <Corregir portal={portal} compras={abierta} />;
  if (abierta && portal.valor('enviado')) return <Enviado portal={portal} compras={abierta} />;
  return <ConCompras portal={portal} titulo="Mis pagos" descripcion="Lo que falta por pagar y lo que ya pagaste.">{datos => <Lista portal={portal} compras={datos} />}</ConCompras>;
}

function Lista({ portal, compras }: { portal: Portal; compras: Compras }) {
  const pendientes = porPagar(compras);
  const hechos = [
    ...compras.pedidos.map(uno => ({ clave: 'P' + uno.id, nombre: uno.nombre, fecha: uno.fecha, folio: uno.folio, abonos: [], reportes: enCamino(uno.reportes) })),
    ...compras.ventas.map(venta => ({ clave: venta.id, nombre: nombreDeVenta(venta), fecha: venta.fecha, folio: venta.folio, abonos: venta.abonos, reportes: enCamino(venta.reportes) })),
  ].filter(uno => uno.abonos.length + uno.reportes.length > 0);
  return <>
    <AvisosDePago portal={portal} compras={compras} />
    {!compras.se_puede_pagar && pendientes.length > 0 && <TodaviaNoSePaga />}
    {pendientes.length > 0 && <section aria-labelledby="por-pagar" className="grid gap-3">
      <h2 id="por-pagar" className="font-heading text-xl font-semibold">Por pagar</h2>
      <ul className="grid gap-4 lg:grid-cols-2">{pendientes.map(uno => <PorPagar key={uno.clave} portal={portal} destino={uno} sePuedePagar={compras.se_puede_pagar} />)}</ul>
    </section>}
    {hechos.length > 0 ? <section aria-labelledby="pagos-hechos" className="grid gap-3">
      <h2 id="pagos-hechos" className="font-heading text-xl font-semibold">Lo que ya pagaste</h2>
      {hechos.map(uno => <article key={uno.clave} aria-label={`Pagos de ${uno.nombre}`} className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <TituloCompra nivel="h3" nombre={uno.nombre} fecha={uno.fecha} folio={uno.folio} />
        {uno.reportes.length > 0 && <div><PagosEnCamino reportes={uno.reportes} />
          <p className="text-base text-muted-foreground">{uno.reportes.some(reporte => reporte.estado === 'en_verificacion') ? 'Buscamos el dinero en el banco. No tienes que pagar otra vez.' : 'Corrige el dato para que podamos encontrarlo.'}</p></div>}
        {uno.abonos.length > 0 && <ul className="divide-y divide-border">{uno.abonos.map((abono, indice) => <li key={indice} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="min-w-0"><strong className="block text-base tabular-nums">{formatoCOP(abono.valor)}</strong>
            <span className="text-base text-muted-foreground [overflow-wrap:anywhere]">{fechaLarga(abono.fecha)} · {abono.medio}</span></span>
          {abono.estado === 'confirmado' ? <EstadoOperativo tono="exito"><Check aria-hidden="true" />Confirmado</EstadoOperativo>
            : <EstadoOperativo tono="info"><Clock aria-hidden="true" />Por confirmar</EstadoOperativo>}
        </li>)}</ul>}
      </article>)}
    </section> : pendientes.length === 0 ? <Vacio icono={ReceiptText} titulo="Todavía no tienes pagos">Cuando pagues un paquete, aquí verás cada pago y si ya lo confirmamos.
      <Boton onClick={() => portal.ir({ seccion: 'paquetes' })}>Ver paquetes</Boton></Vacio>
      : <p className="text-base text-muted-foreground">Todavía no has pagado nada.</p>}
  </>;
}

function PorPagar({ portal, destino, sePuedePagar }: { portal: Portal; destino: Destino; sePuedePagar: boolean }) {
  return <li className="grid content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
    <TituloCompra nivel="h3" nombre={destino.nombre} fecha={destino.fecha} folio={destino.folio} />
    <p className="font-heading text-3xl font-bold tabular-nums">{formatoCOP(destino.maximo)}</p>
    <p className="text-base">{destino.falta !== '0' ? `Lo que llegó no completó la mitad: paga ${formatoCOP(destino.falta)} o más.`
      : destino.minimo === destino.maximo ? 'Es el saldo completo.' : `Puedes empezar con la mitad: ${formatoCOP(destino.minimo)}.`}
      {destino.vence && <> Guardamos el precio hasta el {fechaLarga(destino.vence)}.</>}</p>
    {sePuedePagar && <div className="acciones"><Boton icono={Landmark} onClick={() => portal.ir({ seccion: 'pagos', pagar: destino.clave })}>Pagar</Boton></div>}
  </li>;
}
