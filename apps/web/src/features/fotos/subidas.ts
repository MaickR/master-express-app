import { useSyncExternalStore } from 'react';
import { direccionDeArchivo, ErrorSesion } from '@/features/acceso/cliente-sesion';
import { enviar, mensajeInstitucion } from '@/features/institucion/peticiones-http';
import { RUTA_FOTOS, subidaAbierta, subidaRegistrada } from './contrato';

export const MAXIMO_BYTES = 25 * 1024 * 1024;
const A_LA_VEZ = 3;
const TIPOS = ['image/jpeg', 'image/png'];

export type Subida = {
  clave: string; archivo: File; registroId: number; persona: string; estado: 'en_espera' | 'subiendo' | 'revisando' | 'lista' | 'repetida' | 'fallo';
  avance: number; motivo: string; /** Falso cuando el archivo no sirve: repetirlo daría lo mismo. */ repetible: boolean; sinRed: boolean; intentos: number;
};

/** Lo que se puede saber del archivo antes de gastar datos. El servidor lo revisa otra vez por su contenido. */
export function problemaDeFoto(archivo: { type: string; size: number }): string {
  if (!TIPOS.includes(archivo.type)) return 'No es una foto JPG o PNG.';
  if (archivo.size === 0) return 'El archivo está vacío.';
  return archivo.size > MAXIMO_BYTES ? 'Pesa más de 25 MB. Expórtala más liviana.' : '';
}

// * La cola vive fuera de las pantallas: se puede revisar a una persona mientras suben las fotos de otra.
let actor = 0;
let cola: readonly Subida[] = [];
const oyentes = new Set<() => void>();
const publicar = (nueva: readonly Subida[]) => {
  cola = nueva;
  if (cola.some(enCurso)) document.body.dataset.operacion = 'activa';
  else delete document.body.dataset.operacion;
  oyentes.forEach(oyente => oyente());
};
const enCurso = (una: Subida) => ['en_espera', 'subiendo', 'revisando'].includes(una.estado);
const cambiar = (clave: string, cambios: Partial<Subida>) => publicar(cola.map(una => una.clave === clave ? { ...una, ...cambios } : una));

export function useSubidas(actorId: number, registroId?: number) {
  const todas = useSyncExternalStore(oyente => { oyentes.add(oyente); return () => { oyentes.delete(oyente); }; }, () => cola);
  const subidas = actor === actorId ? registroId === undefined ? todas : todas.filter(una => una.registroId === registroId) : [];
  return { subidas, activas: subidas.filter(enCurso).length, fallidas: subidas.filter(una => una.estado === 'fallo').length, listas: subidas.filter(una => ['lista', 'repetida'].includes(una.estado)).length };
}

export function agregarSubidas(actorId: number, fotos: readonly { archivo: File; registroId: number; persona: string }[]) {
  // Otra cuenta en el mismo navegador empieza de cero.
  if (actor !== actorId) { actor = actorId; publicar([]); }
  const quedan = cola.some(enCurso) ? cola : cola.filter(una => una.estado === 'fallo');
  publicar([...quedan, ...fotos.map(({ archivo, registroId, persona }): Subida => {
    const motivo = problemaDeFoto(archivo);
    return { clave: crypto.randomUUID(), archivo, registroId, persona, estado: motivo ? 'fallo' : 'en_espera', avance: 0, motivo, repetible: !motivo, sinRed: false, intentos: 0 };
  })]);
  seguir();
}

export function reintentar(claves: readonly string[]) {
  publicar(cola.map(una => claves.includes(una.clave) && una.estado === 'fallo' && una.repetible ? { ...una, estado: 'en_espera', motivo: '', avance: 0, sinRed: false, intentos: 0 } : una));
  seguir();
}
export const descartar = (claves: readonly string[]) => publicar(cola.filter(una => !(claves.includes(una.clave) && !['subiendo', 'revisando'].includes(una.estado))));

function seguir() {
  const libres = A_LA_VEZ - cola.filter(una => ['subiendo', 'revisando'].includes(una.estado)).length;
  for (const una of cola.filter(otra => otra.estado === 'en_espera').slice(0, Math.max(0, libres))) void subir(una);
}

