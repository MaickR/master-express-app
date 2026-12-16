import { Download, Scale } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { consultarSesion, ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import IndicadorDetallado from '@/shared/components/indicador-detallado';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { formatoCOP } from './cliente-gastos';
import { rutaFinanzas } from './consultas-finanzas';
import { ambitosCorte, indicadoresCorte, libroCorte, nombreArchivoCorte } from './corte-financiero';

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

function Fila({ nombre, valor, fuerte = false, nota }) {
  return <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t py-3 first:border-0 first:pt-0 last:pb-0">
    <dt className="min-w-0">{nombre}{nota && <span className="block text-xs text-muted-foreground">{nota}</span>}</dt>
    <dd className={'ml-auto text-right tabular-nums [overflow-wrap:anywhere] ' + (fuerte ? 'text-lg font-bold' : 'font-semibold')}>{valor}</dd>
  </div>;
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

function Caja({ id, titulo, children, enfocable, ayuda }) {
  return <section id={id} tabIndex={enfocable ? -1 : undefined} aria-labelledby={id + '-titulo'}
    className="min-w-0 scroll-mt-24 space-y-3 rounded-xl border bg-card p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring sm:p-5">
    <div className="flex items-start justify-between gap-2">
      <h3 id={id + '-titulo'} className="text-lg font-bold">{titulo}</h3>{ayuda}
    </div>
    <dl>{children}</dl>
  </section>;
}

/**
 * C01 y C02. Con `nav` conserva filtros en la entrada de Finanzas y comprueba la cuenta con `cuenta_finanzas`.
 * La descarga vuelve a consultar el corte y solo genera el archivo si la cuenta y los filtros siguen vigentes.
 */
export default function Conciliacion({ actorId, nav, foco, nivel = 2 }) {
  const cache = useQueryClient();
  const navegar = useNavigate();
  const [local, aplicarLocal] = useState({});
  const filtros = parametros(nav ? nav.filtros : local);
  const [pendiente, esperar] = useState(false);
  const [invalido, invalidar] = useState(false);
  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
  const { formulario, modificado, rangoInvalido, cancelarPendiente } = useFiltrosAutomaticos(nuevos => {
    esperar(false);
    if (nav) nav.cambiar(parametros(nuevos), { soloCartera });
    else aplicarLocal(nuevos);
  });
  const [soloCartera, elegirCartera] = useState(Boolean(nav?.contexto?.soloCartera));
  const consultaFiltros = nav ? { ...filtros, cuenta_finanzas: actorId } : filtros;
  const consulta = useConciliacion(actorId, consultaFiltros);
  const [busqueda, buscar] = useState('');
  const catalogo = useQuery({
    queryKey: ['conciliacion-ambitos', actorId],
    queryFn: async ({ signal }) => esquemaAmbitos.parse(await (await solicitar('/api/comercial/conciliacion/ambitos?cuenta_finanzas=' + actorId, signal)).json()),
    enabled: Boolean(actorId), retry: false, gcTime: 0, refetchOnWindowFocus: 'always',
  });
  const coincide = texto => texto.toLocaleLowerCase('es').includes(busqueda.trim().toLocaleLowerCase('es'));
  const eventos = (catalogo.data?.eventos ?? []).filter(fila => (!filtros.institucion_id || String(fila.institucion_id) === String(filtros.institucion_id)) && coincide(etiquetaEvento(fila)));
  const ceremonias = (catalogo.data?.ceremonias ?? []).filter(fila => {
    const padre = filtros.evento_id ? String(fila.evento_id) === String(filtros.evento_id)
      : !filtros.institucion_id || String(fila.institucion_id) === String(filtros.institucion_id);
    return padre && coincide(fila.nombre + ' ' + fila.evento_fecha);
  });
  const instituciones = (catalogo.data?.instituciones ?? []).filter(fila => coincide(fila.nombre));
  const vigente = useRef({});
  vigente.current = { actorId, filtros: JSON.stringify(filtros), soloCartera, montado: true };
  useEffect(() => () => { vigente.current.montado = false; }, []);
  const bloqueado = rangoInvalido || invalido;
  const datos = !bloqueado && consulta.isSuccess && consulta.data.disponible ? consulta.data : null;
  const noDisponible = !bloqueado && consulta.isSuccess && consulta.data.disponible === false;
  useEffect(() => {
    if (datos && ['recaudado_cop', 'resultado_caja_cop'].includes(foco)) document.getElementById('corte-caja')?.focus();
  }, [Boolean(datos), foco]);

  const descarga = useMutation({ retry: false, networkMode: 'always', mutationFn: async () => {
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
      || actual.soloCartera !== contexto.soloCartera || !navigator.onLine) throw new Error('descartada');
    cache.setQueryData(['conciliacion', actorId, consultaFiltros], fresco);
    const { crearLibro, descargarLibro, importeMoneda } = await import('@/features/reportes/libro-operativo');
    if (!vigente.current.montado) throw new Error('descartada');
    const etiquetas = etiquetasDe(cache.getQueryData(['conciliacion-ambitos', actorId]), consultaFiltros);
    descargarLibro(nombreArchivoCorte(fresco, contexto.soloCartera), crearLibro(libroCorte(fresco, contexto.soloCartera, importeMoneda, etiquetas)));
  } });
  const conexion = typeof navigator === 'undefined' || navigator.onLine;
  const puedeExportar = Boolean(datos) && conexion && !consulta.isFetching && !pendiente && !bloqueado && !descarga.isPending;
  const exportar = <Button className="min-h-11" disabled={!puedeExportar} onClick={() => descarga.mutate()}>
    <Download aria-hidden /> {descarga.isPending ? 'Preparando archivo…' : 'Exportar a Excel'}</Button>;
  const descripcion = datos ? 'Fecha de corte ' + fechaColombiana(datos.corte) + ' · Bogotá · ' + hora.format(new Date(datos.generado_en))
    : 'Consulta los movimientos y la cartera al corte.';
  const falloDescarga = descarga.error?.message === 'descartada'
    ? 'La consulta cambió antes de generar el archivo. Revisa las cifras y vuelve a exportar.'
    : descarga.error?.estado === 0 ? 'Sin conexión. Vuelve a exportar cuando se restablezca.'
      : [401, 403, 419].includes(descarga.error?.estado) ? 'Revisa tu sesión antes de exportar.'
        : 'No se pudo generar el archivo. Revisa los filtros y vuelve a intentar.';
  function cambiarModo(valor) {
    elegirCartera(valor === true);
    nav?.guardar({ soloCartera: valor === true });
    descarga.reset();
  }

  const ambitosActivos = datos ? Object.keys(ambitosCorte).filter(campo => datos.filtros?.[campo] != null) : [];
  function verVentasDelPeriodo() {
    if (!datos || ambitosActivos.length) return;
    const filtrosVentas = { hasta: datos.corte };
    if (datos.filtros?.desde) filtrosVentas.desde = String(datos.filtros.desde).slice(0, 10);
    const id = crypto.randomUUID();
    cache.setQueryData(['contexto-finanzas', actorId, id], { filtros: filtrosVentas, origen: 'conciliacion' });
    navegar(rutaFinanzas('ventas', filtrosVentas), { state: { finanzas: id } });
  }
  const periodo = datos ? (datos.filtros?.desde ? fechaColombiana(datos.filtros.desde) + ' a ' : 'Desde el inicio hasta ') + fechaColombiana(datos.corte) : '';
  const ambito = datos ? (ambitosActivos.map(campo => 'ID de ' + ambitosCorte[campo] + ' ' + datos.filtros[campo]).join(' · ') || 'Todo el ámbito autorizado') : '';
  function detalleIndicador(campo, valor) {
    return [
      ['Valor', valor],
      ['Período', periodo],
      ['Ámbito', ambito],
      ['Criterio', indicadoresCorte[campo][1]],
      ...(ambitosActivos.length && campo === 'vendido_cop' ? [['Listado', 'El listado de ventas no aplica este ámbito, así que no se abre desde aquí.']] : []),
    ];
  }

  return <section className="space-y-4" aria-label={nivel === 1 ? undefined : 'Conciliación operativa'}>
    {nivel === 1 ? <EncabezadoOperativo nivel={1} titulo="Conciliación" icono={Scale} descripcion={descripcion} acciones={exportar} ayuda={<AyudaModulo id="conciliacion" />} />
      : <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-start gap-2"><div><h3 className="font-heading text-xl font-semibold">Conciliación operativa</h3>
        <p className="text-sm text-muted-foreground">{descripcion}</p></div><AyudaModulo id="conciliacion" /></div>{exportar}</div>}
    <form aria-label="Filtrar conciliación" noValidate className="grid items-end gap-3 rounded-xl border bg-card p-4 text-sm font-medium sm:grid-cols-2 lg:grid-cols-3 [&_input]:mt-1.5 [&_input]:font-normal [&_select]:mt-1.5 [&_select]:min-h-11 [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:bg-background [&_select]:px-3 [&_select]:font-normal"
      {...formulario} onChange={evento => {
        const form = evento.currentTarget;
        if (evento.target.name === 'institucion_id') { form.evento_id.value = ''; form.ceremonia_id.value = ''; }
        if (evento.target.name === 'evento_id') form.ceremonia_id.value = '';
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
      <label className="min-w-0">Desde<Input name="desde" type="date" min="1000-01-01" max={hoy} defaultValue={filtros.desde} /></label>
      <label className="min-w-0">Hasta y fecha de corte<Input name="hasta" type="date" min="1000-01-01" max={hoy} defaultValue={filtros.hasta} /></label>
      {(catalogo.data?.instituciones.length ?? 0) > 12 && <label className="min-w-0 sm:col-span-2 lg:col-span-3">Buscar institución, evento o ceremonia
        <Input type="search" value={busqueda} onChange={evento => buscar(evento.target.value)} /></label>}
      <label className="min-w-0">Institución
        <select name="institucion_id" key={String(catalogo.dataUpdatedAt) + (filtros.institucion_id ?? '')} defaultValue={filtros.institucion_id ?? ''}>
          <option value="">Todas</option>
          {instituciones.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
        </select>
      </label>
      <label className="min-w-0">Evento
        <select name="evento_id" key={String(catalogo.dataUpdatedAt) + (filtros.evento_id ?? '')} defaultValue={filtros.evento_id ?? ''}>
          <option value="">Todos</option>
          {eventos.map(fila => <option key={fila.id} value={fila.id}>{etiquetaEvento(fila)}</option>)}
        </select>
      </label>
      <label className="min-w-0">Ceremonia
        <select name="ceremonia_id" key={String(catalogo.dataUpdatedAt) + (filtros.ceremonia_id ?? '')} defaultValue={filtros.ceremonia_id ?? ''}>
          <option value="">Todas</option>
          {ceremonias.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre} · {fechaColombiana(String(fila.evento_fecha).slice(0, 10))}</option>)}
        </select>
      </label>
      {(modificado || Object.keys(filtros).length > 0) && <Button variant="outline" type="reset" className="!min-h-[46px]">Limpiar filtros</Button>}
      {catalogo.isPending && <p role="status" className="col-span-full text-muted-foreground">Cargando instituciones, eventos y ceremonias…</p>}
      {catalogo.isError && <p role="alert" className="col-span-full text-error">No se pudieron cargar los nombres. {catalogo.error?.estado === 403 ? 'Tu cuenta no puede consultar este corte.' : 'Reintenta la consulta.'}
        {catalogo.error?.estado !== 403 && <Button type="button" variant="outline" className="ml-2" onClick={() => catalogo.refetch()}>Reintentar</Button>}</p>}
      {catalogo.isSuccess && catalogo.data.instituciones.length === 0 && <p role="status" className="col-span-full text-muted-foreground">Todavía no hay instituciones con ventas o gastos en tu consulta.</p>}
      {catalogo.isSuccess && filtros.institucion_id && eventos.length === 0 && <p role="status" className="col-span-full text-muted-foreground">Esa institución no tiene eventos con movimiento para el texto buscado.</p>}
      {rangoInvalido && <p role="alert" className="col-span-full text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
      {invalido && !rangoInvalido && <p role="alert" className="col-span-full text-error">Revisa los filtros. Las fechas llegan hasta hoy en Bogotá.</p>}
    </form>
    {consulta.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-error-suave p-4 text-error">
      <span>{consulta.error?.estado === 422 ? 'Revisa las fechas. El corte no puede ser posterior a hoy en Bogotá.' : 'El corte financiero no está disponible.'}</span>
      <Button variant="outline" className="text-foreground" onClick={() => consulta.refetch()}>Reintentar</Button></div>}
    {noDisponible && <p role="status" className="rounded-xl bg-info-suave p-4 text-info">El corte requiere Gastos y no está disponible en este momento.</p>}
    {!bloqueado && consulta.isPending && <p role="status" className="rounded-xl border bg-card p-5">Calculando el corte…</p>}
    {datos && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{soloCartera ? 'Cartera al corte' : 'Período consultado'}</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
          <Checkbox checked={soloCartera} onCheckedChange={cambiarModo} className="!h-5 !min-h-0 w-5" />Mostrar solo cartera</label>
      </div>
      {consulta.isFetching && <p role="status" className="sr-only">Actualizando el corte…</p>}
      {!soloCartera && <section id="corte-caja" tabIndex={-1} className="scroll-mt-24 space-y-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-bold">Indicadores principales</h3><AyudaModulo id="caja" /></div>
        <div className="grid items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <IndicadorDetallado titulo="Valor vendido" valor={formatoCOP(datos.vendido_cop)} descripcion={indicadoresCorte.vendido_cop[1]}
            filas={detalleIndicador('vendido_cop', formatoCOP(datos.vendido_cop))}
            accion={ambitosActivos.length ? undefined : 'Ver ventas del período'} alAbrir={ambitosActivos.length ? undefined : verVentasDelPeriodo} />
          <IndicadorDetallado titulo="Recaudo confirmado" valor={formatoCOP(datos.recaudado_cop)} descripcion={indicadoresCorte.recaudado_cop[1]}
            filas={detalleIndicador('recaudado_cop', formatoCOP(datos.recaudado_cop))} />
          <IndicadorDetallado titulo="Gastos pagados" valor={formatoCOP(datos.gastos_pagados_cop)} descripcion={indicadoresCorte.gastos_pagados_cop[1]}
            filas={detalleIndicador('gastos_pagados_cop', formatoCOP(datos.gastos_pagados_cop))} />
          <IndicadorDetallado titulo="Resultado de caja" valor={formatoCOP(datos.resultado_caja_cop)} descripcion={indicadoresCorte.resultado_caja_cop[1]}
            filas={detalleIndicador('resultado_caja_cop', formatoCOP(datos.resultado_caja_cop))} />
        </div>
        {datos.resultado_caja_cop.startsWith('-') && <p className="text-sm text-muted-foreground">Negativo: los gastos pagados superan el recaudo confirmado del período.</p>}
      </section>}
      {!soloCartera && <Caja id="corte-ventas" titulo="Ventas y recaudos" ayuda={<AyudaModulo id="corte-ventas" />}>
        <Fila nombre="Ventas registradas" valor={String(datos.ventas)} />
        <Fila nombre="Abonos registrados" valor={formatoCOP(datos.abonado_cop)} />
        <Fila nombre={datos.abonos_pendientes === 1 ? '1 abono por verificar al corte' : datos.abonos_pendientes + ' abonos por verificar al corte'} valor={formatoCOP(datos.por_confirmar_cop)} />
      </Caja>}
      <Caja id="corte-cartera" titulo="Cartera al corte" ayuda={<AyudaModulo id="corte-cartera" />}>
        <Fila nombre="Saldo acumulado" valor={formatoCOP(datos.cartera_cop)} fuerte />
        <p className="pt-2 text-muted-foreground">Incluye las ventas anteriores al período que aún tenían saldo al cierre del día seleccionado.</p>
      </Caja>
      {!soloCartera && <Caja id="corte-gastos" titulo="Control de gastos" ayuda={<AyudaModulo id="corte-gastos" />}>
        <Fila nombre="Gastos vigentes" valor={formatoCOP(datos.gastos_registrados_cop)} />
        <Fila nombre="Gastos anulados" valor={formatoCOP(datos.gastos_anulados_cop)} />
        <Fila nombre="Pendientes al corte" valor={formatoCOP(datos.gastos_pendientes_cop)} />
      </Caja>}
      <p className="text-xs text-muted-foreground">{soloCartera ? 'El archivo incluye solo la cartera al corte y su criterio.' : 'El archivo repite estas cifras con su criterio, los filtros, la zona y el corte. No es un cierre contable.'}</p>
    </>}
    {descarga.isError && <p role="alert" className="rounded-xl bg-error-suave p-4 text-error">{falloDescarga}</p>}
  </section>;
}
