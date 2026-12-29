import { z } from 'zod';

const pesos = z.string().regex(/^\d+$/);
const contenido = z.array(z.object({ nombre: z.string(), cantidad: z.number().int() }));
const venta = z.object({
  id: z.string(), folio: z.string().nullable(), fecha: z.string(),
  ceremonia: z.object({ id: z.number().int(), nombre: z.string(), institucion: z.string(), fecha: z.string(), estado: z.enum(['por_venir', 'hoy', 'realizada', 'cancelada']) }),
  paquetes: z.array(z.object({ nombre: z.string(), contenido })),
  total: pesos, pagado: pesos, saldo: pesos,
  abonos: z.array(z.object({ fecha: z.string(), valor: pesos, medio: z.string(), estado: z.enum(['confirmado', 'por_confirmar']) })),
});
export type Venta = z.infer<typeof venta>;

export const comprasPortal = z.object({ data: z.object({ disponible: z.boolean(), ventas: z.array(venta) }) });
export type Compras = z.infer<typeof comprasPortal>['data'];
