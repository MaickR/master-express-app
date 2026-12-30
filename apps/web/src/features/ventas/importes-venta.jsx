import { formatoCOP } from '@/features/finanzas/cliente-gastos';

const importes = [
  ['Total de la venta', 'precio_cop'],
  ['Avisado en el portal', 'avisado_cop'],
  ['Abonos registrados', 'abonado_cop'],
  ['Recaudo confirmado', 'recaudado_cop'],
  ['Abonos por verificar', 'por_verificar_cop'],
  ['Saldo por recaudar', 'saldo_cop'],
];

const cifrasFinanzas = [
  ['Total de la venta', 'precio_cop'],
  ['Avisado en el portal', 'avisado_cop'],
  ['Registrado', 'abonado_cop'],
  ['Recaudo confirmado', 'recaudado_cop'],
  ['Por verificar', 'por_verificar_cop'],
  ['Saldo por cobrar', 'saldo_cop'],
];

export default function ImportesVenta({ venta, alcance = 'completo' }) {
  // Lo avisado todavía no es un abono: se muestra aparte y no baja el saldo.
  const cifras = { ...venta, avisado_cop: venta.pago_reportado?.importe_cop ?? '0' };
  const visibles = alcance === 'finanzas' ? cifrasFinanzas : importes;
  return <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-center text-[hsl(var(--primary-suave-foreground))] sm:grid-cols-3">
    {visibles.map(([nombre, campo]) => [campo === 'saldo_cop' && venta.cancelada ? 'En ceremonia cancelada' : nombre, campo]).map(([etiqueta, campo]) => <div key={campo} className="min-w-0">
      <dt className="text-xs sm:text-sm">{etiqueta}</dt>
      <dd className="text-base font-bold tabular-nums [overflow-wrap:anywhere] sm:text-lg">
        {cifras[campo] == null ? '—' : formatoCOP(cifras[campo])}
      </dd>
    </div>)}
  </dl>;
}
