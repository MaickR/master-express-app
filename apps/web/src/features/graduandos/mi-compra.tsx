import { useState } from 'react';
import { Check, Clock, Landmark, Search, ShoppingBag, TriangleAlert, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, useEnvio } from '@/features/institucion/peticiones-http';
import { Aviso, AyudaModulo, Boton, Confirmacion, EstadoConsulta, Vacio } from '@/features/institucion/piezas';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { comprasPortal, enCamino, fotosIncluidas, MEDIOS, type Compras, type Incluido, type Pedido, type Reporte, type Venta } from './compras-contrato';
import { Corregir, Enviado, Pagar } from './pagar';
import { Paquetes } from './paquetes';
import { recibido } from './portal-contrato';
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
  const abierta = compras?.disponible ? compras : undefined;
  if (abierta && portal.valor('pagar')) return <Pagar portal={portal} compras={abierta} />;
  if (abierta && portal.valor('corregir')) return <Corregir portal={portal} compras={abierta} />;
  if (abierta && portal.valor('enviado')) return <Enviado portal={portal} compras={abierta} />;
  if (abierta && portal.valor('ver') === 'paquetes') return <Paquetes portal={portal} compras={abierta} />;
  return <>
    <EncabezadoOperativo nivel={1} titulo="Mi compra" referencia={portal.titulo} ayuda={<AyudaModulo id="compra-graduando" />} descripcion="Lo que compraste, lo que has pagado y lo que falta." />
    {portal.inicio.union !== 'unida' ? <section className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <p className="text-base">Primero une tu cuenta a tu graduación. Después verás tu compra aquí.</p>
      <div className="acciones"><Boton icono={Search} onClick={() => portal.ir({ buscar: 1 })}>Buscar mi graduación</Boton></div>
    </section> : <>
      <EstadoConsulta consulta={consulta} cargando="Buscando tu compra…" />
      {compras && (compras.disponible ? <Lista portal={portal} compras={compras} /> : <Vacio icono={ShoppingBag} titulo="Tu compra todavía no se puede ver aquí">Master Express la mostrará cuando abra las ventas.</Vacio>)}
    </>}
  </>;
}

function Lista({ portal, compras }: { portal: Portal; compras: Compras }) {
  const varias = new Set([...compras.ventas, ...compras.pedidos].map(una => una.ceremonia.id)).size > 1;
  const nada = compras.ventas.length === 0 && compras.pedidos.length === 0;
  const debe = compras.ventas.some(venta => venta.saldo !== '0') || compras.pedidos.length > 0;
  const puedeComprar = portal.inicio.ceremonias.some(ceremonia => ceremonia.estado !== 'cancelada');
  return <>
    <AvisosDePago portal={portal} compras={compras} />
    {!compras.se_puede_pagar && debe && <Aviso tono="info">Todavía no se puede pagar por aquí. <span className="font-normal">Master Express está preparando los datos para pagar. Mientras tanto, puedes pagar con quien te vendió.</span></Aviso>}
    {nada && <Vacio icono={ShoppingBag} titulo="Todavía no tienes una compra">Cuando compres un paquete, lo verás aquí con tus abonos y tu saldo.</Vacio>}
    {compras.pedidos.map(pedido => <TarjetaPedido key={pedido.id} portal={portal} pedido={pedido} varias={varias} sePuedePagar={compras.se_puede_pagar} />)}
    {compras.ventas.map(venta => <Compra key={venta.id} portal={portal} venta={venta} varias={varias} sePuedePagar={compras.se_puede_pagar} />)}
    {puedeComprar && <section aria-labelledby="comprar-paquete" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="min-w-0"><h2 id="comprar-paquete" className="font-heading text-lg font-semibold">Comprar un paquete</h2>
        <p className="text-base text-muted-foreground">Fotos digitales e impresas de tu graduación.</p></div>
      <Boton variante="outline" onClick={() => portal.ir({ seccion: 'compra', ver: 'paquetes' })}>Ver paquetes</Boton>
    </section>}
  </>;
}

/** Lo que Finanzas respondió y la persona tiene que atender. También sale en Inicio. */
export function AvisosDePago({ portal, compras }: { portal: Portal; compras: Compras }) {
  const todos = [...compras.ventas.map(venta => ({ folio: venta.folio ?? '', reportes: venta.reportes })), ...compras.pedidos]
    .flatMap(({ folio, reportes }) => reportes.map(reporte => ({ folio, reporte }))).filter(({ reporte }) => reporte.estado !== 'en_verificacion');
  return <>{todos.map(({ folio, reporte }) => <AvisoDePago key={reporte.id} portal={portal} folio={folio} reporte={reporte} />)}</>;
}

