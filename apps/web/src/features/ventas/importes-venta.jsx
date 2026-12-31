import { formatoCOP } from '@/features/finanzas/cliente-gastos';

const importes = [
  ['Total', 'precio_cop'],
  ['Avisó en su portal', 'avisado_cop'],
  ['Pagó', 'abonado_cop'],
  ['Confirmado', 'recaudado_cop'],
  ['Por confirmar', 'por_verificar_cop'],
  ['Le falta', 'maximo_cop'],
];

const cifrasFinanzas = [
  ['Total de la venta', 'precio_cop'],
  ['Avisado en el portal', 'avisado_cop'],
  ['Pagos registrados', 'abonado_cop'],
  ['Confirmado', 'recaudado_cop'],
  ['Por confirmar', 'por_verificar_cop'],
  ['Falta por recibir', 'saldo_cop'],
];

export default function ImportesVenta({ venta, alcance = 'completo' }) {
  // Lo avisado todavía no es un abono: se muestra aparte y no baja el saldo.
  const cifras = { ...venta, avisado_cop: venta.pago_reportado?.importe_cop ?? '0' };
  const visibles = alcance === 'finanzas' ? cifrasFinanzas : importes;
  const conAviso = cifras.avisado_cop !== '0';
  return <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-center text-[hsl(var(--primary-suave-foreground))]">
    {visibles.filter(([, campo]) => campo !== 'avisado_cop' || conAviso)
    // Una venta anulada ya no se cobra.
    .filter(([, campo]) => !venta.anulada_en || !['maximo_cop', 'saldo_cop'].includes(campo)).map(([nombre, campo]) => [campo === 'saldo_cop' && venta.cancelada ? 'En ceremonia cancelada' : nombre, campo]).map(([etiqueta, campo]) => <div key={campo} className="min-w-0">
      <dt className="text-xs sm:text-sm">{etiqueta}</dt>
      <dd className="text-base font-bold tabular-nums [overflow-wrap:anywhere] sm:text-lg">
        {cifras[campo] == null ? '—' : formatoCOP(cifras[campo])}
      </dd>
    </div>)}
  </dl>;
}
