import { forwardRef, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { es } from 'date-fns/locale';
import { CalendarDays, X } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Calendar } from '@/shared/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { cn } from '@/shared/lib/utils';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

const valorNativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

// * El calendario trabaja con días civiles: nunca pasa por UTC, que movería la fecha un día en Bogotá.
function aFecha(texto) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto ?? '');
  if (!partes) return undefined;
  const fecha = new Date(2000, Number(partes[2]) - 1, Number(partes[3]));
  fecha.setFullYear(Number(partes[1]));
  return fecha;
}

function aTexto(fecha) {
  return [String(fecha.getFullYear()).padStart(4, '0'), String(fecha.getMonth() + 1).padStart(2, '0'), String(fecha.getDate()).padStart(2, '0')].join('-');
}

const hoyEnBogota = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
const detener = evento => evento.stopPropagation();
const etiquetas = {
  labelNext: () => 'Mes siguiente', labelPrevious: () => 'Mes anterior',
  labelMonthDropdown: () => 'Mes', labelYearDropdown: () => 'Año',
  labelDay: dia => fechaColombiana(aTexto(dia)),
};

/**
 * Fecha civil. Se lee «16 de abril de 2027», se elige en un calendario y viaja como AAAA-MM-DD.
 * Conserva el contrato de un campo de formulario: name, value o defaultValue, min, max, required y onChange con evento.target.value.
 * @type {import('react').ForwardRefExoticComponent<any>}
 */
export const CampoFecha = forwardRef(function CampoFecha({
  id, name, value, defaultValue, min, max, required, disabled, onChange, className, placeholder = 'Elige una fecha', ...atributos
}, ref) {
  const campo = useRef(null);
  const activador = useRef(null);
  const [abierto, abrir] = useState(false);
  const [propio, fijarPropio] = useState(value ?? defaultValue ?? '');
  const texto = value ?? propio;
  const idTexto = useId();
  useImperativeHandle(ref, () => activador.current, []);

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

  function cambiar(nuevo) {
    // * El evento nativo recorre el formulario como el de cualquier campo, sin que cada pantalla lo sepa.
    valorNativo.set.call(campo.current, nuevo);
    fijarPropio(nuevo);
    campo.current.dispatchEvent(new Event('input', { bubbles: true }));
    abrir(false);
  }

  const elegida = aFecha(texto);
  const hoy = hoyEnBogota();
  const anioHoy = Number(hoy.slice(0, 4));
  const anios = [elegida?.getFullYear() ?? anioHoy];
  const desde = Math.max(Number(min?.slice(0, 4) ?? 0), Math.min(anioHoy - 30, ...anios));
  const hasta = Math.min(Number(max?.slice(0, 4) ?? 9999), Math.max(anioHoy + 15, ...anios));
  const hoyPermitido = (!min || hoy >= min) && (!max || hoy <= max);
  const referencia = texto || (max && hoy > max ? max : min && hoy < min ? min : hoy);
  const bloqueados = [...(min ? [{ before: aFecha(min) }] : []), ...(max ? [{ after: aFecha(max) }] : [])];

  return <span className={cn('relative block w-full min-w-0 font-normal', className)}>
    <Popover open={abierto} onOpenChange={abrir} modal>
      <PopoverTrigger asChild>
        <button {...atributos} ref={activador} id={id} type="button" disabled={disabled} data-campo-fecha=""
          className="campo-base flex items-center justify-between gap-2 text-left">
          <span id={idTexto} className={cn('min-w-0 truncate', !texto && 'text-muted-foreground')}>{fechaColombiana(texto) || placeholder}</span>
          <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      {/* * React propaga los eventos del calendario hasta el formulario: el mes y el año no son filtros. */}
      <PopoverContent align="start" collisionPadding={8} aria-label="Elegir fecha" onChange={detener} onSubmit={detener} onClick={detener}
        className="max-h-[var(--radix-popover-content-available-height)] w-auto max-w-[calc(100vw-1rem)] overflow-y-auto p-2 text-base font-normal">
        <Calendar mode="single" locale={es} labels={etiquetas} initialFocus captionLayout="dropdown-buttons"
          fromDate={new Date(desde, 0, 1)} toDate={new Date(hasta, 11, 31)} today={aFecha(hoy)}
          defaultMonth={aFecha(referencia)} selected={elegida} disabled={bloqueados}
          onSelect={dia => cambiar(aTexto(dia ?? elegida))} />
        <div className="flex gap-2 border-t pt-2">
          {hoyPermitido && <Button type="button" variant="outline" className="flex-1" onClick={() => cambiar(hoy)}>Hoy</Button>}
          {texto && <Button type="button" variant="outline" className="flex-1" onClick={() => cambiar('')}><X aria-hidden="true" />Quitar fecha</Button>}
        </div>
      </PopoverContent>
    </Popover>
    <input ref={campo} type="text" name={name} required={required} disabled={disabled} tabIndex={-1} aria-hidden="true"
      {...(value === undefined ? { defaultValue } : { value })} onChange={evento => onChange?.(evento)}
      onFocus={() => activador.current?.focus()} data-fecha-iso=""
      className="pointer-events-none absolute inset-x-0 bottom-0 !m-0 !h-px !min-h-0 w-full !border-0 !p-0 opacity-0" />
  </span>;
});
