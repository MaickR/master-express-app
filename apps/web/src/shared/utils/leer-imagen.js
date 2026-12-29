export const MAXIMO_IMAGEN = 5 * 1024 * 1024;

/** Qué impide usar esa imagen, o vacío. El servidor vuelve a comprobar el contenido. */
export function problemaDeImagen(archivo) {
  if (!['image/jpeg', 'image/png'].includes(archivo.type)) return 'Usa una imagen JPG o PNG.';
  if (archivo.size > MAXIMO_IMAGEN) return 'La imagen pesa más de 5 MB. Elige una más liviana.';
  return archivo.size === 0 ? 'Esa imagen está vacía. Elige otra.' : '';
}

/** El contenido en base64, sin el encabezado del navegador. @param {Blob} archivo @returns {Promise<string>} */
export const leerImagen = archivo => new Promise((resolver, rechazar) => {
  const lector = new FileReader();
  lector.onload = () => resolver(String(lector.result).split(',')[1] ?? '');
  lector.onerror = () => rechazar(lector.error);
  lector.readAsDataURL(archivo);
});
