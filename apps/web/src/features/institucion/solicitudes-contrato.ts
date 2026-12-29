import { z } from 'zod';
import { fechaLarga, horaCorta } from './fechas';

const numero = z.number().int();
const texto = z.string().nullable().optional();
const cuantos = numero.nullable().optional();

export const tiposSolicitud = {
  graduacion: 'Graduación', cambio: 'Cambio de una graduación', cancelacion: 'Cancelar una graduación', correccion: 'Corrección de datos',
  consulta: 'Pregunta', representante: 'Nuevo representante', retiro: 'Quitar a un graduando', traslado: 'Mover a un graduando',
} as const;
export type TipoSolicitud = keyof typeof tiposSolicitud;

/** Lo del listado y las preguntas se responde solo en el portal. */
export const respondePorCorreo = (tipo: TipoSolicitud) => !['consulta', 'retiro', 'traslado'].includes(tipo);
export const dondeResponde = (tipo: TipoSolicitud) => respondePorCorreo(tipo) ? 'aquí y a tu correo' : 'aquí, en Solicitudes';

/** Lo que lee la institución y lo que lee Administración sobre el mismo estado. */
export const estadosSolicitud = {
  borrador: { nombre: 'Borrador', tono: 'neutro' }, en_revision: { nombre: 'En revisión', tono: 'info' }, falta_dato: { nombre: 'Falta un dato', tono: 'aviso' },
  aprobada: { nombre: 'Aprobada', tono: 'exito' }, no_aprobada: { nombre: 'No aprobada', tono: 'error' }, retirada: { nombre: 'Retirada', tono: 'neutro' },
} as const;
export type EstadoSolicitud = keyof typeof estadosSolicitud;

export const servicios = [
  { id: 'fotografia', nombre: 'Fotografía' }, { id: 'togas', nombre: 'Togas' }, { id: 'birretes', nombre: 'Birretes' }, { id: 'estolas', nombre: 'Estolas' }, { id: 'otro', nombre: 'Otro' },
] as const;

/** Cómo se leen los servicios elegidos. Vacío: no eligieron ninguno. */
export const nombresServicios = (elegidos: readonly string[] | null | undefined, otro?: string | null) =>
  servicios.filter(servicio => elegidos?.includes(servicio.id)).map(servicio => servicio.id === 'otro' && otro ? otro : servicio.nombre).join(', ');

/** Los servicios de una ceremonia solo vienen si son distintos de los del día. */
export const conServicios = { servicios: z.array(z.string()).nullable().optional(), servicio_otro: texto };
const ceremonia = z.object({ id: numero.optional(), nombre: texto, hora: texto, lugar: texto, graduandos_previstos: cuantos, programas_previstos: texto, ...conServicios });
export const programacion = z.object({ fecha: z.string(), lugar: z.string().nullable(), ceremonias: z.array(ceremonia) });
const cambio = z.object({ campo: z.string(), ceremonia: z.string().nullable(), ceremonia_id: numero.nullable(), antes: z.union([z.string(), z.number()]).nullable(), despues: z.union([z.string(), z.number()]).nullable() });
export const cambios = z.array(cambio);
export type Cambio = z.infer<typeof cambio>;

const datos = z.object({
  sede_id: numero.optional(), fecha: texto, lugar: texto, ceremonias: z.array(ceremonia).optional(),
  ...conServicios, contacto_nombre: texto, contacto_celular: texto, observaciones: texto,
  propuesta: programacion.optional(), cambios: cambios.optional(), mensaje: texto,
  nombre: texto, nit: texto, ciudad: texto, cargo: texto, email: texto, telefono: texto, nivel: z.enum(['principal', 'apoyo']).optional(), nombres_sedes: z.array(z.string()).optional(),
  graduando: texto, ceremonia: texto, destino: texto, destino_fecha: texto,
});
export type DatosSolicitud = z.infer<typeof datos>;
const antes = z.object({ fecha: texto, lugar: texto, ceremonias: z.array(ceremonia).optional(), nombre: texto, nit: texto, ciudad: texto }).nullable();
const mensaje = z.object({ id: numero, lado: z.enum(['institucion', 'master_express']), autor: z.string(), texto: z.string(), fecha: z.string() });
export type MensajeSolicitud = z.infer<typeof mensaje>;

