import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ArrowLeft, Factory } from 'lucide-react';
import { EncabezadoOperativo, EncabezadoTarjeta } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { conteosProduccion, prendasTaller, trabajoTaller } from './cliente-taller';
import { filtrosConCantidad } from './filtros-produccion';
import { CifrasPrendas, comoSale } from './piezas-taller';
import { AvisosTrabajo, SituacionTrabajo } from './produccion-taller';
import { buttonVariants } from '@/shared/ui/button';
import { SelectorVistas } from '@/shared/components/selector-vistas';

const responsableDe = trabajo => trabajo.responsable ? `Se encarga ${trabajo.responsable}` : 'Nadie se encarga todavía';
const plazoDe = trabajo => trabajo.plazo ? `Para el ${fechaColombiana(trabajo.plazo)}` : trabajo.de_bodega ? 'Sin fecha propia' : 'Falta la fecha para terminar';

function cantidades(trabajo) {
  const { por_hacer, en_elaboracion, listas, confirmadas } = trabajo.saldos;
  if (trabajo.de_bodega) return `Se ${trabajo.cancelada ? 'necesitaban' : 'necesitan'} ${confirmadas}. ${comoSale(trabajo)}`;
  return trabajo.cancelada ? `${listas} de ${confirmadas} terminadas · ${por_hacer + en_elaboracion} sin terminar al cancelar`
    : `${listas} de ${confirmadas} terminadas · ${en_elaboracion} empezadas · ${por_hacer} sin empezar`;
}

const control = 'campo-base bg-card';
const esquema = z.object({
  generado_en: z.string(), current_page: z.number(), last_page: z.number(), total: z.number(),
  from: z.number().nullable(), to: z.number().nullable(), data: z.array(trabajoTaller), conteos: conteosProduccion, prendas: prendasTaller,
});

function consultar(actorId, filtros) {
  return {
    queryKey: ['taller-admin', actorId, 'produccion', filtros],
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    queryFn: async ({ signal }) => {
      const parametros = new URLSearchParams();
      for (const [clave, valor] of Object.entries(filtros)) if (valor) parametros.set(clave, valor);
      const respuesta = await solicitar('/api/administracion/taller/produccion' + (parametros.size ? '?' + parametros : ''), signal);
      return esquema.parse(await respuesta.json());
    },
  };
}

