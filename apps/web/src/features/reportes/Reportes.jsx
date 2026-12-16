import { BarChart3, Building2, ChartPie, Download, FileSpreadsheet, GraduationCap, LayoutGrid, Package, Receipt, TriangleAlert, Wallet } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { listarFiltrosGraduandos, listarGraduandos } from '@/features/graduandos/cliente-graduandos';
import InformeAgrupado from './informe-agrupado';
import Conciliacion from '@/features/finanzas/conciliacion';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { usarResumen } from '@/features/paneles/cliente-resumen';
import { Paginador } from '@/shared/components/paginador';
import { FiltrosGastos } from '@/features/finanzas/GestionGastos';
import { formatoCOP, usarListaGastos, usarOpcionesGastos } from '@/features/finanzas/cliente-gastos';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import ImportesVenta from '@/features/ventas/importes-venta';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { mensajeDescarga, useDescargaVigente } from './exportacion-segura';

const tiposInforme = [
  ['operativo', 'Resumen operativo', LayoutGrid],
  ['financiero', 'Resumen financiero y cartera', Wallet],
  ['gastos', 'Gastos por período', Receipt],
  ['graduandos', 'Graduandos', GraduationCap],
  ['ventas', 'Ventas y recaudos', BarChart3],
  ['programacion', 'Programación por institución y sede', Building2],
  ['recaudos', 'Recaudos por medio de pago', Wallet],
  ['categorias', 'Gastos por categoría', ChartPie],
  ['paquetes', 'Paquetes por estado', Package],
];
const opcionesVacias = { eventos: [], instituciones: [], categorias: [] };
const filtrarParametros = filtros => Object.fromEntries(Object.entries(filtros).filter(([,v]) => v));
const legiblesGastos = {
  desde: 'Fecha del gasto desde', hasta: 'Fecha del gasto hasta', categoria: 'Categoría', estado: 'Estado', buscar: 'Búsqueda',
  institucion_id: 'ID de institución', evento_id: 'ID de evento', ceremonia_id: 'ID de ceremonia',
};
const legibles = (filtros, nombres) => Object.fromEntries(Object.entries(filtros ?? {}).map(([clave, valor]) => [nombres[clave] ?? clave, valor]));