const tipo = z.enum(Object.keys(tiposSolicitud) as [TipoSolicitud, ...TipoSolicitud[]]);
const estado = z.enum(Object.keys(estadosSolicitud) as [EstadoSolicitud, ...EstadoSolicitud[]]);
export const resumenSolicitud = z.object({
  id: numero, numero: z.string(), tipo, estado, sede: z.string().nullable(), evento_id: numero.nullable(), fecha: z.string().nullable(), lugar: z.string().nullable(),
  ceremonias: numero, enviada_en: z.string().nullable(), actualizada_en: z.string().nullable(),
});
export type ResumenSolicitud = z.infer<typeof resumenSolicitud>;
export const paginado = { current_page: numero, last_page: numero, total: numero, from: numero.nullable(), to: numero.nullable() };
export const detalleSolicitud = resumenSolicitud.extend({
  revision: numero, datos, antes, autor: z.string(), mensajes: z.array(mensaje), respuesta: z.string().nullable(), decidida_en: z.string().nullable(),
});
export type DetalleSolicitud = z.infer<typeof detalleSolicitud>;
export const respuestaSolicitud = z.object({ data: detalleSolicitud });

const institucion = z.object({ id: numero, nombre: z.string(), tipo: z.enum(['colegio', 'universidad']), nit: z.string().nullable(), ciudad: z.string().nullable() });
const sede = z.object({ id: numero, nombre: z.string() });
export const bandeja = z.object({
  data: z.array(resumenSolicitud.extend({ institucion })), ...paginado, conteos: z.object({ por_decidir: numero, esperando: numero, resueltas: numero }),
});
export const solicitudPorDecidir = z.object({ data: resumenSolicitud.extend({
  sede_id: numero.nullable(), institucion: institucion.extend({ sedes: z.array(sede) }), datos, antes,
  autor: z.object({ nombre: z.string(), correo: z.string(), telefono: z.string().nullable() }), mensajes: z.array(mensaje),
  respuesta: z.string().nullable(), decidida_en: z.string().nullable(), decidida_por: z.string().nullable(), aviso: z.string().nullable(),
  actual: programacion.extend({ revision: numero, sede: z.string().nullable(), estado: z.string() }).nullable(), cambio_desde_envio: z.boolean(),
  impacto: z.object({ inscritos: numero, ventas: numero }).nullable(),
  ese_dia: z.array(z.object({ id: numero, fecha: z.string(), institucion: z.string(), misma_institucion: z.boolean(), sede: z.string().nullable(), lugar: z.string().nullable(), horas: z.array(z.string().nullable()) })),
}) });
export type SolicitudPorDecidir = z.infer<typeof solicitudPorDecidir>['data'];

/** Una pregunta respondida no está «aprobada». */
export function estadoDe(solicitud: { tipo: TipoSolicitud; estado: EstadoSolicitud }) {
  return solicitud.tipo === 'consulta' && solicitud.estado === 'aprobada' ? { nombre: 'Respondida', tono: 'exito' as const } : estadosSolicitud[solicitud.estado];
}

const campos: Record<string, string> = { fecha: 'Fecha', lugar: 'Lugar', nombre: 'Nombre', hora: 'Hora', graduandos_previstos: 'Graduandos esperados', programas_previstos: 'Grado o programa', nit: 'NIT', ciudad: 'Ciudad' };
export const nombreCampo = (campo: string) => campos[campo] ?? 'Dato';
export function valorCampo(campo: string, valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return 'Sin definir';
  return (campo === 'fecha' ? fechaLarga(String(valor)) : campo === 'hora' ? horaCorta(String(valor)) : '') || String(valor);
}
