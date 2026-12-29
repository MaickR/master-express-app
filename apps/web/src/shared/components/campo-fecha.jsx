import { forwardRef, useState } from 'react';
import { es } from 'date-fns/locale';
import { CalendarDays, X } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Calendar } from '@/shared/ui/calendar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { CampoFlotante, useValorDeCampo } from './campo-flotante';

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
const etiquetas = {
  labelNext: () => 'Mes siguiente', labelPrevious: () => 'Mes anterior',
  labelMonthDropdown: () => 'Mes', labelYearDropdown: () => 'Año',
  labelDay: dia => fechaColombiana(aTexto(dia)),
};

/**
 * Fecha civil, el único campo de fecha de la aplicación. Se lee «16 de abril de 2027», se elige en un calendario que
 * siempre se ve completo y viaja como AAAA-MM-DD. Admite min y max.
 * @type {import('react').ForwardRefExoticComponent<any>}
 */
export const CampoFecha = forwardRef(function CampoFecha({ value, defaultValue, min, max, placeholder = 'Elige una fecha', ...atributos }, ref) {
  const [abierto, abrir] = useState(false);
  const valor = useValorDeCampo({ value, defaultValue });
  const { texto } = valor;
  const elegir = nuevo => { valor.cambiar(nuevo); abrir(false); };

  const elegida = aFecha(texto);
  const hoy = hoyEnBogota();
  const anioHoy = Number(hoy.slice(0, 4));
  const anios = [elegida?.getFullYear() ?? anioHoy];
  const desde = Math.max(Number(min?.slice(0, 4) ?? 0), Math.min(anioHoy - 30, ...anios));
  const hasta = Math.min(Number(max?.slice(0, 4) ?? 9999), Math.max(anioHoy + 15, ...anios));
  const hoyPermitido = (!min || hoy >= min) && (!max || hoy <= max);
  const referencia = texto || (max && hoy > max ? max : min && hoy < min ? min : hoy);
  const bloqueados = [...(min ? [{ before: aFecha(min) }] : []), ...(max ? [{ after: aFecha(max) }] : [])];

  return <CampoFlotante {...atributos} {...{ value, defaultValue, placeholder, valor, abierto, abrir }} referencia={ref} legible={fechaColombiana(texto)}
    icono={CalendarDays} etiqueta="Elegir fecha" marca="data-campo-fecha">
    <Calendar mode="single" locale={es} labels={etiquetas} initialFocus captionLayout="dropdown-buttons" className="p-0"
      fromDate={new Date(desde, 0, 1)} toDate={new Date(hasta, 11, 31)} today={aFecha(hoy)}
      defaultMonth={aFecha(referencia)} selected={elegida} disabled={bloqueados}
      onSelect={dia => elegir(aTexto(dia ?? elegida))} />
    {(hoyPermitido || texto) && <div className="ventana-campo__acciones">
      {hoyPermitido && <Button type="button" variant="outline" className="flex-1" onClick={() => elegir(hoy)}>Hoy</Button>}
      {texto && <Button type="button" variant="outline" className="flex-1 whitespace-nowrap" onClick={() => elegir('')}><X aria-hidden="true" />Quitar fecha</Button>}
    </div>}
  </CampoFlotante>;
});
