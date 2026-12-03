import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { GraduationCap, Link2, UserRound } from 'lucide-react';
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
  const opcion = 'block min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-2';
  function cambiarFiltros(evento) {
    const elementos = evento.currentTarget.elements;
    if (evento.target.name === 'institucion_id') elementos.evento_id.value = '';
    if (['institucion_id', 'evento_id'].includes(evento.target.name)) elementos.ceremonia_id.value = '';
    formulario.onChange(evento);
  }
  return <section className="space-y-4">
    <EncabezadoOperativo titulo="Asignaciones comerciales" icono={Link2}
      descripcion="Define qué vendedor atenderá a un graduando inscrito en una ceremonia." />
    {consulta.isError && <p role="alert">La consulta de asignaciones no está disponible. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {(consulta.isPending || consulta.isPlaceholderData) && <p role="status">Consultando inscripciones…</p>}
    <section className="space-y-3 rounded-xl border bg-card p-4">
    <h3 className="font-semibold">Contexto de la inscripción</h3>
    <form aria-label="Filtrar inscripciones" className="grid items-end gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3 [&_input]:min-h-11" {...formulario} onChange={cambiarFiltros}>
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
    </section>
    {instituciones.isError && <p role="alert">No se pudo consultar instituciones. <Button variant="outline" onClick={() => instituciones.refetch()}>Reintentar</Button></p>}
    <section className="space-y-2 rounded-xl border bg-card p-4">
      <h3 className="flex items-center gap-2 font-semibold"><UserRound aria-hidden="true" className="size-4" /> Atención comercial</h3>
      <label className="block max-w-md text-sm">Vendedor
      <select name="vendedor_id" className="block min-h-11 w-full rounded border bg-background p-2" value={vendedor} onChange={evento => {
        elegir(evento.target.value); aplicar(({ asignacion: _asignacion, ...otros }) => otros); cambiar(1); mutacion.reset();
      }}>
        <option value="">Selecciona un vendedor</option>
        {ultimoResultado?.vendedores.map(fila => <option key={fila.id} value={fila.id}>{fila.name}{!fila.disponible && ' · Sin acceso'}</option>)}
      </select>
    </label>
    {vendedorElegido && <EstadoOperativo tono={vendedorElegido.disponible ? 'exito' : 'aviso'}>
      {vendedorElegido.disponible ? 'Acceso disponible' : 'Sin acceso'}
    </EstadoOperativo>}
    </section>
    {mutacion.isSuccess && <p role="status" className="text-sm text-exito">Se guardó el cambio de asignación.</p>}
    {mutacion.isError && <p role="alert">El cambio no se confirmó. Actualiza la consulta y verifica la cuenta y la inscripción.</p>}
    {datos && !datos.editable && <p>La edición de asignaciones todavía no está disponible.</p>}
    {datos && !consulta.isFetching && <p>{datos.inscripciones.total ? datos.inscripciones.total + ' inscripciones' : 'Sin inscripciones para estos filtros.'}</p>}
    <div className="grid gap-3 lg:grid-cols-2">{datos?.inscripciones.data.map(fila => <article key={fila.id} className="flex flex-col rounded-xl border bg-card">
      <header className="flex items-start gap-3 border-b bg-muted/35 p-4">
        <span className="panel-indicador__icono shrink-0"><GraduationCap aria-hidden="true" className="size-4" /></span>
        <div className="min-w-0"><h3 className="break-words font-heading font-semibold">{fila.graduando}</h3>
          <p className="break-words text-sm text-muted-foreground">{contextoInscripcion(fila)}</p></div>
      </header>
      <div className="grow space-y-2 p-4 text-sm">
        <EstadoOperativo tono={fila.cancelado_en ? 'aviso' : fila.vendedor_id ? 'exito' : 'neutro'}>
          {fila.cancelado_en ? 'Evento cancelado' : fila.vendedor_id ? 'Asignada al vendedor seleccionado' : vendedor ? 'Sin asignación a este vendedor' : 'Selecciona un vendedor'}
        </EstadoOperativo>
        {fila.vendedor_id && vendedorElegido && <p>{vendedorElegido.name}{fila.asignada_en ? ' · ' + fechaColombiana(fila.asignada_en) : ''}</p>}
      </div>
      {vendedor && datos.editable && <footer className="border-t p-3">
        <Button variant="outline" className="min-h-11"
          disabled={mutacion.isPending || !vendedorElegido || Boolean((fila.cancelado_en || !vendedorElegido?.disponible) && !fila.vendedor_id)}
          onClick={() => confirmar({ fila, vendedor: vendedorElegido, asignar: !fila.vendedor_id })}>{fila.vendedor_id ? 'Retirar asignación' : 'Asignar vendedor'}</Button>
      </footer>}
    </article>)}</div>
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
