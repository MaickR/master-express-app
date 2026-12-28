import { documentoValido, tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { leerNit } from '@/features/institucion/nit';

export type CampoRegistro = {
  id: 'nombres' | 'apellidos' | 'correo' | 'telefono' | 'tipoDocumento' | 'numeroDocumento'
    | 'contrasena' | 'confirmacion' | 'razonSocial' | 'nit' | 'ciudad' | 'sede' | 'responsable' | 'cargo' | 'tipoInstitucion';
  etiqueta: string;
  tipo: 'text' | 'nombre' | 'email' | 'tel' | 'nit' | 'password' | 'tipoDocumento' | 'numeroDocumento' | 'tipoInstitucion';
  limite?: number;
  opcional?: boolean;
};

export type DatosRegistro = Partial<Record<CampoRegistro['id'], string>>;

export const tiposDocumento = tiposDocumentoIdentidad.map(tipo => tipo.nombre);
const codigoDocumento = (nombre = '') => tiposDocumentoIdentidad.find(tipo => tipo.nombre === nombre)?.codigo ?? '';
export const esPasaporte = (nombre?: string) => codigoDocumento(nombre) === 'PA';
export const errorNumeroDocumento = 'Ingresa únicamente dígitos del 0 al 9.';

/** Solo se rechaza al escribir lo que ese documento nunca lleva. */
export function permiteDocumento(tipo: string | undefined, valor: string) {
  return !valor || documentoValido(codigoDocumento(tipo), valor);
}

type PasoRegistro = {
  corto: string;
  titulo: string;
  campos: readonly CampoRegistro[];
  verificacion?: boolean;
};

export type VistaRegistro = {
  ruta: string;
  enlace: string;
  titulo: string;
  revision: string;
  accion: string;
  avisoFinal?: string;
  registroPublico?: true;
  solicitudPublica?: true;
  pasos: readonly [PasoRegistro, PasoRegistro];
};

export const vistasRegistro: readonly VistaRegistro[] = [
  {
    ruta: '/registro/graduando',
    enlace: 'Soy graduando',
    titulo: 'Registro de graduando',
    revision: 'Revisa tus datos',
    accion: 'Crear cuenta',
    registroPublico: true,
    pasos: [
      {
        corto: 'Datos',
        titulo: 'Datos personales',
        campos: [
          { id: 'nombres', etiqueta: 'Nombres', tipo: 'nombre' },
          { id: 'apellidos', etiqueta: 'Apellidos', tipo: 'nombre' },
          { id: 'correo', etiqueta: 'Correo electrónico', tipo: 'email', limite: 254 },
          { id: 'telefono', etiqueta: 'Teléfono', tipo: 'tel', limite: 30 },
          { id: 'tipoDocumento', etiqueta: 'Documento de identidad', tipo: 'tipoDocumento', opcional: true },
          { id: 'numeroDocumento', etiqueta: 'Número de documento', tipo: 'numeroDocumento', limite: 32 },
        ],
      },
      {
        corto: 'Acceso',
        titulo: 'Acceso y verificación',
        verificacion: true,
        campos: [
          { id: 'contrasena', etiqueta: 'Contraseña', tipo: 'password', limite: 128 },
          { id: 'confirmacion', etiqueta: 'Confirma la contraseña', tipo: 'password', limite: 128 },
        ],
      },
    ],
  },
  {
    ruta: '/registro/institucion',
    enlace: 'Soy institución',
    titulo: 'Registra tu institución',
    revision: 'Revisa antes de enviar',
    accion: 'Enviar solicitud',
    solicitudPublica: true,
    pasos: [
      {
        corto: 'Institución',
        titulo: 'Tu institución',
        campos: [
          { id: 'tipoInstitucion', etiqueta: 'Tipo de institución', tipo: 'tipoInstitucion' },
          { id: 'razonSocial', etiqueta: 'Nombre de la institución', tipo: 'text', limite: 200 },
          { id: 'nit', etiqueta: 'NIT', tipo: 'nit', limite: 30 },
          { id: 'ciudad', etiqueta: 'Ciudad', tipo: 'text', limite: 100 },
          { id: 'sede', etiqueta: 'Sede', tipo: 'text', limite: 150, opcional: true },
        ],
      },
      {
        corto: 'Tus datos',
        titulo: 'Tus datos',
        verificacion: true,
        campos: [
          { id: 'responsable', etiqueta: 'Tu nombre completo', tipo: 'nombre' },
          { id: 'cargo', etiqueta: 'Tu cargo', tipo: 'text', limite: 100 },
          { id: 'correo', etiqueta: 'Correo electrónico', tipo: 'email', limite: 254 },
          { id: 'telefono', etiqueta: 'Teléfono', tipo: 'tel', limite: 30 },
        ],
      },
    ],
  },
];

export function validarCampoRegistro(campo: CampoRegistro, datos: DatosRegistro, correoInvalido: boolean) {
  const original = datos[campo.id] ?? '';
  const valor = original.trim();
  if (campo.tipo === 'numeroDocumento') {
    if (!datos.tipoDocumento) return;
    if (!original) return 'Ingresa el número del documento seleccionado.';
    return permiteDocumento(datos.tipoDocumento, original) ? undefined
      : esPasaporte(datos.tipoDocumento) ? 'El pasaporte solo lleva letras y números.' : errorNumeroDocumento;
  }
  if (!valor) return campo.opcional ? undefined : `Completa «${campo.etiqueta}» para continuar.`;

  switch (campo.tipo) {
    case 'nombre':
      if (!/^\p{L}[\p{L}\p{M}\p{Zs}\p{Pd}.‘’']*$/u.test(valor)) return 'Usa letras, espacios o signos propios del nombre.';
      break;
    case 'email':
      if (correoInvalido) return 'Ingresa un correo electrónico válido.';
      break;
    case 'tel': {
      const digitos = valor.replace(/\D/g, '').length;
      if (!/^\+?[\d\s().-]+$/.test(valor) || digitos < 7 || digitos > 15) {
        return 'Ingresa entre 7 y 15 dígitos. Puedes incluir el indicativo.';
      }
      break;
    }
    case 'tipoDocumento':
      if (!tiposDocumento.some(tipo => tipo === valor)) return 'Selecciona un tipo de documento de la lista.';
      break;
    case 'tipoInstitucion':
      if (valor !== 'colegio' && valor !== 'universidad') return 'Selecciona Colegio o Universidad.';
      break;
    case 'nit':
      return leerNit(original).error;
    case 'password':
      if (campo.id === 'confirmacion') {
        if (original !== datos.contrasena) return 'Confirma la contraseña con el mismo valor.';
      } else if ([...original].length < 12) {
        return 'Usa al menos 12 caracteres.';
      } else if (new TextEncoder().encode(original).length > 72 || original.includes('\0')) {
        return 'Usa una contraseña más corta.';
      }
      break;
  }
}
