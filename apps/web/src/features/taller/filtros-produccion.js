import { AlertTriangle, Archive, CircleCheck, CircleHelp, ClipboardList, Clock3, Eye } from 'lucide-react';

/** Filtros de Producción, iguales para Taller y para la supervisión de Administración. Cada uno dice qué trabajos muestra. */
export const filtrosProduccion = [
  { id: '', nombre: 'Todos los trabajos', icono: ClipboardList, explica: 'Todo lo de las ceremonias de hoy y las que vienen.' },
  { id: 'pendiente', nombre: 'Falta terminar', icono: Clock3, explica: 'Trabajos que todavía tienen prendas sin terminar.' },
  { id: 'listas', nombre: 'Con prendas terminadas', icono: CircleCheck, explica: 'Trabajos que ya tienen al menos una prenda terminada.' },
  { id: 'revision', nombre: 'Algo cambió', icono: Eye, explica: 'La ceremonia cambió después de decidir cuántas prendas se necesitan. Abre cada uno para ver qué cambió y qué hacer.' },
  { id: 'riesgo', nombre: 'Puede no alcanzar el tiempo', icono: AlertTriangle, explica: 'Con los días de trabajo anotados no se alcanza a terminar.' },
  { id: 'sin_estimacion', nombre: 'Falta calcular el tiempo', icono: CircleHelp, explica: 'Falta decir para cuándo deben estar o cuántas se hacen al día.' },
  { id: 'cerrados', nombre: 'Pasados o cancelados', icono: Archive, explica: 'Trabajos de ceremonias que ya pasaron o se cancelaron. No suman en ninguna cifra.' },
];

/** Los filtros con la cantidad de trabajos que trae cada uno. */
export function filtrosConCantidad(conteos) {
  return filtrosProduccion.map(filtro => ({ ...filtro, cantidad: conteos?.[filtro.id || 'todo'] }));
}