function AvisoDePago({ portal, folio, reporte }: { portal: Portal; folio: string; reporte: Reporte }) {
  const envio = useEnvio<unknown>();
  const falta = reporte.estado === 'falta_dato';
  return <Aviso tono={falta ? 'aviso' : 'error'}>
    <div className="grid gap-2">
      <strong className="text-lg">{falta ? 'Falta un dato de tu pago' : 'No encontramos tu pago'}</strong>
      <p className="font-normal text-foreground">{formatoCOP(reporte.valor)} para {folio}. {reporte.motivo}</p>
      {!falta && <p className="font-normal text-foreground">Tu saldo no cambió. Si ya pagaste, revisa el comprobante y avísanos otra vez.</p>}
      {envio.aviso && <p role="alert" className="font-normal">{envio.aviso}</p>}
      {falta ? <Boton onClick={() => portal.ir({ seccion: 'compra', corregir: reporte.id })}>Corregir el dato</Boton>
        : <Boton variante="outline" className="text-foreground" disabled={envio.ocupado}
          onClick={() => envio.enviarSinClave(() => enviar(`/api/mi-graduacion/reportes/${reporte.id}/entendido`, {}, recibido), portal.refrescar)}>Entendido</Boton>}
    </div>
  </Aviso>;
}

function TarjetaPedido({ portal, pedido, varias, sePuedePagar }: { portal: Portal; pedido: Pedido; varias: boolean; sePuedePagar: boolean }) {
  const [quitar, preguntar] = useState(false);
  const envio = useEnvio<unknown>();
  const camino = enCamino(pedido.reportes);
  const cancelada = pedido.ceremonia.estado === 'cancelada';
  return <article aria-label={`Pedido ${pedido.folio}`} className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{pedido.nombre}</h2>
        <p className="text-base text-muted-foreground">Pedido {pedido.folio}</p>
        {varias && <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{pedido.ceremonia.institucion}, {pedido.ceremonia.nombre}</p>}</div>
      {camino.length > 0 ? <EstadoOperativo tono="info"><Clock aria-hidden="true" />En verificación</EstadoOperativo>
        : pedido.abierto ? <EstadoOperativo tono="aviso"><Clock aria-hidden="true" />Esperando pago</EstadoOperativo>
          : <EstadoOperativo tono="neutro"><X aria-hidden="true" />Cerrado</EstadoOperativo>}
    </header>
    <Incluye {...pedido} />
    {camino.length > 0 ? <PagosEnCamino reportes={camino} />
      : pedido.abierto ? <p className="text-base">Guardamos el precio de <strong>{formatoCOP(pedido.precio)}</strong> hasta el {fechaLarga(pedido.vence)}. Si no pagas, el pedido se cierra solo.</p>
        : <p className="text-base">El pedido ya se cerró. Si todavía lo quieres, compra el paquete otra vez.</p>}
    {envio.aviso && <Aviso>{envio.aviso}</Aviso>}
    {camino.length === 0 && pedido.abierto && <div className="acciones">
      <Boton variante="outline" disabled={envio.ocupado} onClick={() => preguntar(true)}>Ya no lo quiero</Boton>
      {sePuedePagar && !cancelada && <Boton icono={Landmark} onClick={() => portal.ir({ seccion: 'compra', pagar: 'P' + pedido.id })}>Pagar {formatoCOP(pedido.precio)}</Boton>}
    </div>}
    <Confirmacion abierta={quitar} cambiar={preguntar} peligro titulo="¿Quitar este pedido?" descripcion="No has pagado nada. Puedes hacer otro cuando quieras." accion="Quitar pedido"
      confirmar={() => envio.enviarSinClave(() => enviar(`/api/mi-graduacion/pedidos/${pedido.id}/cierre`, {}, recibido), () => { avisar.exito('Pedido quitado', 'Puedes comprar otro paquete cuando quieras.'); portal.refrescar(); })} />
  </article>;
}

