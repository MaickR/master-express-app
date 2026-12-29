import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { fechaArchivo } from '@/features/reportes/nombre-archivo';
import { fechaLarga, hoyEnColombia } from './fechas';
import { nombreDe, type FilaListado } from './listado-archivo';
import { leer, parametros } from './peticiones-http';
import type { Portal, Valores } from './portal-comun';
import { agrupacion, informe, type ListadoGuardado, type ResultadoFila } from './portal-contrato';

const libro = () => import('@/features/reportes/libro-operativo');
const ahora = () => fechaColombiana(new Date().toISOString());

/** Sale de una consulta nueva con los mismos filtros de la pantalla, nunca de lo que ya estaba cargado. */
export async function descargarGraduandos(portal: Portal, filtros: Valores) {
  const { institucion, data } = await leer(`${portal.ruta}/graduandos/informe?${parametros(filtros)}`, informe, AbortSignal.timeout(30000));
  const fechas = [...new Set(data.map(fila => fila.evento.fecha))];
  const { crearLibro, descargarLibro } = await libro();
  descargarLibro(`listado_graduandos_${fechaArchivo(fechas.length === 1 ? fechas[0] : hoyEnColombia())}.xlsx`, crearLibro({
    titulo: 'Listado de graduandos', generado: ahora(), conImportes: false, filtros: { Institución: institucion, Graduación: fechas.map(fechaLarga).join(', ') || 'Ninguna' },
    encabezados: ['Graduando', 'Documento', agrupacion(portal.institucion.tipo).nombre, 'Ceremonia', 'Graduación', 'Estado'],
    filas: data.map(fila => [fila.nombre, fila.documento ? `${fila.documento.tipo} terminado en ${fila.documento.terminacion}` : '', fila.programa ?? '', fila.ceremonia.nombre, fechaLarga(fila.evento.fecha), fila.documento ? 'Listo' : 'Falta documento']),
    totales: [['Graduandos', data.length], ['Falta documento', data.filter(fila => !fila.documento).length]],
  }));
}

export async function descargarPlantilla(portal: Portal) {
  const agrupa = agrupacion(portal.institucion.tipo);
  const { crearPlantilla, descargarLibro } = await libro();
  descargarLibro('plantilla_listado_graduandos.xlsx', crearPlantilla({
    encabezados: ['Nombres', 'Apellidos', 'Tipo de documento', 'Número de documento', agrupa.nombre, 'Correo (opcional)', 'Celular (opcional)'],
    ejemplo: [['Valentina', 'Ruiz Díaz', agrupa.documento, '1040123456', agrupa.uno, 'valentina@ejemplo.com', '3001234567'], ['Samuel', 'Peña Muñoz', agrupa.documento, '1040123457', agrupa.uno, '', '']],
  }));
}

export type LineaResumen = { fila: FilaListado; resultado: string; detalle: string };
export const resultadosFila: Record<ResultadoFila['estado'], string> = {
  lista: 'Lista', error: 'Con error', inscrita: 'Ya está', correccion: 'Por resolver', confirmar: 'Por resolver', revision: 'Necesita revisión',
};
export async function descargarResumen(portal: Portal, ceremonia: string, resultado: ListadoGuardado, lineas: readonly LineaResumen[]) {
  const { crearLibro, descargarLibro } = await libro();
  descargarLibro(`resumen_listado_${fechaArchivo(hoyEnColombia())}.xlsx`, crearLibro({
    titulo: 'Resumen del listado subido', generado: ahora(), conImportes: false, filtros: { Institución: portal.institucion.nombre, Ceremonia: ceremonia },
    encabezados: ['Fila del archivo', 'Graduando', agrupacion(portal.institucion.tipo).nombre, 'Resultado', 'Detalle'],
    filas: lineas.map(({ fila, resultado: estado, detalle }) => [fila.posicion, nombreDe(fila), fila.programa ?? '', estado, detalle]),
    totales: [['Agregados', resultado.agregados], ['Corregidos', resultado.corregidos], ['Movidos desde otra ceremonia', resultado.movidos], ['Ya estaban', resultado.ya_estaban], ['En revisión de Master Express', resultado.en_revision]],
  }));
}
