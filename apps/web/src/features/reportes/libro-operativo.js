import { utils, write } from 'xlsx';

/** Evita que un texto del usuario se interprete como fórmula al abrir el archivo. */
export function celdaSegura(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : '';
  const texto = valor == null ? '' : String(valor);
  return /^[=+\-@\t\r]/.test(texto) && !/^-?\d+$/.test(texto) ? `'${texto}` : texto;
}

export function importeExcel(cadena) {
  const texto = String(cadena ?? '');
  if (!/^-?\d+$/.test(texto) || texto.replace('-', '').length > 15) return texto;
  const numero = Number(texto);
  return Number.isSafeInteger(numero) && String(numero) === texto ? numero : texto;
}

export function crearLibro({ titulo, generado, filtros, encabezados, filas, totales }) {
  const libro = utils.book_new();
  const limpiar = fila => fila.map(celdaSegura);
  utils.book_append_sheet(libro, utils.aoa_to_sheet([limpiar(encabezados), ...filas.map(limpiar)]), 'Registros');
  utils.book_append_sheet(libro, utils.aoa_to_sheet([
    ['Informe', titulo], ['Generado en Bogotá', generado], ...Object.entries(filtros),
    ['Representación COP', 'Los importes de más de quince dígitos se conservan como texto exacto.'],
    ...totales,
  ].map(limpiar)), 'Resumen');
  return write(libro, { type: 'array', bookType: 'xlsx' });
}

export function descargarLibro(nombre, contenido) {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
