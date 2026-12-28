import { AlertTriangle, CircleCheck, CircleHelp, ClipboardList, Clock3, Eye } from 'lucide-react';

/** Filtros de la cola de producción, iguales para Taller y para la supervisión de Administración. */
export const filtrosProduccion = [
  { id: '', nombre: 'Todo', icono: ClipboardList },
  { id: 'pendiente', nombre: 'Pendientes', icono: Clock3 },
  { id: 'listas', nombre: 'Listas', icono: CircleCheck },
  { id: 'revision', nombre: 'Por revisar', icono: Eye },
  { id: 'riesgo', nombre: 'Riesgo', icono: AlertTriangle },
  { id: 'sin_estimacion', nombre: 'Sin estimación', icono: CircleHelp },
];
