import { useState, type ReactNode } from 'react';
import { Check, Clock, Landmark, Search, ShoppingBag, TriangleAlert, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, useEnvio } from '@/features/institucion/peticiones-http';
import { Aviso, AyudaModulo, Boton, Confirmacion, EstadoConsulta, Fila, Vacio } from '@/features/institucion/piezas';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { comprasPortal, destinos, enCamino, fotosIncluidas, MEDIOS, nombreDeVenta, type Compras, type Destino, type Incluido, type Pedido, type Reporte, type Venta } from './compras-contrato';
import { recibido } from './portal-contrato';
import { CLAVE_GRADUANDO, type Portal } from './portal-comun';

export function useCompras(portal: Portal) {
  const consulta = useQuery({
    queryKey: [CLAVE_GRADUANDO, portal.actorId, 'compras'], queryFn: ({ signal }) => leer('/api/mi-graduacion/compras', comprasPortal, signal),
    enabled: portal.inicio.union === 'unida', retry: false, networkMode: 'always', refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  return { consulta, compras: accesoPerdido(consulta.error) ? undefined : consulta.data?.data };
}

/** Encabezado y estados comunes de «Mis paquetes»: sin unir, cargando, apagado o con datos. */
export function ConCompras({ portal, titulo, descripcion, children }: { portal: Portal; titulo: string; descripcion: string; children: (compras: Compras) => ReactNode }) {
  const { consulta, compras } = useCompras(portal);
  return <>
    <EncabezadoOperativo nivel={1} titulo={titulo} referencia={portal.titulo} ayuda={<AyudaModulo id="compra-graduando" />} descripcion={descripcion} />
    {portal.inicio.union !== 'unida' ? <section className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <p className="text-base">Primero une tu cuenta a tu graduación. Después verás tus paquetes aquí.</p>
      <div className="acciones"><Boton icono={Search} onClick={() => portal.ir({ buscar: 1 })}>Buscar mi graduación</Boton></div>
    </section> : <>
      <EstadoConsulta consulta={consulta} cargando="Buscando tus paquetes…" />
      {compras && (compras.disponible ? children(compras) : <Vacio icono={ShoppingBag} titulo="Tus paquetes todavía no se pueden ver aquí">Master Express los mostrará cuando abra las ventas.</Vacio>)}
    </>}
  </>;
}

export const TodaviaNoSePaga = () => <Aviso tono="info">Todavía no se puede pagar por aquí. <span className="font-normal">Master Express está preparando los datos para pagar. Mientras tanto, puedes pagar con quien te vendió.</span></Aviso>;

export function Adquiridos({ portal, compras }: { portal: Portal; compras: Compras }) {
  const varias = new Set([...compras.ventas, ...compras.pedidos].map(una => una.ceremonia.id)).size > 1;
  const nada = compras.ventas.length === 0 && compras.pedidos.length === 0;
  const pagables = new Map(destinos(compras).map(uno => [uno.clave, uno]));
  return <>
    <AvisosDePago portal={portal} compras={compras} />
    {!compras.se_puede_pagar && pagables.size > 0 && <TodaviaNoSePaga />}
    {nada && <Vacio icono={ShoppingBag} titulo="Todavía no tienes paquetes">Cuando compres uno, lo verás aquí con lo que has pagado y tu saldo.
      <Boton onClick={() => portal.ir({ seccion: 'paquetes' })}>Ver paquetes</Boton></Vacio>}
    {compras.pedidos.map(pedido => <TarjetaPedido key={pedido.id} portal={portal} pedido={pedido} varias={varias} destino={compras.se_puede_pagar ? pagables.get('P' + pedido.id) : undefined} />)}
    {compras.ventas.map(venta => <Compra key={venta.id} portal={portal} venta={venta} varias={varias} destino={compras.se_puede_pagar ? pagables.get(venta.id) : undefined} />)}
    <button type="button" onClick={() => portal.ir({ seccion: 'ayuda', nuevo: 'pago' })} className="inline-flex min-h-11 w-fit items-center text-left text-base font-semibold text-[hsl(var(--interactivo))] underline underline-offset-4">¿Compraste o pagaste y no aparece? Cuéntanos</button>
  </>;
}

/** El paquete y la fecha nombran la compra. El folio va pequeño: solo sirve para el banco. */
export function TituloCompra({ nivel: Nivel = 'h2', nombre, fecha, folio, ceremonia }: { nivel?: 'h2' | 'h3'; nombre: string; fecha: string; folio?: string | null; ceremonia?: { institucion: string; nombre: string } }) {
  return <div className="min-w-0">
    <Nivel className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{nombre}<span className="block text-base font-normal text-muted-foreground">{fechaLarga(fecha)}</span></Nivel>
    {ceremonia && <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{ceremonia.institucion}, {ceremonia.nombre}</p>}
    {folio && <p className="text-sm text-muted-foreground">Referencia para el banco: {folio}</p>}
  </div>;
}

/** Lo que Finanzas respondió y la persona tiene que atender. También sale en Inicio y en Mis pagos. */
export function AvisosDePago({ portal, compras }: { portal: Portal; compras: Compras }) {
  const todos = [...compras.ventas.map(venta => ({ nombre: nombreDeVenta(venta), reportes: venta.reportes })), ...compras.pedidos]
    .flatMap(({ nombre, reportes }) => reportes.map(reporte => ({ nombre, reporte }))).filter(({ reporte }) => reporte.estado !== 'en_verificacion');
  return <>{todos.map(({ nombre, reporte }) => <AvisoDePago key={reporte.id} portal={portal} nombre={nombre} reporte={reporte} />)}</>;
}

function AvisoDePago({ portal, nombre, reporte }: { portal: Portal; nombre: string; reporte: Reporte }) {
  const envio = useEnvio<unknown>();
  const falta = reporte.estado === 'falta_dato';
  return <Aviso tono={falta ? 'aviso' : 'error'}>
    <div className="grid gap-2">
      <strong className="text-lg">{falta ? 'Falta un dato de tu pago' : 'No encontramos tu pago'}</strong>
      <p className="font-normal text-foreground">{formatoCOP(reporte.valor)} de {nombre}. {reporte.motivo}</p>
      {!falta && <p className="font-normal text-foreground">Tu saldo no cambió. Si ya pagaste, revisa el comprobante y avísanos otra vez.</p>}
      {envio.aviso && <p role="alert" className="font-normal">{envio.aviso}</p>}
      {falta ? <Boton onClick={() => portal.ir({ seccion: 'pagos', corregir: reporte.id })}>Corregir el dato</Boton>
        : <Boton variante="outline" className="text-foreground" disabled={envio.ocupado}
          onClick={() => envio.enviarSinClave(() => enviar(`/api/mi-graduacion/reportes/${reporte.id}/entendido`, {}, recibido), portal.refrescar)}>Entendido</Boton>}
    </div>
  </Aviso>;
}

function TarjetaPedido({ portal, pedido, varias, destino }: { portal: Portal; pedido: Pedido; varias: boolean; destino?: Destino }) {
  const [quitar, preguntar] = useState(false);
  const envio = useEnvio<unknown>();
  const camino = enCamino(pedido.reportes);
  const cancelada = pedido.ceremonia.estado === 'cancelada';
  return <article aria-label={`Pedido de ${pedido.nombre}`} className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <TituloCompra nombre={pedido.nombre} fecha={pedido.fecha} folio={pedido.folio} ceremonia={varias ? pedido.ceremonia : undefined} />
      {camino.length > 0 ? <EstadoOperativo tono="info"><Clock aria-hidden="true" />En verificación</EstadoOperativo>
        : cancelada ? <EstadoOperativo tono="error"><X aria-hidden="true" />Ceremonia cancelada</EstadoOperativo>
          : pedido.abierto ? <EstadoOperativo tono="aviso"><Clock aria-hidden="true" />Esperando pago</EstadoOperativo>
            : <EstadoOperativo tono="neutro"><X aria-hidden="true" />Cerrado</EstadoOperativo>}
    </header>
    <Incluye {...pedido} />
    {camino.length > 0 ? <><PagosEnCamino reportes={camino} /><p className="text-base">{camino.some(uno => uno.estado === 'en_verificacion') ? 'Buscamos el dinero en el banco. No tienes que pagar otra vez.' : 'Corrige el dato para que podamos encontrarlo.'}</p></>
      : cancelada ? <p className="text-base">Tu ceremonia fue cancelada. No tienes que pagar este pedido.</p>
        : pedido.abierto ? <p className="text-base">Guardamos el precio de <strong>{formatoCOP(pedido.precio)}</strong> hasta el {fechaLarga(pedido.vence)}. Si no pagas, el pedido se cierra solo.</p>
          : <p className="text-base">El pedido ya se cerró. Si todavía lo quieres, compra el paquete otra vez.</p>}
    {envio.aviso && <Aviso>{envio.aviso}</Aviso>}
    {camino.length === 0 && pedido.abierto && <div className="acciones">
      <Boton variante="outline" disabled={envio.ocupado} onClick={() => preguntar(true)}>Ya no lo quiero</Boton>
      {destino && <Boton icono={Landmark} onClick={() => portal.ir({ seccion: 'pagos', pagar: destino.clave })}>Pagar</Boton>}
    </div>}
    <Confirmacion abierta={quitar} cambiar={preguntar} peligro titulo="¿Quitar este pedido?" descripcion="No has pagado nada. Puedes hacer otro cuando quieras." accion="Quitar pedido"
      confirmar={() => envio.enviarSinClave(() => enviar(`/api/mi-graduacion/pedidos/${pedido.id}/cierre`, {}, recibido), () => { avisar.exito('Pedido quitado', 'Puedes comprar otro paquete cuando quieras.'); portal.refrescar(); })} />
  </article>;
}

export const PagosEnCamino = ({ reportes }: { reportes: readonly Reporte[] }) => <ul className="divide-y divide-border">{reportes.map(reporte =>
  <li key={reporte.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
    <span className="min-w-0"><strong className="block text-base tabular-nums">{formatoCOP(reporte.valor)}</strong>
      <span className="text-base text-muted-foreground [overflow-wrap:anywhere]">{fechaLarga(reporte.fecha_pago)} · {MEDIOS[reporte.medio]}</span></span>
    {reporte.estado === 'falta_dato' ? <EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta un dato</EstadoOperativo>
      : <EstadoOperativo tono="info"><Clock aria-hidden="true" />En verificación</EstadoOperativo>}
  </li>)}</ul>;

const EstadoDePago = ({ saldo }: { saldo: string }) => BigInt(saldo) > 0n
  ? <EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta por pagar</EstadoOperativo>
  : <EstadoOperativo tono="exito"><Check aria-hidden="true" />Pagado</EstadoOperativo>;

export function Incluye({ contenido, fotos }: Incluido) {
  const todo = [...fotosIncluidas(fotos), ...contenido.map(uno => (uno.cantidad > 1 ? uno.cantidad + ' ' : '') + uno.nombre)];
  return todo.length === 0 ? null : <ul className="grid gap-2 text-base sm:grid-cols-2">{todo.map((uno, indice) => <li key={indice} className="flex min-w-0 gap-3 [overflow-wrap:anywhere]">
    <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-exito" /><span>{uno}</span>
  </li>)}</ul>;
}

function Dinero({ total, pagado, saldo }: { total: string; pagado: string; saldo: string }) {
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

function Compra({ portal, venta, varias, destino }: { portal: Portal; venta: Venta; varias: boolean; destino?: Destino }) {
  const cancelada = venta.ceremonia.estado === 'cancelada';
  const camino = enCamino(venta.reportes);
  const porConfirmar = !cancelada && venta.abonos.some(abono => abono.estado === 'por_confirmar');
  return <article aria-label={`Compra de ${nombreDeVenta(venta)}`} className="grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <TituloCompra nombre={nombreDeVenta(venta)} fecha={venta.fecha} folio={venta.folio} ceremonia={varias ? venta.ceremonia : undefined} />
      {cancelada ? <EstadoOperativo tono="error"><X aria-hidden="true" />Ceremonia cancelada</EstadoOperativo> : <EstadoDePago saldo={venta.saldo} />}
    </header>
    {cancelada && <p className="text-base">Tu compra y tus pagos siguen guardados. No tienes que pagar nada más. Master Express te dirá qué sigue.</p>}
    {venta.paquetes.map((paquete, indice) => <div key={indice} className="grid gap-2">
      {venta.paquetes.length > 1 && <h3 className="text-base font-semibold">{paquete.nombre}</h3>}
      <Incluye {...paquete} />
    </div>)}
    {/* Con la ceremonia cancelada no se cobra: un saldo al lado de «no tienes que pagar» confunde. */}
    {cancelada ? <dl><Fila titulo="Lo que pagaste">{formatoCOP(venta.pagado)}</Fila></dl> : <Dinero {...venta} />}
    {camino.some(uno => uno.estado === 'falta_dato') ? <p className="text-base text-muted-foreground">Falta corregir un dato del pago que avisaste. No pagues otra vez: corrígelo y lo buscamos.</p>
      : camino.length > 0 ? <p className="text-base text-muted-foreground">Tienes un pago en verificación. No pagues otra vez: tu saldo cambia cuando lo confirmemos.</p>
      : porConfirmar && <p className="text-base text-muted-foreground">Tu saldo baja cuando Master Express confirme el pago que ya hiciste.</p>}
    <div className="acciones">
      {(venta.abonos.length > 0 || camino.length > 0) && <Boton variante="outline" onClick={() => portal.ir({ seccion: 'pagos' })}>Ver mis pagos</Boton>}
      {destino && camino.length === 0 && <Boton icono={Landmark} onClick={() => portal.ir({ seccion: 'pagos', pagar: destino.clave })}>Pagar {destino.minimo === destino.maximo ? formatoCOP(destino.maximo) : ''}</Boton>}
    </div>
  </article>;
}
