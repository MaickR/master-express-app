/** Los mismos cinco tipos que admite Laravel. Solo el pasaporte lleva letras. */
export const tiposDocumentoIdentidad = [
  { codigo: 'CC', nombre: 'Cédula de ciudadanía', registro: 'cedula_ciudadania' },
  { codigo: 'TI', nombre: 'Tarjeta de identidad', registro: 'tarjeta_identidad' },
  { codigo: 'CE', nombre: 'Cédula de extranjería', registro: 'cedula_extranjeria' },
  { codigo: 'PA', nombre: 'Pasaporte', registro: 'pasaporte' },
  { codigo: 'PT', nombre: 'PPT (Permiso por Protección Temporal)', registro: 'ppt' },
] as const;

export type TipoDocumento = typeof tiposDocumentoIdentidad[number]['codigo'];

export function documentoValido(tipo: string, numero: string): boolean {
  return tipo === 'PA' ? /^[A-Z0-9]{1,30}$/.test(numero) : /^[0-9]{1,30}$/.test(numero);
}

/** Deja el pasaporte en mayúscula y sin espacios; los demás conservan los ceros iniciales. */
export function escribirDocumento(tipo: string, valor: string): string {
  return tipo === 'PA' ? valor.replace(/\s/g, '').toUpperCase() : valor.replace(/[.\s]/g, '');
}

export const nombreTipoDocumento = (codigo?: string | null) =>
  tiposDocumentoIdentidad.find(tipo => tipo.codigo === codigo)?.nombre ?? '';
