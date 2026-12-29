import { forwardRef } from 'react';
import { Input } from '@/shared/ui/input';
import { soloCantidad, soloCelular } from '@/shared/utils/numeros-escritos';

/** Lo que no cabe no se escribe: el campo se limpia antes de que la pantalla lea el valor. */
export const alEscribir = (limpiar, onChange) => evento => {
  const limpio = limpiar(evento.target.value);
  if (limpio !== evento.target.value) evento.target.value = limpio;
  onChange?.(evento);
};

/** @type {import('react').ForwardRefExoticComponent<any>} */
export const CampoCantidad = forwardRef(function CampoCantidad({ onChange, maximo, ...atributos }, ref) {
  return <Input autoComplete="off" {...atributos} ref={ref} type="text" inputMode="numeric" onChange={alEscribir(texto => soloCantidad(texto, maximo), onChange)} />;
});

/** @type {import('react').ForwardRefExoticComponent<any>} */
export const CampoCelular = forwardRef(function CampoCelular({ onChange, ...atributos }, ref) {
  return <Input placeholder="Escribe los 10 dígitos" autoComplete="tel-national" {...atributos} ref={ref} type="tel" inputMode="numeric" onChange={alEscribir(soloCelular, onChange)} />;
});