function InformeGastos({ actorId, contexto }) {
  const [pagina, cambiar] = useState(1);
  const [filtros, filtrar] = useState(() => contexto ?? {});
  const consulta = usarListaGastos(actorId, pagina, filtros);
  const opciones = usarOpcionesGastos(actorId, true);
  const iniciar = useDescargaVigente(actorId, filtros, ['administrador']);
  const descarga = useMutation({ retry: false, networkMode: 'always', mutationFn: async () => {
    const comprobar = iniciar();
    const signal = AbortSignal.timeout(20000);
    const parametros = new URLSearchParams(filtrarParametros(filtros));
    const datos = await (await solicitar('/api/administracion/gastos/informe?' + parametros, signal)).json();
    await comprobar(signal);
    const { crearLibro, descargarLibro, importeMoneda, nombreReporte } = await import('./libro-operativo');
    const libro = crearLibro({ titulo: 'Gastos', generado: datos.generado_en,
      filtros: Object.keys(datos.filtros).length ? legibles(datos.filtros, legiblesGastos) : { Alcance: 'Todos los gastos registrados, sin fecha inicial' },
      encabezados: ['Fecha del gasto', 'Concepto', 'Categoría', 'Valor', 'Estado', 'Identificador técnico'],
      filas: datos.filas.map(f => [f.fecha, f.concepto, f.categoria, importeMoneda(f.importe_cop), f.estado, f.id]),
      totales: [['Gastos exportados', datos.filas.length], ['Vigentes', importeMoneda(datos.totales.registrados_cop)], ['Anulados', importeMoneda(datos.totales.anulados_cop)]] });
    descargarLibro(nombreReporte('gastos', datos.filtros?.desde, datos.filtros?.hasta), libro);
  } });
  const d = consulta.isSuccess ? consulta.data : null;
  return <div className="space-y-3"><FiltrosGastos opciones={opciones.data ?? opcionesVacias} contexto={contexto}
    cambiar={n => { filtrar(n); cambiar(1); descarga.reset(); }} />
    {consulta.isPending && <p>Consultando gastos…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar el informe. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {d && <><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/35 p-4">
        <div><p className="font-semibold">{d.total_registros} registros filtrados</p><p className="text-sm text-muted-foreground">Vigentes {formatoCOP(d.filtrado.registrados_cop)} · Anulados {formatoCOP(d.filtrado.anulados_cop)}</p></div>
        <Button className="min-h-11" disabled={descarga.isPending || d.total_registros > 1000} onClick={() => descarga.mutate()}><Download aria-hidden="true" /> Exportar a Excel</Button>
      </div>
      {d.total_registros > 1000 && <p className="text-sm text-aviso">Acota los filtros a 1000 gastos por archivo.</p>}
      {d.data.length === 0 && <p className="panel-estado">Sin gastos para estos filtros.</p>}
      {descarga.isError && <p role="alert">{descarga.error instanceof ErrorSesion && descarga.error.aviso?.includes('1000') ? 'Acota los filtros a 1000 gastos por archivo.'
        : mensajeDescarga(descarga.error)}</p>}
      {d.data.map(f => <article key={f.id} className="flex flex-wrap items-start justify-between gap-2 break-words rounded-lg border bg-card p-3">
        <div><h4 className="font-semibold">{f.concepto}</h4><p className="text-sm text-muted-foreground">{fechaColombiana(f.fecha)} · {f.categoria} · {f.estado}</p></div>
        <strong className="tabular-nums">{formatoCOP(f.importe_cop)}</strong>
      </article>)}
      <Paginador pagina={pagina} ultima={d.ultima_pagina} total={d.total_registros} desde={d.desde} hasta={d.hasta} cambiar={cambiar} /></>}
  </div>;
}

function ResumenReporte({ actorId }) {
  const consulta = usarResumen(actorId);
  const d = consulta.isSuccess ? consulta.data : null;
  const indicadores = datos => [
    ['Graduandos', datos.graduandos?.total], ['Inscripciones', datos.graduandos?.inscripciones], ['Instituciones', datos.instituciones],
    ['Eventos', datos.eventos?.total], ['Ceremonias', datos.eventos?.ceremonias], ['Paquetes', datos.paquetes], ['Colaboradores', datos.colaboradores?.total],
  ];
  const filas = d ? indicadores(d) : [];
  const titulo = 'Resumen operativo';
  const iniciar = useDescargaVigente(actorId, 'resumen', ['administrador']);
  const descarga = useMutation({ retry: false, networkMode: 'always', mutationFn: async () => {
    const comprobar = iniciar();
    const signal = AbortSignal.timeout(20000);
    const fresco = await (await solicitar('/api/administracion/resumen', signal)).json();
    await comprobar(signal);
    const generado = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'medium' }).format(new Date());
    const { crearLibro, descargarLibro, fechaArchivo } = await import('./libro-operativo');
    descargarLibro(`reporte_resumen_operativo_historico_al_${fechaArchivo(generado)}.xlsx`, crearLibro({
      titulo, generado, filtros: { Período: 'Acumulado de toda la operación hasta la generación' },
      encabezados: ['Indicador', 'Cantidad'], filas: indicadores(fresco).map(([k, v]) => [k, v ?? 'Sin información disponible']), totales: [],
    }));
  } });
  return <section className="space-y-3"><h3 className="font-heading text-xl font-semibold">Resumen operativo</h3><p className="text-sm text-muted-foreground">Acumulado general · Bogotá</p>
    {consulta.isPending && <p>Consultando indicadores…</p>}{consulta.isError && <p role="alert">Informe no disponible. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {d && <><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/35 p-3">
      <p className="text-sm text-muted-foreground">Actualizado · {fechaColombiana(consulta.dataUpdatedAt)}</p>
      <Button className="min-h-11" disabled={descarga.isPending} onClick={() => descarga.mutate()}><Download aria-hidden="true" /> Exportar a Excel</Button>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">{filas.map(([k,v]) => <div className="rounded-lg border bg-card p-4" key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="font-heading text-xl font-bold tabular-nums">{v ?? 'Sin información disponible'}</dd></div>)}</dl>
      {descarga.isError && <p role="alert">{mensajeDescarga(descarga.error)}</p>}</>}
  </section>;
}

const LIMITE_ARCHIVO = 1000;
const miles = new Intl.NumberFormat('es-CO');

/**
 * Vista previa paginada y archivo de la misma consulta autorizada.
 * La descarga vuelve a consultar el servidor, que decide el límite, y descarta el archivo si cambió la cuenta o la consulta.
 */
