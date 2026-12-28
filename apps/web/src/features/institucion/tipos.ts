export const tiposInstitucion = [
  { valor: 'colegio', etiqueta: 'Colegio' },
  { valor: 'universidad', etiqueta: 'Universidad' },
] as const;

export type TipoInstitucion = typeof tiposInstitucion[number]['valor'];

export const nombreTipoInstitucion = (tipo?: string | null) =>
  tiposInstitucion.find(opcion => opcion.valor === tipo)?.etiqueta ?? '';
