import { CalendarDays, CalendarRange, ChevronRight, Download, History, Scale } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { consultarSesion, ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { contenidoConAyuda, EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Metrica } from '@/shared/components/metrica';
import { PlegarFiltros } from '@/shared/components/plegar-filtros';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { formatoCOP } from './cliente-gastos';
import { rutaFinanzas } from './consultas-finanzas';
import { ambitosCorte, indicadoresCorte, libroCorte, nombreArchivoCorte } from './corte-financiero';
import { CampoFecha } from '@/shared/components/campo-fecha';

const pesos = z.string().regex(/^-?\d+$/);
const esquemaAmbitos = z.object({
  instituciones: z.array(z.object({ id: z.number(), nombre: z.string() })),
  eventos: z.array(z.object({ id: z.number(), fecha: z.string(), lugar: z.string().nullable(), institucion_id: z.number(), institucion: z.string() })),
  ceremonias: z.array(z.object({ id: z.number(), nombre: z.string(), evento_id: z.number(), institucion_id: z.number(), evento_fecha: z.string(), evento_lugar: z.string().nullable() })),
});
const conteo = z.number().int().nonnegative();
const esquemaCorte = z.union([z.object({ disponible: z.literal(false) }), z.object({
  disponible: z.literal(true), corte: z.string().date(), zona: z.literal('America/Bogota'), generado_en: z.string().datetime({ offset: true }),
  filtros: z.record(z.string(), z.union([z.string(), z.number()])),
  ventas: conteo, abonos_pendientes: conteo,
  recaudos_por_medio: z.array(z.object({ medio: z.string(), importe_cop: pesos })), gastos_por_categoria: z.array(z.object({ categoria: z.string(), importe_cop: pesos })),
  ...Object.fromEntries(Object.keys(indicadoresCorte).filter(campo => campo.endsWith('_cop')).map(campo => [campo, pesos])),
})]);
const hora = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
const parametros = filtros => Object.fromEntries(Object.entries(filtros).filter(([campo, valor]) =>
  valor && ['desde', 'hasta', ...Object.keys(ambitosCorte)].includes(campo)));

async function leerCorte(filtros, signal) {
  const respuesta = await solicitar('/api/comercial/conciliacion?' + new URLSearchParams(filtros), signal);
  return esquemaCorte.parse(await respuesta.json());
}

export function useConciliacion(actorId, filtros = {}) {
  return useQuery({
    queryKey: ['conciliacion', actorId, filtros], retry: false, gcTime: 0, refetchInterval: 20000,
    queryFn: async ({ signal }) => (await solicitar('/api/comercial/conciliacion?' + new URLSearchParams(filtros), signal)).json(),
  });
}

/** Un renglón con su cifra. Si tiene destino, abre los movimientos que la forman. */
function Fila({ nombre, valor, fuerte = false, nota, destino }) {
  const Contenedor = destino ? Link : 'div';
  return <li className="border-t first:border-0"><Contenedor {...(destino && { to: destino })} className={'flex min-h-11 items-center gap-3 py-2 ' + (destino ? '-mx-2 rounded-lg px-2 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring' : '')}>
    <span className="min-w-0 flex-1">{nombre}{nota && <span className="block text-muted-foreground">{nota}</span>}</span>
    <span className={'text-right tabular-nums [overflow-wrap:anywhere] ' + (fuerte ? 'text-lg font-bold' : 'font-semibold')}>{valor}</span>
    {destino && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
  </Contenedor></li>;
}

const etiquetaEvento = fila => [fechaColombiana(String(fila.fecha).slice(0, 10)), fila.lugar, fila.institucion].filter(Boolean).join(' · ');

function etiquetasDe(ambitos, filtros) {
  if (!ambitos) return {};
  const institucion = ambitos.instituciones.find(fila => String(fila.id) === String(filtros.institucion_id));
  const evento = ambitos.eventos.find(fila => String(fila.id) === String(filtros.evento_id));
  const ceremonia = ambitos.ceremonias.find(fila => String(fila.id) === String(filtros.ceremonia_id));
  return {
    ...(institucion ? { institucion_id: institucion.nombre } : {}),
    ...(evento ? { evento_id: etiquetaEvento(evento) } : {}),
    ...(ceremonia ? { ceremonia_id: ceremonia.nombre + ' · ' + fechaColombiana(ceremonia.evento_fecha.slice(0, 10)) } : {}),
  };
}

function Caja({ id, titulo, total, explicacion, children, ayuda, pie }) {
  return <section id={id} aria-labelledby={id + '-titulo'} className="tarjeta min-w-0 scroll-mt-24 gap-3 rounded-xl border bg-card p-4 sm:p-5">
    <div><h3 id={id + '-titulo'} className="text-base font-semibold">{contenidoConAyuda(titulo, ayuda)}</h3>
      {total != null && <p className="font-heading text-2xl font-bold tabular-nums [overflow-wrap:anywhere]">{total}</p>}
      {explicacion && <p className="text-muted-foreground">{explicacion}</p>}</div>
    <ul>{children}</ul>
    {pie && <div className="mt-auto">{pie}</div>}
  </section>;
}

const diaBogota = fecha => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(fecha);
/** Los períodos que más se miran. «Todo» suma desde la primera venta. */
function periodos(hoy) {
  const ayer = diaBogota(new Date(new Date(hoy + 'T12:00:00-05:00').getTime() - 86400000));
  return { hoy: { desde: hoy, hasta: hoy }, ayer: { desde: ayer, hasta: ayer }, mes: { desde: hoy.slice(0, 8) + '01', hasta: hoy }, ano: { desde: hoy.slice(0, 5) + '01-01', hasta: hoy }, todo: {} };
}

/** La API manda las cinco formas o categorías más grandes. Lo demás se suma en una sola línea para que el total cuadre. */
function conResto(filas = [], total, campo) {
  const resto = BigInt(total) - filas.reduce((suma, fila) => suma + BigInt(fila.importe_cop), 0n);
  return [...filas.map(fila => ({ nombre: fila[campo], valor: fila.importe_cop, conocido: true })), ...(resto > 0n && filas.length ? [{ nombre: 'Otros', valor: resto.toString() }] : [])];
}

/**
 * Cuentas: cuánto entró, cuánto salió y cuánto nos deben. Administración la abre desde Reportes, sin `nav`.
 * La descarga vuelve a pedir las cifras y solo genera el archivo si la cuenta y los filtros siguen siendo los mismos.
 */
export default function Conciliacion({ actorId, nav, foco, nivel = 2 }) {
  const cache = useQueryClient();
  const [local, aplicarLocal] = useState({});
  const filtros = parametros(nav ? nav.filtros : local);
  const [pendiente, esperar] = useState(false);
  const [invalido, invalidar] = useState(false);
  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
  const { formulario, modificado, rangoInvalido, cancelarPendiente } = useFiltrosAutomaticos(nuevos => {
    esperar(false);
    if (nav) nav.cambiar(parametros(nuevos));
    else aplicarLocal(nuevos);
  });
  const consultaFiltros = nav ? { ...filtros, cuenta_finanzas: actorId } : filtros;
  const consulta = useConciliacion(actorId, consultaFiltros);
  const [busqueda, buscar] = useState('');
  const catalogo = useQuery({
    queryKey: ['conciliacion-ambitos', actorId],
    queryFn: async ({ signal }) => esquemaAmbitos.parse(await (await solicitar('/api/comercial/conciliacion/ambitos' + (nav ? '?cuenta_finanzas=' + actorId : ''), signal)).json()),
    enabled: Boolean(actorId), retry: false, gcTime: 0, refetchOnWindowFocus: 'always',
  });
  const coincide = texto => texto.toLocaleLowerCase('es').includes(busqueda.trim().toLocaleLowerCase('es'));
  const ceremonias = (catalogo.data?.ceremonias ?? []).filter(fila => {
    const padre = filtros.evento_id ? String(fila.evento_id) === String(filtros.evento_id)
      : !filtros.institucion_id || String(fila.institucion_id) === String(filtros.institucion_id);
    return padre && coincide(fila.nombre + ' ' + fila.evento_fecha);
  });
  const instituciones = (catalogo.data?.instituciones ?? []).filter(fila => coincide(fila.nombre));
  const vigente = useRef({});
  vigente.current = { actorId, filtros: JSON.stringify(filtros), montado: true };
  useEffect(() => () => { vigente.current.montado = false; }, []);
  const bloqueado = rangoInvalido || invalido;
  const datos = !bloqueado && consulta.isSuccess && consulta.data.disponible ? consulta.data : null;
  const noDisponible = !bloqueado && consulta.isSuccess && consulta.data.disponible === false;
  useEffect(() => {
    if (datos && ['recaudado_cop', 'resultado_caja_cop'].includes(foco)) document.getElementById('corte-caja')?.focus();
  }, [Boolean(datos), foco]);

  const descarga = useMutation({ retry: false, networkMode: 'always', mutationFn: async soloCartera => {
    if (!navigator.onLine) throw new ErrorSesion(0);
    const contexto = { ...vigente.current };
    const signal = AbortSignal.timeout(20000);
    const fresco = await leerCorte(consultaFiltros, signal);
    const sesion = await consultarSesion(signal);
    if (sesion.id !== actorId || sesion.cambio_clave_pendiente || !sesion.roles.some(rol => ['finanzas', 'administrador'].includes(rol))) {
      throw new ErrorSesion(403);
    }
    if (!fresco.disponible) throw new ErrorSesion(503);
    const pedidos = parametros(consultaFiltros);
    const coincide = fresco.corte === (pedidos.hasta ?? fresco.corte) && Object.entries(pedidos).every(([campo, valor]) => String(fresco.filtros[campo]) === String(valor))
      && Object.keys(fresco.filtros).every(campo => campo in pedidos);
    const actual = vigente.current;
    if (!coincide || !actual.montado || actual.actorId !== contexto.actorId || actual.filtros !== contexto.filtros
      || !navigator.onLine) throw new Error('descartada');
    cache.setQueryData(['conciliacion', actorId, consultaFiltros], fresco);
    const { crearLibro, descargarLibro, importeMoneda } = await import('@/features/reportes/libro-operativo');
    if (!vigente.current.montado) throw new Error('descartada');
    const etiquetas = etiquetasDe(cache.getQueryData(['conciliacion-ambitos', actorId]), consultaFiltros);
    descargarLibro(nombreArchivoCorte(fresco, soloCartera), crearLibro(libroCorte(fresco, soloCartera, importeMoneda, etiquetas)));
  } });
  const conexion = typeof navigator === 'undefined' || navigator.onLine;
  const puedeExportar = Boolean(datos) && conexion && !consulta.isFetching && !pendiente && !bloqueado && !descarga.isPending;
  const exportar = <Button className="min-h-11" disabled={!puedeExportar} onClick={() => descarga.mutate(false)}>
    <Download aria-hidden /> {descarga.isPending ? 'Preparando…' : 'Descargar en Excel'}</Button>;
  const descripcion = 'Cuánto entró, cuánto salió y cuánto nos deben.';
  const falloDescarga = descarga.error?.message === 'descartada'
    ? 'Las cifras cambiaron mientras se hacía el archivo. Revísalas y vuelve a descargar.'
    : descarga.error?.estado === 0 ? 'No hay internet. Descárgalo cuando vuelva.'
      : [401, 403, 419].includes(descarga.error?.estado) ? 'Vuelve a iniciar sesión para descargarlo.'
        : 'No pudimos hacer el archivo. Vuelve a intentar.';
  const ambitosActivos = datos ? Object.keys(ambitosCorte).filter(campo => datos.filtros?.[campo] != null) : [];
  const dias = datos ? { ...(datos.filtros?.desde && { desde: datos.filtros.desde }), hasta: datos.corte } : {};
  // Las listas de Finanzas no se filtran por institución: con una elegida, abrirlas mostraría otra cifra.
  const abre = (vista, extra, fechas = dias) => nav && datos && ambitosActivos.length === 0 ? rutaFinanzas(vista, { ...fechas, ...extra }) : undefined;
  const alDia = datos?.corte === hoy;
  const rapidos = periodos(hoy);
  const elegido = Object.keys(rapidos).find(id => ['desde', 'hasta'].every(campo => (filtros[campo] ?? '') === (rapidos[id][campo] ?? ''))) ?? 'otro';
  function elegirPeriodo(id) {
    const { desde: _desde, hasta: _hasta, ...resto } = filtros;
    const nuevos = { ...resto, ...rapidos[id] };
    descarga.reset();
    if (nav) nav.cambiar(nuevos); else aplicarLocal(nuevos);
  }
  const cuando = !datos ? '' : datos.filtros?.desde ? datos.filtros.desde === datos.corte ? 'El ' + fechaColombiana(datos.corte) : `Del ${fechaColombiana(datos.filtros.desde)} al ${fechaColombiana(datos.corte)}` : 'Desde la primera venta hasta el ' + fechaColombiana(datos.corte);

  return <section className="space-y-4" aria-label={nivel === 1 ? undefined : 'Cuentas'}>
    {nivel === 1 ? <EncabezadoOperativo nivel={1} titulo="Cuentas" icono={Scale} descripcion={descripcion} acciones={exportar} ayuda={<AyudaModulo id="conciliacion" />} />
      : <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h3 className="font-heading text-xl font-semibold">{contenidoConAyuda('Cuentas', <AyudaModulo id="conciliacion" />)}</h3>
        <p className="text-sm text-muted-foreground">{descripcion}</p></div>{exportar}</div>}
    <SelectorVistas etiqueta="Período" actual={elegido} alElegir={elegirPeriodo} opciones={[{ id: 'hoy', nombre: 'Hoy', icono: CalendarDays }, { id: 'ayer', nombre: 'Ayer', icono: History },
      { id: 'mes', nombre: 'Este mes', icono: CalendarRange }, { id: 'ano', nombre: 'Este año', icono: CalendarRange }, { id: 'todo', nombre: 'Todo', icono: Scale }]} />
    <form key={(filtros.desde ?? '') + '/' + (filtros.hasta ?? '')} aria-label="Elegir fechas y graduación" noValidate className="panel-filtros"
      {...formulario} onChange={evento => {
        const form = evento.currentTarget;
        if (evento.target.name === 'institucion_id') form.ceremonia_id.value = '';
        const valido = form.checkValidity();
        invalidar(!valido);
        esperar(evento.target.type === 'search' || !valido);
        descarga.reset();
        formulario.onChange(evento);
      }} onReset={evento => {
        evento.preventDefault();
        for (const campo of evento.currentTarget.elements) if (campo.name) campo.value = '';
        cancelarPendiente();
        esperar(false);
        invalidar(false);
        formulario.onReset();
      }}>
      <label>Desde<CampoFecha name="desde" min="1000-01-01" max={hoy} defaultValue={filtros.desde} /></label>
      <PlegarFiltros activos={Object.keys(filtros).filter(campo => campo !== 'desde').length} />
      <label>Hasta<CampoFecha name="hasta" min="1000-01-01" max={hoy} defaultValue={filtros.hasta} /></label>
      {(catalogo.data?.instituciones.length ?? 0) > 12 && <label className="col-span-full">Buscar institución o ceremonia
        <Input type="search" placeholder="Busca por nombre" value={busqueda} onChange={evento => buscar(evento.target.value)} /></label>}
      <label>Institución
        <select className="campo-base" name="institucion_id" key={String(catalogo.dataUpdatedAt) + (filtros.institucion_id ?? '')} defaultValue={filtros.institucion_id ?? ''}>
          <option value="">Todas</option>
          {instituciones.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
        </select>
      </label>
      <label>Ceremonia
        <select className="campo-base" name="ceremonia_id" key={String(catalogo.dataUpdatedAt) + (filtros.ceremonia_id ?? '')} defaultValue={filtros.ceremonia_id ?? ''}>
          <option value="">Todas</option>
          {ceremonias.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre} · {fechaColombiana(String(fila.evento_fecha).slice(0, 10))}</option>)}
        </select>
      </label>
      {(modificado || Object.keys(filtros).length > 0) && <Button variant="outline" type="reset">Limpiar filtros</Button>}
      {catalogo.isPending && <p role="status" className="col-span-full text-muted-foreground">Buscando instituciones y ceremonias…</p>}
      {catalogo.isError && <p role="alert" className="col-span-full text-error">No pudimos traer las instituciones. {catalogo.error?.estado === 403 ? 'Vuelve a iniciar sesión.' : ''}
        {catalogo.error?.estado !== 403 && <Button type="button" variant="outline" className="ml-2" onClick={() => catalogo.refetch()}>Reintentar</Button>}</p>}
      {catalogo.isSuccess && catalogo.data.instituciones.length === 0 && <p role="status" className="col-span-full text-muted-foreground">Todavía no hay instituciones con ventas o gastos.</p>}
      {catalogo.isSuccess && filtros.institucion_id && ceremonias.length === 0 && <p role="status" className="col-span-full text-muted-foreground">Esa institución no tiene ceremonias con ventas o gastos.</p>}
      {rangoInvalido && <p role="alert" className="col-span-full text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
      {invalido && !rangoInvalido && <p role="alert" className="col-span-full text-error">Revisa las fechas. No pueden pasar de hoy.</p>}
    </form>
    {consulta.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-error-suave p-4 text-error">
      <span>{consulta.error?.estado === 422 ? 'Revisa las fechas. No pueden pasar de hoy.' : 'No pudimos traer las cuentas.'}</span>
      <Button variant="outline" className="text-foreground" onClick={() => consulta.refetch()}>Reintentar</Button></div>}
    {noDisponible && <p role="status" className="rounded-xl bg-info-suave p-4 text-info">Ahora no podemos mostrar las cuentas. Vuelve a intentar más tarde.</p>}
    {!bloqueado && consulta.isPending && <p role="status" className="rounded-xl border bg-card p-5">Haciendo las cuentas…</p>}
    {datos && <>
      <section id="corte-caja" tabIndex={-1} aria-labelledby="corte-titulo" className="scroll-mt-24 space-y-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h2 id="corte-titulo" className="font-heading text-lg font-semibold">{cuando}</h2>
          <span className="text-muted-foreground">Actualizado a las {hora.format(new Date(datos.generado_en))}</span></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Metrica etiqueta="Entró" valor={formatoCOP(datos.recaudado_cop)} /><Metrica etiqueta="Salió" valor={formatoCOP(datos.gastos_pagados_cop)} />
          <Metrica etiqueta="Quedó" valor={formatoCOP(datos.resultado_caja_cop)} />
        </div>
        {datos.resultado_caja_cop.startsWith('-') && <p className="text-muted-foreground">Salió más de lo que entró en estas fechas.</p>}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Caja id="corte-ventas" titulo="El dinero que entró" total={formatoCOP(datos.recaudado_cop)} explicacion="Los recibos que Finanzas confirmó en estas fechas." ayuda={<AyudaModulo id="caja" />}>
          {conResto(datos.recaudos_por_medio, datos.recaudado_cop, 'medio').map(fila => <Fila key={fila.nombre} nombre={fila.nombre} valor={formatoCOP(fila.valor)} destino={fila.conocido ? abre('recaudos', { estado: 'confirmado', medio: fila.nombre }) : undefined} />)}
          <Fila nombre={datos.abonos_pendientes === 1 ? '1 recibo por confirmar' : `${datos.abonos_pendientes} recibos por confirmar`} nota="Todavía no cuenta como dinero recibido." valor={formatoCOP(datos.por_confirmar_cop)} destino={alDia && datos.abonos_pendientes > 0 ? abre('recaudos', { estado: 'por-verificar' }, {}) : undefined} />
        </Caja>
        <Caja id="corte-gastos" titulo="El dinero que salió" total={formatoCOP(datos.gastos_pagados_cop)} explicacion="Los gastos que se pagaron en estas fechas." ayuda={<AyudaModulo id="corte-gastos" />}>
          <Fila nombre="Falta por pagar" nota="Gastos de estas fechas que nadie ha pagado." valor={formatoCOP(datos.gastos_pendientes_cop)} destino={alDia && datos.gastos_pendientes_cop !== '0' ? abre('gastos', {}, {}) : undefined} />
          <Fila nombre="Gastos registrados" nota="Pagados o no." valor={formatoCOP(datos.gastos_registrados_cop)} />
          {conResto(datos.gastos_por_categoria, datos.gastos_registrados_cop, 'categoria').map(fila => <Fila key={fila.nombre} nombre={<span className="ps-3 text-muted-foreground">{fila.nombre}</span>} valor={formatoCOP(fila.valor)} />)}
          {datos.gastos_anulados_cop !== '0' && <Fila nombre="Anulados" nota="No suman." valor={formatoCOP(datos.gastos_anulados_cop)} />}
        </Caja>
        <Caja id="corte-cartera" titulo="Lo que nos deben" total={formatoCOP(datos.cartera_cop)} explicacion={`Todas las ventas sin terminar de pagar hasta el ${fechaColombiana(datos.corte)}, también las de antes.`} ayuda={<AyudaModulo id="corte-cartera" />}
          pie={<Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" disabled={!puedeExportar} onClick={() => descarga.mutate(true)}><Download aria-hidden="true" />Descargar solo esto</Button>}>
          {alDia && datos.cartera_cop !== '0' && abre('ventas') && <Fila nombre="Ver quién debe" valor="" destino={abre('ventas', { atencion: 'saldo-pendiente' }, {})} />}
          {datos.cartera_cancelada_cop !== '0' && <Fila nombre="De ceremonias canceladas" nota="Va aparte y no suma." valor={formatoCOP(datos.cartera_cancelada_cop)} destino={alDia ? abre('ventas', { atencion: 'en-canceladas' }, {}) : undefined} />}
        </Caja>
        <Caja id="corte-vendido" titulo="Lo que se vendió" total={formatoCOP(datos.vendido_cop)} explicacion={datos.ventas === 1 ? '1 venta en estas fechas.' : `${datos.ventas.toLocaleString('es-CO')} ventas en estas fechas.`} ayuda={<AyudaModulo id="corte-ventas" />}>
          <Fila nombre="Pagos que registraron los vendedores" nota="Confirmados o no." valor={formatoCOP(datos.abonado_cop)} />
          {datos.ventas > 0 && abre('ventas') && <Fila nombre="Ver esas ventas" valor="" destino={abre('ventas')} />}
        </Caja>
      </div>
    </>}
    {descarga.isError && <p role="alert" className="rounded-xl bg-error-suave p-4 text-error">{falloDescarga}</p>}
  </section>;
}
