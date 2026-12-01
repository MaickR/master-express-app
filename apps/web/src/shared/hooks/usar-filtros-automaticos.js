import { useEffect, useRef, useState } from 'react';

export function useFiltrosAutomaticos(alCambiar) {
  const temporizador = useRef();
  const [modificado, setModificado] = useState(false);
  const [rangoInvalido, setRangoInvalido] = useState(false);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  function capturar(formulario, esperar) {
    clearTimeout(temporizador.current);
    const filtros = Object.fromEntries(
      [...new FormData(formulario)].map(([campo, valor]) => [campo, valor.trim()]).filter(([, valor]) => valor),
    );
    setModificado(Object.keys(filtros).length > 0);
    const invertido = Boolean(filtros.desde && filtros.hasta && filtros.desde > filtros.hasta);
    setRangoInvalido(invertido);
    if (invertido || !formulario.checkValidity()) return;
    if (esperar) {
      temporizador.current = setTimeout(() => alCambiar(filtros), 300);
    } else {
      alCambiar(filtros);
    }
  }

  const formulario = {
    onChange(evento) {
      capturar(evento.currentTarget, ['text', 'search', 'number'].includes(evento.target.type));
    },
    onSubmit(evento) {
      evento.preventDefault();
      capturar(evento.currentTarget, false);
    },
    onReset() {
      clearTimeout(temporizador.current);
      setModificado(false);
      setRangoInvalido(false);
      alCambiar({});
    },
  };

  return { formulario, modificado, rangoInvalido, cancelarPendiente: () => clearTimeout(temporizador.current) };
}
