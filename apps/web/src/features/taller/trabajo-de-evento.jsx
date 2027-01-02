import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';

const cantidad = z.number().int().nonnegative();
const esquema = z.object({
  data: z.object({ trabajos: cantidad, por_hacer: cantidad, en_elaboracion: cantidad, listas: cantidad, ya_hechas: cantidad, apartadas: cantidad, prestadas: cantidad }),
});

/**
 * Lo que Taller tiene entre manos para un evento, antes de que Administración lo cambie o lo cancele.
 * Solo informa: la operación sigue disponible aunque esta consulta falle.
 */
export default function TrabajoDeEvento({ actorId, eventoId, alCancelar = false }) {
  const consulta = useQuery({
    queryKey: ['taller-admin', actorId, 'evento', eventoId],
    retry: false,
    refetchOnMount: 'always',
    queryFn: async ({ signal }) => {
      const respuesta = await solicitar(`/api/administracion/taller/eventos/${eventoId}/trabajo`, signal);
      return esquema.parse(await respuesta.json()).data;
    },
  });
  if (consulta.isPending) return <p role="status" className="text-sm">Consultando el trabajo de Taller…</p>;
  if (consulta.isError) {
    // * Quien no supervisa Taller no necesita saber que existe esta consulta.
    if (consulta.error instanceof ErrorSesion && [401, 403, 404, 419].includes(consulta.error.estado)) return null;
    return <p role="status" className="text-sm">No se pudo consultar el trabajo de Taller de este evento.</p>;
  }
  const { trabajos, por_hacer, en_elaboracion, listas, ya_hechas, apartadas, prestadas } = consulta.data;
  if (trabajos === 0 && apartadas === 0 && prestadas === 0) return <p role="status" className="text-sm">Taller no tiene trabajo registrado para este evento.</p>;

  return <div role="status" className="grid gap-1 rounded-lg border border-aviso bg-aviso-suave p-3 text-left text-sm">
    <p className="aviso-linea font-semibold">Taller tiene {trabajos === 1 ? '1 trabajo' : `${trabajos} trabajos`} para este evento</p>
    <p>Sin empezar {por_hacer} · Empezadas {en_elaboracion} · Terminadas {listas} · Ya vienen hechas {ya_hechas}</p>
    {(apartadas > 0 || prestadas > 0) && <p>Separadas en la bodega {apartadas} · Prestadas por recibir {prestadas}</p>}
    <p>{alCancelar ? 'Al cancelar ya no se prepara, entrega ni presta nada. Taller todavía puede guardar lo terminado, dejar de separar lo que estaba para este evento y recibir lo prestado.'
      : 'Si cambias la fecha o los graduandos previstos, Taller recibe un aviso de que cambió el pedido.'}</p>
  </div>;
}
