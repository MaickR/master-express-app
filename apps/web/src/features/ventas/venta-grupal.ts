// Cuentas de una venta a una o varias personas. Los valores son pesos enteros en texto, como los entrega la API.
export type Comprado = { paquete_id: number | string; estado: 'vendido' | 'pago_avisado' | 'pedido'; folio?: string | null; venta_id?: string | null; origen?: string; copia_autorizada?: boolean };
export type Persona = { id: number | string; nombre: string; celular?: string | null; ceremonia?: string; paquetes_comprados?: Comprado[] };
export type PaqueteVendible = { id: number | string; nombre: string; precio: number; revision: number };
export type FormaDePago = 'nada' | 'mitad' | 'todo' | 'otro';

export const maximoPersonas = 20;

/** Por qué esa persona no puede llevar ese paquete. Lo que pidió y no pagó en su portal no estorba. */
export function yaLoTiene(persona: Persona, paquete: { id: number | string }): Comprado | null {
  const suyos = (persona.paquetes_comprados ?? []).filter(uno => String(uno.paquete_id) === String(paquete.id));
  return suyos.find(uno => uno.estado === 'pago_avisado') ?? suyos.find(uno => uno.estado === 'vendido' && !uno.copia_autorizada) ?? null;
}

export const paquetesDe = <P extends PaqueteVendible>(persona: Persona, elegidos: readonly string[], catalogo: readonly P[]) =>
  catalogo.filter(paquete => elegidos.includes(String(paquete.id)) && !yaLoTiene(persona, paquete));

export const sumar = (valores: readonly (string | number | bigint)[]) => valores.reduce<bigint>((total, valor) => total + BigInt(valor), 0n);
export const totalDe = (paquetes: readonly PaqueteVendible[]) => sumar(paquetes.map(paquete => paquete.precio)).toString();
/** La mitad se redondea hacia arriba: con menos no alcanza para apartar. */
export const mitadDe = (total: string) => ((BigInt(total) + 1n) / 2n).toString();

/** Cuánto paga hoy: «0» si nada y null si lo escrito no sirve. */
export function pagoDe(total: string, forma: FormaDePago, escrito = ''): string | null {
  if (forma === 'nada') return '0';
  if (forma === 'mitad') return mitadDe(total);
  if (forma === 'todo') return total;
  if (escrito === '' || escrito === '0') return '0';
  if (!/^[1-9]\d{0,9}$/.test(escrito)) return null;
  return BigInt(escrito) >= BigInt(mitadDe(total)) && BigInt(escrito) <= BigInt(total) ? escrito : null;
}

type DatosRecibo = { serie: string; referencia_fisica: string; medio: string; importe_cop: string; parte?: number; partes?: number };

/** Un recibo para todos se reparte por personas; así cada venta conserva lo suyo y la suma da lo que dice el papel. */
export function recibosDe(pagos: readonly { persona: string; importe: string; numero: string; medio: string }[], serie: string, compartido: boolean): Map<string, DatosRecibo> {
  const pagan = pagos.filter(pago => pago.importe !== '0');
  const partes = pagan.length;
  return new Map(pagan.map((pago, indice) => [pago.persona, {
    serie: serie.trim(), referencia_fisica: (compartido ? pagan[0].numero : pago.numero).trim(), medio: compartido ? pagan[0].medio : pago.medio, importe_cop: pago.importe,
    ...(compartido && partes > 1 ? { parte: indice + 1, partes } : {}),
  }]));
}

/** El mismo número en dos recibos de la misma serie es un error de escritura. */
export const numerosRepetidos = (numeros: readonly string[]) => {
  const limpios = numeros.map(numero => numero.trim().toUpperCase()).filter(Boolean);
  return [...new Set(limpios.filter((numero, indice) => limpios.indexOf(numero) !== indice))];
};
