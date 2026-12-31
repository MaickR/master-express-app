import { useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';

export const fasesOcupadas = ['enviando', 'consultando'];

export function verificarCuenta(sesion, actorId) {
  if (sesion.id !== actorId || sesion.cambio_clave_pendiente || !sesion.roles.includes('finanzas')) {
    throw new ErrorSesion(403);
  }
}

/** Repetir con el mismo `operation_id` devuelve el mismo resultado: nunca duplica. */
export async function escribirFinanzas(actorId, ruta, cuerpo) {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  return (await solicitar('/api/comercial/' + ruta + '?cuenta_finanzas=' + actorId, signal, cuerpo)).json();
}

export function invalidarFinanzas(cache, actorId) {
  for (const recurso of ['comercial', 'conciliacion', 'informe-autoritativo']) {
    void cache.invalidateQueries({ queryKey: [recurso, actorId] });
  }
}

/**
 * Intenciones de escritura en memoria del panel, por cuenta.
 * Cambiar de cuenta o perder la autorización aborta las solicitudes y descarta las intenciones.
 * El plazo de espera solo habilita una lectura manual. Nunca programa un POST.
 */
export function useIntencionesFinancieras(actorId, revocada) {
  const estados = useRef(new Map());
  const alcance = useRef(null);
  const [, actualizar] = useReducer(n => n + 1, 0);
  useLayoutEffect(() => {
    alcance.current = revocada ? null : new AbortController();
    return () => {
      alcance.current?.abort();
      alcance.current = null;
      estados.current.clear();
    };
  }, [actorId, revocada]);

  const espera = Math.min(...Array.from(estados.current.values(), e => e.hasta ?? Infinity)
    .filter(hasta => hasta > Date.now()));
  useEffect(() => {
    if (espera === Infinity) return;
    const timer = setTimeout(actualizar, Math.max(0, espera - Date.now()));
    return () => clearTimeout(timer);
  }, [espera]);

  /** Reserva la intención antes del primer await para bloquear una segunda activación. */
  function reservar(clave, cuerpo, fase) {
    const autorizacion = alcance.current;
    const sigue = () => alcance.current === autorizacion && !autorizacion.signal.aborted;
    function cambiar(nueva, extra = {}) {
      if (!sigue()) return;
      estados.current.set(clave, { fase: nueva, cuerpo, ...extra });
      actualizar();
    }
    const senal = () => AbortSignal.any([autorizacion.signal, AbortSignal.timeout(15000)]);
    cambiar(fase);
    return { sigue, cambiar, senal };
  }

  return { estados, alcance, reservar };
}
