import type { ReactNode } from 'react';
import { Check, Clock, Images, Landmark, Phone, type LucideIcon } from 'lucide-react';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { fechaLarga } from '@/features/institucion/fechas';
import { Boton } from '@/features/institucion/piezas';
import { enCamino, nombreDeVenta, porPagar, type Compras } from './compras-contrato';
import { AvisosDePago, useCompras } from './mis-paquetes';
import type { Portal } from './portal-comun';

/** Una sola tarjeta por asunto, de lo más urgente a lo que puede esperar. */
export function LoQueSigue({ portal }: { portal: Portal }) {
  const { compras } = useCompras(portal);
  const visibles = compras?.disponible ? compras : undefined;
  const faltaCelular = !portal.inicio.cuenta.celular;
  if (!visibles && !faltaCelular) return null;
  return <>
    {visibles && <AvisosDePago portal={portal} compras={visibles} />}
    {visibles && <Dinero portal={portal} compras={visibles} />}
    {faltaCelular && <Tarea icono={Phone} titulo="Falta tu celular" accion="Agregar mi celular" alAbrir={() => portal.ir({ seccion: 'datos' })}>Lo usamos si necesitamos hablar contigo.</Tarea>}
  </>;
}

function Dinero({ portal, compras }: { portal: Portal; compras: Compras }) {
  const verificando = [...compras.ventas.map(venta => ({ nombre: nombreDeVenta(venta), reportes: venta.reportes })), ...compras.pedidos]
    .flatMap(({ nombre, reportes }) => enCamino(reportes).filter(uno => uno.estado === 'en_verificacion').map(reporte => ({ nombre, reporte })));
  const deben = porPagar(compras);
  const porConfirmar = compras.ventas.some(venta => venta.ceremonia.estado !== 'cancelada' && venta.saldo !== '0' && venta.maximo === '0');
  const puedeComprar = portal.inicio.ceremonias.some(ceremonia => ceremonia.estado !== 'cancelada');
  const verPagos = () => portal.ir({ seccion: 'pagos' });
  if (verificando.length + deben.length > 0 || porConfirmar) return <>
    {verificando.map(({ nombre, reporte }) => <Tarea key={reporte.id} icono={Clock} titulo="Estamos verificando tu pago" accion="Ver mis pagos" variante="outline" alAbrir={verPagos}>
      {formatoCOP(reporte.valor)} de {nombre}. No tienes que pagar otra vez.</Tarea>)}
    {deben.map(uno => <Tarea key={uno.clave} icono={Landmark} titulo={uno.vence ? 'Paga tu pedido de ' + uno.nombre : 'Te falta pagar ' + formatoCOP(uno.maximo)}
      accion={compras.se_puede_pagar ? 'Pagar' : 'Ver mis paquetes'} alAbrir={() => portal.ir(compras.se_puede_pagar ? { seccion: 'pagos', pagar: uno.clave } : { seccion: 'adquiridos' })}>
      {uno.vence ? <>Vale {formatoCOP(uno.maximo)}. Guardamos el precio hasta el {fechaLarga(uno.vence)}.</> : <>Es el saldo de {uno.nombre}.</>}
      {uno.falta !== '0' && <> Lo que llegó no completó la mitad: faltan {formatoCOP(uno.falta)}.</>}
    </Tarea>)}
    {verificando.length === 0 && porConfirmar && <Tarea icono={Clock} titulo="Estamos confirmando tu pago" accion="Ver mis pagos" variante="outline" alAbrir={verPagos}>Ya está registrado. No tienes que pagar otra vez.</Tarea>}
  </>;
  // Con un dato por corregir, el aviso de arriba ya dice qué hacer: todavía hay saldo.
  if ([...compras.ventas, ...compras.pedidos].some(una => una.ceremonia.estado !== 'cancelada' && enCamino(una.reportes).length > 0)) return null;
  if (compras.ventas.some(venta => venta.ceremonia.estado !== 'cancelada')) return <Tarea icono={Check} titulo="Estás al día" accion="Ver mis paquetes" variante="outline" alAbrir={() => portal.ir({ seccion: 'adquiridos' })}>No debes nada.</Tarea>;
  return puedeComprar && compras.pedidos.length === 0 ? <Tarea icono={Images} titulo="Elige tus fotos" accion="Ver paquetes" variante="outline" alAbrir={() => portal.ir({ seccion: 'paquetes' })}>Mira los paquetes de fotos de tu graduación.</Tarea> : null;
}

function Tarea({ icono: Icono, titulo, children, accion, alAbrir, variante }: { icono: LucideIcon; titulo: string; children: ReactNode; accion: string; alAbrir: () => void; variante?: 'outline' }) {
  return <section aria-label={titulo} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex min-w-[min(100%,14rem)] flex-1 gap-3">
      <Icono aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-[hsl(var(--interactivo))]" />
      <div className="min-w-0"><h2 className="font-heading text-lg font-semibold [overflow-wrap:anywhere]">{titulo}</h2><p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{children}</p></div>
    </div>
    <Boton variante={variante} onClick={alAbrir}>{accion}</Boton>
  </section>;
}
