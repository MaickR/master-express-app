import { Download, Scale } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { consultarSesion, ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { formatoCOP } from './cliente-gastos';
import { ambitosCorte, indicadoresCorte, libroCorte, nombreArchivoCorte } from './corte-financiero';

const pesos = z.string().regex(/^-?\d+$/);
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

function Caja({ id, titulo, children, enfocable }) {
  return <section id={id} tabIndex={enfocable ? -1 : undefined} aria-labelledby={id + '-titulo'}
    className="min-w-0 scroll-mt-24 space-y-3 rounded-xl border bg-card p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring sm:p-5">
    <h3 id={id + '-titulo'} className="text-lg font-bold">{titulo}</h3><dl>{children}</dl>
  </section>;
}

/**
 * C01 y C02. Con `nav` conserva filtros en la entrada de Finanzas y comprueba la cuenta con `cuenta_finanzas`.
 * La descarga vuelve a consultar el corte y solo genera el archivo si la cuenta y los filtros siguen vigentes.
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
    if (nav) nav.cambiar(parametros(nuevos), { soloCartera });
    else aplicarLocal(nuevos);
  });
  const [soloCartera, elegirCartera] = useState(Boolean(nav?.contexto?.soloCartera));
  const consultaFiltros = nav ? { ...filtros, cuenta_finanzas: actorId } : filtros;
  const consulta = useConciliacion(actorId, consultaFiltros);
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
    const { crearLibro, descargarLibro, importeExcel } = await import('@/features/reportes/libro-operativo');
    if (!vigente.current.montado) throw new Error('descartada');
    descargarLibro(nombreArchivoCorte(fresco, contexto.soloCartera), crearLibro(libroCorte(fresco, contexto.soloCartera, importeExcel)));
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

  return <section className="space-y-4" aria-label={nivel === 1 ? undefined : 'Conciliación operativa'}>
    {nivel === 1 ? <EncabezadoOperativo nivel={1} titulo="Conciliación" icono={Scale} descripcion={descripcion} acciones={exportar} />
      : <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-heading text-xl font-semibold">Conciliación operativa</h3>
        <p className="text-sm text-muted-foreground">{descripcion}</p></div>{exportar}</div>}
    <form aria-label="Filtrar conciliación" noValidate className="grid items-end gap-3 rounded-xl border bg-card p-4 text-sm font-medium sm:grid-cols-2 lg:grid-cols-3 [&_input]:mt-1.5 [&_input]:font-normal"
      {...formulario} onChange={evento => {
        const valido = evento.currentTarget.checkValidity();
        invalidar(!valido);
        esperar(evento.target.type === 'number' || !valido);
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
      {Object.entries(ambitosCorte).map(([nombre, texto]) =>
        <label key={nombre} className="min-w-0">ID de {texto}<Input name={nombre} type="number" min="1" step="1" inputMode="numeric" placeholder="Opcional" className="!min-h-[46px]" defaultValue={filtros[nombre]} /></label>)}
      {(modificado || Object.keys(filtros).length > 0) && <Button variant="outline" type="reset" className="!min-h-[46px]">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="col-span-full text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
      {invalido && !rangoInvalido && <p role="alert" className="col-span-full text-error">Revisa los filtros. Las fechas llegan hasta hoy en Bogotá y los ID son enteros mayores que cero.</p>}
    </form>
    {consulta.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-error-suave p-4 text-error">
      <span>{consulta.error?.estado === 422 ? 'Revisa las fechas. El corte no puede ser posterior a hoy en Bogotá.' : 'El corte financiero no está disponible.'}</span>
      <Button variant="outline" className="text-foreground" onClick={() => consulta.refetch()}>Reintentar</Button></div>}
    {noDisponible && <p role="status" className="rounded-xl bg-info-suave p-4 text-info">El corte requiere Gastos y no está disponible en este momento.</p>}
    {!bloqueado && consulta.isPending && <p role="status" className="rounded-xl border bg-card p-5">Calculando el corte…</p>}
    {datos && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{soloCartera ? 'Cartera al corte' : 'Movimientos del período'}</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
          <Checkbox checked={soloCartera} onCheckedChange={cambiarModo} className="!h-5 !min-h-0 w-5" />Mostrar solo cartera</label>
      </div>
      {consulta.isFetching && <p role="status" className="sr-only">Actualizando el corte…</p>}
      {!soloCartera && <div className="grid items-start gap-3 sm:grid-cols-2 sm:gap-4">
        <Caja id="corte-caja" titulo="Resultado de caja" enfocable>
          <Fila nombre="Recaudo por confirmación" valor={formatoCOP(datos.recaudado_cop)} />
          <Fila nombre="Gastos por fecha de pago" valor={formatoCOP(datos.gastos_pagados_cop)} />
          <Fila nombre="Resultado de caja" valor={formatoCOP(datos.resultado_caja_cop)} fuerte
            nota={datos.resultado_caja_cop.startsWith('-') ? 'Negativo: los gastos pagados superan el recaudo confirmado del período.' : 'No mide ganancia ni efectivo entregado.'} />
        </Caja>
        <Caja id="corte-ventas" titulo="Ventas y abonos">
          <Fila nombre={datos.ventas === 1 ? '1 venta registrada' : datos.ventas + ' ventas registradas'} valor={formatoCOP(datos.vendido_cop)} />
          <Fila nombre="Abonos registrados" valor={formatoCOP(datos.abonado_cop)} />
          <Fila nombre={datos.abonos_pendientes === 1 ? '1 abono por verificar al corte' : datos.abonos_pendientes + ' abonos por verificar al corte'} valor={formatoCOP(datos.por_confirmar_cop)} />
        </Caja>
      </div>}
      <div className="grid items-start gap-3 sm:grid-cols-2 sm:gap-4">
        <Caja id="corte-cartera" titulo="Cartera al corte">
          <Fila nombre="Saldo acumulado" valor={formatoCOP(datos.cartera_cop)} fuerte />
          <p className="pt-2 text-muted-foreground">Incluye las ventas anteriores al período que aún tenían saldo al cierre del día seleccionado.</p>
        </Caja>
        {!soloCartera && <Caja id="corte-gastos" titulo="Por fecha del gasto">
          <Fila nombre="Gastos vigentes" valor={formatoCOP(datos.gastos_registrados_cop)} />
          <Fila nombre="Gastos anulados" valor={formatoCOP(datos.gastos_anulados_cop)} />
          <Fila nombre="Pendientes al corte" valor={formatoCOP(datos.gastos_pendientes_cop)} />
        </Caja>}
      </div>
      <p className="text-xs text-muted-foreground">{soloCartera ? 'El archivo incluye solo la cartera al corte y su criterio.' : 'El archivo incluye estos indicadores con su criterio, filtros, zona y corte.'}</p>
    </>}
    {descarga.isError && <p role="alert" className="rounded-xl bg-error-suave p-4 text-error">{falloDescarga}</p>}
  </section>;
}
