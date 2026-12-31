import { useState } from 'react';
import { Input } from '@/shared/ui/input';

export const mediosDePago = ['Efectivo', 'Transferencia', 'Nequi', 'Daviplata', 'Tarjeta', 'Consignación'];
const otro = 'otro';

/** Los medios de siempre se eligen: así Finanzas los encuentra agrupados. El que falte se escribe en «Otro». */
export function CampoMedio({ name = 'medio', id, defaultValue = '', cambiar, disabled, opcional = false, ...accesible }) {
  const conocido = mediosDePago.includes(defaultValue);
  const [elegido, elegir] = useState(conocido ? defaultValue : defaultValue ? otro : '');
  return <span className="grid gap-2">
    <select id={id} name={elegido === otro ? undefined : name} value={elegido} disabled={disabled} required={!opcional} className="campo-base" {...accesible}
      onChange={evento => { elegir(evento.target.value); cambiar?.(evento.target.value === otro ? '' : evento.target.value); }}>
      <option value="" className="texto-indicacion">{opcional ? 'Elige una' : 'Elige cómo pagó'}</option>
      {mediosDePago.map(medio => <option key={medio} value={medio}>{medio}</option>)}
      <option value={otro}>Otro</option>
    </select>
    {elegido === otro && <Input name={name} aria-label="Otro medio de pago" placeholder={opcional ? 'Escribe cuál' : 'Escribe cómo pagó'} maxLength={50} required={!opcional} disabled={disabled}
      defaultValue={conocido ? '' : defaultValue} onChange={evento => cambiar?.(evento.target.value)} {...accesible} />}
  </span>;
}
