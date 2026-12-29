import { avisar } from '@/shared/utils/avisar';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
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
import { Paginador } from '@/shared/components/paginador';
import { AsignacionPorCeremonia } from '@/features/ventas/asignacion-por-ceremonia';
import { ListaMetricas } from '@/shared/components/metrica';

const RUTA = '/api/comercial/asignaciones';

const contextoInscripcion = fila => [fila.institucion, fila.sede, fechaColombiana(fila.fecha), fila.lugar,
  fila.ceremonia, fila.hora_ceremonia && horaColombiana(fila.hora_ceremonia)].filter(Boolean).join(' · ');

export default function AsignacionesComerciales({ actorId, contexto }) {
  const [filtros, aplicar] = useState(() => contexto ?? {});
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
      programacion: 'activa', ...filtros, ...(vendedor && { vendedor_id: vendedor }), page: pagina,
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
    onSuccess: (_, cambio) => {
      avisar.exito(cambio.asignar ? 'Vendedor asignado.' : 'Asignación retirada.', cambio.asignar ? 'Ya puede venderle a este graduando.' : 'El graduando queda libre para otro vendedor.');
      return cache.invalidateQueries({ queryKey: ['asignaciones', actorId] });
    },
  });
  const datos = consulta.isSuccess && !consulta.isPlaceholderData ? consulta.data : null;
  const { data: ultimoResultado } = consulta;
  const vendedorElegido = ultimoResultado?.vendedores.find(fila => String(fila.id) === vendedor);
  const opcion = 'campo-base';
  function cambiarFiltros(evento) {
    const elementos = evento.currentTarget.elements;
    if (['institucion_id', 'programacion'].includes(evento.target.name)) elementos.evento_id.value = '';
    if (['institucion_id', 'evento_id', 'programacion'].includes(evento.target.name)) elementos.ceremonia_id.value = '';
    formulario.onChange(evento);
  }
  return <section className="space-y-4">
    <EncabezadoOperativo ayuda={<AyudaModulo id="asignaciones" />} titulo="Asignaciones de vendedores" icono={Link2}
      descripcion="Define qué vendedores atenderán comercialmente a los graduandos inscritos en cada ceremonia." />
    {consulta.isError && <p role="alert">La consulta de asignaciones no está disponible. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {(consulta.isPending || consulta.isPlaceholderData) && <p role="status">Consultando inscripciones…</p>}
    <section className="space-y-3 rounded-xl border bg-card p-4">
    <h3 className="font-semibold">Contexto de la inscripción</h3>
    <form aria-label="Filtrar inscripciones" className="panel-filtros !border-0 !p-0" {...formulario} onChange={cambiarFiltros}>
      <label>Programación<select className={opcion} name="programacion" value={filtros.programacion ?? 'activa'} onChange={() => {}}>
        <option value="activa">Activa</option><option value="historica">Historial: finalizados y cancelados</option>
      </select></label>
      <label>Institución<select className={opcion} name="institucion_id" value={filtros.institucion_id ?? ''} onChange={() => {}}>
        <option value="">Todas</option>
        {instituciones.data?.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
      </select></label>
      <label>Evento<select className={opcion} name="evento_id" value={filtros.evento_id ?? ''} onChange={() => {}} disabled={!filtros.institucion_id}>
        <option value="">Todos</option>
        {(ultimoResultado?.opciones.eventos ?? []).map(fila => <option key={fila.id} value={fila.id}>
          {[fechaColombiana(fila.fecha), fila.sede, fila.lugar, fila.cancelado_en && 'Cancelado'].filter(Boolean).join(' · ')}
        </option>)}
      </select></label>
      <label>Ceremonia<select className={opcion} name="ceremonia_id" value={filtros.ceremonia_id ?? ''} onChange={() => {}} disabled={!filtros.evento_id}>
        <option value="">Todas</option>
        {(ultimoResultado?.opciones.ceremonias ?? []).map(fila => <option key={fila.id} value={fila.id}>{[fila.nombre, fila.hora && horaColombiana(fila.hora), 'Ceremonia ' + fila.orden].filter(Boolean).join(' · ')}</option>)}
      </select></label>
      <label>Graduando, institución o ceremonia<Input placeholder="Busca por nombre" name="buscar" type="search" maxLength={150} /></label>
      {vendedor && <label>Estado<select key={vendedor} className={opcion} name="asignacion">
        <option value="">Todas las inscripciones</option><option value="vigente">Asignadas a este vendedor</option>
      </select></label>}
      {(modificado || contexto) && <Button variant="outline" type="reset" className="self-end">Limpiar filtros</Button>}
    </form>
    </section>
    <AsignacionPorCeremonia actorId={actorId} filtros={filtros} />
    <h3 className="font-semibold">Asignación individual</h3>
    {instituciones.isError && <p role="alert">No se pudo consultar instituciones. <Button variant="outline" onClick={() => instituciones.refetch()}>Reintentar</Button></p>}
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><UserRound aria-hidden="true" className="size-4" /> Atención comercial</h3>
        {vendedorElegido && <EstadoOperativo tono={vendedorElegido.disponible ? 'exito' : 'aviso'}>{vendedorElegido.disponible ? 'Acceso disponible' : 'Sin acceso'}</EstadoOperativo>}</div>
      <label className="grid max-w-md gap-1.5 text-sm font-medium">Vendedor
      <select name="vendedor_id" className="campo-base" value={vendedor} onChange={evento => {
        elegir(evento.target.value); aplicar(({ asignacion: _asignacion, ...otros }) => otros); cambiar(1); mutacion.reset();
      }}>
        <option value="" className="texto-indicacion">Selecciona un vendedor</option>
        {ultimoResultado?.vendedores.map(fila => <option key={fila.id} value={fila.id}>{fila.name}{!fila.disponible && ' · Sin acceso'}</option>)}
      </select>
    </label>
    </section>
    {mutacion.isError && <p role="alert">El cambio no se confirmó. Actualiza la consulta y verifica la cuenta y la inscripción.</p>}
    {datos && !datos.editable && <p>La edición de asignaciones todavía no está disponible.</p>}
    {datos?.totales && <ListaMetricas etiqueta="Resumen de inscripciones filtradas" className="grid-cols-3"
      filas={[['Inscritos', datos.totales.inscritos], ['Con asignación', datos.totales.con_asignacion], ['Sin asignación', datos.totales.sin_asignacion]]} />}
    {datos?.inscripciones.total === 0 && <p>Sin inscripciones para estos filtros.</p>}
    <div className="grid gap-3 lg:grid-cols-2">{datos?.inscripciones.data.map(fila => <article key={fila.id} className="flex flex-col rounded-xl border bg-card">
      <header className="flex items-start gap-3 border-b bg-muted/35 p-4">
        <span className="panel-indicador__icono shrink-0"><GraduationCap aria-hidden="true" className="size-4" /></span>
        <div className="min-w-0 flex-1"><h3 className="break-words font-heading font-semibold">{fila.graduando}</h3>
          <p className="break-words text-sm text-muted-foreground">{fila.institucion}</p></div>
        {fila.cancelado_en && <EstadoOperativo tono="error">Evento cancelado</EstadoOperativo>}
      </header>
      <div className="grow space-y-3 p-4 text-sm">
        <dl className="grid gap-2 sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Evento</dt><dd>{fechaColombiana(fila.fecha)}{fila.sede && ' · ' + fila.sede}</dd></div>
          <div><dt className="text-muted-foreground">Ceremonia</dt><dd>{fila.ceremonia}{fila.hora_ceremonia && ' · ' + horaColombiana(fila.hora_ceremonia)}</dd></div>
        </dl>
        <div>
          <h4 className="font-medium">Vendedores asignados</h4>
          {!fila.vendedores?.length && <p className="text-muted-foreground">{fila.vendedores_de_ceremonia > 0
            ? 'Sin asignación individual. La ceremonia tiene ' + fila.vendedores_de_ceremonia + (fila.vendedores_de_ceremonia === 1 ? ' vendedor autorizado.' : ' vendedores autorizados.')
            : 'Sin vendedores asignados'}</p>}
          <ul className="divide-y">{fila.vendedores?.map(asignado => <li key={asignado.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
            <span className="break-words">{asignado.nombre}</span>
            {datos.editable && <Button variant="ghost" className="min-h-11" disabled={mutacion.isPending}
              aria-label={'Retirar asignación de ' + asignado.nombre}
              onClick={() => confirmar({ fila, vendedor: { id: asignado.id, name: asignado.nombre }, asignar: false })}>Retirar asignación</Button>}
          </li>)}</ul>
        </div>
      </div>
      {vendedor && datos.editable && !fila.vendedor_id && <footer className="border-t p-3">
        <Button variant="outline" className="min-h-11" disabled={mutacion.isPending || !vendedorElegido?.disponible || Boolean(fila.cancelado_en)}
          onClick={() => confirmar({ fila, vendedor: vendedorElegido, asignar: true })}>Asignar vendedor</Button>
      </footer>}
    </article>)}</div>
    {datos && <Paginador pagina={pagina} ultima={datos.inscripciones.last_page} total={datos.inscripciones.total} desde={datos.inscripciones.from} hasta={datos.inscripciones.to} cambiar={cambiar} />}
    {confirmacion && <ConfirmacionAccion peligro={!confirmacion.asignar} abierta cambiar={abierta => { if (!abierta) confirmar(null); }}
      titulo={confirmacion.asignar ? 'Confirmar asignación' : 'Confirmar retiro'}
      descripcion={confirmacion.asignar
        ? confirmacion.vendedor.name + ' atenderá a ' + confirmacion.fila.graduando + '. ' + contextoInscripcion(confirmacion.fila) + '.'
        : 'Se retirará la asignación de ' + confirmacion.vendedor.name + ' para ' + confirmacion.fila.graduando + '. '
          + contextoInscripcion(confirmacion.fila) + '. Las ventas anteriores se conservan.'}
      confirmar={() => mutacion.mutate({ registro_id: confirmacion.fila.id, vendedor_id: confirmacion.vendedor.id, asignar: confirmacion.asignar })} />}
  </section>;
}
