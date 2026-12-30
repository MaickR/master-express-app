export const MAXIMO_IMAGEN = 5 * 1024 * 1024;

/** Qué impide usar esa imagen, o vacío. El servidor vuelve a comprobar el contenido. */
export function problemaDeImagen(archivo, conPdf = false) {
  if (!['image/jpeg', 'image/png', ...(conPdf ? ['application/pdf'] : [])].includes(archivo.type)) return conPdf ? 'Usa una foto JPG o PNG, o un PDF.' : 'Usa una imagen JPG o PNG.';
  if (archivo.size > MAXIMO_IMAGEN) return 'El archivo pesa más de 5 MB. Elige uno más liviano.';
  return archivo.size === 0 ? 'Ese archivo está vacío. Elige otro.' : '';
}

/** El contenido en base64, sin el encabezado del navegador. @param {Blob} archivo @returns {Promise<string>} */
export const leerImagen = archivo => new Promise((resolver, rechazar) => {
  const lector = new FileReader();
  lector.onload = () => resolver(String(lector.result).split(',')[1] ?? '');
  lector.onerror = () => rechazar(lector.error);
  lector.readAsDataURL(archivo);
});
