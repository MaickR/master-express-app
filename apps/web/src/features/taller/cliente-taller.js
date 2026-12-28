import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';

const cantidad = z.number().int().nonnegative();
const estado = z.enum(['proximo', 'en_ejecucion', 'finalizado', 'cancelado']);
const ceremonia = z.object({
  id: cantidad.positive(),
  nombre: z.string(),
  fecha: z.string(),
  hora: z.string().nullable(),
  lugar: z.string().nullable(),
  lugar_evento: z.string().nullable(),
  sede: z.string().nullable(),
  institucion: z.string(),
  estado,
  inscritos_efectivos: cantidad,
  inscripciones_provisionales: cantidad,
  estimacion_asistentes: cantidad.nullable(),
  necesidades: cantidad,
});
const pagina = filas => z.object({
  current_page: cantidad, last_page: cantidad, total: cantidad,
  from: cantidad.nullable(), to: cantidad.nullable(), data: z.array(filas),
});
const opcion = z.object({ id: cantidad.positive(), nombre: z.string() });
const inscrito = z.object({
  id: cantidad.positive(),
  nombre: z.string(),
  programa: z.string().nullable(),
  clasificacion: z.enum(['efectivo', 'provisional']),
  coincidencia: z.enum(['unica', 'distinguible', 'indistinguible']),
  vinculo_individual: z.literal('diferido').optional(),
  aviso: z.string().optional(),
});

