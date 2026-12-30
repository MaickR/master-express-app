import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { solicitar } from '@/features/acceso/cliente-sesion';

const conteo = z.number().int().nonnegative();
const resumen = z.object({
  fecha: z.string(),
  colaboradores: z.object({ total: conteo, activos: conteo, suspendidos: conteo }),
  graduandos: z.object({ total: conteo, sin_vinculo: conteo, por_unir: conteo.optional(), inscripciones: conteo.nullable() }).nullable(),
  eventos: z.object({ total: conteo, proximos: conteo, en_ejecucion: conteo, finalizados: conteo, cancelados: conteo, ceremonias: conteo }).nullable(),
  fotos: z.object({ falta_subir: conteo, pagaron_sin_fotos: conteo, envios: conteo, mensajes: conteo, sin_avisar: conteo }).nullish(),
  paquetes: conteo.nullable(), instituciones: conteo.nullable(), solicitudes_pendientes: conteo.nullable(), peticiones_por_decidir: conteo.nullable(),
});

export function usarResumen(actorId: number) {
  return useQuery({
    queryKey: ['resumen-operativo', actorId],
    queryFn: async ({ signal }) => resumen.parse(await (await solicitar('/api/administracion/resumen', signal)).json()),
    retry: false, gcTime: 0, refetchInterval: 20000,
    refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
  });
}
