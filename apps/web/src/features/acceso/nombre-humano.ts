import { paneles } from './destinos';

const etiquetasDeRol = [...Object.keys(paneles), ...Object.values(paneles).map(panel => panel.nombre), 'inventario'];

export function nombreHumano(nombre?: string | null, correo?: string): string {
  const valor = nombre?.trim() ?? '';
  if (!valor || valor.includes('@') || valor === correo
    || etiquetasDeRol.some(etiqueta => valor.localeCompare(etiqueta, 'es-CO', { sensitivity: 'base' }) === 0)) return '';

  return valor;
}
