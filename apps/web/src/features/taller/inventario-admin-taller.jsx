import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes } from 'lucide-react';
import { z } from 'zod';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { ListaCustodias, TablaAdaptable, TablaIncidencias, TablaMovimientos, claseOpcion, esquemas, paginaDe, tiposMovimiento } from './inventario-taller';

const control = 'min-h-11 w-full rounded-md border bg-card px-3 text-base';
const primario = 'min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60';
const secundario = 'min-h-11 rounded-md border px-4 font-semibold disabled:opacity-60';

const n = z.number().int().nonnegative();
const ubicacionAdmin = z.object({
  id: n.positive(), nombre: z.string(), descripcion: z.string().nullable(), activa: z.boolean(), revision: n.positive(),
  concesiones: z.array(z.object({ id: n.positive(), cuenta_id: n.positive(), cuenta: z.string(), desde: z.string() })),
});
const esquemaUbicaciones = z.object({ generado_en: z.string(), data: z.array(ubicacionAdmin) });
const esquemaSupervision = esquemas.existencias.extend({
  custodias: z.array(esquemas.custodias.shape.data.element).optional(),
  incidencias: z.array(esquemas.incidencias.shape.data.element).optional(),
});

async function consultar(ruta, esquema, signal) {
  const respuesta = await solicitar(ruta, signal);
  return esquema.parse(await respuesta.json());
}

async function enviar(ruta, cuerpo) {
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  const respuesta = await solicitar(ruta, signal, cuerpo, ['nombre', 'descripcion', 'cuenta_id', 'ubicacion_id', 'revision', 'activa']);
  return respuesta.json();
}

function mensaje(error) {
  if (error instanceof ErrorSesion) {
    if (error.estado === 422 && error.mensajes && Object.keys(error.mensajes).length) return Object.values(error.mensajes).flat()[0];
    if (error.aviso) return error.aviso;
    if (error.estado === 403) return 'Tu cuenta no puede administrar Taller.';
    if (error.estado === 404) return 'Esa ubicación o autorización ya no está disponible.';
    if (error.estado === 409) return 'Otra persona cambió estos datos. Revisa y vuelve a intentar.';
  }
  return 'No se pudo completar la operación. Revisa la conexión y vuelve a intentar.';
}

function retirado(error) {
  return error instanceof ErrorSesion && [401, 403, 404, 419].includes(error.estado);
}

const consultaVigente = { retry: false, refetchOnWindowFocus: 'always', refetchOnReconnect: 'always' };

function useUbicaciones(actorId) {
  return useQuery({
    ...consultaVigente,
    queryKey: ['taller-admin', actorId, 'ubicaciones'],
    queryFn: ({ signal }) => consultar('/api/administracion/taller/ubicaciones', esquemaUbicaciones, signal),
  });
}