const saldos = z.object({
  confirmadas: cantidad.nullable(), por_hacer: cantidad, en_elaboracion: cantidad, listas: cantidad,
  pendientes: cantidad, avance: z.string().nullable(),
});
const estimacion = z.object({
  estado: z.enum(['calculada', 'sin_plazo', 'sin_capacidad', 'sin_datos', 'unidad_incompatible']),
  jornadas_necesarias: cantidad.nullable(), jornadas_disponibles: cantidad.nullable(),
  riesgo_jornadas: cantidad.nullable(), unidades_al_vencimiento: cantidad.nullable(), texto: z.string(),
});
const especificacion = z.object({
  color: z.string().optional(), talla: z.string().optional(), medida_prenda: z.string().optional(),
  bordado: z.string().optional(), texto: z.string().optional(),
}).nullable();
export const trabajoTaller = z.object({
  id: cantidad.positive(), revision: cantidad.positive(), estado_necesidad: z.enum(['por_definir', 'no_requerido', 'confirmado']),
  finalidad: z.string(), articulo: z.string().nullable(), articulo_id: cantidad.positive().nullable(), referencia: z.string().nullable(), variante: z.string().nullable(),
  unidad: z.string().nullable(), articulo_activo: z.boolean().nullable(), campos: z.array(z.string()),
  recurso: z.object({
    id: cantidad.positive(), nombre: z.string(), unidad: z.string(), unidades_por_jornada: cantidad.positive(),
    jornadas: z.array(z.string()),
  }).nullable(),
  institucion: z.string(), ceremonia: z.string(),
  ceremonia_id: cantidad.positive(), fecha_ceremonia: z.string(), plazo: z.string().nullable(),
  plazo_estado: z.enum(['definido', 'por_definir', 'vencido']), responsable: z.string().nullable(), responsable_id: cantidad.positive().nullable(),
  especificacion, saldos, colectivo: z.object({ por_hacer: cantidad, en_elaboracion: cantidad, listas: cantidad }),
  individual: z.object({ por_hacer: cantidad, en_elaboracion: cantidad, listas: cantidad, personas: cantidad }),
  asignaciones: z.array(z.object({
    registro_id: cantidad.positive(), nombre: z.string(), programa: z.string().nullable(), cantidad: cantidad,
    estado: z.enum(['por_hacer', 'en_elaboracion', 'lista']), especificacion, especificacion_anterior: z.boolean(),
    entregadas: cantidad.optional(), prestadas: cantidad.optional(), devueltas: cantidad.optional(),
  })),
  corregibles: cantidad.optional(), asignables: cantidad.optional(),
  integridad: z.enum(['consistente', 'inconsistente']), diferencias: z.array(z.string()),
  por_reconocer: z.boolean(), cancelada: z.boolean(), situacion: z.enum(['vigente', 'realizada', 'cancelada']),
  modalidad: z.string().nullable(), se_presta: z.boolean(), de_bodega: z.boolean(), ingresadas: cantidad,
  cambios: z.array(z.object({ que: z.string(), hacer: z.string() })),
  avisos: z.array(z.object({ id: cantidad.positive(), texto: z.string(), origen: z.literal('manual') })),
  estimacion, inscritos_efectivos: cantidad, inscripciones_provisionales: cantidad, estimacion_asistentes: cantidad.nullable(),
});
export const prendasTaller = z.object({
  total: cantidad, por_hacer: cantidad, en_elaboracion: cantidad, listas: cantidad, se_hacen: cantidad, ya_hechas: cantidad,
});
export const conteosProduccion = z.object({
  todo: cantidad, pendiente: cantidad, listas: cantidad, revision: cantidad, riesgo: cantidad, sin_estimacion: cantidad, cerrados: cantidad,
});
const ceremoniaResumida = z.object({ id: cantidad.positive(), nombre: z.string(), institucion: z.string(), fecha: z.string() });
const tarea = z.object({
  clave: z.string(), tipo: z.enum(['terminar', 'entregar', 'recibir', 'revisar']),
  paso: z.enum(['empezar', 'terminar', 'entregar', 'contar', 'faltan', 'recibir', 'cambio', 'decidir']),
  cantidad, urgente: z.boolean(), renglon_id: cantidad.positive().nullable(), ceremonia_id: cantidad.positive(),
  custodia_id: cantidad.positive().nullable(), ubicacion_id: cantidad.positive().nullable(), articulo: z.string(), finalidad: z.string(),
  ceremonia: z.string(), institucion: z.string(), persona: z.string().nullable(), se_hace: z.boolean(), se_presta: z.boolean(),
  por_hacer: cantidad, en_elaboracion: cantidad, fecha: z.string(), fecha_tipo: z.enum(['plazo', 'ceremonia', 'desde']), motivo: z.string().nullable(),
});
const esquemaPanel = z.object({
  hoy: z.string(), zona: z.literal('America/Bogota'), generado_en: z.string(),
  ambito: z.enum(['vacio', 'con_ceremonias']), hay_mas: z.boolean(), ceremonias: z.array(ceremonia),
  produccion: z.object({
    pendientes: cantidad, listas: cantidad, revisiones: cantidad, con_riesgo: cantidad, sin_estimacion: cantidad,
    prendas: prendasTaller,
    por_ceremonia: z.array(ceremoniaResumida.merge(prendasTaller)),
    pasadas: z.object({ prendas: cantidad, ceremonias: z.array(ceremoniaResumida.extend({
      prendas: cantidad,
      trabajos: z.array(z.object({ id: cantidad.positive(), articulo: z.string(), finalidad: z.string(), pendientes: cantidad, confirmadas: cantidad })),
    })) }),
    tareas: z.array(tarea),
  }),
});
const articuloTaller = z.object({
  id: cantidad.positive(), nombre: z.string(), referencia: z.string(), variante: z.string().nullable(),
  unidad: z.string(), modalidad: z.string(), reutilizable: z.boolean(), elaborado: z.boolean(),
  personalizado: z.boolean(), materia_prima: z.boolean(), campos: z.array(z.string()), activo: z.boolean(), revision: cantidad.positive(),
});
const esquemaAgenda = pagina(ceremonia).extend({
  hoy: z.string(), generado_en: z.string(), programacion: z.enum(['vigente', 'historica', 'cancelada']),
  opciones: z.object({ instituciones: z.array(opcion), sedes: z.array(opcion) }),
});