async function subir(una: Subida) {
  const { clave, archivo } = una;
  cambiar(clave, { estado: 'subiendo', avance: 0, motivo: '' });
  try {
    // La misma clave en cada intento: si la foto ya había quedado, el servidor lo dice y no se repite.
    const { data } = await enviar(RUTA_FOTOS + '/subidas', { registro_id: una.registroId, nombre: archivo.name.slice(-200), tipo: archivo.type, bytes: archivo.size, operation_id: clave }, subidaAbierta, ['nombre', 'tipo', 'bytes']);
    if (data.enlace) await poner(data.enlace.url, data.enlace.tipo, archivo, avance => cambiar(clave, { avance }));
    cambiar(clave, { estado: 'revisando', avance: 1 });
    const { data: puesta } = await enviar(`${RUTA_FOTOS}/subidas/${data.id}/registro`, {}, subidaRegistrada, ['foto'], 120000);
    cambiar(clave, { estado: puesta.repetida ? 'repetida' : 'lista', motivo: '' });
  } catch (fallo) {
    const error = fallo instanceof ErrorSesion ? fallo : new ErrorSesion(0);
    const actual = cola.find(otra => otra.clave === clave);
    const sinRed = [0, 502, 503, 504].includes(error.estado);
    // Un corte breve se resuelve solo. Al tercero, o si no hay red, espera a la persona o a que vuelva el internet.
    if (sinRed && navigator.onLine && actual && actual.intentos < 2) {
      cambiar(clave, { estado: 'en_espera', avance: 0, intentos: actual.intentos + 1 });
      await new Promise(listo => setTimeout(listo, 1500 * (actual.intentos + 1)));
    } else {
      cambiar(clave, { estado: 'fallo', sinRed, repetible: error.estado !== 422 && error.estado !== 404, motivo: sinRed ? 'Se cortó la conexión.' : mensajeInstitucion(error) });
      // Sin permiso o sin sesión no sale ninguna más.
      if ([401, 403, 419].includes(error.estado)) publicar(cola.map(otra => otra.estado === 'en_espera' ? { ...otra, estado: 'fallo', motivo: mensajeInstitucion(error) } : otra));
    }
  }
  seguir();
}

/** Directo al almacén, sin pasar por Laravel. XMLHttpRequest es el único que cuenta lo que lleva. */
function poner(url: string, tipo: string, archivo: File, avanzar: (parte: number) => void): Promise<void> {
  return new Promise((listo, fallar) => {
    const envio = new XMLHttpRequest();
    envio.open('PUT', direccionDeArchivo(url));
    envio.setRequestHeader('Content-Type', tipo);
    envio.timeout = 280000;
    let dicho = 0;
    envio.upload.onprogress = ({ loaded, total }) => { if (total && (loaded / total - dicho > 0.04 || loaded === total)) { dicho = loaded / total; avanzar(dicho); } };
    envio.onload = () => envio.status >= 200 && envio.status < 300 ? listo() : fallar(new ErrorSesion(envio.status === 403 ? 0 : envio.status));
    envio.onerror = envio.ontimeout = () => fallar(new ErrorSesion(0));
    envio.send(archivo);
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => reintentar(cola.filter(una => una.sinRed).map(una => una.clave)));
  window.addEventListener('beforeunload', evento => { if (cola.some(enCurso)) evento.preventDefault(); });
}

/** Junta los archivos por la carpeta en que están. «Fotos/1040123456/IMG_1.jpg» es de «1040123456». */
export function porCarpeta<T extends { webkitRelativePath: string; name: string }>(archivos: readonly T[]): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const archivo of archivos) {
    const partes = archivo.webkitRelativePath.split('/').filter(Boolean);
    const carpeta = partes.at(-2);
    // Los archivos ocultos del sistema (.DS_Store, Thumbs.db) no son fotos de nadie.
    if (!carpeta || archivo.name.startsWith('.') || /^(thumbs\.db|desktop\.ini)$/i.test(archivo.name)) continue;
    grupos.set(carpeta, [...(grupos.get(carpeta) ?? []), archivo]);
  }
  return grupos;
}
