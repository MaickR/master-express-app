import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';

const ruta = '/api/administracion/gastos';
const pesos = z.string().regex(/^\d+$/);
const totales = z.object({ registrados_cop: pesos, anulados_cop: pesos });
const opcion = z.object({ id: z.number().int().positive(), nombre: z.string() });
const gasto = z.object({
  id: z.string().uuid(), fecha_pago: z.string().nullable().optional(), concepto: z.string(), categoria: z.string(), descripcion: z.string().nullable(),
  fecha: z.string(), importe_cop: pesos, estado: z.enum(['registrado', 'anulado']),
  evento_id: z.number().int().nullable(), ceremonia_id: z.number().int().nullable(), ceremonia: z.string().nullable(),
  ambito: z.enum(['general', 'evento', 'ceremonia']).optional(),
  evento: z.object({ fecha: z.string(), lugar: z.string().nullable() }).nullish(), responsable: z.string().nullish(),
  pago: z.object({ fecha: z.string(), medio: z.string().nullable(), referencia: z.string().nullable(), registro: z.string().nullable() }).nullish(), motivo_anulacion: z.string().nullish(),
  institucion: opcion.nullable(), responsable_id: z.number().int(), revision: z.number().int(),
});
const listado = z.object({
  data: z.array(gasto), pagina: z.number(), ultima_pagina: z.number(), total_registros: z.number(),
  general: totales, filtrado: totales, desde: z.number().nullish(), hasta: z.number().nullish(),
});
const opciones = z.object({
  instituciones: z.array(opcion), categorias: z.array(z.string()),
  eventos: z.array(opcion.extend({ institucion_id: z.number().int(), ceremonias: z.array(opcion) })),
});

type Filtros = Record<string, string>;

async function leer<T>(esquema: z.ZodType<T>, respuesta: Response): Promise<T> {
  const resultado = esquema.safeParse(await respuesta.json().catch(() => null));
  if (!resultado.success) throw new ErrorSesion(0);
  return resultado.data;
}

const revalidacion = {
  retry: false, gcTime: 0, refetchInterval: 20000, refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
} as const;

function usarConsulta<T>(
  actorId: number, segmento: readonly unknown[], consulta: (signal: AbortSignal) => Promise<T>, habilitado = true,
) {
  return useQuery({
    queryKey: ['gastos', actorId, ...segmento], queryFn: ({ signal }) => consulta(signal),
    enabled: habilitado, ...revalidacion,
  });
}

export function usarTotalGastos(actorId: number, habilitado = true, periodo: Filtros = {}) {
  return usarConsulta(actorId, ['total', periodo], async signal =>
    (await leer(z.object({ data: totales }), await solicitar(ruta + '/total?' + new URLSearchParams(periodo), signal))).data, habilitado);
}

export function usarListaGastos(actorId: number, pagina: number, filtros: Filtros) {
  const parametros = new URLSearchParams({ page: String(pagina) });
  for (const [campo, valor] of Object.entries(filtros)) if (valor.trim()) parametros.set(campo, valor.trim());
  return usarConsulta(actorId, ['listado', pagina, filtros], async signal =>
    leer(listado, await solicitar(ruta + '?' + parametros, signal)));
}

export function usarOpcionesGastos(actorId: number, habilitado: boolean) {
  return usarConsulta(actorId, ['opciones'], async signal =>
    leer(opciones, await solicitar(ruta + '/opciones', signal)), habilitado);
}

export async function operarGasto(id: string | null, anulacion: boolean, cuerpo: object) {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  if (!navigator.onLine) throw new ErrorSesion(0);
  return leer(z.object({ data: gasto }), await solicitar(
    ruta + (id ? '/' + id : '') + (anulacion ? '/anulacion' : ''),
    signal, cuerpo, ['concepto', 'categoria', 'fecha', 'importe_cop', 'descripcion', 'evento_id', 'ceremonia_id', 'motivo'],
  ));
}

const moneda = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0,
});
export function formatoCOP(valor: string): string {
  return moneda.format(BigInt(valor));
}

export function importeValido(valor: string): boolean {
  return /^[1-9][0-9]{0,18}$/.test(valor)
    && (valor.length < 19 || valor <= '9223372036854775807');
}

export function estadoTotalGastos(consulta: ReturnType<typeof usarTotalGastos>): string {
  if (consulta.data && !consulta.isError) return formatoCOP(consulta.data.registrados_cop);
  return consulta.isFetching ? 'Cargando…' : 'Sin información disponible';
}
