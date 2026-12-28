import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield } from 'lucide-react';
import { z } from 'zod';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { UbicacionesDeCuenta } from './inventario-admin-taller';

const cantidad = z.number().int().nonnegative();
const pagina = filas => z.object({
  indicar_busqueda: z.boolean().optional(),
  current_page: cantidad, last_page: cantidad, total: cantidad,
  from: cantidad.nullable().optional(), to: cantidad.nullable().optional(), data: z.array(filas),
});
const cuenta = z.object({ id: cantidad.positive(), nombre: z.string(), correo: z.string(), activa: z.boolean(), disponible: z.boolean() });
const ceremonia = z.object({
  id: cantidad.positive(), nombre: z.string(), fecha: z.string(), hora: z.string().nullable(),
  lugar: z.string().nullable(), lugar_evento: z.string().nullable(), sede: z.string().nullable(),
  institucion: z.string(), estado: z.string(),
});
const concesion = z.object({
  id: cantidad.positive(), nombre: z.string(), fecha: z.string(), institucion: z.string(), sede: z.string().nullable(),
  vigente: z.boolean(), vigente_desde: z.string(), revocada_en: z.string().nullable(),
  concedida_por: z.string(), revocada_por: z.string().nullable(),
});
const control = 'min-h-11 w-full rounded-md border bg-card px-3 text-base';

async function consultar(ruta, esquema, signal) {
  const respuesta = await solicitar(ruta, signal);
  return esquema.parse(await respuesta.json());
}

async function enviar(ruta, cuerpo) {
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  const respuesta = await solicitar(ruta, signal, cuerpo, ['cuenta_id', 'ceremonias']);
  return respuesta.json();
}

function mensaje(error) {
  if (error instanceof ErrorSesion) {
    if (error.aviso) return error.aviso;
    if (error.estado === 422) return 'Revisa la cuenta y las ceremonias seleccionadas.';
    if (error.estado === 403) return 'Tu cuenta no puede conceder acceso de Taller.';
    if (error.estado === 404) return 'Esa cuenta o autorización ya no está disponible.';
    if (error.estado === 409) return 'Esa autorización ya no está vigente.';
  }
  return 'No se pudo completar la operación. Revisa la conexión y vuelve a intentar.';
}

