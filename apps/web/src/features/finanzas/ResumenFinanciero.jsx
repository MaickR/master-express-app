import { useConciliacion } from './conciliacion';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { usarResumen } from '@/features/paneles/cliente-resumen';
import { usarFinanzas } from '@/features/ventas/cliente-comercial';
import { Ventas } from '@/features/ventas/consulta-comercial';
import IndicadorDetallado from '@/shared/components/indicador-detallado';
import { estadoTotalGastos, formatoCOP, usarTotalGastos } from './cliente-gastos';

export default function ResumenFinanciero({ actorId, navegar, atencionInicial }) {
  const [periodo, filtrar] = useState({});
  const [atencion, filtrarAtencion] = useState(atencionInicial);
  const tituloVentas = useRef(null);
  useEffect(() => {
    if (atencionInicial) tituloVentas.current?.focus();
  }, [atencionInicial]);
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(filtrar);
  const gastos = usarTotalGastos(actorId, true, periodo);
  const resumen = usarResumen(actorId);
  const comercial = usarFinanzas(actorId, periodo);
  const corte = useConciliacion(actorId, periodo);
  const k = corte.isSuccess && corte.data.disponible ? corte.data : null;
  const c = comercial.isSuccess ? comercial.data : null;
  const pesos = n => n == null ? 'Sin información disponible' : formatoCOP(n);
  const g = gastos.isSuccess ? gastos.data : null;
  const personas = resumen.isSuccess && resumen.data.graduandos;
  const tarjetas = [
    ['Graduandos', personas?.total, 'Personas registradas, con independencia de sus ventas.', 'registros'],
    ['Ventas registradas', pesos(c?.vendido_cop), 'Valor de los paquetes al momento de la venta.'],
    ['Pagos completos', c?.completas, 'Ventas cuyo saldo confirmado es cero.'],
    ['Pagos pendientes', c?.pendientes, 'Ventas que conservan saldo después del recaudo confirmado.'],
    ['Total abonado', pesos(k?.abonado_cop), 'Todos los abonos registrados, incluidos los que esperan verificación.'],
    ['Recaudos confirmados', pesos(k?.recaudado_cop), 'Abonos que ya tienen confirmación registrada.'],
    ['Abonos pendientes de confirmar', pesos(k?.por_confirmar_cop), 'Importe de abonos registrados que todavía requieren confirmación.'],
    ['Pendiente por cobrar', pesos(k?.cartera_cop), 'Valor vendido menos recaudos confirmados.'],
    ['Gastos registrados vigentes', estadoTotalGastos(gastos), 'Gastos vigentes según la fecha de registro.', 'gastos'],
    ['Importe de gastos anulados', pesos(g?.anulados_cop), 'Importe histórico excluido del total vigente.', 'gastos'],
    ['Gastos efectivamente pagados', pesos(k?.gastos_pagados_cop), 'Pagos según la fecha efectiva.', 'gastos'],
    ['Gastos pendientes de pago', pesos(k?.gastos_pendientes_cop), 'Gastos vigentes del período sin pago al corte.', 'gastos'],
    ['Resultado de caja', pesos(k?.resultado_caja_cop), 'Recaudos confirmados menos gastos pagados del período.'],
  ];
  return <div className="space-y-5"><h2 className="font-heading text-2xl font-bold">Resumen financiero</h2>
    <form aria-label="Filtrar resumen financiero" className="flex flex-wrap items-end gap-3" {...formulario}>
      <label>Desde<Input name="desde" type="date" className="min-h-11" /></label>
      <label>Hasta<Input name="hasta" type="date" className="min-h-11" aria-invalid={rangoInvalido} /></label>
      {modificado && <Button type="reset" variant="outline">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    <p>{Object.keys(periodo).length
      ? 'Ventas y abonos por fecha de registro. Recaudos por fecha de confirmación y pagos de gasto por fecha efectiva. Graduandos corresponde al total general.'
      : 'Acumulado de toda la operación · COP'}</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tarjetas.map(([titulo, valor, descripcion, destino]) =>
      <IndicadorDetallado key={titulo} titulo={titulo} valor={valor ?? 'Sin información disponible'} descripcion={descripcion}
        filas={valor == null ? [] : [[titulo, valor]]} accion={destino === 'registros' ? 'Consultar graduandos' : 'Consultar gastos'}
        alAbrir={destino ? () => navegar(destino) : undefined} />)}</div>
    {[['gastos', gastos], ['finanzas', comercial], ['graduandos', resumen]].map(([nombre, consulta]) => consulta.isError &&
      <button type="button" key={nombre} className="min-h-11 underline" onClick={() => consulta.refetch()}>Reintentar consulta de {nombre}</button>)}
    <Ventas key={JSON.stringify(periodo)} actorId={actorId} periodo={periodo} atencion={atencion} alFiltrarAtencion={filtrarAtencion}
      tituloRef={tituloVentas} />
  </div>;
}