/** Ubicaciones que puede usar una cuenta Taller. Se concede una por una, con nombre propio. */
export function UbicacionesDeCuenta({ actorId, cuentaId, nombre, disponible }) {
  const cliente = useQueryClient();
  const ubicaciones = useUbicaciones(actorId);
  const [elegida, fijarElegida] = useState('');
  const [aviso, fijarAviso] = useState('');
  const [revocacion, fijarRevocacion] = useState(null);
  const base = useId();
  const refrescar = () => cliente.invalidateQueries({ queryKey: ['taller-admin', actorId, 'ubicaciones'] });
  const conceder = useMutation({
    mutationFn: () => enviar('/api/administracion/taller/ubicaciones/concesiones', { cuenta_id: cuentaId, ubicacion_id: Number(elegida) }),
    onSuccess: async resultado => { fijarAviso(resultado.resumen); fijarElegida(''); await refrescar(); },
    onError: error => fijarAviso(mensaje(error)),
  });
  const revocar = useMutation({
    mutationFn: id => enviar('/api/administracion/taller/ubicaciones/concesiones/' + id + '/revocacion', {}),
    onSuccess: async resultado => { fijarAviso(resultado.resumen); fijarRevocacion(null); await refrescar(); },
    onError: error => { fijarAviso(mensaje(error)); fijarRevocacion(null); },
  });
  const lista = retirado(ubicaciones.error) ? [] : ubicaciones.data?.data ?? [];
  const propias = lista.flatMap(item => item.concesiones.filter(c => c.cuenta_id === cuentaId).map(c => ({ ...c, ubicacion: item.nombre, activa: item.activa })));
  const libres = lista.filter(item => item.activa && !item.concesiones.some(c => c.cuenta_id === cuentaId));
  return <section className="grid gap-3" aria-labelledby={base + 'titulo'}>
    <h2 id={base + 'titulo'} className="font-heading text-xl font-semibold">Ubicaciones del inventario</h2>
    {ubicaciones.isPending && <p role="status">Consultando ubicaciones…</p>}
    {ubicaciones.isError && <p role="alert">{mensaje(ubicaciones.error)}</p>}
    {ubicaciones.data && lista.length === 0 && <p>Todavía no hay ubicaciones. Créalas en «Inventario de Taller».</p>}
    {ubicaciones.data && lista.length > 0 && propias.length === 0 && <p>{nombre} todavía no puede registrar movimientos en ninguna ubicación.</p>}
    {propias.length > 0 && <ul className="grid gap-2">{propias.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4">
      <div>
        <p className="font-semibold">{item.ubicacion}{!item.activa && ' · inactiva'}</p>
        <p className="text-sm text-muted-foreground">Con acceso desde {fechaColombiana(item.desde)}</p>
      </div>
      <button type="button" className={secundario} onClick={() => fijarRevocacion(item)}>Retirar acceso</button>
    </li>)}</ul>}
    {libres.length > 0 && <form className="flex flex-wrap items-end gap-3" onSubmit={evento => { evento.preventDefault(); if (elegida && disponible) { fijarAviso(''); conceder.mutate(); } }}>
      <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor={base + 'ubicacion'}>Dar acceso a
        <select id={base + 'ubicacion'} className={control} value={elegida} onChange={evento => fijarElegida(evento.target.value)}>
          <option value="">Elige una ubicación</option>
          {libres.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </label>
      <button type="submit" className={primario} disabled={!elegida || !disponible || conceder.isPending}>{conceder.isPending ? 'Concediendo…' : 'Conceder ubicación'}</button>
    </form>}
    {aviso && <p role="status">{aviso}</p>}
    <ConfirmacionAccion abierta={revocacion !== null} cambiar={abierta => { if (!abierta) fijarRevocacion(null); }} titulo="Retirar acceso a la ubicación" accion="Retirar acceso"
      descripcion={revocacion ? `${nombre} dejará de ver y registrar movimientos en ${revocacion.ubicacion}. Lo registrado antes se conserva.` : ''}
      confirmar={() => revocacion && revocar.mutate(revocacion.id)} />
  </section>;
}

