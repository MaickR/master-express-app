import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Factory } from 'lucide-react';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { trabajoTaller } from './cliente-taller';

export default function SupervisionTaller({ actorId }) {
  const consulta = useQuery({
    queryKey: ['taller-admin', actorId, 'produccion'],
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    queryFn: async ({ signal }) => {
      const respuesta = await solicitar('/api/administracion/taller/produccion', signal);
      return z.object({ data: z.array(trabajoTaller), total: z.number() }).parse(await respuesta.json());
    },
  });
  return <section className="space-y-4">
    <EncabezadoOperativo nivel={1} titulo="Producción de Taller" icono={Factory} ayuda={<AyudaModulo id="produccion-taller" />}
      descripcion="Ves el mismo avance que Taller. Esta pantalla no cambia cantidades ni dinero." />
    {consulta.isPending && <p role="status">Consultando…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar la producción.</p>}
    {consulta.data?.total === 0 && <p className="rounded-xl border bg-card p-4">Todavía no hay necesidades confirmadas.</p>}
    <div className="grid gap-3">{consulta.data?.data.map(trabajo => <article key={trabajo.id} className="rounded-xl border bg-card p-4">
      <h2 className="break-words font-heading text-xl font-semibold">{[trabajo.articulo, trabajo.variante].filter(Boolean).join(' ') || trabajo.finalidad}</h2>
      <p className="mt-1 text-sm">{trabajo.institucion} · {trabajo.ceremonia}</p>
      <p className="mt-1 text-sm">Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)} · {trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Fecha por definir'}</p>
      <p className="mt-2 font-semibold">Avance {trabajo.saldos.avance}. Pendientes {trabajo.saldos.pendientes}.</p>
      <p className="text-sm">Por hacer {trabajo.saldos.por_hacer}. En elaboración {trabajo.saldos.en_elaboracion}. Listas {trabajo.saldos.listas}.</p>
      <p className="mt-2 text-sm">{trabajo.estimacion.texto}</p>
      {trabajo.diferencias.map(texto => <p key={texto} className="mt-2 text-sm">{texto}</p>)}
    </article>)}</div>
  </section>;
}
