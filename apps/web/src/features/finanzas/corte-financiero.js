/** Etiquetas y criterios del corte. La cifra procede siempre de Laravel. */
export const indicadoresCorte = {
  ventas: ['Ventas registradas', 'Cantidad de ventas por fecha de venta del período.'],
  vendido_cop: ['Valor vendido', 'Precio histórico de las ventas registradas en el período.'],
  abonado_cop: ['Abonos registrados', 'Importe de los abonos por fecha de registro del período.'],
  recaudado_cop: ['Recaudo confirmado', 'Importe por instante de confirmación en el período, aunque el abono sea anterior.'],
  abonos_pendientes: ['Abonos por verificar al corte', 'Abonos registrados en el período sin confirmación al corte.'],
  por_confirmar_cop: ['Importe por verificar al corte', 'Importe de esos abonos sin confirmación al corte.'],
  cartera_cop: ['Cartera al corte', 'Todas las ventas hasta el corte menos todos sus recaudos confirmados hasta el corte, incluso de períodos anteriores.'],
  gastos_registrados_cop: ['Gastos vigentes', 'Gastos por fecha del gasto en el período, vigentes al corte.'],
  gastos_anulados_cop: ['Gastos anulados', 'Gastos por fecha del gasto en el período, anulados antes del fin del corte.'],
  gastos_pendientes_cop: ['Gastos pendientes al corte', 'Gastos vigentes del período sin pago efectivo hasta el corte.'],
  gastos_pagados_cop: ['Gastos pagados', 'Importe de los gastos por fecha efectiva de pago en el período.'],
  resultado_caja_cop: ['Resultado de caja', 'Recaudo confirmado menos gastos pagados en el período. Puede ser negativo. No mide ganancia ni efectivo entregado.'],
};

export const ambitosCorte = { institucion_id: 'institución', evento_id: 'evento', ceremonia_id: 'ceremonia' };

/** Filtros presentados con el criterio aplicado, para la pantalla y la hoja Resumen. */
export function filtrosLegibles(datos) {
  const filtros = datos.filtros ?? {};
  const legibles = {
    Desde: filtros.desde ?? 'Sin fecha inicial, incluye la historia anterior',
    'Hasta y fecha de corte': datos.corte,
  };
  for (const [campo, nombre] of Object.entries(ambitosCorte)) {
    if (filtros[campo] != null) legibles['ID de ' + nombre] = String(filtros[campo]);
  }
  legibles['Zona horaria'] = datos.zona;
  return legibles;
}

/**
 * Argumentos de `crearLibro` para el corte completo o solo la cartera.
 * `importeExcel` conserva el signo y deja como texto exacto los enteros inseguros.
 */
export function libroCorte(datos, soloCartera, importeExcel) {
  const campos = soloCartera ? ['cartera_cop'] : Object.keys(indicadoresCorte);
  return {
    titulo: soloCartera ? 'Cartera al corte' : 'Conciliación operativa',
    generado: datos.generado_en,
    filtros: {
      ...filtrosLegibles(datos),
      'Criterio temporal': soloCartera
        ? 'Saldo acumulado hasta el fin del día de corte en Bogotá.'
        : 'Ventas y abonos por fecha de registro, recaudos por instante de confirmación, gastos por fecha del gasto y pagos por fecha efectiva. Días civiles de Bogotá.',
    },
    encabezados: ['Indicador', 'Valor', 'Criterio'],
    filas: campos.map(campo => [indicadoresCorte[campo][0],
      campo.endsWith('_cop') ? importeExcel(datos[campo]) : datos[campo], indicadoresCorte[campo][1]]),
    totales: [],
  };
}

const mesesArchivo = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function diaLegible(iso) {
  const dia = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return '';
  const [anio, mes, fecha] = dia.split('-');
  const nombre = mesesArchivo[Number(mes) - 1];
  return nombre ? `${Number(fecha)}_${nombre}_${anio}` : '';
}

export const nombreArchivoCorte = (datos, soloCartera) => {
  const corte = diaLegible(datos.corte) || 'historico';
  if (soloCartera) return `reporte_cartera_al_${corte}.xlsx`;
  const desde = String(datos.filtros?.desde || '').slice(0, 10);
  const fin = String(datos.corte || '').slice(0, 10);
  if (!desde) return `reporte_conciliacion_historico_al_${corte}.xlsx`;
  if (desde === fin) return `reporte_conciliacion_${corte}.xlsx`;
  return `reporte_conciliacion_del_${diaLegible(desde) || 'historico'}_al_${corte}.xlsx`;
};
