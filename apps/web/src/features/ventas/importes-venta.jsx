import { formatoCOP } from '@/features/finanzas/cliente-gastos';

const importes = [
  ['Total de la venta', 'precio_cop'],
  ['Abonos registrados', 'abonado_cop'],
  ['Recaudo confirmado', 'recaudado_cop'],
  ['Abonos por verificar', 'por_verificar_cop'],
  ['Saldo por recaudar', 'saldo_cop'],
  ['Máximo para otro abono', 'maximo_cop'],
];

const cifrasFinanzas = [
  ['Total de la venta', 'precio_cop'],
  ['Recaudo confirmado', 'recaudado_cop'],
  ['Por verificar', 'por_verificar_cop'],
  ['Saldo por cobrar', 'saldo_cop'],
];

export default function ImportesVenta({ venta, alcance = 'completo' }) {
  const visibles = alcance === 'finanzas' ? cifrasFinanzas : importes;
  return <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-center text-[hsl(var(--primary-suave-foreground))] sm:grid-cols-3">
    {visibles.map(([etiqueta, campo]) => <div key={campo} className="min-w-0">
      <dt className="text-xs sm:text-sm">{etiqueta}</dt>
      <dd className="text-base font-bold tabular-nums [overflow-wrap:anywhere] sm:text-lg">
        {venta[campo] == null ? '—' : formatoCOP(venta[campo])}
      </dd>
    </div>)}
  </dl>;
}
