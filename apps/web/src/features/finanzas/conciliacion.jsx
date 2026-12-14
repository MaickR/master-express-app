import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import IndicadorDetallado from '@/shared/components/indicador-detallado';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { formatoCOP } from './cliente-gastos';

const etiquetas = {
  ventas: ['Ventas registradas', 'Operaciones por fecha de venta.'],
  vendido_cop: ['Valor vendido', 'Precio conservado al registrar la venta.'],
  abonado_cop: ['Abonos registrados', 'Importe por fecha de registro del abono.'],
  recaudado_cop: ['Recaudos confirmados', 'Importe por fecha de confirmación del recaudo.'],
  abonos_pendientes: ['Abonos pendientes de confirmar', 'Abonos del período sin confirmación al corte.'],
  por_confirmar_cop: ['Importe pendiente de confirmar', 'Importe de esos abonos sin confirmación.'],
  cartera_cop: ['Cartera a la fecha de corte', 'Ventas acumuladas al corte menos recaudos confirmados hasta esa fecha.'],
  gastos_registrados_cop: ['Gastos registrados vigentes', 'Gastos por fecha de registro, vigentes en la fecha de corte.'],
  gastos_anulados_cop: ['Gastos anulados', 'Registros excluidos de gastos vigentes al corte.'],
  gastos_pagados_cop: ['Gastos efectivamente pagados', 'Pagos confirmados según su fecha efectiva.'],
  gastos_pendientes_cop: ['Gastos pendientes de pago', 'Gastos vigentes del período sin pago efectivo a la fecha de corte.'],
  resultado_caja_cop: ['Resultado de caja', 'Recaudos confirmados del período menos gastos pagados durante el mismo período.'],
};

export function useConciliacion(actorId, filtros = {}) {
  return useQuery({
    queryKey: ['conciliacion', actorId, filtros], retry: false, gcTime: 0, refetchInterval: 20000,
    queryFn: async ({ signal }) => (await solicitar('/api/comercial/conciliacion?' + new URLSearchParams(filtros), signal)).json(),
  });
}

export default function Conciliacion({ actorId, inicial, foco }) {
  const [filtros, aplicar] = useState(inicial ?? {});
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(aplicar);
  const [soloCartera, elegirCartera] = useState(false);
  const consulta = useConciliacion(actorId, inicial ? { ...filtros, cuenta_finanzas: actorId } : filtros);
  useEffect(() => {
    if (consulta.isSuccess && ['recaudado_cop', 'resultado_caja_cop'].includes(foco)) {
      document.getElementById('corte-' + foco)?.querySelector('button')?.focus();
    }
  }, [consulta.isSuccess, foco]);
  const datos = !rangoInvalido && consulta.isSuccess && consulta.data.disponible ? consulta.data : null;
  const campos = soloCartera ? ['cartera_cop'] : Object.keys(etiquetas);
  const descarga = useMutation({ retry: false, mutationFn: async () => {
    const { crearLibro, descargarLibro, importeExcel } = await import('@/features/reportes/libro-operativo');
    const titulo = soloCartera ? 'Cartera' : 'Corte financiero';
    descargarLibro((soloCartera ? 'cartera-' : 'conciliacion-') + datos.generado_en.slice(0, 10) + '.xlsx', crearLibro({
      titulo, generado: datos.generado_en, filtros: { ...datos.filtros, Corte: datos.corte, Zona: datos.zona },
      encabezados: ['Indicador', 'Valor', 'Criterio'],
      filas: campos.map(campo => [etiquetas[campo][0], importeExcel(datos[campo]), etiquetas[campo][1]]),
      totales: [],
    }));
  } });
  return <section className="space-y-4" aria-labelledby="corte-financiero">
    <h2 id="corte-financiero" className="font-heading text-xl font-semibold">Conciliación operativa</h2>
    <form aria-label="Filtrar conciliación" className="grid items-end gap-3 rounded-xl border bg-card p-3 text-sm sm:grid-cols-2 lg:grid-cols-3 [&_input]:min-h-11" {...formulario} onReset={evento => {
        if (inicial) {
          evento.preventDefault();
          for (const campo of evento.currentTarget.elements) if (campo.name) campo.value = '';
        }
        formulario.onReset();
      }}>
      <label>Desde<Input name="desde" type="date" defaultValue={inicial?.desde} /></label>
      <label>Hasta y fecha de corte<Input name="hasta" type="date" defaultValue={inicial?.hasta} /></label>
      {Object.entries({ institucion_id: 'institución', evento_id: 'evento', ceremonia_id: 'ceremonia' }).map(([nombre, texto]) =>
        <label key={nombre}>Identificador de {texto}<Input name={nombre} type="number" min="1" /></label>)}
      {(modificado || filtros.desde || filtros.hasta) && <Button className="self-end" variant="outline" type="reset">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {consulta.isError && <p role="alert">El corte financiero no está disponible. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {!rangoInvalido && consulta.isSuccess && !datos && <p>El corte financiero todavía no está disponible.</p>}
    {consulta.isPending && <p role="status">Calculando indicadores…</p>}
    {datos && <><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/35 p-3">
      <p className="text-sm">Fecha de corte · {fechaColombiana(datos.corte)}</p>
      <Button className="min-h-11" onClick={() => descarga.mutate()} disabled={descarga.isPending}><Download aria-hidden="true" /> Exportar a Excel</Button>
      </div>
      <label className="block"><input type="checkbox" checked={soloCartera} onChange={evento => elegirCartera(evento.target.checked)} /> Mostrar solo cartera</label>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{campos.map(campo =>
        <div id={'corte-' + campo} key={campo} className="scroll-mt-24"><IndicadorDetallado titulo={etiquetas[campo][0]} descripcion={etiquetas[campo][1]}
          valor={campo.endsWith('_cop') ? formatoCOP(datos[campo]) : datos[campo]} /></div>)}</div>
      {descarga.isError && <p role="alert">No se pudo descargar el archivo.</p>}</>}
  </section>;
}
