import { useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Popover, PopoverAnchor, PopoverContent } from '@/shared/ui/popover';
import { cn } from '@/shared/lib/utils';

const valorNativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
const detener = evento => evento.stopPropagation();
const MARGEN = 8;

/**
 * Valor de un campo que se elige en una ventana. Conserva el contrato de un campo de formulario:
 * name, value o defaultValue, reset() y un evento nativo que recorre el formulario al cambiar.
 */
export function useValorDeCampo({ value, defaultValue }) {
  const campo = useRef(null);
  const [propio, fijarPropio] = useState(value ?? defaultValue ?? '');

  // * Los formularios limpian sus campos con reset() o con campo.value = '': el texto visible debe seguirlos.
  useEffect(() => {
    const nodo = campo.current;
    const formulario = nodo.form;
    const anterior = Object.getOwnPropertyDescriptor(nodo, 'value') ?? valorNativo;
    Object.defineProperty(nodo, 'value', {
      configurable: true,
      get() { return anterior.get.call(this); },
      set(nuevo) { anterior.set.call(this, nuevo); fijarPropio(nuevo ?? ''); },
    });
    const releer = () => setTimeout(() => fijarPropio(nodo.value));
    formulario?.addEventListener('reset', releer);
    return () => formulario?.removeEventListener('reset', releer);
  }, []);
  useLayoutEffect(() => { fijarPropio(campo.current.value); }, [defaultValue]);

  return {
    campo, texto: value ?? propio,
    cambiar(nuevo) {
      // * El evento nativo recorre el formulario como el de cualquier campo, sin que cada pantalla lo sepa.
      valorNativo.set.call(campo.current, nuevo);
      fijarPropio(nuevo);
      campo.current.dispatchEvent(new Event('input', { bubbles: true }));
    },
  };
}

/** Botón que parece un campo, con el icono al extremo derecho, y la ventana donde se elige. */
export function CampoFlotante({
  referencia, valor, id, name, value, defaultValue, required, disabled, onChange, className, legible, placeholder, icono: Icono,
  abierto, abrir, etiqueta, marca, children, ...atributos
}) {
  const activador = useRef(null);
  const ventana = useRef(null);
  const idVentana = useId();
  useImperativeHandle(referencia, () => activador.current, []);
  // * La ventana va debajo del campo, o encima, o corrida lo justo para que se vea completa: nunca se recorta.
  const ancla = useRef({
    getBoundingClientRect() {
      const caja = activador.current.getBoundingClientRect();
      const alto = (ventana.current?.offsetHeight ?? 0) + MARGEN;
      const limite = document.documentElement.clientHeight - MARGEN;
      const base = caja.bottom + alto <= limite ? caja.bottom : caja.top - alto >= MARGEN ? caja.top - alto - MARGEN / 2 : Math.max(MARGEN / 2, limite - alto);
      return new DOMRect(caja.left, base, caja.width, 0);
    },
  });

  return <span className={cn('relative block w-full min-w-0 font-normal', className)}>
    <Popover open={abierto} onOpenChange={abrir} modal>
      <PopoverAnchor virtualRef={ancla} />
      {/* * Sin PopoverTrigger: con un ancla propia, Radix lo vuelve a montar y la ventana se mide contra el botón retirado. */}
      <button {...atributos} {...{ [marca]: '' }} data-campo-flotante="" ref={activador} id={id} type="button" disabled={disabled}
        aria-haspopup="dialog" aria-expanded={abierto} aria-controls={abierto ? idVentana : undefined} onClick={() => abrir(!abierto)}
        className="campo-base flex items-center justify-between gap-2 text-left">
        <span className={cn('min-w-0 truncate', !legible && 'text-muted-foreground')}>{legible || placeholder}</span>
        <Icono aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {/* * React propaga los eventos de la ventana hasta el formulario: lo que se toca adentro no son filtros. */}
      <PopoverContent ref={ventana} id={idVentana} onCloseAutoFocus={evento => { evento.preventDefault(); activador.current?.focus(); }} align="start" side="bottom" avoidCollisions collisionPadding={MARGEN} aria-label={etiqueta}
        onChange={detener} onSubmit={detener} onClick={detener} className="ventana-campo w-auto max-w-[calc(100vw-1rem)] p-2">
        {children}
      </PopoverContent>
    </Popover>
    <input ref={valor.campo} type="text" name={name} required={required} disabled={disabled} tabIndex={-1} aria-hidden="true"
      {...(value === undefined ? { defaultValue } : { value })} onChange={evento => onChange?.(evento)}
      onFocus={() => activador.current?.focus()} data-valor-campo="" className="valor-campo" />
  </span>;
}
