import { z } from 'zod';
import { envioDeFotos, estadoMensaje, mensajeDeAyuda, motivos } from '@/features/graduandos/fotos-contrato';

export const RUTA_FOTOS = '/api/administracion/fotos';
export const CLAVE_FOTOS = 'admin-fotos';
const entero = z.number().int();
const pesos = z.string().regex(/^\d+$/);
const paginas = { current_page: z.number(), last_page: z.number(), total: z.number(), from: z.number().nullable(), to: z.number().nullable() };
const conteos = z.object({ falta_subir: entero, pagaron_sin_fotos: entero, envios: entero, mensajes: entero, sin_avisar: entero });
const ceremonia = z.object({ id: entero, nombre: z.string(), institucion: z.string(), fecha: z.string(), cancelada: z.boolean(), ya_paso: z.boolean() });
export type CeremoniaDeFotos = z.infer<typeof ceremonia>;

export const ceremonias = z.object({ ...paginas, conteos, data: z.array(z.object({
  id: entero, nombre: z.string(), institucion: z.string(), fecha: z.string(), cancelada: z.boolean(), dias: entero, personas: entero, publicadas: entero, por_publicar: entero, faltan: entero,
})) });
export const pagaron = z.object({ ...paginas, conteos, data: z.array(z.object({
  venta_id: z.string(), folio: z.string().nullable(), registro_id: entero, nombre: z.string(), documento: z.string().nullable(), programa: z.string().nullable(), ceremonia_id: entero, ceremonia: z.string(), institucion: z.string(), digitales: entero, dias: entero,
})) });
export const avisos = z.object({ ...paginas, conteos, en_espera: entero, data: z.array(z.object({
  id: entero, tipo: z.enum(['fotos', 'cambio', 'cancelacion']), motivo: z.string().nullable(), nombre: z.string(), documento: z.string().nullable(), registro_id: entero, ceremonia: z.string(), en: z.string(),
})) });

const compra = z.object({ venta_id: z.string(), folio: z.string().nullable(), paquetes: z.array(z.string()), digitales: entero, impresas: entero, sin_definir: z.boolean(), pagada: z.boolean(), saldo: pesos });
export type CompraDeFotos = z.infer<typeof compra>;
export const personas = z.object({ ...paginas, ceremonia, data: z.array(z.object({
  id: entero, nombre: z.string(), documento: z.string().nullable(), programa: z.string().nullable(), compras: z.array(compra), sin_avisar: z.boolean(), borradores: entero, publicadas: entero,
})) });
const foto = z.object({
  id: entero, estado: z.enum(['borrador', 'publicada', 'retirada']), archivo: z.enum(['procesando', 'lista', 'fallo']), nombre: z.string(), ancho: entero, alto: entero, tomada_el: z.string().nullable(),
  personas: entero, venta_id: z.string().nullable(), motivo: z.string().nullable(), vista: z.boolean(), descargada: z.boolean(),
});
export type FotoDePersona = z.infer<typeof foto>;
export const persona = z.object({ data: z.object({
  id: entero, nombre: z.string(), documento: z.string().nullable(), programa: z.string().nullable(), ceremonia, compras: z.array(compra), fotos: z.array(foto),
  aviso: z.object({ id: entero, estado: z.string(), motivo: z.string().nullable(), sale_en: z.string() }).nullable(),
  historial: z.array(z.object({ accion: z.string(), cantidad: entero, motivo: z.string().nullable(), por: z.string(), en: z.string() })),
}) });
export type Persona = z.infer<typeof persona>['data'];

export const carpetas = z.object({ data: z.array(z.object({ carpeta: z.string(), registro_id: entero.nullable(), nombre: z.string().nullable(), motivo: z.enum(['no_esta', 'repetido']).nullable() })) });
export type Carpeta = z.infer<typeof carpetas>['data'][number];
export const subidaAbierta = z.object({ data: z.object({ id: z.string(), registrada: z.boolean(), enlace: z.object({ url: z.string(), tipo: z.string() }).nullable() }) });
export const subidaRegistrada = z.object({ data: z.object({ foto_id: entero, registro_id: entero, repetida: z.boolean() }) });
export const publicado = z.object({ data: z.object({ cantidad: entero }).passthrough() });
export const retirado = z.object({ data: z.object({ cantidad: entero, vistas: entero, descargadas: entero }).passthrough() });
export const compartido = z.object({ data: z.object({ puestas: entero }) });

const vistaEnvio = z.enum(['preparando', 'enviado', 'devuelto', 'entregado', 'sin_datos']);
export type VistaEnvio = z.infer<typeof vistaEnvio>;
export const envios = z.object({ ...paginas, conteos: z.object({ preparando: entero, enviado: entero, devuelto: entero, entregado: entero, sin_datos: entero }), data: z.array(z.object({
  id: entero.nullable(), venta_id: z.string(), folio: z.string().nullable(), nombre: z.string(), documento: z.string().nullable(), impresas: entero, ceremonia: z.string(), institucion: z.string(), desde: z.string(), envio: envioDeFotos,
})) });
export type FilaDeEnvio = z.infer<typeof envios>['data'][number];

export const mensajes = z.object({ ...paginas, conteos: z.object({ enviada: entero, respondida: entero, resuelta: entero }), data: z.array(z.object({
  id: entero, numero: z.string(), motivo: z.enum(motivos), estado: estadoMensaje, en: z.string(), desde: z.string(), nombre: z.string(), documento: z.string().nullable(), texto: z.string(),
})) });
export const mensaje = z.object({ data: mensajeDeAyuda.extend({
  revision: entero, nombre: z.string(), documento: z.string().nullable(), correo: z.string(), celular: z.string().nullable(),
  foto: z.object({ id: entero, registro_id: entero, estado: z.string() }).nullable(),
  ceremonias: z.array(z.object({ registro_id: entero, graduando_id: entero, nombre: z.string(), documento: z.string().nullable(), ceremonia: z.string(), institucion: z.string() })),
}) });
export type MensajeAdmin = z.infer<typeof mensaje>['data'];

export const MOTIVOS_AVISO: Record<string, string> = {
  rechazado: 'El correo no existe o lo rechazó su buzón.', sin_correo: 'No tiene correo en su cuenta ni en el listado.', sin_confirmar: 'No supimos si el correo salió.', sin_conexion: 'No hubo conexión con el servicio de correo.',
};
export const TIPOS_AVISO = { fotos: 'Tus fotos están listas', cambio: 'Cambió tu ceremonia', cancelacion: 'Tu ceremonia fue cancelada' };
export const llevaEsperando = (dias: number) => dias <= 0 ? 'Desde hoy' : dias === 1 ? 'Hace 1 día' : `Hace ${dias} días`;
/** Una compra admite fotos si las incluye o si es de antes de que el paquete dijera cuántas. */
export const admiteFotos = (una: CompraDeFotos) => una.digitales > 0 || una.sin_definir;

/** «Volver a avisar»: no sale si la persona ya vio sus fotos. */
export const reenviado = z.object({ data: z.object({ en_cola: z.boolean() }) });
