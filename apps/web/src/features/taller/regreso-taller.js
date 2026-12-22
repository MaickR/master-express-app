import { useEffect, useRef } from 'react';

/** Al volver de un detalle, lleva de nuevo al elemento que se había abierto, cuando su lista ya está. */
export function useRegreso(id, listo) {
  const hecho = useRef(false);
  useEffect(() => {
    if (!id || !listo || hecho.current) return undefined;
    // * En el siguiente cuadro: el título de la pantalla recibe el foco primero.
    const cuadro = requestAnimationFrame(() => {
      const destino = document.getElementById(id);
      hecho.current = Boolean(destino);
      destino?.focus({ preventScroll: true });
      destino?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(cuadro);
  }, [id, listo]);
}
