import { useEffect, useRef, useState } from 'react';
import { CircleCheck, RefreshCw } from 'lucide-react';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Button } from '@/shared/ui/button';
import { formatoCOP } from './cliente-gastos';

export function AvisoResultado({ referencia, estado }) {
  if (estado?.fase !== 'incierto') return null;
  return <section className="space-y-2 rounded-xl bg-aviso-suave p-4 text-aviso">
    <h2 ref={referencia} tabIndex={-1} className="aviso-linea font-bold">Resultado por comprobar</h2>
    <p role="status">{estado.mensaje ?? 'El recibo figura pendiente. Consulta el estado antes de intentar nuevamente.'}</p>
  </section>;
}

export default function ConfirmacionRecaudo({ flujo, venta, recibo, actorId, aviso }) {
  const [abierta, abrir] = useState(false);
  const estado = flujo.estado(venta, recibo);
  const fase = estado?.fase;
  const ocupada = fase === 'enviando' || fase === 'consultando';
  const resultado = useRef(null);
  const accion = useRef(null);
  const veniaDe = useRef(fase);
  useEffect(() => {
    if (!ocupada) return undefined;
    document.body.dataset.operacion = 'activa';
    return () => { delete document.body.dataset.operacion; };
  }, [ocupada]);
  useEffect(() => {
    if (fase !== veniaDe.current && ['enviando', 'consultando'].includes(veniaDe.current)) {
      (resultado.current ?? aviso.current ?? accion.current)?.focus();
    }
    veniaDe.current = fase;
  }, [aviso, fase]);
  const propia = recibo.registrado_por === actorId;
  const referencia = recibo.serie + ' · ' + recibo.referencia_fisica;
  const importe = formatoCOP(recibo.importe_cop);
  const persona = venta.nombre || 'Graduando sin nombre disponible';
  const paquetes = venta.lineas.map(linea => linea.nombre_paquete).join(' · ');

  if (recibo.confirmado_en) return estado && <p ref={resultado} tabIndex={-1} role="status" className="rounded-xl bg-exito-suave p-4 text-exito">
    {recibo.confirmado_por === actorId ? 'Recaudo confirmado.' : 'Otra persona confirmó este recaudo.'} Consulta arriba la fecha y quién lo confirmó.
  </p>;
  if (propia) return <p role="status" className="rounded-xl bg-info-suave p-4 text-info">
    Registraste este abono. Otra persona de Finanzas debe confirmar este recaudo.
  </p>;

  return <>
    {fase === 'volver-a-cotejar' && <p role="status" className="rounded-xl bg-aviso-suave p-4 text-aviso">{estado.mensaje}</p>}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {fase !== 'incierto' && <p role={ocupada || fase === 'reintentar' ? 'status' : undefined} className="text-muted-foreground">
        {fase === 'enviando' ? 'Confirmando recaudo…' : fase === 'consultando' ? 'Consultando el estado del recibo…'
          : fase === 'reintentar' ? 'El recibo sigue pendiente. Si los datos coinciden, puedes intentar la confirmación nuevamente.'
            : 'Verifica la referencia, el medio y el importe completo.'}
      </p>}
      {fase === 'incierto'
        ? <Button ref={accion} className="w-full sm:w-auto" disabled={estado.hasta > Date.now()} onClick={() => void flujo.actuar(venta, recibo, 'consultar')}>
          <RefreshCw aria-hidden />Consultar estado
        </Button>
        : <Button ref={accion} className="w-full sm:w-auto" disabled={ocupada} onClick={() => abrir(true)}>
          <CircleCheck aria-hidden />{fase === 'reintentar' ? 'Intentar nuevamente' : 'Confirmar recaudo'}
        </Button>}
    </div>
    {abierta && !ocupada && <ConfirmacionAccion abierta cambiar={abrir} titulo="Confirmar recaudo" accion="Confirmar recaudo"
      descripcion={<>¿Confirmas que recibiste <strong>{importe}</strong> de <strong>{persona}</strong> por {recibo.medio} para el recibo <strong>{referencia}</strong>?</>}
      detalle={<p className="text-sm [overflow-wrap:anywhere]"><strong>{paquetes}</strong>{venta.ceremonia && ' · ' + venta.ceremonia}
        <span className="block text-muted-foreground">{venta.folio || 'Venta relacionada'}</span></p>}
      confirmar={() => void flujo.actuar(venta, recibo, fase === 'reintentar' ? 'reintentar' : 'nueva')} />}
  </>;
}
