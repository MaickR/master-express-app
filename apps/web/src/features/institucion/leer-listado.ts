import { comoTabla, formatoDe, LIMITE_BYTES, LIMITE_FILAS, plegar, textoDe, type Tabla } from './listado-archivo';

export type Hoja = { nombre: string; tabla: Tabla };
/** Un mensaje que la persona puede resolver. */
export class ArchivoNoLegible extends Error {}

/** Lee el archivo en este equipo. Las fórmulas y las macros no se ejecutan: solo cuenta el valor guardado. */
export async function leerListado(archivo: File): Promise<Hoja[]> {
  if (archivo.size > LIMITE_BYTES) throw new ArchivoNoLegible('El archivo pesa más de 2 MB. Quítale las imágenes o divídelo en dos.');
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const formato = formatoDe(bytes);
  if (formato === 'xls') throw new ArchivoNoLegible('Es un Excel antiguo (.xls). Ábrelo y guárdalo como «Libro de Excel (.xlsx)».');
  let hojas: { sheet: string; data: readonly (readonly unknown[])[] }[];
  try {
    if (formato === 'xlsx') hojas = await (await import('read-excel-file/browser')).default(archivo);
    else {
      const texto = textoDe(bytes);
      if (texto.includes('\u0000')) throw new Error('No es texto.');
      hojas = [{ sheet: 'Listado', data: (await import('papaparse')).default.parse(texto, { delimitersToGuess: [';', ',', '\t', '|'], preview: LIMITE_FILAS + 100 }).data }];
    }
  } catch {
    throw new ArchivoNoLegible('No pudimos leer el archivo. Guárdalo como Excel (.xlsx) o CSV y vuelve a elegirlo.');
  }
  const conDatos = hojas.map(hoja => ({ nombre: hoja.sheet, tabla: comoTabla(hoja.data.slice(0, LIMITE_FILAS + 100)) })).filter(hoja => hoja.tabla.filas.length > 0);
  // * La hoja «Ejemplo» de la plantilla no es un listado.
  const utiles = conDatos.filter(hoja => !(hojas.length > 1 && plegar(hoja.nombre) === 'ejemplo'));
  if (!utiles.length) throw new ArchivoNoLegible('El archivo no tiene personas. Revisa que sea el correcto.');
  if (utiles.every(hoja => hoja.tabla.filas.length > LIMITE_FILAS)) throw new ArchivoNoLegible(`El archivo tiene más de ${LIMITE_FILAS} filas. Divídelo en dos.`);
  return utiles.filter(hoja => hoja.tabla.filas.length <= LIMITE_FILAS);
}
