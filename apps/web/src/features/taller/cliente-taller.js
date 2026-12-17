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

const esquemaPanel = z.object({
  hoy: z.string(), zona: z.literal('America/Bogota'), generado_en: z.string(),
  ambito: z.enum(['vacio', 'con_ceremonias']), hay_mas: z.boolean(), ceremonias: z.array(ceremonia),
});
const esquemaAgenda = pagina(ceremonia).extend({
  hoy: z.string(), generado_en: z.string(), programacion: z.enum(['vigente', 'historica', 'cancelada']),
  opciones: z.object({ instituciones: z.array(opcion), sedes: z.array(opcion) }),
});

export function useTaller(actorId, recurso, filtros, habilitada = true) {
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
      if (recurso === 'panel') return esquemaPanel.parse(datos);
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
