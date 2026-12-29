import type { Ceremonia } from './portal-contrato';

const texto = (valor: string) => valor.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
const codificador = new TextEncoder();

/** El formato admite 75 bytes por línea. Lo que sigue va en la siguiente, con un espacio al comienzo. */
function plegar(linea: string) {
  const partes: string[] = [];
  let actual = '';
  for (const letra of linea) {
    if (codificador.encode(actual + letra).length > 74) { partes.push(actual); actual = ' '; }
    actual += letra;
  }
  return [...partes, actual].join('\r\n');
}

/** Colombia no cambia de hora: siempre va cinco horas detrás de la universal. Sin hora, ocupa el día completo. */
export function archivoDeCalendario(ceremonia: Pick<Ceremonia, 'id' | 'nombre' | 'institucion' | 'sede' | 'fecha' | 'hora' | 'lugar' | 'ciudad'>, ahora = new Date()) {
  const sello = (fecha: Date) => fecha.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const cuando = ceremonia.hora
    ? 'DTSTART:' + sello(new Date(`${ceremonia.fecha}T${ceremonia.hora}:00-05:00`))
    : 'DTSTART;VALUE=DATE:' + ceremonia.fecha.replaceAll('-', '');
  const donde = [ceremonia.lugar, ceremonia.ciudad].filter(Boolean).join(', ');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MasterExpress//Graduaciones//ES', 'BEGIN:VEVENT', `UID:graduacion-${ceremonia.id}@masterexpress`, 'DTSTAMP:' + sello(ahora), cuando,
    'SUMMARY:' + texto('Mi graduación: ' + ceremonia.nombre), 'DESCRIPTION:' + texto([ceremonia.institucion, ceremonia.sede].filter(Boolean).join(', ')),
    ...(donde ? ['LOCATION:' + texto(donde)] : []), 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(plegar).join('\r\n');
}

export const comoLlegar = ({ lugar, ciudad }: Pick<Ceremonia, 'lugar' | 'ciudad'>) =>
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([lugar, ciudad, 'Colombia'].filter(Boolean).join(', '));

export function descargarCalendario(ceremonia: Ceremonia) {
  const direccion = URL.createObjectURL(new Blob([archivoDeCalendario(ceremonia)], { type: 'text/calendar;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = direccion;
  enlace.download = 'mi-graduacion.ics';
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(direccion), 1000);
}
