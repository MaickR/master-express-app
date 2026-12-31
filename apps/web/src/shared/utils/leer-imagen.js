export const MAXIMO_IMAGEN = 5 * 1024 * 1024;
/** Lo que se acepta de la cámara antes de reducirla en el celular. */
const MAXIMO_FOTO = 40 * 1024 * 1024;
const LADO = 2400;

/** Qué impide usar esa imagen, o vacío. El servidor vuelve a comprobar el contenido. */
export function problemaDeImagen(archivo, conPdf = false) {
  if (/^image\/hei[cf]/.test(archivo.type) || /\.hei[cf]$/i.test(archivo.name ?? '')) return 'Esa foto está en formato HEIC. Haz una captura de pantalla y envíala.';
  if (!['image/jpeg', 'image/png', ...(conPdf ? ['application/pdf'] : [])].includes(archivo.type)) return conPdf ? 'Usa una foto JPG o PNG, o un PDF.' : 'Usa una imagen JPG o PNG.';
  if (archivo.size > MAXIMO_IMAGEN) return 'El archivo pesa más de 5 MB. Elige uno más liviano.';
  return archivo.size === 0 ? 'Ese archivo está vacío. Elige otro.' : '';
}

/**
 * Una foto del celular pesa más de lo que necesita un comprobante. Se reduce aquí: sube rápido y no se rechaza por el peso.
 * Si el navegador no puede, sigue la original y decide `problemaDeImagen`.
 * @param {File} archivo @returns {Promise<File>}
 */
export async function aligerarImagen(archivo) {
  if (!['image/jpeg', 'image/png'].includes(archivo.type) || archivo.size < 1024 * 1024 || archivo.size > MAXIMO_FOTO) return archivo;
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, LADO / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(imagen.width * escala));
    lienzo.height = Math.max(1, Math.round(imagen.height * escala));
    const pincel = lienzo.getContext('2d');
    pincel.fillStyle = '#fff';
    pincel.fillRect(0, 0, lienzo.width, lienzo.height);
    pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    imagen.close();
    const nueva = await new Promise(resolver => lienzo.toBlob(resolver, 'image/jpeg', 0.88));
    return nueva && nueva.size < archivo.size ? new File([nueva], archivo.name, { type: 'image/jpeg' }) : archivo;
  } catch { return archivo; }
}

/** El contenido en base64, sin el encabezado del navegador. @param {Blob} archivo @returns {Promise<string>} */
export const leerImagen = archivo => new Promise((resolver, rechazar) => {
  const lector = new FileReader();
  lector.onload = () => resolver(String(lector.result).split(',')[1] ?? '');
  lector.onerror = () => rechazar(lector.error);
  lector.readAsDataURL(archivo);
});
