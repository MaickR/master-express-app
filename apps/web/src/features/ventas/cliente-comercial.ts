import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { solicitar } from '@/features/acceso/cliente-sesion';

const pesos = z.string().regex(/^\d+$/);
const esquema = z.object({
  operaciones: z.number(), completas: z.number(), pendientes: z.number(),
  vendido_cop: pesos, abonado_cop: pesos, recaudado_cop: pesos, saldo_cop: pesos, saldo_cancelado_cop: pesos,
});

export function usarFinanzas(actorId: number, periodo: Record<string, string> = {}) {
  return useQuery({
    queryKey: ['comercial', actorId, 'resumen', periodo],
    queryFn: async ({ signal }) => esquema.parse(await (await solicitar('/api/comercial/resumen?' + new URLSearchParams(periodo), signal)).json()),
    gcTime: 0, retry: false, refetchInterval: 20000, refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
  });
}
