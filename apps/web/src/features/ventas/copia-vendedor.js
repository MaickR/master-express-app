import { createContext, useCallback, useContext, useEffect, useReducer, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { guardarCopiaVendedor, leerCopiaVendedor, limpiarConsultas } from '@/shared/pwa/deposito-indexeddb';

const id = z.union([z.number().int().positive(), z.string().regex(/^[1-9]\d{0,19}$/)]);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const contexto = z.object({
  id, nombre: z.string(), institucion_id: id, institucion: z.string(), sede: z.string().nullable(),
  fecha, hora: z.string().nullable(),
});
const contrato = z.object({
  cuenta: z.number().int(), version: z.literal(1), ambito: z.literal('programacion-activa'),
  ceremonias: z.array(contexto.extend({
    lugar: z.string().nullable(), lugar_particular: z.boolean(), inscripciones_asignadas: z.number().int().nonnegative(),
    estado: z.enum(['proximo', 'en_ejecucion']),
    autorizacion: z.enum(['ceremonia', 'individual']).optional(),
  })).max(100),
  inscripciones: z.array(contexto.extend({
    ceremonia_id: id, ceremonia: z.string(), programa: z.string().nullable(),
    comercializable: z.boolean().default(true),
    origen_operativo: z.enum(['institucional', 'provisional']).default('institucional'),
    revision_operativa: z.enum(['pendiente', 'resuelta']).nullable().default(null),
  })).max(1000),
  paquetes: z.array(z.object({
    id, referencia: z.string(), nombre: z.string(), precio: z.number().int().nonnegative(), revision: z.number().int(),
    activo: z.literal(true), moneda: z.literal('COP'),
    componentes: z.array(z.object({ nombre: z.string(), tipo: z.enum(['producto', 'servicio']), cantidad: z.number().int().positive() })),
  })).max(250),
});

const renovarCada = 6 * 60 * 60 * 1000;
const esperarFallo = 15 * 60 * 1000;
const accesoRetirado = error => error instanceof ErrorSesion && [401, 403, 419, 422, 503].includes(error.estado);
class CopiaIncompleta extends Error {}
class AlmacenamientoInaccesible extends Error {}

async function descargar(cuenta, signal) {
  try {
    const respuesta = await solicitar('/api/comercial/copia-vendedor?cuenta_consulta=' + cuenta, signal);
    const { ambito, ...datos } = contrato.parse(await respuesta.json());
    if (datos.cuenta !== cuenta) throw new ErrorSesion(403);
    const totales = new Map(datos.ceremonias.map(fila => [String(fila.id), fila.inscripciones_asignadas]));
    const registros = new Set();
    for (const fila of datos.inscripciones) {
      const ceremonia = String(fila.ceremonia_id);
      if (!(totales.get(ceremonia) > 0) || registros.has(String(fila.id))) throw new CopiaIncompleta();
      totales.set(ceremonia, totales.get(ceremonia) - 1);
      registros.add(String(fila.id));
    }
    if ([...totales.values()].some(valor => valor !== 0) || totales.size !== datos.ceremonias.length) throw new CopiaIncompleta();
    return await guardarCopiaVendedor(cuenta, { ...datos, alcance: ambito }, signal).catch(() => {
      signal.throwIfAborted();
      throw new AlmacenamientoInaccesible();
    });
  } catch (error) {
    if (!signal.aborted && accesoRetirado(error)) await limpiarConsultas(cuenta, 'vendedor').catch(() => {});
    throw error;
  }
}

function actualizarCopia(cuenta, signal) {
  if (!navigator.locks) return descargar(cuenta, signal);
  const solicitadaEn = Date.now();
  return navigator.locks.request('masterexpress-copia-vendedor-' + cuenta, { signal }, async () => {
    const guardada = await leerCopiaVendedor(cuenta).catch(() => null);
    signal.throwIfAborted();
    if (guardada?.sincronizadaEn > solicitadaEn) return guardada;
    return descargar(cuenta, signal);
  });
}

export const ContextoCopiaVendedor = createContext(null);
export const useCopiaDisponible = () => useContext(ContextoCopiaVendedor);

export function useCopiaVendedor(cuenta) {
  const conexion = useEstadoConexion();
  const cliente = useQueryClient();
  const [restringida, restringir] = useState(false);
  const [, actualizarVigencia] = useReducer(numero => numero + 1, 0);
  const identidad = conexion.identidad;
  const autorizado = identidad?.id === cuenta && identidad.roles.includes('vendedor') && !identidad.cambio_clave_pendiente;
  const disponible = conexion.red && autorizado;
  const local = useQuery({
    queryKey: ['copia-local-vendedor', cuenta],
    queryFn: async () => {
      const copia = await leerCopiaVendedor(cuenta);
      return copia?.cuenta === cuenta && copia.version === 1 && copia.alcance === 'programacion-activa' &&
        Number.isSafeInteger(copia.sincronizadaEn) && Number.isSafeInteger(copia.venceEn) ? copia : null;
    },
    networkMode: 'always', staleTime: Infinity, retry: false, gcTime: 0,
  });
  const remota = useQuery({
    queryKey: ['copia-vendedor', cuenta],
    queryFn: async ({ signal }) => {
      const nueva = await actualizarCopia(cuenta, signal);
      signal.throwIfAborted();
      restringir(false);
      return nueva;
    },
    enabled: disponible, retry: false, staleTime: renovarCada, gcTime: 0,
    refetchInterval: consulta => consulta.state.error ? esperarFallo : renovarCada,
    refetchOnReconnect: 'always',
  });
  const revalidar = remota.refetch;
  useEffect(() => {
    if (disponible) void revalidar({ cancelRefetch: false });
  }, [disponible, revalidar, conexion.ciclo]);
  const invalidar = useCallback(() => {
    restringir(true);
    void cliente.cancelQueries({ queryKey: ['copia-vendedor', cuenta] })
      .then(() => limpiarConsultas(cuenta, 'vendedor')).catch(() => {});
  }, [cliente, cuenta]);
  const sesionRechazada = identidad !== undefined && !autorizado;
  const retirada = restringida || sesionRechazada || accesoRetirado(remota.error);
  const copia = retirada ? null : remota.data ?? local.data;
  const venceEn = copia?.venceEn;
  useEffect(() => {
    if (!venceEn || venceEn <= Date.now()) return;
    const tiempo = window.setTimeout(actualizarVigencia, venceEn - Date.now() + 1);
    window.addEventListener('focus', actualizarVigencia);
    document.addEventListener('visibilitychange', actualizarVigencia);
    return () => {
      window.clearTimeout(tiempo);
      window.removeEventListener('focus', actualizarVigencia);
      document.removeEventListener('visibilitychange', actualizarVigencia);
    };
  }, [venceEn]);
  const vencida = copia && venceEn <= Date.now();
  const sinServicio = !conexion.red || conexion.servicioSinRespuesta;
  const fallo = remota.error?.estado === 422
    ? 'La programación o el catálogo exceden el límite. La copia completa no se preparó.'
    : remota.error?.estado === 503 ? 'La consulta comercial o el catálogo todavía no están habilitados.'
    : remota.error instanceof CopiaIncompleta || remota.error instanceof z.ZodError ? 'La descarga llegó incompleta o con una versión incompatible.'
    : remota.error instanceof AlmacenamientoInaccesible || (local.isError && !remota.data)
      ? 'El almacenamiento de este dispositivo no está disponible.'
      : remota.isError ? 'No pudimos actualizar la copia.' : '';

  return {
    copia: copia && { ...copia, vencida },
    datos: sinServicio && !vencida ? copia : undefined,
    sinServicio, venceEn, sesionRechazada, autorizacion: disponible,
    estado: retirada ? 'copia-restringida' : vencida ? 'copia-vencida' : local.isError && !copia ? 'copia-inaccesible' : 'sin-copia',
    disponible, guardando: remota.isFetching, guardar: remota.refetch, fallo, invalidar,
  };
}