const PagosEnCamino = ({ reportes }: { reportes: readonly Reporte[] }) => <ul className="divide-y divide-border">{reportes.map(reporte =>
  <li key={reporte.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
    <span className="min-w-0"><strong className="block text-base tabular-nums">{formatoCOP(reporte.valor)}</strong>
      <span className="text-base text-muted-foreground [overflow-wrap:anywhere]">{fechaLarga(reporte.fecha_pago)} · {MEDIOS[reporte.medio]}</span></span>
    {reporte.estado === 'falta_dato' ? <EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta un dato</EstadoOperativo>
      : <EstadoOperativo tono="info"><Clock aria-hidden="true" />En verificación</EstadoOperativo>}
  </li>)}</ul>;

export const EstadoDePago = ({ saldo }: { saldo: string }) => BigInt(saldo) > 0n
  ? <EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta por pagar</EstadoOperativo>
  : <EstadoOperativo tono="exito"><Check aria-hidden="true" />Pagada</EstadoOperativo>;

export function Incluye({ contenido, fotos }: Incluido) {
  const todo = [...fotosIncluidas(fotos), ...contenido.map(uno => (uno.cantidad > 1 ? uno.cantidad + ' ' : '') + uno.nombre)];
  return todo.length === 0 ? null : <ul className="grid gap-2 text-base sm:grid-cols-2">{todo.map((uno, indice) => <li key={indice} className="flex min-w-0 gap-3 [overflow-wrap:anywhere]">
    <Check aria-hidden="true" className={icono} /><span>{uno}</span>
  </li>)}</ul>;
}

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

function Compra({ portal, venta, varias, sePuedePagar }: { portal: Portal; venta: Venta; varias: boolean; sePuedePagar: boolean }) {
  const camino = enCamino(venta.reportes);
  const nombre = venta.paquetes.map(paquete => paquete.nombre).join(' y ');
  return <article aria-label={`Compra ${venta.folio ?? ''}`} className="grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{nombre}</h2>
        <p className="text-base text-muted-foreground">Compra {venta.folio} · {fechaLarga(venta.fecha)}</p>
        {varias && <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{venta.ceremonia.institucion}, {venta.ceremonia.nombre}</p>}</div>
      {venta.ceremonia.estado === 'cancelada' ? <EstadoOperativo tono="error"><X aria-hidden="true" />Ceremonia cancelada</EstadoOperativo> : <EstadoDePago saldo={venta.saldo} />}
    </header>
    {venta.ceremonia.estado === 'cancelada' && <p className="text-base">Tu compra y tus abonos siguen guardados. Master Express te dirá qué sigue.</p>}
    {venta.paquetes.map((paquete, indice) => <div key={indice} className="grid gap-2">
      {venta.paquetes.length > 1 && <h3 className="text-base font-semibold">{paquete.nombre}</h3>}
      <Incluye {...paquete} />
    </div>)}
    <Dinero {...venta} />
    {venta.saldo !== '0' && sePuedePagar && venta.ceremonia.estado !== 'cancelada' && camino.length === 0
      && <div className="acciones"><Boton icono={Landmark} onClick={() => portal.ir({ seccion: 'compra', pagar: venta.id })}>Pagar o abonar</Boton></div>}
    <section aria-label={`Abonos de ${venta.folio ?? 'la compra'}`} className="grid gap-2">
      <h3 className="text-base font-semibold">Abonos</h3>
      {venta.abonos.length === 0 && camino.length === 0 ? <p className="text-base text-muted-foreground">Todavía no hay abonos.</p>
        : venta.abonos.length > 0 && <ul className="divide-y divide-border">{venta.abonos.map((abono, indice) => <li key={indice} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="min-w-0"><strong className="block text-base tabular-nums">{formatoCOP(abono.valor)}</strong>
            <span className="text-base text-muted-foreground [overflow-wrap:anywhere]">{fechaLarga(abono.fecha)} · {abono.medio}</span></span>
          {abono.estado === 'confirmado' ? <EstadoOperativo tono="exito"><Check aria-hidden="true" />Confirmado</EstadoOperativo>
            : <EstadoOperativo tono="info"><Clock aria-hidden="true" />Por confirmar</EstadoOperativo>}
        </li>)}</ul>}
      {camino.length > 0 && <><h3 className="mt-2 text-base font-semibold">Pagos que avisaste</h3><PagosEnCamino reportes={camino} />
        <p className="text-base text-muted-foreground">{camino.some(reporte => reporte.estado === 'en_verificacion') ? 'Buscamos el dinero en el banco. ' : 'Falta que corrijas un dato. '}Tu saldo cambia cuando lo confirmemos.</p></>}
      {venta.abonos.some(abono => abono.estado === 'por_confirmar') && <p className="text-base text-muted-foreground">Tu saldo baja cuando Master Express confirme el abono.</p>}
    </section>
  </article>;
}

/** El saldo en Inicio. */
export function ResumenCompra({ portal }: { portal: Portal }) {
  const { compras } = useCompras(portal);
  if (!compras?.disponible) return null;
  if (compras.ventas.length === 0) return <AvisosDePago portal={portal} compras={compras} />;
  const saldo = compras.ventas.reduce((suma, venta) => suma + BigInt(venta.saldo), 0n).toString();
  const deben = compras.ventas.filter(venta => venta.saldo !== '0');
  return <><AvisosDePago portal={portal} compras={compras} /><section aria-labelledby="resumen-compra" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="resumen-compra" className="font-heading text-xl font-semibold">Mi compra</h2><EstadoDePago saldo={saldo} /></div>
    <p className="font-heading text-3xl font-bold tabular-nums">{saldo === '0' ? 'Al día' : formatoCOP(saldo)}</p>
    <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{deben.length === 0 ? 'No debes nada.' : 'Saldo de ' + (deben.length > 1 ? 'tus compras' : deben[0].paquetes.map(paquete => paquete.nombre).join(' y '))}</p>
    <div className="acciones"><Boton variante={deben.length > 0 ? 'default' : 'outline'} icono={ShoppingBag} onClick={() => portal.ir({ seccion: 'compra' })}>Ver mi compra</Boton></div>
  </section></>;
}
