type ConServicios = { servicios?: readonly string[] | null; servicio_otro?: string | null };
const comoTexto = ({ servicios: elegidos, servicio_otro: otro }: ConServicios) => [...new Set(elegidos ?? [])].sort().join() + '|' + (elegidos?.includes('otro') ? (otro ?? '').trim().toLowerCase() : '');
/** Una ceremonia necesita algo distinto solo si lo suyo no es igual a lo del día. */
export const serviciosDistintos = (ceremonia: ConServicios, dia: ConServicios) => Boolean(ceremonia.servicios) && comoTexto(ceremonia) !== comoTexto(dia);
