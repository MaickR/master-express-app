const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Día civil de Bogotá para un nombre de archivo: 14_diciembre_2026. */
export function fechaArchivo(iso) {
  const dia = String(iso ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return '';
  const [anio, mes, fecha] = dia.split('-');
  return meses[Number(mes) - 1] ? `${Number(fecha)}_${meses[Number(mes) - 1]}_${anio}` : '';
}

/** Período efectivo de la consulta, nunca la fecha de descarga. */
export function periodoArchivo(desde, hasta) {
  const inicio = fechaArchivo(desde);
  const fin = fechaArchivo(hasta);
  if (inicio && fin) return inicio === fin ? inicio : `del_${inicio}_al_${fin}`;
  if (inicio) return `desde_${inicio}`;
  if (fin) return `historico_al_${fin}`;
  return 'historico';
}

export const nombreReporte = (tipo, desde, hasta) => `reporte_${tipo}_${periodoArchivo(desde, hasta)}.xlsx`;
