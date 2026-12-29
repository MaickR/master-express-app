import { forwardRef } from 'react';
import { Input } from '@/shared/ui/input';

export const CampoImporte = forwardRef(function CampoImporte({ cambiar, ...atributos }, ref) {
  return <Input {...atributos} ref={ref} type="text" inputMode="numeric" onChange={evento => {
    cambiar(evento.target.value.replace(/-/g, '').replace(/^0+(?=[0-9])/, ''), evento.target);
  }} />;
});
