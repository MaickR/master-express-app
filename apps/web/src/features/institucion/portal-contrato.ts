import { z } from 'zod';
import { cambios, conServicios, paginado, resumenSolicitud } from './solicitudes-contrato';

const numero = z.number().int();
const sede = z.object({ id: numero, nombre: z.string() });
const tipo = z.enum(['colegio', 'universidad']);
const nivel = z.enum(['principal', 'apoyo']);
const ficha = { id: numero, nombre: z.string(), tipo, nit: z.string().nullable(), ciudad: z.string().nullable(), nivel, sedes: z.array(sede) };

const contexto = z.object({ ...ficha, whatsapp: z.string().nullable() });
export type Contexto = z.infer<typeof contexto>;
export const contextos = z.object({ data: z.array(contexto).min(1) });

export const estadosGraduacion = {
  proximo: { nombre: 'Programada', tono: 'exito' }, en_ejecucion: { nombre: 'Es hoy', tono: 'info' }, finalizado: { nombre: 'Realizada', tono: 'neutro' }, cancelado: { nombre: 'Cancelada', tono: 'error' },
} as const;
const resumen = z.object({
  id: numero, fecha: z.string(), estado: z.enum(['proximo', 'en_ejecucion', 'finalizado', 'cancelado']), sede: z.string().nullable(), lugar: z.string().nullable(),
  horas: z.array(z.string().nullable()), inscritos: numero, esperados: numero.nullable(), sin_documento: numero, origen: z.enum(['institucion', 'master_express']),
});
export type Graduacion = z.infer<typeof resumen>;

const deEvento = { evento_id: numero, fecha: z.string() };
const tarea = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('responder'), peticion_id: numero, numero: z.string(), texto: z.string().nullable() }),
  z.object({ tipo: z.literal('subir'), ceremonia_id: numero, ceremonia: z.string(), faltan: numero.nullable(), ...deEvento }),
  z.object({ tipo: z.enum(['confirmar', 'reconfirmar']), cantidad: numero, ...deEvento }),
  z.object({ tipo: z.literal('documentos'), cantidad: numero, ...deEvento }),
  z.object({ tipo: z.literal('representante'), cantidad: numero }),
]);
export type Tarea = z.infer<typeof tarea>;
export const inicio = z.object({ data: z.object({
  proxima: resumen.nullable(), cifras: z.object({ ceremonias: numero, graduandos: numero, en_revision: numero, por_atender: numero }),
  por_atender: z.array(tarea), primera_vez: z.boolean(),
}) });

export const graduaciones = z.object({
  data: z.array(resumen), ...paginado, conteos: z.object({ proximas: numero, realizadas: numero, canceladas: numero }), anios: z.array(numero),
});

const ceremonia = z.object({
  id: numero, nombre: z.string(), hora: z.string().nullable(), lugar: z.string().nullable(), inscritos: numero, esperados: numero.nullable(),
  programas_previstos: z.string().nullable(), programas: z.array(z.string()), ...conServicios,
});
const movimiento = z.object({ id: numero, accion: z.string(), detalle: cambios, cantidad: numero.nullable(), ceremonia: z.string().nullable(), fecha: z.string(), quien: z.string(), peticion: z.object({ id: numero, numero: z.string() }).nullable() });
export type Movimiento = z.infer<typeof movimiento>;
const listado = z.object({ estado: z.enum(['sin_confirmar', 'confirmado', 'cambio']), huella: z.string(), cantidad: numero.nullable(), quien: z.string().nullable(), fecha: z.string().nullable(), abierto: z.boolean() });
const revision = z.object({ id: numero, nombre: z.string(), ceremonia: z.string(), estado: z.enum(['pendiente', 'descartada']), respuesta: z.string().nullable() });
export const graduacion = z.object({ data: resumen.extend({
  listado, revisiones: z.array(revision), ...conServicios,
  revision: numero, ceremonias: z.array(ceremonia), movimientos: z.array(movimiento),
  cambio_abierto: z.object({ id: numero, numero: z.string(), tipo: z.string() }).nullable(),
}) });
export type DetalleGraduacion = z.infer<typeof graduacion>['data'];

const inscrito = z.object({
  id: numero, nombre: z.string(), nombres: z.string().nullable(), apellidos: z.string().nullable(), revision: z.string(), editable: z.boolean(), identidad_editable: z.boolean(), documento: z.object({ tipo: z.string(), terminacion: z.string() }).nullable(), programa: z.string().nullable(),
  ceremonia: z.object({ id: numero, nombre: z.string() }), evento: z.object({ id: numero, fecha: z.string() }), agregado_por: z.enum(['institucion', 'master_express']),
});
export type Inscrito = z.infer<typeof inscrito>;
export const graduandos = z.object({
  data: z.array(inscrito), ...paginado, conteos: z.object({ todos: numero, sin_documento: numero }), programas: z.array(z.string()),
  graduaciones: z.array(z.object({ id: numero, fecha: z.string(), sede: z.string().nullable(), ceremonias: z.array(z.object({ id: numero, nombre: z.string(), hora: z.string().nullable() })) })),
});

export const unGraduando = z.object({ data: inscrito });
export const informe = z.object({ institucion: z.string(), data: z.array(inscrito) });
const resultadoFila = z.object({
  estado: z.enum(['lista', 'error', 'inscrita', 'correccion', 'confirmar', 'revision']), mensaje: z.string(), errores: z.record(z.string()), opciones: z.array(z.enum(['corregir', 'otra', 'mover', 'dos'])),
  /** Por qué se puede mover o no a quien ya está en otra ceremonia. */
  en_otra: z.enum(['mover', 'nombre', 'comprometida', 'varias', 'sede']).nullable().optional(),
});
export type ResultadoFila = z.infer<typeof resultadoFila>;
export type Decision = ResultadoFila['opciones'][number];
export const revisionListado = z.object({ data: z.array(resultadoFila) });
export const listadoGuardado = z.object({ data: z.object({ agregados: numero, corregidos: numero, movidos: numero, en_revision: numero, ya_estaban: numero }) });
export type ListadoGuardado = z.infer<typeof listadoGuardado>['data'];

export const solicitudes = z.object({
  data: z.array(resumenSolicitud), ...paginado,
  conteos: z.object({ responder: numero, revision: numero, resueltas: numero, borradores: numero, abiertas: numero }),
});

export const datosInstitucion = z.object({ data: z.object({
  ...ficha, sedes: z.array(sede.extend({ graduaciones: numero, graduandos: numero, proxima: z.string().nullable(), encargados: z.array(z.string()) })),
  representantes: z.array(z.object({ id: numero, nombre: z.string(), cargo: z.string().nullable(), nivel, soy_yo: z.boolean(), activo: z.boolean(), sedes: z.array(z.string()) })),
}) });

/** El mismo dato con la palabra de cada tipo de institución. */
export const agrupacion = (de: Contexto['tipo']) => de === 'colegio'
  ? { nombre: 'Grado y grupo', plural: 'Todos los grados', indicacion: 'Escribe el grado y el grupo', uno: '11 A', el: 'el grado', documento: 'TI' }
  : { nombre: 'Programa', plural: 'Todos los programas', indicacion: 'Escribe el programa', uno: 'Enfermería', el: 'el programa', documento: 'CC' };