export default function ConcesionesTaller({ actorId }) {
  const cliente = useQueryClient();
  const [busquedaCuenta, fijarBusquedaCuenta] = useState('');
  const [cuentaId, fijarCuenta] = useState(null);
  const [busquedaCeremonia, fijarBusquedaCeremonia] = useState('');
  const [paginaCeremonia, fijarPaginaCeremonia] = useState(1);
  const [elegidas, fijarElegidas] = useState([]);
  const [aviso, fijarAviso] = useState('');
  const [revocacion, fijarRevocacion] = useState(null);
  const cuentas = useQuery({
    queryKey: ['taller-admin', actorId, 'cuentas', busquedaCuenta],
    enabled: busquedaCuenta.trim().length >= 2,
    retry: false,
    queryFn: ({ signal }) => consultar('/api/administracion/taller/cuentas?q=' + encodeURIComponent(busquedaCuenta.trim()), pagina(cuenta), signal),
  });
  const ceremonias = useQuery({
    queryKey: ['taller-admin', actorId, 'ceremonias', busquedaCeremonia, paginaCeremonia],
    enabled: busquedaCeremonia.trim().length >= 2,
    retry: false,
    queryFn: ({ signal }) => consultar('/api/administracion/taller/ceremonias?q=' + encodeURIComponent(busquedaCeremonia.trim()) + '&page=' + paginaCeremonia, pagina(ceremonia), signal),
  });
  const concesiones = useQuery({
    queryKey: ['taller-admin', actorId, 'concesiones', cuentaId],
    enabled: cuentaId !== null,
    retry: false,
    queryFn: ({ signal }) => consultar('/api/administracion/taller/concesiones?cuenta_id=' + cuentaId, pagina(concesion), signal),
  });
  const conceder = useMutation({
    mutationFn: () => enviar('/api/administracion/taller/concesiones', { cuenta_id: cuentaId, ceremonias: elegidas.map(item => item.id) }),
    onSuccess: async resultado => {
      const nuevas = resultado.concedidas?.length ?? 0;
      const previas = resultado.ya_autorizadas?.length ?? 0;
      fijarAviso(nuevas && previas ? `Se concedieron ${nuevas}. ${previas} ya estaban autorizadas.`
        : nuevas ? (nuevas === 1 ? 'Se concedió 1 ceremonia.' : `Se concedieron ${nuevas} ceremonias.`)
          : 'Esas ceremonias ya estaban autorizadas.');
      fijarElegidas([]);
      await cliente.invalidateQueries({ queryKey: ['taller-admin', actorId, 'concesiones', cuentaId] });
    },
  });
  const revocar = useMutation({
    mutationFn: id => enviar('/api/administracion/taller/concesiones/' + id + '/revocacion', {}),
    onSuccess: async () => {
      fijarAviso('Se retiró la autorización. La cuenta ya no verá esa ceremonia.');
      fijarRevocacion(null);
      await cliente.invalidateQueries({ queryKey: ['taller-admin', actorId, 'concesiones', cuentaId] });
    },
  });
  const cuentaElegida = cuentas.data?.data.find(item => item.id === cuentaId) ?? null;

  return <section className="space-y-4">
    <EncabezadoOperativo nivel={1} titulo="Acceso de Taller" icono={Shield} ayuda={<AyudaModulo id="concesiones-taller" />}
      descripcion="Concede ceremonias y ubicaciones del inventario a una cuenta Taller. La autorización no abre ventas ni otras ceremonias." />
    <form className="flex flex-wrap items-end gap-3" onSubmit={evento => {
      evento.preventDefault();
      fijarBusquedaCuenta(String(new FormData(evento.currentTarget).get('cuenta') ?? ''));
      fijarCuenta(null);
      fijarElegidas([]);
      fijarAviso('');
    }}>
      <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-cuenta-taller">Cuenta Taller
        <input id="buscar-cuenta-taller" name="cuenta" className={control} autoComplete="off" placeholder="Nombre o correo" />
      </label>
      <button type="submit" className="min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground">Buscar cuenta</button>
    </form>
    {busquedaCuenta.trim().length === 0 && <p className="rounded-xl border bg-card p-4">Busca la cuenta por nombre o correo, con al menos dos letras, para ver y cambiar sus autorizaciones.</p>}
    {busquedaCuenta.trim().length > 0 && busquedaCuenta.trim().length < 2 && <p>Escribe al menos dos letras.</p>}
    {cuentas.isPending && busquedaCuenta.trim().length >= 2 && <p role="status">Buscando cuentas…</p>}
    {cuentas.isError && <p role="alert">{mensaje(cuentas.error)}</p>}
    {cuentas.data?.total === 0 && <p>No hay cuentas Taller con esos datos.</p>}
    <ul className="grid gap-2">{cuentas.data?.data.map(item => <li key={item.id}>
      <button type="button" aria-pressed={item.id === cuentaId} className="min-h-11 w-full rounded-xl border bg-card p-4 text-left"
        onClick={() => { fijarCuenta(item.id); fijarElegidas([]); fijarAviso(''); }}>
        <span className="block font-semibold">{item.nombre}</span>
        <span className="block break-all text-sm text-muted-foreground">{item.correo}</span>
        {!item.disponible && <EstadoOperativo tono="error" continuo>Suspendida</EstadoOperativo>}
      </button>
    </li>)}</ul>

    {cuentaId && <>
      <h2 className="font-heading text-xl font-semibold">Ceremonias autorizadas</h2>
      {concesiones.isPending && <p role="status">Consultando autorizaciones…</p>}
      {concesiones.isError && <p role="alert">{mensaje(concesiones.error)}</p>}
      {concesiones.data?.total === 0 && <p>Esta cuenta todavía no tiene ceremonias autorizadas.</p>}
      <ul className="grid gap-2">{concesiones.data?.data.map(item => <li key={item.id} className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold">{item.nombre}</p>
            <p className="text-sm text-muted-foreground">{item.institucion} · {fechaColombiana(String(item.fecha).slice(0, 10))}{item.sede ? ` · ${item.sede}` : ''}</p>
            <p className="text-sm">Vigente desde {fechaColombiana(item.vigente_desde)} Concedida por {item.concedida_por}.</p>
            {item.revocada_en && <p className="text-sm">Retirada {fechaColombiana(item.revocada_en)} por {item.revocada_por}.</p>}
          </div>
          <EstadoOperativo tono={item.vigente ? 'exito' : 'neutro'} continuo>{item.vigente ? 'Vigente' : 'Retirada'}</EstadoOperativo>
        </div>
        {item.vigente && <button type="button" className="mt-3 min-h-11 rounded-md border px-4 font-semibold" onClick={() => fijarRevocacion(item)}>Retirar autorización</button>}
      </li>)}</ul>

      <h2 className="font-heading text-xl font-semibold">Conceder ceremonias</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={evento => {
        evento.preventDefault();
        fijarBusquedaCeremonia(String(new FormData(evento.currentTarget).get('ceremonia') ?? ''));
        fijarPaginaCeremonia(1);
      }}>
        <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-ceremonia-taller">Institución o ceremonia
          <input id="buscar-ceremonia-taller" name="ceremonia" className={control} autoComplete="off" />
        </label>
        <button type="submit" className="min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground">Buscar ceremonia</button>
      </form>
      {ceremonias.isPending && busquedaCeremonia.trim().length >= 2 && <p role="status">Buscando ceremonias…</p>}
      {ceremonias.isError && <p role="alert">{mensaje(ceremonias.error)}</p>}
      {ceremonias.data?.total === 0 && <p>No hay ceremonias con esos datos.</p>}
      <ul className="grid gap-2">{ceremonias.data?.data.map(item => {
        const marcada = elegidas.some(elegida => elegida.id === item.id);
        return <li key={item.id}>
          <label className="flex min-h-11 items-start gap-3 rounded-xl border bg-card p-4">
            <input className="mt-1 size-5" type="checkbox" checked={marcada} onChange={() => fijarElegidas(actual => marcada ? actual.filter(elegida => elegida.id !== item.id) : [...actual, item])} />
            <span>
              <span className="block font-semibold">{item.nombre}</span>
              <span className="block text-sm text-muted-foreground">{item.institucion} · {fechaColombiana(String(item.fecha).slice(0, 10))}{item.sede ? ` · ${item.sede}` : ''}{item.lugar ? ` · ${item.lugar}` : ''}</span>
            </span>
          </label>
        </li>;
      })}</ul>
      {ceremonias.data && <Paginador pagina={ceremonias.data.current_page} ultima={ceremonias.data.last_page} total={ceremonias.data.total}
        desde={ceremonias.data.from} hasta={ceremonias.data.to} etiqueta="Páginas de ceremonias" cambiar={fijarPaginaCeremonia} />}
      {elegidas.length > 0 && <p>{elegidas.length === 1 ? '1 ceremonia seleccionada' : `${elegidas.length} ceremonias seleccionadas`}: {elegidas.map(item => item.nombre).join(', ')}</p>}
      <button type="button" className="min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
        disabled={!cuentaElegida?.disponible || elegidas.length === 0 || conceder.isPending}
        onClick={() => { fijarAviso(''); conceder.mutate(); }}>
        {conceder.isPending ? 'Concediendo…' : 'Conceder seleccionadas'}
      </button>
      {!cuentaElegida?.disponible && <p>Reactiva la cuenta antes de conceder acceso.</p>}
      <UbicacionesDeCuenta actorId={actorId} cuentaId={cuentaId} nombre={cuentaElegida?.nombre ?? 'Esta cuenta'} disponible={Boolean(cuentaElegida?.disponible)} />
    </>}
    {(aviso || conceder.isError || revocar.isError) && <p role="status">{aviso || mensaje(conceder.error || revocar.error)}</p>}
    <ConfirmacionAccion abierta={revocacion !== null} cambiar={abierta => { if (!abierta) fijarRevocacion(null); }}
      titulo="Retirar autorización" accion="Retirar autorización"
      descripcion={revocacion ? `${revocacion.nombre} dejará de verse en Taller para esta cuenta.` : ''}
      confirmar={() => revocacion && revocar.mutate(revocacion.id)} />
  </section>;
}
