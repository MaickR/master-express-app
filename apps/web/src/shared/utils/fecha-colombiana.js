const calendario = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric',
});
const fechaHora = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota', year: 'numeric', month: 'long', day: 'numeric',
  hour: 'numeric', minute: '2-digit', hour12: true,
});
const horaCorta = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true,
});

export function horaColombiana(valor) {
  const partes = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(valor ?? '');
  if (!partes || Number(partes[1]) > 23 || Number(partes[2]) > 59) return '';
  const hora = new Date(Date.UTC(2000, 0, 1, Number(partes[1]), Number(partes[2])));
  return horaCorta.format(hora).replace(/[\u00a0\u202f]/g, ' ');
}

export function fechaColombiana(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  const fechaSola = typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor);
  const fechaSql = typeof valor === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(valor);
  const instante = new Date(fechaSql ? valor.replace(' ', 'T') + 'Z' : valor);
  if (Number.isNaN(instante.getTime())) return '';
  const formato = fechaSola ? calendario : fechaHora;
  const partes = Object.fromEntries(formato.formatToParts(instante).map(({ type, value }) => [type, value]));
  const fecha = partes.month.charAt(0).toLocaleUpperCase('es-CO') + partes.month.slice(1) + ' ' + partes.day + ' de ' + partes.year;
  if (fechaSola) return fecha;
  const periodo = partes.dayPeriod.replace(/[\u00a0\u202f]/g, ' ');
  return fecha + ' a las ' + partes.hour + ':' + partes.minute + ' ' + periodo;
}