function InformeAutoritativo({ actorId, inicial, ruta, titulo, archivo, columnas, presentar, consultar, mostrar, children, ajustarFiltros, reiniciar,
  encabezado = true, unidad = 'registros', accionEnFiltros = false, alcance, legibles = {} }) {
  const [filtros, filtrar] = useState(() => Object.fromEntries(Object.entries(inicial ?? {}).filter(([k, v]) => v && ['desde', 'hasta'].includes(k))));
  const parametros = inicial ? { ...filtros, cuenta_finanzas: actorId } : filtros;
  const [pagina, cambiarPagina] = useState(1);
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => {
    filtrar(nuevos);
    cambiarPagina(1);
    descarga.reset();
  });
  const consulta = useQuery({ queryKey: ['informe-autoritativo', actorId, ruta, filtros, pagina], gcTime: 0, retry: false,
    enabled: !rangoInvalido, queryFn: ({ signal }) => consultar(pagina, parametros, signal),
  });
  const iniciar = useDescargaVigente(actorId, filtros);
  const datos = rangoInvalido || !consulta.isSuccess ? null : consulta.data;
  const descarga = useMutation({ retry: false, networkMode: 'always', mutationFn: async () => {
    const comprobar = iniciar();
    const signal = AbortSignal.timeout(20000);
    const respuesta = await solicitar(ruta + '?' + new URLSearchParams(parametros), signal);
    const informe = await respuesta.json();
    await comprobar(signal);
    const { crearLibro, descargarLibro, importeMoneda, nombreReporte } = await import('./libro-operativo');
    const filas = presentar(informe, importeMoneda);
    const aplicados = Object.fromEntries(Object.entries(informe.filtros ?? {}).map(([clave, valor]) => [legibles[clave] ?? clave, valor]));
    descargarLibro(nombreReporte(archivo, informe.filtros?.desde, informe.filtros?.hasta), crearLibro({
      titulo, generado: informe.generado_en, filtros: { Alcance: alcance ?? 'Consulta autorizada, máximo 1000 registros', ...aplicados, 'Zona horaria': 'America/Bogota' },
      encabezados: columnas, filas, totales: informe.totales
        ? Object.entries(informe.totales).map(([clave, valor]) => [legibles[clave] ?? clave, clave.endsWith('_cop') ? importeMoneda(valor) : Number(valor)])
        : [['Registros', informe.total]],
    }));
  }, onError: error => {
    if (error instanceof ErrorSesion && error.estado === 422) void consulta.refetch();
  } });
  const excedido = (datos && datos.total > LIMITE_ARCHIVO) || (descarga.error instanceof ErrorSesion && descarga.error.estado === 422);
  const conexion = typeof navigator === 'undefined' || navigator.onLine;
  const boton = !excedido && <Button className="min-h-11" disabled={!datos || descarga.isPending || consulta.isFetching || !conexion}
    onClick={() => descarga.mutate()}><Download aria-hidden="true" /> {descarga.isPending ? 'Preparando archivo…' : 'Exportar a Excel'}</Button>;
  const falloDescarga = mensajeDescarga(descarga.error);
  return <section className="space-y-3">
    {encabezado && <h3 className="font-heading text-xl font-semibold">{titulo}</h3>}
    <form className="grid items-end gap-3 rounded-lg border bg-card p-3 text-sm sm:grid-cols-2 xl:grid-cols-4 [&_input]:min-h-11 [&_input]:min-w-0 [&_label]:min-w-0 [&_button]:h-auto [&_button]:whitespace-normal"
      aria-label={'Filtrar ' + titulo.toLowerCase()} {...formulario} onChange={evento => {
        ajustarFiltros?.(evento);
        formulario.onChange(evento);
      }} onReset={evento => {
        if (inicial) {
          evento.preventDefault();
          for (const campo of evento.currentTarget.elements) if (campo.name) campo.value = '';
        }
        formulario.onReset(); reiniciar?.();
      }}>
      {children}
      {(modificado || (inicial && Object.keys(filtros).length > 0)) && <Button type="reset" variant="outline" className="min-h-11">Limpiar filtros</Button>}
      {accionEnFiltros && boton}
      {rangoInvalido && <p role="alert" className="col-span-full text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {!rangoInvalido && consulta.isPending && <p role="status">Consultando el informe…</p>}
    {consulta.isError && <p role="alert">El informe no está disponible. <Button variant="outline" onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {excedido && <section className="flex gap-3 rounded-xl bg-aviso-suave p-4 text-aviso">
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 space-y-1"><h4 className="font-bold">{datos && datos.total > LIMITE_ARCHIVO ? 'La consulta tiene ' + miles.format(datos.total) + ' ' + unidad : 'La consulta supera ' + miles.format(LIMITE_ARCHIVO) + ' ' + unidad}</h4>
        <p role="alert">Acota {unidad === 'ventas' ? 'las fechas' : 'los filtros'} a {miles.format(LIMITE_ARCHIVO)} {unidad} o menos para generar el archivo. No se generó un archivo parcial.</p></div>
    </section>}
    {datos && <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/35 p-4">
        <div><p className="font-semibold">{miles.format(datos.total)} {unidad} coinciden</p>
          {!excedido && <p className="text-sm text-muted-foreground">El archivo incluye todos los resultados filtrados.</p>}</div>
        {!accionEnFiltros && boton}
      </div>
      {descarga.isError && !excedido && <p role="alert" className="rounded-xl bg-error-suave p-4 text-error">{falloDescarga}</p>}
      {datos.data.length ? <ul className="grid gap-2 lg:grid-cols-2">
        {datos.data.map(fila => <li key={fila.id} className="min-w-0 rounded-lg border bg-card p-3">{mostrar(fila)}</li>)}
      </ul> : <p className="panel-estado">Sin registros para estos filtros.</p>}
      <Paginador pagina={pagina} ultima={datos.last_page} total={datos.total} desde={datos.from ?? datos.desde} hasta={datos.to ?? datos.hasta} hayMas={datos.hayMas} cambiar={cambiarPagina}
        etiqueta={excedido ? 'Muestra de la vista previa' : undefined} />
    </>}
  </section>;
}

const consultarVentasInforme = async (pagina, filtros, signal) => (await solicitar(
  '/api/comercial/ventas?' + new URLSearchParams({ ...filtros, page: pagina }), signal,
)).json();

const legiblesVentas = {
  desde: 'Venta desde', hasta: 'Venta hasta', operaciones: 'Ventas', completas: 'Ventas pagadas', pendientes: 'Ventas con saldo',
  vendido_cop: 'Valor vendido', abonado_cop: 'Abonos registrados', recaudado_cop: 'Recaudo confirmado', saldo_cop: 'Saldo por recaudar',
};

export function InformeVentas({ actorId, inicial, finanzas = false }) {
  return <InformeAutoritativo actorId={actorId} inicial={inicial} ruta="/api/comercial/ventas/informe" titulo="Ventas y recaudos" archivo="ventas"
    encabezado={!finanzas} accionEnFiltros={finanzas} unidad="ventas" legibles={legiblesVentas}
    alcance="Ventas por fecha de venta en Bogotá, de todos los vendedores y estados. Máximo 1.000 ventas por archivo."
    columnas={['Venta', 'Paquete', 'Registro de la venta (UTC)', 'Precio', 'Abonado', 'Recaudado', 'Saldo',
      'Abonos por verificar', 'Máximo para nuevos abonos', 'Identificador técnico']}
    consultar={consultarVentasInforme} mostrar={fila => <div className="space-y-3">
      <div><p className="break-words font-semibold">{(fila.lineas ?? []).map(linea => linea.nombre_paquete).join(' · ') || fila.nombre_paquete}</p>
        <p className="text-sm text-muted-foreground">{fila.folio || 'Venta'} · {fechaColombiana(fila.created_at)}</p></div>
      <ImportesVenta venta={fila} alcance={finanzas ? 'finanzas' : 'completo'} />
    </div>}
    presentar={(datos, importeExcel) => datos.filas.map(fila => [fila.folio || fila.id, fila.paquete, fila.registrada_en,
      importeExcel(fila.precio_cop), importeExcel(fila.abonado_cop), importeExcel(fila.recaudado_cop), importeExcel(fila.saldo_cop),
      importeExcel(fila.por_verificar_cop), importeExcel(fila.maximo_cop), fila.id])}>
    <label>Venta desde<Input name="desde" defaultValue={inicial?.desde} type="date" /></label>
    <label>Venta hasta<Input name="hasta" defaultValue={inicial?.hasta} type="date" /></label>
  </InformeAutoritativo>;
}

function InformeGraduandos({ actorId }) {
  const catalogo = useQuery({ queryKey: ['informe-opciones-graduandos', actorId], queryFn: ({ signal }) => listarFiltrosGraduandos(signal), retry: false });
  const eventos = catalogo.data?.data ?? [];
  const instituciones = [...new Map(eventos.map(evento => [evento.institucion.id, evento.institucion])).values()];
  const [institucion, cambiarInstitucion] = useState('');
  const [evento, cambiarEvento] = useState('');
  const estilo = 'block min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-2';
  function ajustar(cambio) {
    const campo = cambio.target.name;
    if (campo === 'institucion_id') {
      cambiarInstitucion(cambio.target.value);
      cambiarEvento('');
      cambio.currentTarget.elements.evento_id.value = '';
    }
    if (campo === 'evento_id') cambiarEvento(cambio.target.value);
    if (['institucion_id', 'evento_id'].includes(campo)) cambio.currentTarget.elements.ceremonia_id.value = '';
  }
  return <>
    {catalogo.isError && <p role="alert">No se pudo consultar la programación. <Button variant="outline" onClick={() => catalogo.refetch()}>Reintentar</Button></p>}
    <InformeAutoritativo actorId={actorId} ruta="/api/graduandos/informe" titulo="Graduandos" archivo="graduandos" ajustarFiltros={ajustar} reiniciar={() => { cambiarInstitucion(''); cambiarEvento(''); }}
      columnas={['Identificador', 'Nombre', 'Vinculado', 'Inscripciones']} consultar={listarGraduandos}
      mostrar={fila => <><p className="break-words font-semibold">{fila.nombre_completo}</p><p className="text-sm text-muted-foreground">{fila.vinculado ? 'Cuenta vinculada' : 'Sin vínculo de cuenta'}</p></>}
      presentar={datos => datos.filas.map(fila => [String(fila.id), fila.nombre, fila.vinculado ? 'Sí' : 'No', fila.inscripciones])}>
      <label>Buscar graduando<Input name="buscar" type="search" maxLength={150} /></label>
      <label>Institución<select name="institucion_id" className={estilo}><option value="">Todas</option>
        {instituciones.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
      </select></label>
      <label>Evento<select name="evento_id" className={estilo}><option value="">Todos</option>
        {eventos.filter(fila => !institucion || String(fila.institucion.id) === institucion).map(fila => <option key={fila.id} value={fila.id}>
          {fila.nombre.replace(/\d{4}-\d{2}-\d{2}$/u, fechaColombiana)}
        </option>)}
      </select></label>
      <label>Ceremonia<select name="ceremonia_id" className={estilo}><option value="">Todas</option>
        {(eventos.find(fila => String(fila.id) === evento)?.ceremonias ?? []).map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}
      </select></label>
    </InformeAutoritativo>
  </>;
}

export default function Reportes({ actorId, exportar = false, inicial = 'operativo', contexto }) {
  const [informe, elegir] = useState(inicial);
  return <section className="space-y-5">
    <EncabezadoOperativo ayuda={<AyudaModulo id="reportes" />} titulo={exportar ? 'Exportar a Excel' : 'Reportes'} icono={exportar ? FileSpreadsheet : BarChart3}
      descripcion={exportar ? 'Elige un informe para descargar sus resultados con los filtros aplicados.' : 'Consulta los informes operativos y financieros y descarga sus resultados.'} />
    <div className="grid grid-cols-2 gap-2 rounded-xl border bg-card p-3 sm:grid-cols-3 xl:grid-cols-5" role="group" aria-label="Seleccionar informe">
      {tiposInforme.map(([codigo, nombre, Icono]) => <button type="button" key={codigo} aria-pressed={informe === codigo}
        className="flex min-h-11 items-center gap-2 rounded-lg border border-transparent p-2 text-left text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary/40 aria-pressed:bg-[hsl(var(--primary-suave))] aria-pressed:text-[hsl(var(--primary-suave-foreground))]"
        onClick={() => elegir(codigo)}><Icono aria-hidden="true" className="size-4 shrink-0" /> <span className="min-w-0 break-words">{nombre}</span></button>)}
    </div>
    {informe === 'gastos' && <InformeGastos actorId={actorId} contexto={contexto} />}
    {informe === 'operativo' && <ResumenReporte actorId={actorId} />}
    {informe === 'financiero' && <Conciliacion actorId={actorId} />}
    {informe === 'graduandos' && <InformeGraduandos actorId={actorId} />}
    {informe === 'ventas' && <InformeVentas actorId={actorId} />}
    {['programacion', 'recaudos', 'categorias', 'paquetes'].includes(informe) &&
      <InformeAgrupado key={informe} actorId={actorId} tipo={informe === 'categorias' ? 'gastos' : informe} />}
  </section>;
}
