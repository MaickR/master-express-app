import { documentoValido, tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { celularCompleto, FALTA_CELULAR } from '@/shared/utils/numeros-escritos';
import { leerNit } from '@/features/institucion/nit';

export type CampoRegistro = {
  id: 'nombres' | 'apellidos' | 'correo' | 'telefono' | 'tipoDocumento' | 'numeroDocumento'
    | 'contrasena' | 'confirmacion' | 'razonSocial' | 'nit' | 'ciudad' | 'sede' | 'responsable' | 'cargo' | 'tipoInstitucion'
    | 'mayorEdad' | 'acudienteNombre' | 'acudienteCelular' | 'autoriza';
  etiqueta: string;
  tipo: 'text' | 'nombre' | 'email' | 'tel' | 'nit' | 'password' | 'tipoDocumento' | 'numeroDocumento' | 'tipoInstitucion' | 'mayorEdad' | 'autoriza';
  limite?: number;
  opcional?: boolean;
  /** Solo se pregunta a quien todavía no cumple 18 años. */
  soloMenor?: boolean;
};

export type DatosRegistro = Partial<Record<CampoRegistro['id'], string>>;

export const esMenor = (datos: DatosRegistro) => datos.mayorEdad === 'no';
export const camposVisibles = (campos: readonly CampoRegistro[], datos: DatosRegistro) => campos.filter(campo => !campo.soloMenor || esMenor(datos));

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
    titulo: 'Crea tu cuenta de graduando',
    revision: 'Revisa tus datos',
    accion: 'Crear cuenta',
    registroPublico: true,
    pasos: [
      {
        corto: 'Tus datos',
        titulo: 'Tus datos',
        campos: [
          { id: 'nombres', etiqueta: 'Nombres', tipo: 'nombre' },
          { id: 'apellidos', etiqueta: 'Apellidos', tipo: 'nombre' },
          { id: 'tipoDocumento', etiqueta: 'Tipo de documento', tipo: 'tipoDocumento' },
          { id: 'numeroDocumento', etiqueta: 'Número de documento', tipo: 'numeroDocumento', limite: 30 },
          { id: 'mayorEdad', etiqueta: '¿Ya cumpliste 18 años?', tipo: 'mayorEdad' },
          { id: 'acudienteNombre', etiqueta: 'Nombre de tu acudiente', tipo: 'nombre', soloMenor: true },
          { id: 'acudienteCelular', etiqueta: 'Celular de tu acudiente', tipo: 'tel', limite: 30, soloMenor: true },
          { id: 'autoriza', etiqueta: 'Autorización de datos y fotos', tipo: 'autoriza' },
        ],
      },
      {
        corto: 'Tu cuenta',
        titulo: 'Tu cuenta',
        verificacion: true,
        campos: [
          { id: 'correo', etiqueta: 'Tu propio correo', tipo: 'email', limite: 254 },
          { id: 'telefono', etiqueta: 'Tu celular', tipo: 'tel', limite: 30 },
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
          { id: 'telefono', etiqueta: 'Celular', tipo: 'tel', limite: 30 },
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
  if (campo.tipo === 'mayorEdad') return valor ? undefined : 'Dinos si ya cumpliste 18 años.';
  if (campo.tipo === 'autoriza') return valor ? undefined : 'Marca la autorización para continuar.';
  if (!valor) return campo.opcional ? undefined : `Completa «${campo.etiqueta}» para continuar.`;

  switch (campo.tipo) {
    case 'nombre':
      if (!/^\p{L}[\p{L}\p{M}\p{Zs}\p{Pd}.‘’']*$/u.test(valor)) return 'Usa letras, espacios o signos propios del nombre.';
      break;
    case 'email':
      if (correoInvalido) return 'Ingresa un correo electrónico válido.';
      break;
    case 'tel': {
      if (!celularCompleto(valor)) return FALTA_CELULAR;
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
