import { z } from 'zod';

const pesos = z.string().regex(/^\d+$/);
const contenido = z.array(z.object({ nombre: z.string(), cantidad: z.number().int() }));
const cuantas = z.number().int().nonnegative().nullable();
const incluye = { contenido, fotos: z.object({ digitales: cuantas, impresas: cuantas }) };
export type Incluido = { contenido: readonly { nombre: string; cantidad: number }[]; fotos: { digitales: number | null; impresas: number | null } };
const ceremonia = z.object({ id: z.number().int(), nombre: z.string(), institucion: z.string(), fecha: z.string(), estado: z.enum(['por_venir', 'hoy', 'realizada', 'cancelada']) });

const medio = z.enum(['qr', 'transferencia', 'consignacion', 'enlace']);
export type Medio = z.infer<typeof medio>;
export const MEDIOS: Record<Medio, string> = { qr: 'QR del banco', transferencia: 'Transferencia', consignacion: 'Consignación', enlace: 'Enlace de pago' };
const reporte = z.object({
  id: z.number().int(), estado: z.enum(['en_verificacion', 'falta_dato', 'no_llego']), valor: pesos, medio, comprobante: z.string(), quien_pago: z.string(),
  fecha_pago: z.string(), con_foto: z.boolean(), es_pdf: z.boolean(), motivo: z.string().nullable(),
});
export type Reporte = z.infer<typeof reporte>;

const venta = z.object({
  id: z.string(), folio: z.string().nullable(), fecha: z.string(), ceremonia,
  paquetes: z.array(z.object({ paquete_id: z.number().int(), nombre: z.string(), ...incluye })),
  total: pesos, pagado: pesos, saldo: pesos,
  /** Entre cuánto y cuánto puede pagar hoy. `falta` es lo que faltó para la mitad cuando llegó menos. */
  minimo: pesos, maximo: pesos, falta: pesos,
  abonos: z.array(z.object({ fecha: z.string(), valor: pesos, medio: z.string(), estado: z.enum(['confirmado', 'por_confirmar']) })),
  reportes: z.array(reporte),
});
export type Venta = z.infer<typeof venta>;
const pedido = z.object({
  id: z.number().int(), folio: z.string(), fecha: z.string(), paquete_id: z.number().int(), nombre: z.string(), precio: pesos, minimo: pesos, abierto: z.boolean(), vence: z.string(), ceremonia, ...incluye, reportes: z.array(reporte),
});
export type Pedido = z.infer<typeof pedido>;

export const comprasPortal = z.object({ data: z.object({ disponible: z.boolean(), se_puede_pagar: z.boolean(),
  /** Segundas copias que Administración autorizó y siguen sin usar. */
  copias: z.array(z.object({ registro_id: z.number().int(), paquete_id: z.number().int() })),
  ventas: z.array(venta), pedidos: z.array(pedido) }) });
export type Compras = z.infer<typeof comprasPortal>['data'];

const paquete = z.object({ id: z.number().int(), revision: z.number().int(), nombre: z.string(), descripcion: z.string().nullable(), precio: pesos, ...incluye });
export type PaqueteDelPortal = z.infer<typeof paquete>;
export const paquetesPortal = z.object({ data: z.array(paquete) });

export const mediosPortal = z.object({ data: z.object({
  cuenta: z.object({ banco: z.string(), tipo_cuenta: z.enum(['ahorros', 'corriente']), numero: z.string(), titular: z.string(), qr: z.number().int().nullable() }).nullable(),
  enlace: z.string().nullable(),
  whatsapp: z.string().nullable(),
}) });
export const guardado = z.object({ data: z.object({ id: z.number().int() }).passthrough() });

/** Lo que se paga: una compra o un pedido, dicho igual en toda la pantalla. */
export type Destino = {
  clave: string; cuerpo: { venta_id: string } | { pedido_id: number }; folio: string; nombre: string; fecha: string; vence: string | null;
  minimo: string; maximo: string; falta: string; reportes: readonly Reporte[];
};

export const nombreDeVenta = (venta: Venta) => venta.paquetes.map(uno => uno.nombre).join(' y ');
export const enCamino = (reportes: readonly Reporte[]) => reportes.filter(uno => uno.estado !== 'no_llego');

/** Lo que todavía se puede pagar. Con la ceremonia cancelada no se cobra nada. */
export function destinos(compras: Compras): Destino[] {
  return [
    ...compras.pedidos.filter(uno => uno.abierto && uno.ceremonia.estado !== 'cancelada').map((uno): Destino => ({
      clave: 'P' + uno.id, cuerpo: { pedido_id: uno.id }, folio: uno.folio, nombre: uno.nombre, fecha: uno.fecha, vence: uno.vence, minimo: uno.minimo, maximo: uno.precio, falta: '0', reportes: uno.reportes,
    })),
    ...compras.ventas.filter(venta => venta.ceremonia.estado !== 'cancelada' && venta.maximo !== '0').map((venta): Destino => ({
      clave: venta.id, cuerpo: { venta_id: venta.id }, folio: venta.folio ?? '', nombre: nombreDeVenta(venta), fecha: venta.fecha, vence: null, minimo: venta.minimo, maximo: venta.maximo, falta: venta.falta, reportes: venta.reportes,
    })),
  ];
}
export const porPagar = (compras: Compras) => destinos(compras).filter(uno => enCamino(uno.reportes).length === 0);

/** La compra o el pedido abierto que ya tiene ese paquete en esa ceremonia. Una copia autorizada deja comprar otra vez. */
export function yaLoTiene(compras: Compras, paqueteId: number, ceremoniaId: number): { nombre: string; clave: string | null } | null {
  if (compras.copias.some(copia => copia.registro_id === ceremoniaId && copia.paquete_id === paqueteId)) return null;
  const pedido = compras.pedidos.find(uno => uno.ceremonia.id === ceremoniaId && uno.paquete_id === paqueteId && (uno.abierto || enCamino(uno.reportes).length > 0));
  const venta = compras.ventas.find(una => una.ceremonia.id === ceremoniaId && una.paquetes.some(uno => uno.paquete_id === paqueteId));
  const clave = pedido ? 'P' + pedido.id : venta?.id;
  if (!clave) return null;
  return { nombre: pedido?.nombre ?? (venta ? nombreDeVenta(venta) : ''), clave: porPagar(compras).some(uno => uno.clave === clave) ? clave : null };
}

/** «10 fotos digitales». Sin definir no se dice nada, y cero tampoco se anuncia. */
export function fotosIncluidas(fotos: Incluido['fotos']): string[] {
  const decir = (cantidad: number | null, una: string, varias: string) => cantidad ? [cantidad === 1 ? '1 foto ' + una : cantidad + ' fotos ' + varias] : [];
  return [...decir(fotos.digitales, 'digital', 'digitales'), ...decir(fotos.impresas, 'impresa', 'impresas')];
}
