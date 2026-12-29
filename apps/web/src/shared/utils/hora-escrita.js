const dos = numero => String(numero).padStart(2, '0');

/** De 24 horas a lo que se elige en pantalla. */
export function leerHora(texto) {
  const partes = /^([01]\d|2[0-3]):([0-5]\d)/.exec(texto ?? '');
  if (!partes) return null;
  const hora = Number(partes[1]);
  return { hora: hora % 12 || 12, minuto: Number(partes[2]), tarde: hora >= 12 };
}
export const escribirHora = ({ hora, minuto, tarde }) => dos(hora % 12 + (tarde ? 12 : 0)) + ':' + dos(minuto);
