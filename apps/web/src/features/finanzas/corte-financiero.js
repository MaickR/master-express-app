import { fechaArchivo, nombreReporte } from '../reportes/nombre-archivo.js';

/** Nombre y explicación de cada cifra, para la pantalla y el archivo. La cifra procede siempre de Laravel. */
export const indicadoresCorte = {
  ventas: ['Ventas hechas', 'Cuántas ventas se hicieron en estas fechas.'],
  vendido_cop: ['Se vendió', 'Valor de las ventas hechas en estas fechas.'],
  abonado_cop: ['Pagos registrados', 'Lo que registraron los vendedores en estas fechas, confirmado o no.'],
  recaudado_cop: ['Entró', 'Lo que Finanzas confirmó en estas fechas, aunque el pago se haya registrado antes.'],
  abonos_pendientes: ['Recibos por confirmar', 'Recibos de estas fechas que nadie había confirmado al terminar el último día.'],
  por_confirmar_cop: ['Dinero por confirmar', 'Lo que suman esos recibos. Todavía no cuenta como dinero recibido.'],
  cartera_cop: ['Lo que nos deben', 'Todas las ventas hasta la fecha final menos lo confirmado, también las de antes. Sin las ceremonias canceladas.'],
  cartera_cancelada_cop: ['De ceremonias canceladas', 'Lo que faltaba por pagar de ceremonias canceladas. Va aparte y no suma.'],
  gastos_registrados_cop: ['Gastos registrados', 'Gastos de estas fechas, pagados o no. Sin los anulados.'],
  gastos_anulados_cop: ['Gastos anulados', 'Gastos de estas fechas que se anularon. No suman.'],
  gastos_pendientes_cop: ['Gastos por pagar', 'Gastos de estas fechas que nadie ha pagado.'],
  gastos_pagados_cop: ['Salió', 'Los gastos que se pagaron en estas fechas.'],
  resultado_caja_cop: ['Quedó', 'Lo que entró menos lo que salió. No es la ganancia.'],
};

export const ambitosCorte = { institucion_id: 'institución', evento_id: 'graduación', ceremonia_id: 'ceremonia' };

/** Filtros presentados con el criterio aplicado, para la pantalla y la hoja Resumen. */
export function filtrosLegibles(datos, etiquetas = {}) {
  const filtros = datos.filtros ?? {};
  const legibles = {
    Desde: filtros.desde ?? 'Desde la primera venta',
    Hasta: datos.corte,
  };
  for (const [campo, nombre] of Object.entries(ambitosCorte)) {
    if (filtros[campo] == null) continue;
    const visible = nombre.charAt(0).toUpperCase() + nombre.slice(1);
    if (etiquetas[campo]) legibles[visible] = etiquetas[campo];
    else legibles[visible + ' número'] = String(filtros[campo]);
  }
  legibles.Hora = 'De Colombia';
  return legibles;
}

/**
 * Argumentos de `crearLibro` para el corte completo o solo la cartera.
 * `importeExcel` conserva el signo y deja como texto exacto los enteros inseguros.
 */
export function libroCorte(datos, soloCartera, importeExcel, etiquetas = {}) {
  const campos = soloCartera ? ['cartera_cop', 'cartera_cancelada_cop'] : Object.keys(indicadoresCorte);
  return {
    titulo: soloCartera ? 'Lo que nos deben' : 'Cuentas',
    generado: datos.generado_en,
    filtros: {
      ...filtrosLegibles(datos, etiquetas),
      'Qué fecha cuenta': soloCartera
        ? 'Todo lo pendiente hasta el final de ese día.'
        : 'Ventas y pagos, el día en que se registraron. Lo que entró, el día en que se confirmó. Lo que salió, el día en que se pagó.',
    },
    encabezados: ['Cifra', 'Valor', 'Qué cuenta'],
    filas: campos.map(campo => [indicadoresCorte[campo][0],
      campo.endsWith('_cop') ? importeExcel(datos[campo]) : datos[campo], indicadoresCorte[campo][1]]),
    totales: [],
  };
}

export const nombreArchivoCorte = (datos, soloCartera) => soloCartera
  ? `reporte_saldos_al_${fechaArchivo(datos.corte) || 'historico'}.xlsx`
  : nombreReporte('cuentas', datos.filtros?.desde, datos.corte);