function GestionUbicaciones({ actorId }) {
  const cliente = useQueryClient();
  const ubicaciones = useUbicaciones(actorId);
  const [nombre, fijarNombre] = useState('');
  const [descripcion, fijarDescripcion] = useState('');
  const [error, fijarError] = useState('');
  const [aviso, fijarAviso] = useState('');
  const [inactivar, fijarInactivar] = useState(null);
  const base = useId();
  const refrescar = () => cliente.invalidateQueries({ queryKey: ['taller-admin', actorId] });
  const crear = useMutation({
    mutationFn: () => enviar('/api/administracion/taller/ubicaciones', { nombre: nombre.trim(), descripcion: descripcion.trim() || null }),
    onSuccess: async resultado => { fijarAviso(resultado.resumen); fijarNombre(''); fijarDescripcion(''); await refrescar(); },
    onError: falla => fijarError(mensaje(falla)),
  });
  const editar = useMutation({
    mutationFn: ({ fila, activa }) => enviar('/api/administracion/taller/ubicaciones/' + fila.id, { revision: fila.revision, activa }),
    onSuccess: async resultado => { fijarAviso(resultado.resumen); fijarInactivar(null); await refrescar(); },
    onError: falla => { fijarAviso(mensaje(falla)); fijarInactivar(null); },
  });
  const lista = retirado(ubicaciones.error) ? [] : ubicaciones.data?.data ?? [];
  return <section className="grid gap-3" aria-labelledby={base + 'titulo'}>
    <h2 id={base + 'titulo'} className="font-heading text-xl font-semibold">Ubicaciones</h2>
    {ubicaciones.isPending && <p role="status">Consultando ubicaciones…</p>}
    {ubicaciones.isError && <p role="alert">{mensaje(ubicaciones.error)}</p>}
    {ubicaciones.data && lista.length === 0 && <p className="rounded-xl border bg-card p-4">Todavía no hay ubicaciones. Crea la primera para que Taller registre su inventario.</p>}
    {lista.length > 0 && <TablaAdaptable etiqueta="Ubicaciones del inventario" columnas={[['Ubicación'], ['Estado'], ['Cuentas con acceso'], ['']]}
      filas={lista.map(fila => ({ ...fila, clave: fila.id }))}
      presentar={fila => [
        <div key="n"><strong className="block">{fila.nombre}</strong>{fila.descripcion && <span className="block text-sm text-muted-foreground">{fila.descripcion}</span>}</div>,
        <EstadoOperativo key="e" tono={fila.activa ? 'exito' : 'neutro'} continuo>{fila.activa ? 'Activa' : 'Inactiva'}</EstadoOperativo>,
        fila.concesiones.length ? fila.concesiones.map(c => c.cuenta).join(', ') : 'Ninguna',
        <button key="b" type="button" className={secundario} disabled={editar.isPending} aria-label={(fila.activa ? 'Inactivar ' : 'Activar ') + fila.nombre}
          onClick={() => fila.activa ? fijarInactivar(fila) : editar.mutate({ fila, activa: true })}>{fila.activa ? 'Inactivar' : 'Activar'}</button>,
      ]} />}
    <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2" noValidate onSubmit={evento => {
      evento.preventDefault();
      fijarAviso('');
      if (!nombre.trim()) { fijarError('Escribe el nombre de la ubicación.'); return; }
      fijarError('');
      crear.mutate();
    }}>
      <h3 className="font-semibold sm:col-span-2">Crear una ubicación</h3>
      <label className="grid gap-1 text-sm font-semibold" htmlFor={base + 'nombre'}>Nombre
        <input id={base + 'nombre'} className={control} maxLength={80} value={nombre} autoComplete="off" aria-invalid={Boolean(error)} aria-describedby={error ? base + 'nombre-error' : undefined}
          onChange={evento => { fijarNombre(evento.target.value); fijarError(''); }} />
        {error && <span id={base + 'nombre-error'} className="font-semibold text-error">{error}</span>}
      </label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor={base + 'descripcion'}>Descripción (opcional)
        <input id={base + 'descripcion'} className={control} maxLength={160} value={descripcion} autoComplete="off" onChange={evento => fijarDescripcion(evento.target.value)} />
      </label>
      <button type="submit" className={primario + ' justify-self-start'} disabled={crear.isPending}>{crear.isPending ? 'Creando…' : 'Crear ubicación'}</button>
    </form>
    <p className="text-sm text-muted-foreground">Para que una cuenta Taller registre movimientos, dale acceso a la ubicación en «Acceso de Taller».</p>
    {aviso && <p role="status">{aviso}</p>}
    <ConfirmacionAccion abierta={inactivar !== null} cambiar={abierta => { if (!abierta) fijarInactivar(null); }} titulo="Inactivar ubicación" accion="Inactivar"
      descripcion={inactivar ? `${inactivar.nombre} dejará de admitir movimientos nuevos. Sus existencias e historial se conservan.` : ''}
      confirmar={() => inactivar && editar.mutate({ fila: inactivar, activa: false })} />
  </section>;
}

function SupervisionExistencias({ actorId, ubicaciones }) {
  const [ubicacion, fijarUbicacion] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const elegida = ubicacion || String(ubicaciones[0]?.id ?? '');
  const consulta = useQuery({
    ...consultaVigente,
    queryKey: ['taller-admin', actorId, 'existencias', elegida, pagina],
    enabled: Boolean(elegida),
    queryFn: ({ signal }) => consultar('/api/administracion/taller/inventario/existencias?ubicacion=' + elegida + '&page=' + pagina, esquemaSupervision, signal),
  });
  const datos = retirado(consulta.error) ? undefined : consulta.data;
  const rango = datos ? paginaDe(datos.meta) : null;
  return <section className="grid gap-3" aria-labelledby="titulo-supervision-existencias">
    <h2 id="titulo-supervision-existencias" className="font-heading text-xl font-semibold">Existencias</h2>
    {ubicaciones.length > 1 && <label className="grid max-w-sm gap-1 text-sm font-semibold" htmlFor="ubicacion-supervision">Ubicación
      <select id="ubicacion-supervision" className={control} value={elegida} onChange={evento => { fijarUbicacion(evento.target.value); fijarPagina(1); }}>
        {ubicaciones.map(item => <option key={item.id} value={item.id}>{item.nombre}{item.activa ? '' : ' (inactiva)'}</option>)}
      </select>
    </label>}
    {consulta.isPending && elegida && <p role="status">Consultando…</p>}
    {consulta.isError && <p role="alert">{mensaje(consulta.error)}</p>}
    {datos && datos.data.length > 0 && <TablaAdaptable etiqueta={'Existencias en ' + (datos.ubicacion?.nombre ?? '')}
      columnas={[['Artículo'], ['Aptas', true], ['Apartadas para ceremonias', true], ['Disponibles', true], ['Prestadas', true], ['Dañadas', true], ['Por inspeccionar', true]]}
      filas={datos.data.map(fila => ({ ...fila, clave: fila.articulo_id }))}
      presentar={fila => [
        <div key="a"><strong className="block">{fila.articulo}</strong>{!fila.contada && fila.admite_inventario && <EstadoOperativo tono="aviso" continuo>Sin conteo inicial</EstadoOperativo>}</div>,
        ...['aptas', 'apartadas', 'disponibles', 'prestadas', 'danadas', 'por_inspeccionar'].map(campo => fila.contada ? fila[campo] : '—'),
      ]} />}
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={rango.desde} hasta={rango.hasta}
      ocupado={consulta.isFetching} etiqueta="Páginas de existencias" cambiar={fijarPagina} />}
    {datos?.custodias?.length > 0 && <>
      <h3 className="font-heading text-lg font-semibold">Prestadas, pendientes de devolución</h3>
      <ListaCustodias actorId={actorId} custodias={datos.custodias} soloLectura />
    </>}
    {datos?.incidencias?.length > 0 && <>
      <h3 className="font-heading text-lg font-semibold">Incidencias</h3>
      <TablaIncidencias filas={datos.incidencias} />
    </>}
  </section>;
}

