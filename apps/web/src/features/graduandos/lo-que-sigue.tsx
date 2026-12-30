import type { ReactNode } from 'react';
import { Check, Clock, Images, Landmark, MessageCircle, Phone, Truck, type LucideIcon } from 'lucide-react';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { fechaLarga } from '@/features/institucion/fechas';
import { Boton } from '@/features/institucion/piezas';
import { enCamino, nombreDeVenta, porPagar, type Compras } from './compras-contrato';
import { useMensajes } from './ayuda';
import { cuantasFotos, cuantasImpresas, nombreDeCompra } from './fotos-contrato';
import { useFotos } from './mis-fotos';
import { AvisosDePago, useCompras } from './mis-paquetes';
import type { Portal } from './portal-comun';

/** Una sola tarjeta por asunto, de lo más urgente a lo que puede esperar. */
export function LoQueSigue({ portal }: { portal: Portal }) {
  const { compras } = useCompras(portal);
  const { mensajes } = useMensajes(portal);
  const sinLeer = mensajes?.filter(uno => uno.por_ver) ?? [];
  const visibles = compras?.disponible ? compras : undefined;
  const respuesta = sinLeer.length > 0 && <Tarea icono={MessageCircle} titulo="Respondimos tu mensaje" accion="Ver la respuesta" alAbrir={() => portal.ir({ seccion: 'ayuda', mensaje: sinLeer.length === 1 ? sinLeer[0].id : undefined })}>Está en Ayuda.</Tarea>;
  // Quien todavía no tiene su cuenta unida solo espera una respuesta.
  if (portal.inicio.union !== 'unida') return <>{respuesta}</>;
  const faltaCelular = !portal.inicio.cuenta.celular;
  return <>
    {visibles && <AvisosDePago portal={portal} compras={visibles} />}
    {respuesta}
    <Fotos portal={portal} />
    {visibles && <Dinero portal={portal} compras={visibles} />}
    {faltaCelular && <Tarea icono={Phone} titulo="Falta tu celular" accion="Agregar mi celular" alAbrir={() => portal.ir({ seccion: 'datos' })}>Lo usamos si necesitamos hablar contigo.</Tarea>}
  </>;
}

/** En qué van las fotos de cada compra y si falta decir a dónde enviar las impresas. */
function Fotos({ portal }: { portal: Portal }) {
  const { fotos } = useFotos(portal);
  const verlas = () => portal.ir({ seccion: 'fotos' });
  return <>{fotos?.compras.map(una => {
    const nuevas = una.fotos.filter(foto => foto.nueva).length;
    const cancelada = una.ceremonia.estado === 'cancelada';
    const nombre = nombreDeCompra(una);
    return <div key={una.venta_id} className="contents">
      {una.fotos.length > 0 ? <Tarea icono={Images} titulo={nuevas > 0 && nuevas < una.fotos.length ? `Tienes ${nuevas === 1 ? '1 foto nueva' : nuevas + ' fotos nuevas'}` : una.pagada ? 'Tus fotos están listas' : 'Ya puedes ver tus fotos'} accion="Ver mis fotos" variante={nuevas > 0 ? undefined : 'outline'} alAbrir={verlas}>
        {una.pagada ? `${cuantasFotos(una.fotos.length)} de ${nombre} para ver y descargar.` : cancelada ? `Es una muestra de ${nombre}.` : `Es una muestra de ${nombre}. Al completar el pago las descargas.`}</Tarea>
        : una.digitales > 0 && una.ceremonia.estado === 'realizada' && <Tarea icono={Clock} titulo="Estamos preparando tus fotos" accion="Ver mis fotos" variante="outline" alAbrir={verlas}>Te avisamos cuando estén listas.</Tarea>}
      {!cancelada && una.envio && ['sin_datos', 'devuelto'].includes(una.envio.estado) && <Tarea icono={Truck} titulo={una.envio.estado === 'devuelto' ? 'Tu envío se devolvió' : '¿Cómo recibes tus fotos impresas?'}
        accion={una.envio.estado === 'devuelto' ? 'Corregir la dirección' : 'Elegir'} alAbrir={() => portal.ir({ seccion: 'fotos', envio: una.venta_id })}>
        {una.envio.estado === 'devuelto' ? 'Corrige la dirección y lo enviamos otra vez.' : `Son ${cuantasImpresas(una.impresas)}. Te las enviamos o las recoges.`}</Tarea>}
    </div>;
  })}</>;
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
