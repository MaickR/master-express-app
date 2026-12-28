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

/**
 * Lleva al formulario exacto que pide la dirección. Espera a que su consulta lo pinte y lo intenta una sola vez por destino.
 * No abre nada por su cuenta: si el formulario no existe para esta cuenta, la pantalla queda como está.
 */
export function useLlegada(paso, clave = '') {
  useEffect(() => {
    if (!paso) return undefined;
    const limite = Date.now() + 5000;
    let cuadro = 0;
    const buscar = () => {
      const destino = document.querySelector(`[data-paso="${CSS.escape(paso)}"]`);
      const formulario = destino?.querySelector('input:not([type="hidden"]), select, textarea, button[type="submit"]');
      // * El lugar puede existir antes que su formulario, que espera su propia consulta.
      if (!formulario && Date.now() < limite) {
        cuadro = setTimeout(buscar, 80);
        return;
      }
      if (!destino) return;
      const campo = formulario ?? destino;
      if (campo === destino) destino.setAttribute('tabindex', '-1');
      campo.focus({ preventScroll: true });
      destino.scrollIntoView({ block: 'center' });
    };
    cuadro = setTimeout(buscar, 80);
    return () => clearTimeout(cuadro);
  }, [paso, clave]);
}
