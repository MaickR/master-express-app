import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Operacion, Paginador } from '@/features/ventas/consulta-comercial';
import { formatoCOP } from './cliente-gastos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

const campos = [['fecha_pago', 'Fecha de pago', { type: 'date' }], ['medio', 'Medio de pago', { maxLength: 50, required: false }],
  ['referencia', 'Referencia de pago', { maxLength: 120, required: false }]];
export default function PagosGastos({ actorId }) {
  const [pagina, cambiar] = useState(1);
  const [seleccion, elegir] = useState(null);
  const consulta = useQuery({ queryKey: ['comercial', actorId, 'gastos-pendientes', pagina], retry: false, gcTime: 0,
    queryFn: async ({ signal }) => (await solicitar('/api/comercial/gastos/pendientes?page=' + pagina + '&cuenta_finanzas=' + actorId, signal)).json() });
  return <section className="space-y-3"><h2 className="font-heading text-xl font-semibold">Pagos de gastos</h2>
    {consulta.isError && <p role="status">La consulta de gastos pendientes no está disponible.</p>}
    {consulta.isSuccess && consulta.data.disponible === false && <p>Esta consulta todavía no está habilitada en el entorno.</p>}
    {consulta.isPending && <p role="status">Consultando gastos pendientes…</p>}
    {consulta.isSuccess && consulta.data.disponible !== false && !consulta.data.total && <p>Sin gastos pendientes de pago.</p>}
    {consulta.isSuccess && consulta.data.disponible !== false && consulta.data.data.map(fila => <article className="rounded-lg border p-3 space-y-2 break-words" key={fila.id}>
      <h3>{fila.concepto}</h3><p>{fila.categoria} · {fechaColombiana(fila.fecha.slice(0, 10))} · {formatoCOP(fila.importe_cop)}</p>
      {seleccion !== fila.id
        ? <button type="button" className="min-h-11 underline" onClick={() => elegir(fila.id)}>Confirmar pago de gasto</button>
        : <Operacion actorId={actorId} ruta={'/api/comercial/gastos/' + fila.id + '/pago'} campos={campos}
          etiqueta="Confirmar pago efectivo" confirmacion={'¿Confirmas que pagaste ' + formatoCOP(fila.importe_cop) + ' por este gasto?'}
          alCompletar={() => elegir(null)}><input type="hidden" name="revision" value={fila.revision} /></Operacion>}
    </article>)}
    {consulta.isSuccess && consulta.data.disponible !== false && <Paginador pagina={pagina} ultima={consulta.data.last_page} cambiar={cambiar} />}
  </section>;
}
