import { celularCompleto } from './numeros-escritos';

/** Abre la conversación con el mensaje ya escrito. La persona del equipo lo lee y decide si lo envía. */
export const enlaceWhatsApp = (celular: string, texto: string) => `https://wa.me/57${celular}?text=${encodeURIComponent(texto)}`;

export const tieneWhatsApp = (celular?: string | null): celular is string => celularCompleto(celular) && celular!.startsWith('3');
