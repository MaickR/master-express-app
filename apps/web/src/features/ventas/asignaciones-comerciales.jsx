import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { consultarInstituciones } from '@/features/ceremonias/cliente-eventos';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { Paginador } from './consulta-comercial';

const RUTA = '/api/comercial/asignaciones';

const contextoInscripcion = fila => [fila.institucion, fila.sede, fechaColombiana(fila.fecha), fila.lugar,
  fila.ceremonia, fila.hora_ceremonia && horaColombiana(fila.hora_ceremonia)].filter(Boolean).join(' · ');

export default function AsignacionesComerciales({ actorId }) {
  const [filtros, aplicar] = useState({});
  const [pagina, cambiar] = useState(1);
  const [vendedor, elegir] = useState('');
  const [confirmacion, confirmar] = useState(null);
  const cache = useQueryClient();
  const { formulario, modificado } = useFiltrosAutomaticos(nuevos => { aplicar(nuevos); cambiar(1); });
  const instituciones = useQuery({ queryKey: ['asignaciones-instituciones', actorId],
    queryFn: ({ signal }) => consultarInstituciones(signal), retry: false });
  const consulta = useQuery({
    queryKey: ['asignaciones', actorId, vendedor, filtros, pagina],
    queryFn: async ({ signal }) => (await solicitar(RUTA + '?' + new URLSearchParams({
      ...filtros, ...(vendedor && { vendedor_id: vendedor }), page: pagina,
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000, placeholderData: anterior => anterior,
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
  const datos = consulta.isSuccess && !consulta.isPlaceholderData ? consulta.data : null;
  const { data: ultimoResultado } = consulta;
  const vendedorElegido = ultimoResultado?.vendedores.find(fila => String(fila.id) === vendedor);
  const opcion = 'block min-h-11 w-full rounded border bg-background p-2';
  function cambiarFiltros(evento) {
    const elementos = evento.currentTarget.elements;
    if (evento.target.name === 'institucion_id') elementos.evento_id.value = '';
    if (['institucion_id', 'evento_id'].includes(evento.target.name)) elementos.ceremonia_id.value = '';
    formulario.onChange(evento);
  }
  return <section className="space-y-4">
    <h2 className="font-heading text-2xl font-bold">Asignaciones comerciales</h2>
    <p>Selecciona una inscripción para definir qué vendedor la atenderá. El vínculo de la cuenta del graduando se administra en Vinculación.</p>
    {consulta.isError && <p role="alert">La consulta de asignaciones no está disponible. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {(consulta.isPending || consulta.isPlaceholderData) && <p role="status">Consultando inscripciones…</p>}
    <form aria-label="Filtrar inscripciones" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" {...formulario} onChange={cambiarFiltros}>
      <label>Institución<select className={opcion} name="institucion_id">
        <option value="">Todas</option>
        {instituciones.data?.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
      </select></label>
      <label>Evento<select className={opcion} name="evento_id" disabled={!filtros.institucion_id}>
        <option value="">Todos</option>
        {(ultimoResultado?.opciones.eventos ?? []).map(fila => <option key={fila.id} value={fila.id}>
          {[fechaColombiana(fila.fecha), fila.sede, fila.lugar, 'Evento ' + fila.id].filter(Boolean).join(' · ')}
        </option>)}
      </select></label>
      <label>Ceremonia<select className={opcion} name="ceremonia_id" disabled={!filtros.evento_id}>
        <option value="">Todas</option>
        {(ultimoResultado?.opciones.ceremonias ?? []).map(fila => <option key={fila.id} value={fila.id}>{[fila.nombre, fila.hora && horaColombiana(fila.hora), 'Ceremonia ' + fila.orden].filter(Boolean).join(' · ')}</option>)}
      </select></label>
      <label>Graduando, institución o ceremonia<Input name="buscar" type="search" maxLength={150} /></label>
      {vendedor && <label>Estado<select key={vendedor} className={opcion} name="asignacion">
        <option value="">Todas las inscripciones</option><option value="vigente">Asignadas a este vendedor</option>
      </select></label>}
      {modificado && <Button variant="outline" type="reset" className="self-end">Limpiar filtros</Button>}
    </form>
    {instituciones.isError && <p role="alert">No se pudo consultar instituciones. <Button variant="outline" onClick={() => instituciones.refetch()}>Reintentar</Button></p>}
    <label className="block">Vendedor
      <select name="vendedor_id" className="block min-h-11 w-full rounded border bg-background p-2" value={vendedor} onChange={evento => {
        elegir(evento.target.value); aplicar(({ asignacion: _asignacion, ...otros }) => otros); cambiar(1); mutacion.reset();
      }}>
        <option value="">Selecciona un vendedor</option>
        {ultimoResultado?.vendedores.map(fila => <option key={fila.id} value={fila.id}>{fila.name}{!fila.disponible && ' · Sin acceso'}</option>)}
      </select>
    </label>
    {mutacion.isError && <p role="alert">El cambio no se confirmó. Actualiza la consulta y verifica la cuenta y la inscripción.</p>}
    {datos && !datos.editable && <p>La edición de asignaciones todavía no está disponible.</p>}
    {datos && !consulta.isFetching && <p>{datos.inscripciones.total ? datos.inscripciones.total + ' inscripciones' : 'Sin inscripciones para estos filtros.'}</p>}
    {datos?.inscripciones.data.map(fila => <article key={fila.id} className="space-y-1 rounded-xl border p-3">
      <h3 className="break-words font-semibold">{fila.graduando}</h3>
      <p className="break-words">{contextoInscripcion(fila)}</p>
      <p className="text-sm text-muted-foreground">Evento {fila.evento_id} · Ceremonia {fila.orden_ceremonia}</p>
      <p>{fila.cancelado_en ? 'Evento cancelado' : fila.vendedor_id ? 'Asignada al vendedor seleccionado' : vendedor ? 'Sin asignación a este vendedor' : 'Selecciona un vendedor para consultar su asignación'}</p>
      {fila.vendedor_id && vendedorElegido && <p>{vendedorElegido.name}{fila.asignada_en ? ' · ' + fechaColombiana(fila.asignada_en) : ''}</p>}
      {vendedor && datos.editable && <Button variant="outline"
        disabled={mutacion.isPending || !vendedorElegido || Boolean((fila.cancelado_en || !vendedorElegido?.disponible) && !fila.vendedor_id)}
        onClick={() => confirmar({ fila, vendedor: vendedorElegido, asignar: !fila.vendedor_id })}>{fila.vendedor_id ? 'Retirar asignación' : 'Asignar vendedor'}</Button>}
    </article>)}
    {datos && <Paginador pagina={pagina} ultima={datos.inscripciones.last_page} cambiar={cambiar} />}
    {confirmacion && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) confirmar(null); }}
      titulo={confirmacion.asignar ? 'Confirmar asignación' : 'Confirmar retiro'}
      descripcion={confirmacion.asignar
        ? confirmacion.vendedor.name + ' atenderá a ' + confirmacion.fila.graduando + '. ' + contextoInscripcion(confirmacion.fila) + '.'
        : 'Se retirará la asignación de ' + confirmacion.vendedor.name + ' para ' + confirmacion.fila.graduando + '. '
          + contextoInscripcion(confirmacion.fila) + '. Las ventas anteriores se conservan.'}
      confirmar={() => mutacion.mutate({ registro_id: confirmacion.fila.id, vendedor_id: confirmacion.vendedor.id, asignar: confirmacion.asignar })} />}
  </section>;
}
