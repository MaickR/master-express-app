import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { leer } from '@/features/institucion/peticiones-http';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { Button } from '@/shared/ui/button';
import { formatoCOP } from './cliente-gastos';

const pesos = z.string().regex(/^-?\d+$/);
const fila = z.object({ ventas: z.number().int(), vendido_cop: pesos, avisado_cop: pesos, registrado_cop: pesos, confirmado_cop: pesos, saldo_cop: pesos, saldo_cancelado_cop: pesos });
const contrato = z.object({ vendedor: fila, portal: fila, total: fila });
const nombres = { vendedor: 'Vendedores', portal: 'Portal', total: 'Total' };
const columnas = [['Origen'], ['Ventas', true], ['Vendido', true], ['Avisado', true], ['Registrado', true], ['Confirmado', true], ['Saldo', true], ['En canceladas', true]];

/** Quién vendió y en qué va el dinero. Avisado todavía no es dinero recibido. */
export default function ResumenOrigenes({ actorId, periodo = {} }) {
  const fechas = Object.fromEntries(Object.entries(periodo).filter(([campo, valor]) => ['desde', 'hasta'].includes(campo) && valor));
  const consulta = useQuery({
    queryKey: ['comercial', actorId, 'origenes', fechas], queryFn: ({ signal }) => leer('/api/comercial/origenes?' + new URLSearchParams(fechas), contrato, signal),
    retry: false, gcTime: 0, refetchInterval: 20000, refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
  });
  return <section aria-labelledby="ventas-por-origen" className="space-y-3">
    <div><h2 id="ventas-por-origen" className="font-heading text-lg font-semibold">Ventas por origen</h2>
      <p className="text-sm text-muted-foreground">Avisado es lo que los graduandos dicen que pagaron y Finanzas todavía no responde.</p></div>
    {consulta.isPending && <p role="status">Consultando los totales…</p>}
    {consulta.isError && <p role="alert">No se pudieron consultar los totales por origen. <Button type="button" variant="outline" onClick={() => consulta.refetch()}>Volver a intentar</Button></p>}
    {consulta.isSuccess && <TablaAdaptable etiqueta="Ventas por origen" columnas={columnas} filas={Object.keys(nombres).map(clave => ({ clave, ...consulta.data[clave] }))}
      presentar={uno => [<strong key="origen">{nombres[uno.clave]}</strong>, uno.ventas, ...['vendido_cop', 'avisado_cop', 'registrado_cop', 'confirmado_cop', 'saldo_cop', 'saldo_cancelado_cop'].map(campo => formatoCOP(uno[campo]))]} />}
  </section>;
}
