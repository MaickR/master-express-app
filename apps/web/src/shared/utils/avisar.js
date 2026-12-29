import { toast } from 'sonner';

/**
 * Aviso breve. Siempre dos partes: qué pasó y qué sigue.
 * Verde para lo logrado, azul para informar, ámbar para prevenir y rojo para lo que falló.
 */
const con = tipo => (quePaso, queSigue, opciones) => toast[tipo](quePaso, { ...opciones, description: queSigue });

export const avisar = { exito: con('success'), info: con('info'), precaucion: con('warning'), peligro: con('error'), quitar: id => toast.dismiss(id) };
