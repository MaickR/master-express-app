import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';

const cantidad = z.number().int().nonnegative();
const articulo = z.object({
  id: cantidad.positive(), nombre: z.string(), referencia: z.string(), variante: z.string().nullable(),
  unidad: z.string(), modalidad: z.string(), reutilizable: z.boolean(), elaborado: z.boolean(),
  personalizado: z.boolean(), materia_prima: z.boolean(), campos: z.array(z.string()), activo: z.boolean(), revision: cantidad.positive(),
});
export const esquemaArticulos = z.object({
  current_page: cantidad, last_page: cantidad, total: cantidad, from: cantidad.nullable(), to: cantidad.nullable(), data: z.array(articulo),
});

/** Consulta de Taller. Cada recurso trae su esquema: lo que no cumple el contrato no se muestra. */
export function useTaller(actorId, recurso, filtros, esquema, habilitada = true) {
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
      return esquema.parse(await respuesta.json());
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
      'revision', 'hechas', 'de_bodega', 'terminadas', 'recibe', 'prendas', 'visto',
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
