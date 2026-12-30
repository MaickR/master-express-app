import { fechaArchivo, nombreReporte } from '../reportes/nombre-archivo.js';

/** Etiquetas y criterios del corte. La cifra procede siempre de Laravel. */
export const indicadoresCorte = {
  ventas: ['Ventas registradas', 'Cantidad de ventas por fecha de venta del período.'],
  vendido_cop: ['Valor vendido', 'Precio histórico de las ventas registradas en el período.'],
  abonado_cop: ['Abonos registrados', 'Importe de los abonos por fecha de registro del período.'],
  recaudado_cop: ['Recaudo confirmado', 'Importe por instante de confirmación en el período, aunque el abono sea anterior.'],
  abonos_pendientes: ['Abonos por verificar al corte', 'Abonos registrados en el período sin confirmación al corte.'],
  por_confirmar_cop: ['Importe por verificar al corte', 'Importe de esos abonos sin confirmación al corte.'],
  cartera_cop: ['Cartera al corte', 'Todas las ventas hasta el corte menos todos sus recaudos confirmados hasta el corte, incluso de períodos anteriores. Sin las ceremonias canceladas.'],
  cartera_cancelada_cop: ['En ceremonias canceladas', 'Saldo de las ventas de ceremonias canceladas hasta el corte. No suma en la cartera.'],
  gastos_registrados_cop: ['Gastos vigentes', 'Gastos por fecha del gasto en el período, vigentes al corte.'],
  gastos_anulados_cop: ['Gastos anulados', 'Gastos por fecha del gasto en el período, anulados antes del fin del corte.'],
  gastos_pendientes_cop: ['Gastos pendientes al corte', 'Gastos vigentes del período sin pago efectivo hasta el corte.'],
  gastos_pagados_cop: ['Gastos pagados', 'Importe de los gastos por fecha efectiva de pago en el período.'],
  resultado_caja_cop: ['Resultado de caja', 'Recaudo confirmado menos gastos pagados en el período. Puede ser negativo. No mide ganancia ni efectivo entregado.'],
};

export const ambitosCorte = { institucion_id: 'institución', evento_id: 'evento', ceremonia_id: 'ceremonia' };

/** Filtros presentados con el criterio aplicado, para la pantalla y la hoja Resumen. */
export function filtrosLegibles(datos, etiquetas = {}) {
  const filtros = datos.filtros ?? {};
  const legibles = {
    Desde: filtros.desde ?? 'Sin fecha inicial, incluye la historia anterior',
    'Hasta y fecha de corte': datos.corte,
  };
  for (const [campo, nombre] of Object.entries(ambitosCorte)) {
    if (filtros[campo] == null) continue;
    const visible = nombre.charAt(0).toUpperCase() + nombre.slice(1);
    if (etiquetas[campo]) legibles[visible] = etiquetas[campo];
    else legibles['ID de ' + nombre] = String(filtros[campo]);
  }
  legibles['Zona horaria'] = datos.zona;
  return legibles;
}

/**
 * Argumentos de `crearLibro` para el corte completo o solo la cartera.
 * `importeExcel` conserva el signo y deja como texto exacto los enteros inseguros.
 */
export function libroCorte(datos, soloCartera, importeExcel, etiquetas = {}) {
  const campos = soloCartera ? ['cartera_cop', 'cartera_cancelada_cop'] : Object.keys(indicadoresCorte);
  return {
    titulo: soloCartera ? 'Cartera al corte' : 'Conciliación operativa',
    generado: datos.generado_en,
    filtros: {
      ...filtrosLegibles(datos, etiquetas),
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

export const nombreArchivoCorte = (datos, soloCartera) => soloCartera
  ? `reporte_cartera_al_${fechaArchivo(datos.corte) || 'historico'}.xlsx`
  : nombreReporte('conciliacion', datos.filtros?.desde, datos.corte);
