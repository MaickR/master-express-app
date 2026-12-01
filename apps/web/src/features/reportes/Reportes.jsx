import InformeAgrupado from './informe-agrupado';
import Conciliacion from '@/features/finanzas/conciliacion';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { usarResumen } from '@/features/paneles/cliente-resumen';
import { Paginador } from '@/features/ventas/consulta-comercial';
import { FiltrosGastos } from '@/features/finanzas/GestionGastos';
import { formatoCOP, usarListaGastos, usarOpcionesGastos } from '@/features/finanzas/cliente-gastos';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';

const opcionesVacias = { eventos: [], instituciones: [], categorias: [] };
const filtrarParametros = filtros => Object.fromEntries(Object.entries(filtros).filter(([,v]) => v));
const fechaBogota = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());

function InformeGastos({ actorId }) {
  const [pagina, cambiar] = useState(1);
  const [filtros, filtrar] = useState({});
  const consulta = usarListaGastos(actorId, pagina, filtros);
  const opciones = usarOpcionesGastos(actorId, true);
  const descarga = useMutation({ retry: false, networkMode: 'always', mutationFn: async () => {
    const parametros = new URLSearchParams(filtrarParametros(filtros));
    const respuesta = await solicitar('/api/administracion/gastos/informe?' + parametros, AbortSignal.timeout(20000));
    const datos = await respuesta.json();
    const { crearLibro, descargarLibro, importeExcel } = await import('./libro-operativo');
    const libro = crearLibro({ titulo: 'Gastos', generado: datos.generado_en, filtros: Object.keys(datos.filtros).length ? datos.filtros : { Alcance: 'Todos los gastos' },
      encabezados: ['Referencia', 'Fecha', 'Concepto', 'Categoría', 'Importe COP', 'Estado'],
      filas: datos.filas.map(f => [f.id, f.fecha, f.concepto, f.categoria, importeExcel(f.importe_cop), f.estado]),
      totales: [['Vigentes COP', importeExcel(datos.totales.registrados_cop)], ['Anulados COP', importeExcel(datos.totales.anulados_cop)]] });
    descargarLibro('gastos-' + datos.generado_en.slice(0,10) + '.xlsx', libro);
  } });
  const d = consulta.isSuccess ? consulta.data : null;
  return <div className="space-y-3"><FiltrosGastos opciones={opciones.data ?? opcionesVacias}
    cambiar={n => { filtrar(n); cambiar(1); descarga.reset(); }} />
    {consulta.isPending && <p>Consultando gastos…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar el informe. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {d && <><p>Registros filtrados: {d.total_registros} · Vigentes: {formatoCOP(d.filtrado.registrados_cop)} · Anulados: {formatoCOP(d.filtrado.anulados_cop)}</p>
      <p>La exportación admite hasta 1000 gastos por archivo.</p>
      <Button disabled={descarga.isPending || d.total_registros > 1000} onClick={() => descarga.mutate()}>Descargar gastos en Excel</Button>
      {descarga.isError && <p role="alert">{descarga.error instanceof ErrorSesion && descarga.error.aviso.includes('1000') ? 'Acota los filtros a 1000 gastos por archivo.' : 'No se pudo generar el archivo. Revisa los filtros y vuelve a intentar.'}</p>}
      {d.data.map(f => <article key={f.id} className="rounded-lg border p-3 break-words"><strong>{f.concepto}</strong><p>{fechaColombiana(f.fecha)} · {f.categoria} · {f.estado} · {formatoCOP(f.importe_cop)}</p></article>)}
      <Paginador pagina={pagina} ultima={d.ultima_pagina} cambiar={cambiar} /></>}
  </div>;
}

function ResumenReporte({ actorId }) {
  const consulta = usarResumen(actorId);
  const d = consulta.isSuccess ? consulta.data : null;
  const filas = !d ? [] : [
    ['Graduandos', d.graduandos?.total], ['Inscripciones', d.graduandos?.inscripciones], ['Instituciones', d.instituciones],
    ['Eventos', d.eventos?.total], ['Ceremonias', d.eventos?.ceremonias], ['Paquetes', d.paquetes], ['Colaboradores', d.colaboradores.total],
  ];
  const titulo = 'Resumen operativo';
  const descarga = useMutation({ mutationFn: async () => {
    const { crearLibro, descargarLibro, importeExcel } = await import('./libro-operativo');
    descargarLibro('resumen-operativo-' + fechaBogota() + '.xlsx', crearLibro({
      titulo, generado: new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' }), filtros: { Período: 'Acumulado general' },
      encabezados: ['Indicador', 'Valor'], filas: filas.map(([k,v]) => [k, v == null ? 'Sin información disponible' : k.endsWith('COP') ? importeExcel(v) : v]), totales: [],
    }));
  } });
  return <section className="space-y-3"><p>Acumulado general · Bogotá</p>
    {consulta.isPending && <p>Consultando indicadores…</p>}{consulta.isError && <p role="alert">Informe no disponible. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {d && <><p>Actualizado · {fechaColombiana(consulta.dataUpdatedAt)}</p>
      <dl className="grid gap-2 sm:grid-cols-2">{filas.map(([k,v]) => <div className="rounded-xl border p-3" key={k}><dt>{k}</dt><dd>{v == null ? 'Sin información disponible' : k.endsWith('COP') ? formatoCOP(v) : v}</dd></div>)}</dl>
      <Button disabled={descarga.isPending} onClick={() => descarga.mutate()}>Descargar resumen en Excel</Button>
      {descarga.isError && <p role="alert">No se pudo generar el archivo.</p>}</>}
  </section>;
}

function InformeAutoritativo({ actorId, ruta, titulo, archivo, columnas, presentar, porPeriodo = false, filtrosAdicionales = [] }) {
  const [filtros, filtrar] = useState({});
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(filtrar);
  const consulta = useQuery({ queryKey: ['informe-autoritativo', actorId, ruta, filtros], gcTime: 0, retry: false, queryFn: async ({ signal }) => {
    const respuesta = await solicitar(ruta + '?' + new URLSearchParams(filtros), signal);
    return respuesta.json();
  } });
  const datos = consulta.data;
  const descarga = useMutation({ retry: false, mutationFn: async () => {
    const respuesta = await solicitar(ruta + '?' + new URLSearchParams(filtros), AbortSignal.timeout(20000));
    const informe = await respuesta.json();
    const { crearLibro, descargarLibro, importeExcel } = await import('./libro-operativo');
    const filas = presentar(informe, importeExcel);
    descargarLibro(archivo + '-' + String(informe.generado_en).slice(0, 10) + '.xlsx', crearLibro({
      titulo, generado: informe.generado_en, filtros: { Alcance: 'Consulta autorizada, máximo 1000 registros', ...informe.filtros },
      encabezados: columnas, filas, totales: informe.totales ? Object.entries(informe.totales).map(([clave, valor]) => [clave, typeof valor === 'string' ? importeExcel(valor) : valor]) : [['Registros', informe.total]],
    }));
  } });
  return <section className="space-y-3">
    <p>La exportación admite hasta 1000 registros por archivo.</p>
    <form className="flex flex-wrap items-end gap-3" aria-label={'Filtrar ' + titulo.toLowerCase()} {...formulario}>
      {porPeriodo && <><label>Venta desde<input name="desde" type="date" className="block min-h-11 rounded border bg-background p-2" /></label>
        <label>Venta hasta<input name="hasta" type="date" className="block min-h-11 rounded border bg-background p-2" /></label></>}
      {filtrosAdicionales.map(([nombre, etiqueta, tipo]) =>
        <label key={nombre}>{etiqueta}<Input name={nombre} type={tipo} min={tipo === 'number' ? 1 : undefined} /></label>)}
      {modificado && <Button type="reset" variant="outline">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {consulta.isPending && <p role="status">Consultando el informe…</p>}
    {consulta.isError && <p role="alert">{consulta.error instanceof ErrorSesion && consulta.error.aviso.includes('1000') ? 'Acota la consulta a 1000 registros por archivo.' : 'El informe no está disponible. Vuelve a intentar.'} <Button variant="outline" onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {datos && <><p>Generado · {fechaColombiana(datos.generado_en)}. Registros incluidos: {datos.filas.length}{datos.total != null ? ` de ${datos.total}` : ''}.</p>
      <Button disabled={descarga.isPending || consulta.isFetching || rangoInvalido} onClick={() => descarga.mutate()}>Descargar Excel</Button>
      {descarga.isError && <p role="alert">No se pudo generar el archivo. Vuelve a intentar.</p>}</>}
  </section>;
}

export function InformeVentas({ actorId }) {
  return <InformeAutoritativo actorId={actorId} ruta="/api/comercial/ventas/informe" titulo="Ventas" archivo="ventas" porPeriodo
    columnas={['Venta', 'Paquete', 'Registro de la venta', 'Precio COP', 'Abonado COP', 'Recaudado COP', 'Saldo COP']}
    presentar={(datos, importeExcel) => datos.filas.map(fila => [fila.id, fila.paquete, fila.registrada_en,
      importeExcel(fila.precio_cop), importeExcel(fila.abonado_cop), importeExcel(fila.recaudado_cop), importeExcel(fila.saldo_cop)])} />;
}

export default function Reportes({ actorId, exportar = false }) {
  const [informe, elegir] = useState('operativo');
  return <section className="space-y-4"><h2 className="font-heading text-2xl font-bold">{exportar ? 'Exportar a Excel' : 'Reportes'}</h2>
    <label className="block">Informe<select className="mt-1 block min-h-11 w-full rounded border bg-background p-2" value={informe} onChange={e => elegir(e.target.value)}>
      <option value="operativo">Resumen operativo</option>
      <option value="financiero">Resumen financiero y cartera</option>
      <option value="gastos">Gastos por período</option>
      <option value="graduandos">Graduandos</option>
      <option value="ventas">Ventas y recaudos</option>
      <option value="programacion">Programación por institución y sede</option>
      <option value="recaudos">Recaudos por medio de pago</option>
      <option value="categorias">Gastos por categoría</option>
      <option value="paquetes">Paquetes por estado</option>
    </select></label>
    {informe === 'gastos' && <InformeGastos actorId={actorId} />}
    {informe === 'operativo' && <ResumenReporte actorId={actorId} />}
    {informe === 'financiero' && <Conciliacion actorId={actorId} />}
    {informe === 'graduandos' && <InformeAutoritativo actorId={actorId} ruta="/api/graduandos/informe" titulo="Graduandos" archivo="graduandos"
      filtrosAdicionales={[[ 'buscar', 'Buscar graduando', 'text' ], ['institucion_id', 'ID de institución', 'number'], ['evento_id', 'ID de evento', 'number'], ['ceremonia_id', 'ID de ceremonia', 'number']]}
      columnas={['Identificador', 'Nombre', 'Vinculado', 'Inscripciones']}
      presentar={datos => datos.filas.map(fila => [String(fila.id), fila.nombre, fila.vinculado ? 'Sí' : 'No', fila.inscripciones])} />}
    {informe === 'ventas' && <InformeVentas actorId={actorId} />}
    {['programacion', 'recaudos', 'categorias', 'paquetes'].includes(informe) &&
      <InformeAgrupado key={informe} actorId={actorId} tipo={informe === 'categorias' ? 'gastos' : informe} />}
  </section>;
}