/** Consulta de Taller. Un recurso nuevo pasa su propio esquema en vez de crecer la lista de rutas. */
export function useTaller(actorId, recurso, filtros, habilitada = true, esquema = null) {
  const { comprobar } = useSesion();
  const consulta = useQuery({
    queryKey: ['taller', actorId, recurso, filtros],
    enabled: habilitada,
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    queryFn: async ({ signal }) => {
      const parametros = new URLSearchParams();
      for (const [clave, valor] of Object.entries(filtros)) if (valor) parametros.set(clave, valor);
      const respuesta = await solicitar('/api/taller/' + recurso + (parametros.size ? '?' + parametros : ''), signal);
      const datos = await respuesta.json();
      if (esquema) return esquema.parse(datos);
      if (recurso === 'panel') return esquemaPanel.parse(datos);
      if (recurso === 'capacidades') return z.object({ data: z.array(z.object({
        id: cantidad.positive(), nombre: z.string(), unidad: z.string(), unidades_por_jornada: cantidad.positive(), jornadas: z.array(z.string()),
      })) }).parse(datos);
      if (recurso === 'produccion') return pagina(trabajoTaller).extend({ generado_en: z.string(), hoy: z.string(), conteos: conteosProduccion, prendas: prendasTaller }).parse(datos);
      if (recurso === 'articulos') return pagina(articuloTaller).extend({ generado_en: z.string().optional() }).parse(datos);
      if (/^produccion\/\d+$/.test(recurso)) return z.object({ generado_en: z.string(), data: trabajoTaller }).parse(datos);
      if (recurso.endsWith('/historial')) return z.object({ generado_en: z.string(), data: z.array(z.discriminatedUnion('tipo', [
        z.object({
          tipo: z.literal('avance'), clave: z.string(), id: cantidad.positive(), ambito: z.string(), origen: z.string(), destino: z.string(), cantidad: cantidad,
          revision: cantidad, causa: z.string().nullable(), fecha: z.string(), actor: z.string(), responsable: z.string().nullable(), especificacion, personas: z.array(z.string()),
        }),
        z.object({
          tipo: z.literal('necesidad'), clave: z.string(), id: cantidad.positive(), revision: cantidad, cantidad_anterior: cantidad.nullable(),
          cantidad_nueva: cantidad.nullable(), estado_anterior: z.string().nullable(), estado_nuevo: z.string(), causa: z.string(),
          asignadas: cantidad.nullable(), fecha: z.string(), actor: z.string(), personas: z.array(z.string()),
        }),
      ])) }).parse(datos);
      if (recurso.endsWith('/necesidades') || recurso.endsWith('/responsables')) return z.object({ generado_en: z.string().optional(), data: z.array(recurso.endsWith('/responsables') ? z.object({ id: cantidad.positive(), nombre: z.string() }) : trabajoTaller) }).parse(datos);
      if (recurso.endsWith('/preparacion')) return z.object({ generado_en: z.string(), data: z.object({
        nombre: z.string(), programa: z.string().nullable(), clasificacion: z.enum(['efectivo', 'provisional']),
        coincidencia: z.enum(['unica', 'distinguible', 'indistinguible']), aviso: z.string().nullable(), inscrito_en: z.string().nullable(),
        prendas: z.array(z.object({
          id: cantidad.positive(), articulo: z.string(), referencia: z.string(), variante: z.string().nullable(),
          cantidad: cantidad, estado: z.enum(['por_hacer', 'en_elaboracion', 'lista']), especificacion, renglon_id: cantidad.positive(), plazo: z.string().nullable(),
          se_presta: z.boolean(), de_bodega: z.boolean(), entregadas: cantidad, prestadas: cantidad, devueltas: cantidad, salida_en: z.string().nullable(),
        })),
      }) }).parse(datos);
      if (recurso.endsWith('/inscritos') && !/\/inscritos\/\d+$/.test(recurso)) return pagina(inscrito).extend({ generado_en: z.string() }).parse(datos);
      if (recurso.includes('/inscritos/')) return z.object({ generado_en: z.string(), data: inscrito }).parse(datos);
      if (recurso === 'ceremonias') return esquemaAgenda.parse(datos);
      return z.object({ generado_en: z.string(), data: ceremonia }).parse(datos);
    },
  });
  const sesionCerrada = consulta.error instanceof ErrorSesion && [401, 403, 419].includes(consulta.error.estado);
  useEffect(() => {
    if (sesionCerrada) void comprobar();
  }, [sesionCerrada, comprobar]);
  return consulta;
}

/** 401, 403, 404 y 419 retiran el recurso. Un fallo de red conserva la última consulta legítima. */
export function accesoRetirado(error) {
  return error instanceof ErrorSesion && [401, 403, 404, 419].includes(error.estado);
}

export function datosAutorizados(consulta) {
  return accesoRetirado(consulta?.error) ? undefined : consulta?.data;
}

export const etiquetasEstado = {
  proximo: 'Próxima',
  en_ejecucion: 'Hoy',
  finalizado: 'Realizada',
  cancelado: 'Cancelada',
};

