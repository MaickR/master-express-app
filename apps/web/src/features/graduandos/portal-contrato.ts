import { z } from 'zod';

const ceremonia = z.object({
  id: z.number().int(), institucion: z.string(), ciudad: z.string().nullable(), sede: z.string().nullable(), nombre: z.string(), programa: z.string().nullable(),
  fecha: z.string(), hora: z.string().nullable(), lugar: z.string().nullable(), estado: z.enum(['por_venir', 'hoy', 'realizada', 'cancelada']), dias: z.number().int(),
  cambio: z.object({ huella: z.string(), campos: z.array(z.object({ campo: z.enum(['fecha', 'hora', 'lugar']), antes: z.string().nullable(), ahora: z.string().nullable() })) }).nullable(),
});
export type Ceremonia = z.infer<typeof ceremonia>;

export const inicioPortal = z.object({ data: z.object({
  autorizacion: z.object({ pendiente: z.boolean(), version: z.string(), texto: z.string(), falta_documento: z.boolean() }),
  cuenta: z.object({
    nombre: z.string(), correo: z.string(), celular: z.string().nullable(), tipo_documento: z.string().nullable(), numero_documento: z.string().nullable(), acudiente: z.string().nullable(),
  }),
  union: z.enum(['sin_unir', 'en_revision', 'por_corregir', 'unida']),
  busqueda: z.object({ institucion: z.string(), ciudad: z.string(), programa: z.string(), enviada_en: z.string() }).nullable(),
  ceremonias: z.array(ceremonia),
}) });
export type InicioPortal = z.infer<typeof inicioPortal>['data'];

export const recibido = z.object({}).passthrough();
