import { fechaColombiana } from '../../shared/utils/fecha-colombiana.js';

const operativa = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota', dateStyle: 'short' });
const hora = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true });

export const hoyEnColombia = (ahora = new Date()) => operativa.format(ahora);

/** «20 de marzo de 2027». Solo para fechas civiles: una que no existe no se inventa. */
export function fechaLarga(fecha?: string | null): string {
  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return '';
  const instante = new Date(fecha + 'T00:00:00Z');
  if (Number.isNaN(instante.getTime()) || instante.toISOString().slice(0, 10) !== fecha) return '';
  return fechaColombiana(fecha);
}

export function horaCorta(valor?: string | null): string {
  const partes = /^([01]\d|2[0-3]):([0-5]\d)/.exec(valor ?? '');
  return partes ? hora.format(new Date(Date.UTC(2000, 0, 1, Number(partes[1]), Number(partes[2])))).replace(/[\u00a0\u202f]/g, ' ') : '';
}

export function diasQueFaltan(fecha: string, hoy = hoyEnColombia()): number {
  return Math.round((Date.parse(fecha + 'T00:00:00Z') - Date.parse(hoy + 'T00:00:00Z')) / 86400000);
}

const numeros = ['', 'Una ceremonia', 'Dos ceremonias', 'Tres ceremonias', 'Cuatro ceremonias', 'Cinco ceremonias', 'Seis ceremonias'];
export const cuantasCeremonias = (cantidad: number) => numeros[cantidad] ?? `${cantidad} ceremonias`;

/** «9:00 a. m. y 2:00 p. m.» Las que no tienen hora no se inventan. */
export function lasHoras(horas: readonly (string | null | undefined)[]): string {
  const dichas = horas.map(horaCorta).filter(Boolean);
  return dichas.length > 1 ? dichas.slice(0, -1).join(', ') + ' y ' + dichas[dichas.length - 1] : dichas[0] ?? '';
}
