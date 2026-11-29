import { Card, CardContent } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { estadoTotalGastos, formatoCOP, usarTotalGastos } from './cliente-gastos';

export default function ResumenFinanciero({ actorId }) {
  const total = usarTotalGastos(actorId);

  return (
    <div className="space-y-4">
      <h2 className="font-heading text-2xl font-bold">Resumen financiero</h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        {[
          ['Gastos registrados vigentes', estadoTotalGastos(total)],
          ['Importe de gastos anulados', total.data && !total.isError ? formatoCOP(total.data.anulados_cop) : 'Sin información disponible'],
          ['Gastos pagados', 'Sin información disponible'],
          ['Ventas registradas', 'Pendiente de gestión de ventas'],
          ['Recaudos confirmados', 'Pendiente de gestión de recaudos'],
          ['Pendiente por cobrar', 'Pendiente de gestión de ventas y recaudos'],
          ['Resultado financiero', 'Pendiente de ventas, recaudos y confirmación de pagos'],
        ].map(([etiqueta, valor]) => (
          <Card key={etiqueta}>
            <CardContent className="space-y-1 p-4">
              <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
              <dd className="break-words font-semibold tabular-nums">{valor}</dd>
            </CardContent>
          </Card>
        ))}
      </dl>
      {total.isError && (
        <div role="alert" className="space-y-2">
          <p>No se pudieron consultar los totales de gastos.</p>
          <Button variant="outline" className="min-h-11" onClick={() => total.refetch()}>Volver a intentar</Button>
        </div>
      )}
    </div>
  );
}
