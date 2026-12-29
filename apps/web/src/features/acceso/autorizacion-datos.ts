/** Es el mismo texto y la misma versión de `AutorizacionDeDatos` en Laravel, que rechaza cualquier otra. */
export const VERSION_AUTORIZACION = '2026-12-29';
export const TEXTO_AUTORIZACION = 'Autorizo a Master Express a usar los datos y las fotos del graduando para organizar su graduación, atender su compra y entregarle sus fotos. Puedo pedir que se corrijan o se eliminen escribiendo a Master Express.';
export const resumenAutorizacion = (menor: boolean) =>
  (menor ? 'Mi acudiente autoriza' : 'Autorizo') + ' el uso de mis datos y mis fotos para esta graduación.';
