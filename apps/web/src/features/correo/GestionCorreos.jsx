import HistorialComunicaciones from './historial-comunicaciones';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Paginador } from '@/features/ventas/consulta-comercial';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

const estados = { pendiente: 'Pendiente de procesamiento', enviando: 'En procesamiento', enviada: 'Aceptada por el transporte', fallida: 'Fallida' };
export default function GestionCorreos({ actorId }) {
  const [filtros, filtrar] = useState({});
  const [pagina, cambiar] = useState(1);
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => { filtrar(nuevos); cambiar(1); });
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
    <form className="grid gap-2 sm:grid-cols-3" aria-label="Filtrar avisos institucionales" {...formulario}>
      <label>Tipo de aviso<select className="block min-h-11 w-full rounded border bg-background" name="tipo"><option value="">Todos</option><option value="aprobada">Aprobación</option><option value="rechazada">Rechazo</option></select></label>
      <label>Estado<select name="estado" className="block min-h-11 w-full rounded border bg-background"><option value="">Todos</option>{Object.entries(estados).map(([k,v]) => <option value={k} key={k}>{v}</option>)}</select></label>
      <label>Referencia de solicitud<Input name="referencia" type="number" min="1" step="1" /></label>
      <label>Decisión desde<Input name="desde" type="date" /></label><label>Decisión hasta<Input name="hasta" type="date" /></label>
      {modificado && <Button type="reset" className="self-end" variant="outline">Limpiar filtros</Button>}
      {rangoInvalido && <p className="text-sm text-error" role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {consulta.isPending && <p>Consultando comunicaciones…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar este período. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {consulta.isSuccess && <>{!consulta.data.total && <p>Sin comunicaciones para estos filtros.</p>}
      {consulta.data.data.map(f => <article className="rounded-xl border p-3 break-words" key={f.id}><h3>Solicitud {f.id} · {f.estado === 'aprobada' ? 'Aprobación' : 'Rechazo'}</h3>
        <p>{f.email}</p><p>{fechaColombiana(f.decidida_en)} · {estados[f.notificacion_estado]}</p>
        {f.notificacion_estado === 'fallida' && <Button variant="outline" disabled={reintento.isPending} onClick={() => reintento.mutate(f.id)}>Reintentar aviso</Button>}</article>)}
      {reintento.isError && <p role="alert">No se pudo reintentar el aviso. Si ya fue aceptado, no se envía de nuevo.</p>}
      <Paginador pagina={pagina} ultima={consulta.data.last_page} cambiar={cambiar} /></>}
    <HistorialComunicaciones actorId={actorId} />
  </section>;
}
