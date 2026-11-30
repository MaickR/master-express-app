import { mkdir, mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const creados = new Set();
const local = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'MasterExpress');
const normalizar = ruta => process.platform === 'win32' ? resolve(ruta).toLowerCase() : resolve(ruta);

function contiene(raiz, destino) {
  const distancia = relative(normalizar(raiz), normalizar(destino));
  return distancia === '' || (distancia !== '..' && !distancia.startsWith('..' + sep) && !isAbsolute(distancia));
}

export function validarSeparacionQA(destino, reservadas) {
  if (reservadas.some(raiz => contiene(raiz, destino) || contiene(destino, raiz))) {
    throw new Error('La ruta de QA coincide, contiene o está dentro de almacenamiento de aceptación.');
  }
}

async function comprobarRutaFisica(destino) {
  let actual = destino;
  while (true) {
    const fisica = await realpath(actual).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (fisica && normalizar(fisica) !== normalizar(actual)) throw new Error('QA requiere una ruta física sin enlaces.');
    const padre = dirname(actual);
    if (padre === actual) break;
    actual = padre;
  }
}

async function validarDestino(destino) {
  if (!isAbsolute(destino) || dirname(resolve(destino)) === resolve(destino)) {
    throw new Error('QA requiere un directorio absoluto que no sea la raíz del disco.');
  }
  const reservadas = [];
  if (process.platform === 'win32') reservadas.push('E:/CodexQA');
  if (local) {
    reservadas.push(join(local, 'respaldos-aceptacion'));
    const mapa = await readFile(join(local, 'aceptacion-rutas.json'), 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (!mapa && await stat(join(local, 'aceptacion-local.dpapi')).then(() => true, error => {
      if (error.code === 'ENOENT') return false;
      throw error;
    })) {
      throw new Error('Registra las rutas persistentes con aceptacion-local.ps1 -ProtegerDatos antes de ejecutar QA.');
    }
    if (mapa) {
      const { datadir, raizProtegida } = JSON.parse(mapa);
      if (!isAbsolute(datadir) || !isAbsolute(raizProtegida) || !contiene(raizProtegida, datadir)) {
        throw new Error('Mapa de aceptación inválido.');
      }
      reservadas.push(datadir, raizProtegida);
    }
  }
  validarSeparacionQA(destino, reservadas);
  await comprobarRutaFisica(resolve(destino));
}

export async function crearDirectorioQA(prefijo, base = local ? join(local, 'qa-aislado') : tmpdir()) {
  if (!/^[a-z][a-z0-9-]+-$/.test(prefijo)) throw new Error('Prefijo de QA inválido.');
  await validarDestino(base);
  await mkdir(base, { recursive: true });
  await validarDestino(base);
  const destino = await mkdtemp(join(base, prefijo));
  creados.add(destino);
  return destino;
}

export async function limpiarDirectorioQA(destino) {
  if (!creados.has(destino)) throw new Error('Solo se pueden limpiar directorios creados por este ejecutor QA.');
  await validarDestino(destino);
  await rm(destino, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  creados.delete(destino);
}
