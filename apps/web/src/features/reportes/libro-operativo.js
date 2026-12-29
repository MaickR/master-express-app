import XLSX from 'xlsx-js-style';
import { fechaColombiana } from '../../shared/utils/fecha-colombiana.js';

const { utils, write } = XLSX;

export { fechaArchivo, periodoArchivo, nombreReporte } from './nombre-archivo.js';

/** Evita que un texto del usuario se interprete como fórmula al abrir el archivo. */
export function celdaSegura(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : '';
  const texto = valor == null ? '' : String(valor);
  return /^[=+\-@\t\r]/.test(texto) && !/^-?\d+$/.test(texto) ? `'${texto}` : texto;
}

/** Entero exacto: número si es seguro, texto si excede quince cifras o tiene ceros iniciales. */
export function importeExcel(cadena) {
  const texto = String(cadena ?? '');
  if (!/^-?\d+$/.test(texto) || texto.replace('-', '').length > 15) return texto;
  const numero = Number(texto);
  return Number.isSafeInteger(numero) && String(numero) === texto ? numero : texto;
}

export const formatoPeso = '$#,##0;-$#,##0';
const anchoMaximo = 42;
const borde = { style: 'thin', color: { rgb: 'D8CBB5' } };
const encabezado = {
  font: { bold: true, color: { rgb: '16181D' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'F3E7CF' } },
  alignment: { vertical: 'center', wrapText: true },
  border: { bottom: borde },
};
const ajustado = { alignment: { vertical: 'top', wrapText: true } };

/** Importe para el libro. Solo los campos de dinero usan esta marca; los conteos van como número simple. */
export function importeMoneda(cadena) {
  return { moneda: true, valor: importeExcel(cadena) };
}

/** Un día civil viaja como fecha real de Excel, que se ordena y filtra, y se lee «31 de diciembre de 2026». */
const formatoFecha = '[$-240A]d" de "mmmm" de "yyyy';
const esDia = valor => typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) && fechaColombiana(valor) !== '';
const esInstante = valor => typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(valor);
const diaExcel = valor => Math.round(Date.parse(valor + 'T00:00:00Z') / 86400000) + 25569;
/** Fuera de la tabla, cualquier fecha es texto legible. */
const legible = valor => esDia(valor) || esInstante(valor) ? fechaColombiana(valor) || valor : valor;

function textoVisible(valor) {
  if (valor && typeof valor === 'object') return String(valor.valor ?? valor.v ?? '');
  if (esDia(valor) || esInstante(valor)) return legible(valor);
  return valor == null ? '' : String(valor);
}

function celda(valor, estilo) {
  if (valor && typeof valor === 'object' && valor.moneda === true) {
    return typeof valor.valor === 'number'
      ? { v: valor.valor, t: 'n', z: formatoPeso }
      : { v: celdaSegura(valor.valor), t: 's', s: { alignment: { horizontal: 'right' } } };
  }
  if (esDia(valor)) return { v: diaExcel(valor), t: 'n', z: formatoFecha, s: { alignment: { horizontal: 'left' } } };
  const limpio = celdaSegura(legible(valor));
  if (typeof limpio === 'number') return { v: limpio, t: 'n' };
  return { v: limpio, t: 's', ...(estilo ?? (limpio.length > anchoMaximo ? { s: ajustado } : {})) };
}

function hoja(filas, estiloPrimeraFila) {
  const ws = utils.aoa_to_sheet([[]]);
  filas.forEach((fila, r) => fila.forEach((valor, c) => {
    ws[utils.encode_cell({ r, c })] = celda(valor, r === 0 && estiloPrimeraFila ? { s: estiloPrimeraFila } : undefined);
  }));
  const columnas = Math.max(1, ...filas.map(fila => fila.length));
  ws['!ref'] = utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(filas.length - 1, 0), c: columnas - 1 } });
  ws['!cols'] = Array.from({ length: columnas }, (_, c) => ({
    wch: Math.min(anchoMaximo, Math.max(12, ...filas.map(fila => textoVisible(fila[c]).length + 2))),
  }));
  return ws;
}

/** Plantilla para llenar: la hoja «Listado» va vacía y el ejemplo queda aparte para que nadie lo suba. */
export function crearPlantilla({ encabezados, ejemplo }) {
  const libro = utils.book_new();
  utils.book_append_sheet(libro, hoja([encabezados], encabezado), 'Listado');
  utils.book_append_sheet(libro, hoja([encabezados, ...ejemplo], encabezado), 'Ejemplo');
  return write(libro, { type: 'array', bookType: 'xlsx' });
}

/**
 * Hoja Registros con encabezado, anchos, autofiltro y formato de pesos. Hoja Resumen con período, filtros y totales.
 * SheetJS 0.18 no escribe paneles congelados: el encabezado no queda fijo al desplazarse.
 */
export function crearLibro({ titulo, generado, filtros, encabezados, filas, totales, conImportes = true }) {
  const libro = utils.book_new();
  const registros = hoja([encabezados, ...filas], encabezado);
  registros['!autofilter'] = { ref: utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(filas.length, 1), c: encabezados.length - 1 } }) };
  utils.book_append_sheet(libro, registros, 'Registros');
  const resumen = hoja([
    ['Informe', titulo], ['Generado en Bogotá', legible(generado)], ...Object.entries(filtros).map(([nombre, valor]) => [nombre, legible(valor)]),
    ...(conImportes ? [['Valores', 'Importes con símbolo $. Los enteros de más de quince dígitos se conservan como texto exacto.']] : []),
    ...totales,
  ]);
  resumen['!cols'] = [{ wch: Math.min(32, resumen['!cols'][0].wch) }, { wch: 60 }];
  for (const clave of Object.keys(resumen)) {
    if (/^A\d+$/.test(clave)) resumen[clave].s = { font: { bold: true }, alignment: { vertical: 'top' } };
    if (/^B\d+$/.test(clave) && resumen[clave].t === 's') resumen[clave].s = ajustado;
  }
  utils.book_append_sheet(libro, resumen, 'Resumen');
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
