import HistorialComunicaciones from './historial-comunicaciones';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Paginador } from '@/features/ventas/consulta-comercial';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

const estados = { pendiente: 'Pendiente de procesamiento', enviando: 'En procesamiento', enviada: 'Aceptada por el transporte', fallida: 'Fallida' };
export default function GestionCorreos({ actorId }) {
  const [filtros, filtrar] = useState({});
  const [pagina, cambiar] = useState(1);
  const consulta = useQuery({ queryKey: ['comunicaciones', actorId, filtros, pagina], retry: false, gcTime: 0, refetchInterval: 20000,
    queryFn: async ({ signal }) => (await solicitar('/api/administracion/comunicaciones?' + new URLSearchParams({ ...filtros, page: pagina }), signal)).json() });
  const cache = useQueryClient();
  const reintento = useMutation({ retry: false, mutationFn: async id => {
    const signal = AbortSignal.timeout(20000);
    await solicitar('/sanctum/csrf-cookie', signal);
    await solicitar('/api/administracion/solicitudes-institucionales/' + id + '/notificacion', signal, {});
  }, onSuccess: () => cache.invalidateQueries({ queryKey: ['comunicaciones', actorId] }) });
  return <section className="space-y-4"><h2 className="font-heading text-2xl font-bold">Comunicaciones</h2>
    <p>Avisos transaccionales de aprobación y rechazo institucional.</p>
    <form className="grid gap-2 sm:grid-cols-3" onSubmit={e => {e.preventDefault(); filtrar(Object.fromEntries([...new FormData(e.currentTarget)].filter(([,v]) => v))); cambiar(1);}}>
      <label>Tipo de aviso<select className="block min-h-11 w-full rounded border bg-background" name="tipo"><option value="">Todos</option><option value="aprobada">Aprobación</option><option value="rechazada">Rechazo</option></select></label>
      <label>Estado<select name="estado" className="block min-h-11 w-full rounded border bg-background"><option value="">Todos</option>{Object.entries(estados).map(([k,v]) => <option value={k} key={k}>{v}</option>)}</select></label>
      <label>Referencia de solicitud<Input name="referencia" type="number" min="1" step="1" /></label>
      <label>Decisión desde<Input name="desde" type="date" /></label><label>Decisión hasta<Input name="hasta" type="date" /></label>
      <Button type="submit" className="self-end">Aplicar filtros</Button>
    </form>
    {consulta.isPending && <p>Consultando comunicaciones…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar este período. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {consulta.isSuccess && <>{!consulta.data.total && <p>Sin comunicaciones para estos filtros.</p>}
      {consulta.data.data.map(f => <article className="rounded-xl border p-3 break-words" key={f.id}><h3>Solicitud {f.id} · {f.estado === 'aprobada' ? 'Aprobación' : 'Rechazo'}</h3>
        <p>{f.email}</p><p>{new Date(f.decidida_en).toLocaleString('es-CO', { timeZone: 'America/Bogota' })} · {estados[f.notificacion_estado]}</p>
        {f.notificacion_estado === 'fallida' && <Button variant="outline" disabled={reintento.isPending} onClick={() => reintento.mutate(f.id)}>Reintentar aviso</Button>}</article>)}
      {reintento.isError && <p role="alert">No se pudo reintentar el aviso. Si ya fue aceptado, no se envía de nuevo.</p>}
      <Paginador pagina={pagina} ultima={consulta.data.last_page} cambiar={cambiar} /></>}
    <HistorialComunicaciones actorId={actorId} />
  </section>;
}