export const etiquetasFabricacion = {
  por_hacer: 'Sin empezar',
  en_elaboracion: 'Empezada',
  lista: 'Terminada',
};

export async function operarTaller(ruta, cuerpo) {
  if (!navigator.onLine) {
    throw new ErrorSesion(0, undefined, [], 'Se necesita conexión para registrar. Lo que escribiste sigue en el formulario.');
  }
  document.body.dataset.operacion = 'activa';
  const signal = AbortSignal.timeout(15000);
  try {
    await solicitar('/sanctum/csrf-cookie', signal);
    const respuesta = await solicitar(ruta, signal, cuerpo, [
      'cantidad', 'articulo_id', 'finalidad', 'referencia', 'registros', 'plazo', 'jornadas', 'texto', 'causa', 'nombre',
      'especificacion', 'responsable_id', 'estado', 'ubicacion_id', 'condicion', 'motivo', 'aptas', 'danadas', 'por_inspeccionar',
      'tipo', 'registro_id', 'devolucion', 'destino', 'descripcion', 'variante', 'unidad_base', 'modalidad', 'unidades_por_jornada',
    ]);
    return respuesta.json();
  } finally {
    delete document.body.dataset.operacion;
  }
}

export function intencionNueva() {
  return crypto.randomUUID();
}

export const CANTIDAD_MAXIMA = 100000;

export function cantidadEntera(valor) {
  return /^[1-9]\d*$/.test(String(valor)) ? Number(valor) : null;
}

/**
 * Valida una cantidad de piezas antes de enviar. No la reescribe ni la omite.
 * @returns {{ valor: number|null, error: string }}
 */
export function validarCantidad(texto, { requerida = true, cero = false, maximo = CANTIDAD_MAXIMA } = {}) {
  const valor = String(texto ?? '').trim();
  if (valor === '') return { valor: null, error: requerida ? 'Escribe la cantidad.' : '' };
  if (cero && valor === '0') return { valor: 0, error: '' };
  if (!/^\d+$/.test(valor)) return { valor: null, error: 'Escribe un número entero, sin puntos, comas, signos ni letras.' };
  if (/^0+$/.test(valor)) return { valor: null, error: 'La cantidad debe ser mayor que cero.' };
  if (/^0/.test(valor)) return { valor: null, error: 'Escribe el número sin ceros a la izquierda.' };
  const numero = Number(valor);
  if (!Number.isSafeInteger(numero) || numero > maximo) return { valor: null, error: `La cantidad máxima es ${maximo.toLocaleString('es-CO')}.` };
  return { valor: numero, error: '' };
}

function canonico(valor) {
  if (Array.isArray(valor)) return valor.map(canonico);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.keys(valor).filter(clave => clave !== 'intencion').sort().map(clave => [clave, canonico(valor[clave])]));
  }
  return valor;
}

/** Compara dos cuerpos sin la intención y sin depender del orden de las claves. */
export function mismoContenido(a, b) {
  return JSON.stringify(canonico(a)) === JSON.stringify(canonico(b));
}

/**
 * Conserva la intención solo mientras el resultado de esa solicitud sea incierto.
 * ! Con un resultado incierto, otra ruta u otro contenido quedan bloqueados hasta comprobar.
 */
export function prepararEnvio(pendiente, guardada, ruta, cuerpo) {
  if (guardada?.incierta) {
    return guardada.ruta === ruta && mismoContenido(guardada.cuerpo, cuerpo)
      ? { intencion: guardada.intencion, cuerpo: guardada.cuerpo, bloqueada: false }
      : { bloqueada: true };
  }
  return { intencion: pendiente, cuerpo: { ...cuerpo, intencion: pendiente }, bloqueada: false };
}

/**
 * Indica si el resultado de un envío sigue desconocido.
 * ! Una respuesta que no se pudo leer llega como otro tipo de error y puede ser posterior al registro.
 * ! En un reintento, el límite de solicitudes responde antes de buscar la intención: no dice nada del primer envío.
 */
export function cerrarEnvio(error, reintento = false) {
  if (!(error instanceof ErrorSesion)) return true;
  if (reintento && error.estado === 429) return true;
  return error.estado === 0 || error.estado >= 500 || [401, 403, 404, 408, 419].includes(error.estado);
}
