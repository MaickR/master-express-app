import { forwardRef, useId, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { horaColombiana } from '@/shared/utils/fecha-colombiana';
import { escribirHora, leerHora } from '@/shared/utils/hora-escrita';
import { CampoFlotante, useValorDeCampo } from './campo-flotante';

const HORAS = Array.from({ length: 12 }, (_, indice) => indice + 1);
const MINUTOS = Array.from({ length: 12 }, (_, indice) => indice * 5);
const dos = numero => String(numero).padStart(2, '0');

/** Un grupo de opciones: se recorre con las flechas y se pasa al siguiente con Tab. */
function Grupo({ nombre, opciones, valor, elegir, className }) {
  const grupo = useId();
  return <fieldset className="min-w-0"><legend className="mb-1 text-sm font-medium text-muted-foreground">{nombre}</legend>
    <div className={'grid gap-1 ' + className}>{opciones.map(([opcion, texto, lectura]) => <label key={texto} className="opcion-hora">
      <input type="radio" name={grupo} className="sr-only" aria-label={lectura ?? texto} checked={valor === opcion} onChange={() => elegir(opcion)} />{texto}
    </label>)}</div>
  </fieldset>;
}

/**
 * Hora del día, el único campo de hora de la aplicación. Se lee «9:00 a. m.», se elige con el dedo o con el teclado y
 * viaja como HH:MM. Mismo contrato de formulario que CampoFecha.
 * @type {import('react').ForwardRefExoticComponent<any>}
 */
export const CampoHora = forwardRef(function CampoHora({ value, defaultValue, placeholder = 'Elige una hora', ...atributos }, ref) {
  const [abierto, abrir] = useState(false);
  const valor = useValorDeCampo({ value, defaultValue });
  const elegida = leerHora(valor.texto);
  // * De una a seis casi siempre es por la tarde. Se ve antes de cerrar y se cambia con un toque.
  const poner = cambios => valor.cambiar(escribirHora({ minuto: 0, tarde: cambios.hora ? cambios.hora < 7 || cambios.hora === 12 : false, hora: 9, ...elegida, ...cambios }));
  const minutos = elegida && elegida.minuto % 5 ? [...MINUTOS, elegida.minuto].sort((a, b) => a - b) : MINUTOS;

  return <CampoFlotante {...atributos} {...{ value, defaultValue, placeholder, valor, abierto, abrir }} referencia={ref} legible={horaColombiana(valor.texto)}
    icono={Clock} etiqueta="Elegir hora" marca="data-campo-hora">
    <div className="ventana-hora" onKeyDown={evento => { if (evento.key === 'Enter' && evento.target.type === 'radio') { evento.preventDefault(); abrir(false); } }}>
      <Grupo nombre="Hora" className="grid-cols-6" valor={elegida?.hora} elegir={hora => poner({ hora })} opciones={HORAS.map(hora => [hora, String(hora), `${hora} en punto`])} />
      <Grupo nombre="Minutos" className="grid-cols-6" valor={elegida?.minuto} elegir={minuto => poner({ minuto })} opciones={minutos.map(minuto => [minuto, dos(minuto), `${minuto} minutos`])} />
      <Grupo nombre="Mañana o tarde" className="grid-cols-2" valor={elegida?.tarde} elegir={tarde => poner({ tarde })} opciones={[[false, 'a. m.'], [true, 'p. m.']]} />
    </div>
    <div className="ventana-campo__acciones">
      {valor.texto && <Button type="button" variant="outline" className="flex-1 whitespace-nowrap" onClick={() => { valor.cambiar(''); abrir(false); }}><X aria-hidden="true" />Quitar hora</Button>}
      <Button type="button" className="flex-1" onClick={() => abrir(false)}>Listo</Button>
    </div>
  </CampoFlotante>;
});