export default function SupervisionTaller({ actorId }) {
  const [filtros, fijarFiltros] = useState({ q: '', vista: '', page: '1' });
  const [trabajoId, fijarTrabajo] = useState(null);
  const consulta = useQuery(consultar(actorId, filtros));
  const retiro = consulta.error instanceof ErrorSesion && [401, 403, 404, 419].includes(consulta.error.estado);
  const listado = retiro ? undefined : consulta.data;
  const opciones = filtrosConCantidad(listado?.conteos);
  const detalle = useQuery({
    queryKey: ['taller-admin', actorId, 'produccion', trabajoId],
    enabled: Boolean(trabajoId),
    retry: false,
    queryFn: async ({ signal }) => {
      const respuesta = await solicitar('/api/administracion/taller/produccion/' + trabajoId, signal);
      return z.object({ data: trabajoTaller }).parse(await respuesta.json());
    },
  });
  if (trabajoId) {
    const detalleRetirado = detalle.error instanceof ErrorSesion && [401, 403, 404, 419].includes(detalle.error.estado);
    const trabajo = detalleRetirado ? undefined : detalle.data?.data;
    return <section className="space-y-4">
      <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={() => fijarTrabajo(null)}><ArrowLeft aria-hidden="true" />Volver al listado</button>
      <EncabezadoOperativo nivel={1} titulo={trabajo ? [trabajo.articulo, trabajo.variante].filter(Boolean).join(' ') : 'Trabajo'} icono={Factory}
        descripcion="La supervisión no cambia cantidades ni dinero." />
      {detalle.isPending && <p role="status">Consultando…</p>}
      {detalleRetirado && <p role="alert">Esa información ya no está en tu autorización.</p>}
      {trabajo && <article className="space-y-2 rounded-xl border bg-card p-4">
        <EncabezadoTarjeta estado={<SituacionTrabajo trabajo={trabajo} />}><p className="font-semibold">{trabajo.institucion} · {trabajo.ceremonia}</p>
          {trabajo.articulo && <p className="text-muted-foreground">{trabajo.finalidad}</p>}</EncabezadoTarjeta>
        <p>Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)} · {plazoDe(trabajo)} · {responsableDe(trabajo)}</p>
        <p>{cantidades(trabajo)}</p>
        <p>{trabajo.estimacion.texto}</p>
        {trabajo.cambios.map(cambio => <p key={cambio.que}>Cambió: {cambio.que}</p>)}
        {trabajo.avisos.map(aviso => <p key={aviso.id}>Falta material: {aviso.texto}</p>)}
        <AvisosTrabajo trabajo={trabajo} />
      </article>}
    </section>;
  }
  return <section className="space-y-4">
    <EncabezadoOperativo nivel={1} titulo="Producción de Taller" icono={Factory} ayuda={<AyudaModulo id="produccion-taller" />}
      descripcion="Ves el mismo avance que Taller. Esta pantalla no cambia cantidades ni dinero." />
    <form className="panel-busqueda" onSubmit={evento => { evento.preventDefault(); fijarFiltros({ ...filtros, q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), page: '1' }); }}>
      <label htmlFor="buscar-supervision">Institución, ceremonia o prenda
        <input id="buscar-supervision" name="q" type="search" placeholder="Ejemplo: toga, Colegio San José" className={control} defaultValue={filtros.q} />
      </label>
      <button type="submit" className={buttonVariants()}>Buscar</button>
    </form>
    <CifrasPrendas datos={listado?.prendas} ambito={filtros.q ? `en lo que buscaste («${filtros.q}»)` : 'para las ceremonias de hoy y las que vienen'} />
    <SelectorVistas etiqueta="Qué trabajos ver" opciones={opciones} actual={filtros.vista} alElegir={vista => fijarFiltros({ ...filtros, vista, page: '1' })} />
    <p role="status" className="text-sm text-muted-foreground">{opciones.find(({ id }) => id === filtros.vista)?.explica}</p>
    {consulta.isPending && <p role="status">Consultando…</p>}
    {retiro && <p role="alert">Esa información ya no está en tu autorización.</p>}
    {consulta.isError && !retiro && <p role="alert">No se pudo consultar la producción.</p>}
    {listado?.total === 0 && <p className="rounded-xl border bg-card p-4">No hay trabajos con esos datos.</p>}
    <div className="grid gap-3 lg:grid-cols-2">{listado?.data.map(trabajo => <article key={trabajo.id} className="flex flex-col rounded-xl border bg-card p-4">
      <EncabezadoTarjeta estado={<SituacionTrabajo trabajo={trabajo} />}><h2 className="font-heading text-xl font-semibold">{[trabajo.articulo, trabajo.variante].filter(Boolean).join(' ') || trabajo.finalidad}</h2>
        {trabajo.articulo && <p className="text-muted-foreground">{trabajo.finalidad}</p>}</EncabezadoTarjeta>
      <p className="mt-1 text-sm">{trabajo.institucion} · {trabajo.ceremonia}</p>
      <p className="text-sm text-muted-foreground">Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)} · {plazoDe(trabajo)} · {responsableDe(trabajo)}</p>
      <p className="mt-2 font-semibold">{cantidades(trabajo)}</p>
      <AvisosTrabajo trabajo={trabajo} />
      <div className="mt-auto pt-4"><button type="button" className={buttonVariants({ variant: 'outline', className: 'sm:w-full' })} aria-label={'Ver detalle · ' + [trabajo.articulo, trabajo.finalidad, trabajo.ceremonia].filter(Boolean).join(' · ')} onClick={() => fijarTrabajo(trabajo.id)}>Ver detalle</button></div>
    </article>)}</div>
    {listado && <Paginador pagina={listado.current_page} ultima={listado.last_page} total={listado.total}
      desde={listado.from} hasta={listado.to} ocupado={consulta.isFetching} etiqueta="Páginas de supervisión"
      cambiar={pagina => fijarFiltros({ ...filtros, page: String(pagina) })} />}
  </section>;
}
