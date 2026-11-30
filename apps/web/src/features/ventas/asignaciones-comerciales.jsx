import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Paginador } from './consulta-comercial';

const RUTA = '/api/comercial/asignaciones';

export default function AsignacionesComerciales({ actorId }) {
  const [filtros, aplicar] = useState({});
  const [pagina, cambiar] = useState(1);
  const [vendedor, elegir] = useState('');
  const cache = useQueryClient();
  const consulta = useQuery({
    queryKey: ['asignaciones', actorId, vendedor, filtros, pagina],
    queryFn: async ({ signal }) => (await solicitar(RUTA + '?' + new URLSearchParams({
      ...filtros, ...(vendedor && { vendedor_id: vendedor }), page: pagina,
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000,
  });
  const mutacion = useMutation({
    networkMode: 'always', retry: false,
    mutationFn: async datos => {
      const signal = AbortSignal.timeout(16000);
      await solicitar('/sanctum/csrf-cookie', signal);
      await solicitar(RUTA, signal, datos);
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['asignaciones', actorId] }),
  });
  const datos = consulta.isSuccess ? consulta.data : null;
  const disponible = datos?.vendedores.find(fila => String(fila.id) === vendedor)?.disponible;
  return <section className="space-y-4">
    <h2 className="font-heading text-2xl font-bold">Asignaciones comerciales</h2>
    {consulta.isError && <p role="alert">La consulta de asignaciones no está disponible. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {consulta.isPending && <p role="status">Consultando inscripciones…</p>}
    <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" onSubmit={evento => {
      evento.preventDefault();
      aplicar(Object.fromEntries([...new FormData(evento.currentTarget)].filter(([, valor]) => valor)));
      cambiar(1);
    }}>
      <label>Graduando, institución o ceremonia<Input name="buscar" maxLength={150} /></label>
      {Object.entries({ institucion_id: 'Institución', evento_id: 'Evento', ceremonia_id: 'Ceremonia' }).map(([nombre, texto]) =>
        <label key={nombre}>Identificador de {texto.toLowerCase()}<Input name={nombre} type="number" min={1} /></label>)}
      <Button type="submit" className="self-end">Buscar inscripciones</Button>
    </form>
    <label className="block">Vendedor
      <select className="block min-h-11 w-full rounded border bg-background p-2" value={vendedor} onChange={evento => {
        elegir(evento.target.value); cambiar(1); mutacion.reset();
      }}>
        <option value="">Selecciona un vendedor</option>
        {datos?.vendedores.map(fila => <option key={fila.id} value={fila.id}>{fila.name}{!fila.disponible && ' · Sin acceso'}</option>)}
      </select>
    </label>
    {mutacion.isError && <p role="alert">El cambio no se confirmó. Actualiza la consulta y verifica la cuenta y la inscripción.</p>}
    {datos && !datos.editable && <p>La edición de asignaciones todavía no está disponible.</p>}
    {datos && !datos.inscripciones.total && <p>Sin inscripciones para estos filtros.</p>}
    {datos?.inscripciones.data.map(fila => <article key={fila.id} className="space-y-1 rounded-xl border p-3">
      <h3 className="break-words font-semibold">{fila.graduando}</h3>
      <p>{fila.institucion} · {fila.ceremonia} · {fila.fecha}</p>
      <p>{fila.cancelado_en ? 'Evento cancelado' : fila.vendedor_id ? 'Asignada al vendedor seleccionado' : vendedor ? 'Sin asignación a este vendedor' : 'Selecciona un vendedor para consultar su asignación'}</p>
      {vendedor && datos.editable && <Button variant="outline" disabled={mutacion.isPending || Boolean((fila.cancelado_en || !disponible) && !fila.vendedor_id)} onClick={() => {
        if (fila.vendedor_id && !window.confirm('¿Retirar la asignación? Las ventas anteriores se conservan.')) return;
        mutacion.mutate({ registro_id: fila.id, vendedor_id: Number(vendedor), asignar: !fila.vendedor_id });
      }}>{fila.vendedor_id ? 'Retirar asignación' : 'Asignar vendedor'}</Button>}
    </article>)}
    {datos && <Paginador pagina={pagina} ultima={datos.inscripciones.last_page} cambiar={cambiar} />}
  </section>;
}
