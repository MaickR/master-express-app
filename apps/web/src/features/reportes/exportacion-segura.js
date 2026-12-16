import { useEffect, useRef } from 'react';
import { consultarSesion, ErrorSesion } from '@/features/acceso/cliente-sesion';

export const mensajeDescarga = error => error?.message === 'descartada' ? 'La consulta cambió antes de generar el archivo. Revisa los datos y vuelve a exportar.'
  : error?.estado === 0 ? 'Sin conexión. Vuelve a exportar cuando se restablezca.'
    : [401, 403, 419].includes(error?.estado) ? 'Revisa tu sesión antes de exportar.'
      : 'No se pudo generar el archivo. Revisa los filtros y vuelve a intentar.';

/**
 * Contexto de una descarga: cuenta y consulta vigentes al pulsar.
 * `comprobar` se llama después de leer los datos y antes de crear el archivo.
 */
export function useDescargaVigente(actorId, clave, roles) {
  const vigente = useRef({});
  vigente.current = { actorId, clave: JSON.stringify(clave), montado: true };
  useEffect(() => () => { vigente.current.montado = false; }, []);
  return function iniciar() {
    if (!navigator.onLine) throw new ErrorSesion(0);
    const inicio = { ...vigente.current };
    return async function comprobar(signal) {
      const sesion = await consultarSesion(signal);
      if (sesion.id !== inicio.actorId || sesion.cambio_clave_pendiente || (roles && !sesion.roles.some(rol => roles.includes(rol)))) {
        throw new ErrorSesion(403);
      }
      const actual = vigente.current;
      if (!actual.montado || actual.actorId !== inicio.actorId || actual.clave !== inicio.clave || !navigator.onLine) {
        throw new Error('descartada');
      }
    };
  };
}
