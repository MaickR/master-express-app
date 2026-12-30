import { z } from 'zod';

const pesos = z.string().regex(/^\d+$/);
const texto = z.string().nullish();
/** Un envío de fotos impresas. Lo usan el portal y Administración. */
export const envioDeFotos = z.object({
  estado: z.enum(['sin_datos', 'preparando', 'enviado', 'entregado', 'devuelto']), modo: z.enum(['direccion', 'recoge']).optional(), revision: z.number().int().optional(), motivo: texto,
  departamento: texto, ciudad: texto, direccion: texto, barrio: texto, indicaciones: texto, recibe: texto, celular: texto, transportadora: texto, guia: texto, entregado_a: texto,
});
export type EnvioDeFotos = z.infer<typeof envioDeFotos>;
export const direccionEscrita = (envio: EnvioDeFotos) => [envio.direccion, envio.barrio, envio.ciudad, envio.departamento].filter(Boolean).join(', ');

const foto = z.object({ id: z.number().int(), ancho: z.number().int(), alto: z.number().int(), nueva: z.boolean() });
export type FotoMia = z.infer<typeof foto>;
const compra = z.object({
  venta_id: z.string(), folio: z.string().nullable(), fecha: z.string(), paquetes: z.array(z.string()),
  ceremonia: z.object({ id: z.number().int(), nombre: z.string(), institucion: z.string(), fecha: z.string(), estado: z.enum(['por_venir', 'hoy', 'realizada', 'cancelada']) }),
  digitales: z.number().int(), impresas: z.number().int(), pagada: z.boolean(), saldo: pesos, estado: z.enum(['en_preparacion', 'esperando_pago', 'listas']),
  fotos: z.array(foto), envio: envioDeFotos.nullable(),
});
export type CompraConFotos = z.infer<typeof compra>;
export const misFotos = z.object({ data: z.object({ disponible: z.boolean(), compras: z.array(compra) }) });
export const enlaceDeFoto = z.object({ data: z.object({ url: z.string() }) });
export const descargaDeTodas = z.object({ data: z.object({ estado: z.enum(['preparando', 'lista']), url: z.string().nullable() }) });

export const motivos = ['datos', 'pago', 'fotos', 'otra'] as const;
export type Motivo = typeof motivos[number];
export const MOTIVOS: Record<Motivo, string> = { datos: 'Mis datos están mal', pago: 'Un pago no aparece', fotos: 'Problema con mis fotos', otra: 'Otra pregunta' };
export const estadoMensaje = z.enum(['enviada', 'respondida', 'resuelta']);
const linea = z.object({ mia: z.boolean(), accion: z.enum(['escribe', 'responde', 'resuelve']), texto: z.string().nullable(), en: z.string(), por: z.string().optional() });
export type Linea = z.infer<typeof linea>;
export const mensajeDeAyuda = z.object({
  id: z.number().int(), numero: z.string(), motivo: z.enum(motivos), estado: estadoMensaje, recibo: z.string().nullable(), por_ver: z.boolean(), foto_id: z.number().int().nullable(), en: z.string(), lineas: z.array(linea),
});
export type MensajeDeAyuda = z.infer<typeof mensajeDeAyuda>;
export const misMensajes = z.object({ data: z.array(mensajeDeAyuda) });
export const mensajeEnviado = z.object({ data: z.object({ id: z.number().int(), numero: z.string() }) });

export const cuantasFotos = (cantidad: number) => cantidad === 1 ? '1 foto' : `${cantidad} fotos`;
export const cuantasImpresas = (cantidad: number) => cantidad === 1 ? '1 foto impresa' : `${cantidad} fotos impresas`;
export const cuantasDigitales = (cantidad: number) => cantidad === 1 ? '1 foto digital' : `${cantidad} fotos digitales`;
export const nombreDeCompra = (una: CompraConFotos) => una.paquetes.join(' y ');
