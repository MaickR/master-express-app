import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { avisar as mostrar } from '@/shared/utils/avisar';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { escribirDocumento, tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';

const RUTA = '/api/comercial/asignaciones';

const motivos = {
  alta_provisional: 'Alta con documento',
  sin_identificacion: 'Sin documento suficiente',
  fuera_ambito: 'Ya existe con otro vendedor o ceremonia',
  otro_tipo: 'El número ya existe con otro tipo de documento',
};

export function AsignacionPorCeremonia({ actorId, filtros }) {
  const [pagina, cambiarPagina] = useState(1);
  const [marcados, marcar] = useState({});
  const [confirmacion, confirmar] = useState(null);
  const [aviso, avisar] = useState('');
  const cache = useQueryClient();
  const filtrosClave = JSON.stringify([filtros.institucion_id, filtros.evento_id, filtros.ceremonia_id, filtros.programacion]);
  useEffect(() => { cambiarPagina(1); }, [filtrosClave]);
  const consulta = useQuery({
    queryKey: ['asignaciones-ceremonia', actorId, filtrosClave, pagina],
    queryFn: async ({ signal }) => (await solicitar(RUTA + '/ceremonias?' + new URLSearchParams({
      ...(filtros.institucion_id && { institucion_id: filtros.institucion_id }),
      ...(filtros.evento_id && { evento_id: filtros.evento_id }),
      ...(filtros.ceremonia_id && { ceremonia_id: filtros.ceremonia_id }),
      ...(filtros.programacion && { programacion: filtros.programacion }),
      page: pagina,
    }), signal)).json(),
    enabled: Boolean(filtros.institucion_id || filtros.evento_id || filtros.ceremonia_id),
    retry: false, gcTime: 0,
  });
  const revisiones = useQuery({
    queryKey: ['revisiones-identidad', actorId],
    queryFn: async ({ signal }) => (await solicitar(RUTA + '/revisiones?estado=pendiente', signal)).json(),
    retry: false, gcTime: 0,
  });
  const mutacion = useMutation({
    networkMode: 'always', retry: false,
    mutationFn: async ({ ruta, cuerpo }) => {
      const signal = AbortSignal.timeout(16000);
      await solicitar('/sanctum/csrf-cookie', signal);
      await solicitar(ruta, signal, cuerpo);
    },
    onSuccess: () => {
      avisar('');
      confirmar(null);
      mostrar.exito('El cambio quedó guardado.', 'El vendedor ya lo ve en su panel.');
      return Promise.all([
        cache.invalidateQueries({ queryKey: ['asignaciones-ceremonia', actorId] }),
        cache.invalidateQueries({ queryKey: ['asignaciones', actorId] }),
        cache.invalidateQueries({ queryKey: ['revisiones-identidad', actorId] }),
      ]);
    },
    onError: error => avisar(error instanceof ErrorSesion && error.aviso ? error.aviso : 'El cambio no se confirmó. Actualiza la consulta.'),
  });
  const datos = consulta.data;
  const contexto = Boolean(filtros.institucion_id || filtros.evento_id || filtros.ceremonia_id);

  function alternar(ceremonia, vendedor, activo) {
    marcar(actual => {
      const lista = new Set(actual[ceremonia] ?? []);
      if (activo) lista.add(vendedor); else lista.delete(vendedor);
      return { ...actual, [ceremonia]: [...lista] };
    });
  }

  return <section className="space-y-3">
    <h3 className="font-semibold">Asignación por ceremonia</h3>
    {!contexto && <p className="text-sm text-muted-foreground">Selecciona una institución o un evento para autorizar vendedores sobre una ceremonia.</p>}
    {consulta.isError && <p role="alert">No se pudo consultar las ceremonias. <Button variant="outline" className="min-h-11" onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {consulta.isPending && contexto && <p role="status">Consultando ceremonias…</p>}
    {aviso && <p role="alert">{aviso}</p>}
    <div className="grid gap-3 lg:grid-cols-2">{datos?.ceremonias.data.map(ceremonia => {
      const elegidos = marcados[ceremonia.id] ?? [];
      const asignados = new Set(ceremonia.vendedores.map(vendedor => String(vendedor.id)));
      const disponibles = (datos.elegibles ?? []).filter(vendedor => vendedor.disponible && !asignados.has(String(vendedor.id)));
      return <article key={ceremonia.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <header className="flex items-start gap-3">
          <span className="panel-indicador__icono shrink-0"><CalendarDays aria-hidden="true" className="size-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm text-muted-foreground">{ceremonia.institucion}</p>
            <h4 className="break-words font-heading font-semibold">{ceremonia.nombre}</h4>
          </div>
          <EstadoOperativo tono={ceremonia.estado === 'cancelado' ? 'error' : 'exito'}>{ceremonia.estado === 'cancelado' ? 'Cancelada' : 'Disponible'}</EstadoOperativo>
        </header>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Fecha y hora</dt><dd>{fechaColombiana(ceremonia.fecha)}{ceremonia.hora && ' · ' + horaColombiana(ceremonia.hora)}</dd></div>
          <div><dt className="text-muted-foreground">Lugar</dt><dd className="break-words">{ceremonia.lugar || 'Por definir'}{ceremonia.sede && ' · ' + ceremonia.sede}</dd></div>
          <div><dt className="text-muted-foreground">Inscripciones</dt><dd className="tabular-nums">{ceremonia.inscripciones}</dd></div>
        </dl>
        <div>
          <h5 className="font-medium">Vendedores autorizados</h5>
          {!ceremonia.vendedores.length && <p className="text-sm text-muted-foreground">Sin autorización de ceremonia</p>}
          <ul className="divide-y">{ceremonia.vendedores.map(vendedor => <li key={vendedor.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
            <span className="break-words">{vendedor.nombre}{vendedor.individuales > 0 && <span className="text-sm text-muted-foreground"> · {vendedor.individuales} individual{vendedor.individuales === 1 ? '' : 'es'}</span>}</span>
            <Button variant="ghost" className="min-h-11" disabled={mutacion.isPending} onClick={() => confirmar({
              titulo: 'Retirar autorización de ceremonia', peligro: true,
              descripcion: vendedor.individuales > 0
                ? 'Se retira la autorización de ' + vendedor.nombre + ' sobre ' + ceremonia.nombre + '. Conserva ' + vendedor.individuales + (vendedor.individuales === 1 ? ' asignación individual' : ' asignaciones individuales') + ' en esta ceremonia. Las ventas anteriores se conservan.'
                : 'Se retira la autorización de ' + vendedor.nombre + ' sobre ' + ceremonia.nombre + '. Dejará de ver las inscripciones de esta ceremonia. Las ventas anteriores se conservan.',
              cuerpo: { ceremonia_id: ceremonia.id, cambios: [{ vendedor_id: vendedor.id, asignar: false }] },
            })}>Retirar de la ceremonia</Button>
          </li>)}</ul>
        </div>
        {ceremonia.estado !== 'cancelado' && disponibles.length > 0 && <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Vendedores elegibles</legend>
          {disponibles.map(vendedor => <label key={vendedor.id} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={elegidos.includes(String(vendedor.id))}
              onChange={evento => alternar(ceremonia.id, String(vendedor.id), evento.target.checked)} />
            <span className="break-words">{vendedor.name}</span>
          </label>)}
          <Button type="button" variant="outline" className="min-h-11" disabled={mutacion.isPending || elegidos.length === 0}
            onClick={() => confirmar({
              titulo: 'Confirmar asignación por ceremonia',
              descripcion: 'Se autoriza a ' + elegidos.length + (elegidos.length === 1 ? ' vendedor' : ' vendedores') + ' sobre ' + ceremonia.nombre
                + ' (' + ceremonia.inscripciones + ' inscripciones). Las incorporaciones posteriores entran en su ámbito. No se crean asignaciones individuales, ventas ni permisos de administración.',
              cuerpo: { ceremonia_id: ceremonia.id, cambios: elegidos.map(id => ({ vendedor_id: Number(id), asignar: true })) },
              limpiar: ceremonia.id,
            })}>Asignar a la ceremonia</Button>
        </fieldset>}
      </article>;
    })}</div>
    {datos?.ceremonias.total === 0 && <p>No hay ceremonias para estos filtros.</p>}
    {datos && <Paginador pagina={pagina} ultima={datos.ceremonias.last_page} total={datos.ceremonias.total} desde={datos.ceremonias.from} hasta={datos.ceremonias.to} cambiar={cambiarPagina} />}
    <RevisionesPendientes revisiones={revisiones} ocupado={mutacion.isPending} resolver={(ruta, cuerpo) => mutacion.mutate({ ruta, cuerpo })} />
    {confirmacion && <ConfirmacionAccion peligro={confirmacion.peligro} abierta cambiar={abierta => { if (!abierta) confirmar(null); }} titulo={confirmacion.titulo} descripcion={confirmacion.descripcion}
      confirmar={() => {
        if (confirmacion.limpiar) marcar(actual => ({ ...actual, [confirmacion.limpiar]: [] }));
        mutacion.mutate({ ruta: RUTA + '/ceremonias', cuerpo: confirmacion.cuerpo });
      }} />}
  </section>;
}

function RevisionesPendientes({ revisiones, ocupado, resolver }) {
  const [documentos, editar] = useState({});
  const filas = revisiones.data?.data ?? [];
  return <section className="space-y-3 rounded-xl border bg-card p-4">
    <h3 className="font-semibold">Revisiones de identidad</h3>
    {revisiones.isError && <p role="alert">No se pudieron consultar las revisiones. <Button variant="outline" className="min-h-11" onClick={() => revisiones.refetch()}>Reintentar</Button></p>}
    {revisiones.isPending && <p role="status">Consultando revisiones…</p>}
    {revisiones.isSuccess && filas.length === 0 && <p className="text-sm text-muted-foreground">No hay revisiones pendientes.</p>}
    <ul className="space-y-3">{filas.map(fila => {
      const documento = documentos[fila.id] ?? { tipo_documento: 'CC', numero_documento: '' };
      return <li key={fila.id} className="space-y-2 rounded-lg border p-3">
        <div className="flex items-start justify-between gap-2">
          <strong className="min-w-0 break-words">{fila.nombres} {fila.apellidos}</strong>
          <EstadoOperativo tono="aviso">{motivos[fila.motivo] ?? fila.motivo}</EstadoOperativo>
        </div>
        <p className="break-words text-sm text-muted-foreground">{fila.institucion} · {fila.ceremonia} · {fila.vendedor}</p>
        <p className="text-sm">{fila.tipo_documento && fila.numero_documento ? fila.tipo_documento + ' ' + fila.numero_documento : 'Sin documento'}{fila.correo && ' · ' + fila.correo}</p>
        {fila.coincidente_id && <p className="break-words text-sm">Identidad existente: {fila.coincidente_nombre} · {fila.coincidente_tipo} {fila.coincidente_documento}</p>}
        {!fila.numero_documento && fila.registro_id && <div className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">Tipo
            <select className="campo-base" value={documento.tipo_documento}
              onChange={evento => editar(actual => ({ ...actual, [fila.id]: { ...documento, tipo_documento: evento.target.value } }))}>
              {tiposDocumentoIdentidad.map(tipo => <option key={tipo.codigo} value={tipo.codigo}>{tipo.nombre}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Número
            <Input value={documento.numero_documento} placeholder="Escribe el número" inputMode={documento.tipo_documento === 'PA' ? 'text' : 'numeric'} maxLength={30} className="min-h-11"
              onChange={evento => editar(actual => ({ ...actual, [fila.id]: { ...documento, numero_documento: escribirDocumento(documento.tipo_documento, evento.target.value) } }))} />
          </label>
        </div>}
        <div className="acciones">
          {fila.registro_id && <Button className="min-h-11" disabled={ocupado} onClick={() => resolver(RUTA + '/revisiones/' + fila.id, {
            accion: 'confirmar',
            ...(!fila.numero_documento && documento.numero_documento ? documento : {}),
          })}>Confirmar identidad</Button>}
          {fila.coincidente_id && <Button variant="outline" className="min-h-11" disabled={ocupado}
            onClick={() => resolver(RUTA + '/revisiones/' + fila.id, { accion: 'corresponder', graduando_id: fila.coincidente_id })}>
            Registrar correspondencia
          </Button>}
        </div>
      </li>;
    })}</ul>
  </section>;
}
