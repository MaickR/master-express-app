import { BarChart3, PiggyBank, Wallet } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { useConciliacion } from './conciliacion';
import { useEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/shared/ui/button';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { usarResumen } from '@/features/paneles/cliente-resumen';
import { usarFinanzas } from '@/features/ventas/cliente-comercial';
import { Ventas } from '@/features/ventas/consulta-comercial';
import IndicadorDetallado from '@/shared/components/indicador-detallado';
import { estadoTotalGastos, formatoCOP, usarTotalGastos } from './cliente-gastos';
import ResumenOrigenes from './resumen-origenes';
import { CampoFecha } from '@/shared/components/campo-fecha';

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
  const falta = consulta => consulta.isPending ? 'Cargando…' : 'Sin información disponible';
  const pesos = (n, consulta = corte) => n == null ? falta(consulta) : formatoCOP(n);
  const g = gastos.isSuccess ? gastos.data : null;
  const personas = resumen.isSuccess && resumen.data.graduandos;
  const grupos = [
    ['Ingresos y cartera', [
      ['Ventas registradas', pesos(c?.vendido_cop, comercial), 'Valor de los paquetes al momento de la venta.'],
      ['Recaudos confirmados', pesos(k?.recaudado_cop), 'Abonos que ya tienen confirmación registrada.'],
      ['Cartera · Pendiente por cobrar', pesos(k?.cartera_cop), 'Valor vendido menos recaudos confirmados, sin las ceremonias canceladas.'],
      ['En ceremonias canceladas', pesos(k?.cartera_cancelada_cop), 'Saldo de ventas de ceremonias canceladas. No suma en la cartera.'],
      ['Total abonado', pesos(k?.abonado_cop), 'Todos los abonos registrados, incluidos los que esperan verificación.'],
      ['Abonos pendientes de confirmar', pesos(k?.por_confirmar_cop), 'Importe de abonos que requieren confirmación.'],
      ['Pagos completos', c?.completas ?? falta(comercial), 'Ventas cuyo saldo confirmado es cero.'],
      ['Pagos pendientes', c?.pendientes ?? falta(comercial), 'Ventas que conservan saldo después del recaudo confirmado, sin las ceremonias canceladas.'],
    ]],
    ['Gastos de la operación', [
      ['Gastos registrados vigentes', estadoTotalGastos(gastos), 'Gastos vigentes según la fecha de registro.', 'gastos'],
      ['Gastos efectivamente pagados', pesos(k?.gastos_pagados_cop), 'Pagos según la fecha efectiva.', 'gastos'],
      ['Gastos pendientes de pago', pesos(k?.gastos_pendientes_cop), 'Gastos vigentes del período sin pago al corte.', 'gastos'],
      ['Importe de gastos anulados', pesos(g?.anulados_cop, gastos), 'Importe histórico excluido del total vigente.', 'gastos'],
    ]],
    ['Operación', [
      ['Graduandos', (personas || null)?.total ?? falta(resumen), 'Personas registradas, con independencia de sus ventas.', 'registros'],
    ]],
  ];
  const caja = pesos(k?.resultado_caja_cop);
  return <div className="space-y-5">
    <EncabezadoOperativo ayuda={<AyudaModulo id="resumen-financiero" />} titulo="Resumen financiero" icono={PiggyBank}
      descripcion="Consulta recaudos, cartera y egresos durante el período seleccionado."
      acciones={<><Button type="button" variant="outline" className="min-h-11" onClick={() => navegar('reportes', 'financiero')}>Conciliación</Button>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => navegar('reportes')}><BarChart3 aria-hidden="true" /> Reportes</Button></>} />
    <form aria-label="Filtrar resumen financiero" className="panel-filtros" {...formulario}>
      <label>Desde<CampoFecha name="desde" /></label>
      <label>Hasta<CampoFecha name="hasta" aria-invalid={rangoInvalido} /></label>
      {modificado && <Button type="reset" variant="outline">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    <p className="text-sm text-muted-foreground">{Object.keys(periodo).length
      ? 'Ventas y abonos por fecha de registro. Recaudos por fecha de confirmación y pagos de gasto por fecha efectiva. Graduandos corresponde al total general.'
      : 'Acumulado de toda la operación'}</p>
    <IndicadorDetallado titulo="Resultado de caja" valor={caja} icono={Wallet}
      descripcion="Recaudos confirmados menos gastos pagados." filas={k ? [['Resultado de caja', caja]] : []} destacado />
    {grupos.map(([grupo, tarjetas]) => <section key={grupo} className="space-y-2">
      <h3 className="font-heading text-lg font-semibold">{grupo}</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{tarjetas.map(([titulo, valor, descripcion, destino]) =>
        <IndicadorDetallado key={titulo} titulo={titulo} valor={valor} descripcion={descripcion}
          filas={valor == null ? [] : [[titulo, valor]]} accion={destino === 'registros' ? 'Consultar graduandos' : 'Consultar gastos'}
          alAbrir={destino ? () => navegar(destino) : undefined} />)}</div>
    </section>)}
    <ResumenOrigenes actorId={actorId} periodo={periodo} />
    {[['gastos', gastos], ['finanzas', comercial], ['graduandos', resumen], ['conciliación', corte]].map(([nombre, consulta]) => consulta.isError &&
      <button type="button" key={nombre} className={buttonVariants({ variant: 'outline' })} onClick={() => consulta.refetch()}>Reintentar consulta de {nombre}</button>)}
    <Ventas actorId={actorId} periodo={periodo} atencion={atencion} alFiltrarAtencion={filtrarAtencion}
      tituloRef={tituloVentas} />
  </div>;
}
