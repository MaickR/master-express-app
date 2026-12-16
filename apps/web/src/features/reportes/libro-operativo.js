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

const formatoPeso = '$#,##0;($#,##0)';

/** Marca un importe para guardarlo como número con símbolo $, o como texto si no es seguro. */
export function importeMoneda(cadena) {
  return { moneda: true, valor: importeExcel(cadena) };
}

function preparar(valor) {
  if (valor && typeof valor === 'object' && valor.moneda === true) {
    return typeof valor.valor === 'number' ? { v: valor.valor, t: 'n', z: formatoPeso } : celdaSegura(valor.valor);
  }
  return celdaSegura(valor);
}

function textoVisible(valor) {
  if (valor && typeof valor === 'object') return String(valor.valor ?? valor.v ?? '');
  return valor == null ? '' : String(valor);
}

function ancho(valor) {
  return Math.min(42, Math.max(12, textoVisible(valor).length + 2));
}

export function crearLibro({ titulo, generado, filtros, encabezados, filas, totales }) {
  const libro = utils.book_new();
  const limpiar = fila => fila.map(preparar);
  const registros = utils.aoa_to_sheet([limpiar(encabezados), ...filas.map(limpiar)]);
  registros['!cols'] = encabezados.map((tituloColumna, indice) => ({ wch: Math.max(ancho(tituloColumna), ...filas.map(fila => ancho(fila[indice]))) }));
  registros['!autofilter'] = { ref: utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(filas.length, 1), c: encabezados.length - 1 } }) };
  utils.book_append_sheet(libro, registros, 'Registros');
  utils.book_append_sheet(libro, utils.aoa_to_sheet([
    ['Informe', titulo], ['Generado en Bogotá', generado], ...Object.entries(filtros),
    ['Valores', 'Importes con símbolo $. Los enteros de más de quince dígitos se conservan como texto exacto.'],
    ...totales,
  ].map(limpiar)), 'Resumen');
  return write(libro, { type: 'array', bookType: 'xlsx' });
}

const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function fechaArchivo(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return 'historico';
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  return `${Number(dia)}_${meses[Number(mes) - 1]}_${anio}`;
}

export function descargarLibro(nombre, contenido) {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