function SupervisionMovimientos({ actorId }) {
  const [tipo, fijarTipo] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const consulta = useQuery({
    ...consultaVigente,
    queryKey: ['taller-admin', actorId, 'movimientos', tipo, pagina],
    queryFn: ({ signal }) => consultar('/api/administracion/taller/inventario/movimientos?page=' + pagina + (tipo ? '&tipo=' + tipo : ''), esquemas.movimientos, signal),
  });
  const datos = retirado(consulta.error) ? undefined : consulta.data;
  const rango = datos ? paginaDe(datos.meta) : null;
  return <section className="grid gap-3" aria-labelledby="titulo-supervision-movimientos">
    <h2 id="titulo-supervision-movimientos" className="font-heading text-xl font-semibold">Movimientos</h2>
    <label className="grid max-w-sm gap-1 text-sm font-semibold" htmlFor="tipo-supervision">Movimiento
      <select id="tipo-supervision" className={control} value={tipo} onChange={evento => { fijarTipo(evento.target.value); fijarPagina(1); }}>
        <option value="">Todos</option>
        {Object.entries(tiposMovimiento).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
      </select>
    </label>
    {consulta.isPending && <p role="status">Consultando…</p>}
    {consulta.isError && <p role="alert">{mensaje(consulta.error)}</p>}
    {datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4">No hay movimientos con esos datos.</p>}
    {datos && datos.data.length > 0 && <TablaMovimientos filas={datos.data} />}
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={rango.desde} hasta={rango.hasta}
      ocupado={consulta.isFetching} etiqueta="Páginas de movimientos" cambiar={fijarPagina} />}
  </section>;
}

export default function InventarioAdminTaller({ actorId }) {
  const [vista, fijarVista] = useState('ubicaciones');
  const ubicaciones = useUbicaciones(actorId);
  const lista = retirado(ubicaciones.error) ? [] : ubicaciones.data?.data ?? [];
  return <section className="space-y-4">
    <EncabezadoOperativo nivel={1} titulo="Inventario de Taller" icono={Boxes} ayuda={<AyudaModulo id={vista === 'ubicaciones' ? 'ubicaciones-admin-taller' : 'inventario-admin-taller'} />}
      descripcion="Crea las ubicaciones y supervisa existencias y movimientos. Los movimientos los registra Taller." />
    <nav aria-label="Secciones del inventario de Taller" className="flex flex-wrap gap-2">
      {[['ubicaciones', 'Ubicaciones'], ['existencias', 'Existencias'], ['movimientos', 'Movimientos']].map(([id, etiqueta]) =>
        <button key={id} type="button" className={claseOpcion} aria-pressed={vista === id} aria-current={vista === id ? 'page' : undefined} onClick={() => fijarVista(id)}>{etiqueta}</button>)}
    </nav>
    {vista === 'ubicaciones' && <GestionUbicaciones actorId={actorId} />}
    {vista === 'existencias' && (lista.length ? <SupervisionExistencias actorId={actorId} ubicaciones={lista} /> : <p className="rounded-xl border bg-card p-4">Todavía no hay ubicaciones.</p>)}
    {vista === 'movimientos' && <SupervisionMovimientos actorId={actorId} />}
    {vista !== 'ubicaciones' && <p className="text-sm text-muted-foreground">Esta pantalla solo consulta. No cambia existencias ni dinero.</p>}
  </section>;
}
