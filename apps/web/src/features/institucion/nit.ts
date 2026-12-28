const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43];

export const ayudaNit = 'Escríbelo con o sin puntos y guion.';

export function digitoNit(numero: string): number {
  const suma = [...numero].reverse().reduce((total, cifra, posicion) => total + Number(cifra) * pesos[posicion], 0);
  const resto = suma % 11;
  return resto < 2 ? resto : 11 - resto;
}

export type LecturaNit = { numero: string; error?: undefined } | { numero?: undefined; error: string };

/** Mismas reglas que `App\Servicios\Nit`: se guarda el número solo y el dígito se calcula. */
export function leerNit(entrada: string): LecturaNit {
  const limpio = entrada.replace(/[.\s]/gu, '');
  if (!/^[0-9]+(?:-[0-9]?)?$/.test(limpio)) {
    return { error: /^[0-9-]+$/.test(limpio) ? 'Tiene números de más. Revísalo.' : 'El NIT solo lleva números.' };
  }
  let [numero, digito = ''] = limpio.split('-');
  numero = numero.replace(/^0+/, '');
  if (!digito && numero.length === 10) [numero, digito] = [numero.slice(0, 9), numero[9]];
  if (numero.length < 8) return { error: `Le faltan números. ${ayudaNit}` };
  if (numero.length > 10) return { error: 'Tiene números de más. Revísalo.' };
  const correcto = digitoNit(numero);
  if (digito && Number(digito) !== correcto) return { error: `El último número no corresponde. Debería ser ${correcto}.` };
  return { numero };
}

export function mostrarNit(numero: string): string {
  return /^[0-9]{1,10}$/.test(numero) ? `${numero.replace(/\B(?=(\d{3})+$)/g, '.')}-${digitoNit(numero)}` : numero;
}

/** Lo que se dice mientras la persona escribe. Un NIT a medias no es todavía un error. */
export function avisoNit(entrada: string): { tono: 'normal' | 'correcto' | 'error'; texto: string } {
  if (!entrada.trim()) return { tono: 'normal', texto: ayudaNit };
  const lectura = leerNit(entrada);
  if (lectura.numero) return { tono: 'correcto', texto: `Se guarda como ${mostrarNit(lectura.numero)}` };
  if (lectura.error?.startsWith('Le faltan')) return { tono: 'normal', texto: ayudaNit };
  return { tono: 'error', texto: lectura.error ?? ayudaNit };
}
