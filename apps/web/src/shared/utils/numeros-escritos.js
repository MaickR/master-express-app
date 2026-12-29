/** Celular de Colombia: diez dígitos. Quita espacios, signos y el +57 de lo que se pega o llega de un archivo. */
export function soloCelular(texto) {
  const digitos = String(texto ?? '').replace(/\D/g, '');
  const sinPais = digitos.replace(/^(?:00)?57/, '');
  return sinPais.slice(0, 10);
}
export const celularCompleto = texto => /^\d{10}$/.test(texto ?? '');
export const FALTA_CELULAR = 'Escribe los 10 dígitos del celular, sin espacios ni signos.';

/** Una cantidad son solo dígitos: ni signo menos, ni decimales, ni letras. */
export function soloCantidad(texto, maximo) {
  const digitos = String(texto ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return maximo !== undefined && digitos !== '' && Number(digitos) > maximo ? String(maximo) : digitos;
}
