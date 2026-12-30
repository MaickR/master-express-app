import { z } from 'zod';

const rolesInternos = z.enum(['administrador', 'colaborador']);
export type RolInterno = z.infer<typeof rolesInternos>;
const rolesDeSesion = z.enum([...rolesInternos.options, 'vendedor', 'finanzas', 'inventario', 'graduando', 'institucion']);
export type RolDeSesion = z.infer<typeof rolesDeSesion>;

export const partesDelNombre = { nombres: z.string().nullish(), apellidos: z.string().nullish() };

const contratoSesion = z.object({
  data: z.object({
    id: z.number().int(),
    nombre: z.string(),
    ...partesDelNombre,
    correo: z.string(),
    roles: z.array(rolesDeSesion).nonempty(),
    cambio_clave_pendiente: z.boolean().optional(),
    guias_vistas: z.array(z.string()).optional(),
  }),
});
export type Identidad = z.infer<typeof contratoSesion>['data'];
export type Credenciales = { email: string; password: string; remember?: boolean };
export type DatosRestablecimiento = { email: string; token: string; password: string; password_confirmation: string };

const contratoCuentas = z.object({
  data: z.array(z.object({ id: z.number().int(), nombre: z.string(), ...partesDelNombre, correo: z.string(), activa: z.boolean(), principal: z.boolean(), identificador_sin_buzon: z.boolean(), roles: z.array(z.string()), creada_en: z.string().nullable(), alta_en: z.string().nullable().optional(), acceso_disponible: z.boolean(), cambio_clave_pendiente: z.boolean(), ultima_credencial_en: z.string().nullish() })),
  hayMas: z.boolean(),
  total: z.number().int().nonnegative().optional(),
  desde: z.number().nullish(),
  hasta: z.number().nullish(),
  alta_disponible: z.boolean().optional(),
});
const rutaCuentas = '/api/administracion/cuentas';
export type AccionDeCuenta = 'suspender' | 'reactivar' | 'revocar-sesiones' | 'recuperar';

export class ErrorSesion extends Error {
  constructor(
    readonly estado: number,
    readonly espera?: number,
    readonly campos: readonly string[] = [],
    readonly aviso = '',
    /** Mensajes de validación por campo, solo para los campos pedidos por quien llama. */
    readonly mensajes: Readonly<Record<string, string>> = {},
    /** Qué falta confirmar en un 409 y los datos para preguntarlo. */
    readonly codigo = '',
    readonly datos: Readonly<Record<string, unknown>> = {},
  ) {
    super('Falló la operación de sesión.');
  }
}

export function esFalloDeServicio(error: unknown): boolean {
  return error instanceof ErrorSesion && [0, 502, 504].includes(error.estado);
}

export function leerCsrf(): string {
  const cookie = document.cookie.split('; ').find(valor => valor.startsWith('XSRF-TOKEN='));
  if (!cookie) throw new ErrorSesion(419);
  try {
    return decodeURIComponent(cookie.slice('XSRF-TOKEN='.length));
  } catch {
    throw new ErrorSesion(419);
  }
}

const camposSesion = ['email', 'password', 'password_confirmation', 'token'];

let sesionAbierta = false;
let apertura: Promise<void> | undefined;

/**
 * La primera respuesta de la página fija la cookie de sesión y las demás esperan por ella.
 * Dos a la vez, sin cookie previa, abren dos sesiones: el token de una no sirve en la otra y Laravel responde 419.
 */
async function enSesion(enviar: () => Promise<Response>): Promise<Response> {
  while (!sesionAbierta && apertura) await apertura;
  if (sesionAbierta) return enviar();
  const envio = enviar();
  apertura = envio.then(() => { sesionAbierta = true; }, () => { apertura = undefined; });
  return envio;
}

/** De dónde sale la API: Laravel en desarrollo y el mismo sitio en la compilación servida. */
function origenApi(): string {
  const local = import.meta.env.DEV;
  if (local && window.location.hostname !== '127.0.0.1') throw new ErrorSesion(0);

  const puertoLocal = import.meta.env.VITE_API_LOCAL_PORT || '8000';
  if (local && (!/^\d{1,5}$/.test(puertoLocal) || Number(puertoLocal) < 1 || Number(puertoLocal) > 65535)) {
    throw new ErrorSesion(0);
  }
  return local ? `http://127.0.0.1:${puertoLocal}` : window.location.origin;
}

/** La dirección completa de un archivo de la API, para una imagen o una descarga. Un enlace del almacén ya viene completo. */
export const direccionDeArchivo = (ruta: string) => new URL(ruta, origenApi()).href;

export async function solicitar(
  ruta: string, signal: AbortSignal, cuerpo?: object, camposValidacion: readonly string[] = camposSesion, csrfVerificado?: string, esperaPropia?: number,
): Promise<Response> {
  if (cuerpo && !navigator.onLine && (ruta.startsWith('/api/registro-institucion/') || ruta.startsWith(`${rutaSolicitudes}/`))) {
    throw new ErrorSesion(0);
  }
  const origen = origenApi();
  const headers = new Headers({ Accept: 'application/json', 'X-ME-Contrato': 'taller' });
  if (cuerpo) {
    headers.set('Content-Type', 'application/json');
    headers.set('X-XSRF-TOKEN', csrfVerificado ?? leerCsrf());
  }

  const texto = cuerpo ? JSON.stringify(cuerpo) : undefined;
  // Una foto por datos móviles tarda más que un formulario.
  const espera = esperaPropia ?? (texto && texto.length > 200000 ? 90000 : 12000);
  let respuesta: Response;
  try {
    respuesta = await enSesion(() => fetch(origen + ruta, {
      method: cuerpo ? 'POST' : 'GET',
      headers,
      credentials: 'include',
      cache: 'no-store',
      redirect: 'error',
      body: texto,
      signal: AbortSignal.any([signal, AbortSignal.timeout(espera)]),
    }));
  } catch {
    throw new ErrorSesion(0);
  }

  if (!respuesta.ok) {
    const segundos = Number(respuesta.headers.get('Retry-After'));
    const cuerpo = [403, 409, 422].includes(respuesta.status) ? await respuesta.json().catch(() => null) : null;
    const campos = (respuesta.status === 422 ? camposValidacion : []).filter(campo =>
      cuerpo?.errors && Object.hasOwn(cuerpo.errors, campo),
    );
    const avisoCliente = cuerpo?.message === 'Actualiza MasterExpress Control para entrar a Taller.' ? cuerpo.message : '';
    const aviso = avisoCliente || (typeof cuerpo?.message === 'string'
      && (respuesta.status === 409 || (respuesta.status === 422 && cuerpo.errors === undefined))
      ? cuerpo.message
      : '');
    const mensajes: Record<string, string> = {};
    for (const campo of campos) {
      const texto = cuerpo?.errors?.[campo];
      if (Array.isArray(texto) && typeof texto[0] === 'string') mensajes[campo] = texto[0];
    }
    throw new ErrorSesion(respuesta.status, segundos > 0 && Number.isFinite(segundos) ? segundos : undefined, campos, aviso, mensajes,
      respuesta.status === 409 && typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : '',
      respuesta.status === 409 && cuerpo && typeof cuerpo === 'object' ? cuerpo : {});
  }

  return respuesta;
}

export async function consultarSesion(signal: AbortSignal): Promise<Identidad> {
  const respuesta = await solicitar('/api/mi-sesion', signal);
  const resultado = contratoSesion.safeParse(await respuesta.json().catch(() => null));
  if (!resultado.success) throw new ErrorSesion(502);
  return resultado.data.data;
}

export function cambiarContrasenaPropia(ruta: 'contrasena' | 'contrasena-inicial', datos: {
  password: FormDataEntryValue | null;
  password_confirmation: FormDataEntryValue | null;
  codigo?: string;
}) {
  const cambiar = () => solicitar('/api/mi-perfil/' + ruta, AbortSignal.timeout(15000), datos,
    ['clave.codigo', 'clave.password', 'clave.password_confirmation']);
  if (!navigator.locks) return cambiar();

  return navigator.locks.request('masterexpress-cambio-contrasena', { ifAvailable: true }, bloqueo => {
    if (!bloqueo) throw new ErrorSesion(409, undefined, [], 'Ya se está actualizando la contraseña en otra pestaña.');
    return cambiar();
  });
}

export async function consultarCuentas(pagina: number, signal: AbortSignal, filtros: Record<string, string> = {}) {
  const parametros = new URLSearchParams({ page: String(pagina) });
  for (const [clave, valor] of Object.entries(filtros)) if (valor.trim()) parametros.set(clave, valor.trim());
  const respuesta = await solicitar(rutaCuentas + '?' + parametros, signal);
  const resultado = contratoCuentas.safeParse(await respuesta.json().catch(() => null));
  if (!resultado.success) throw new ErrorSesion(0);
  return resultado.data;
}

export async function operarCuenta(id: number, accion: AccionDeCuenta): Promise<void> {
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  await solicitar(`${rutaCuentas}/${id}`, signal, { accion });
}

export async function iniciarSesion(datos: Credenciales, signal: AbortSignal): Promise<Identidad> {
  await solicitar('/sanctum/csrf-cookie', signal);
  try {
    await solicitar('/login', signal, datos);
  } catch (error) {
    if (!(error instanceof ErrorSesion) || error.estado !== 409) throw error;
    try {
      return await consultarSesion(signal);
    } catch (reconciliacion) {
      if (reconciliacion instanceof ErrorSesion && reconciliacion.estado === 401) throw error;
      throw reconciliacion;
    }
  }
  return consultarSesion(signal);
}

export async function recuperarContrasena(datos: { email: string } | DatosRestablecimiento, signal: AbortSignal) {
  await solicitar('/sanctum/csrf-cookie', signal);
  await solicitar('token' in datos ? '/reset-password' : '/forgot-password', signal, datos);
}

export async function terminarSesion(signal: AbortSignal): Promise<void> {
  try {
    await solicitar('/sanctum/csrf-cookie', signal);
    await solicitar('/logout', signal, {});
  } catch (error) {
    if (!(error instanceof ErrorSesion) || ![401, 403].includes(error.estado)) throw error;
  }
}

const rutaSolicitudes = '/api/administracion/solicitudes-institucionales';
const camposSolicitud = ['motivo', 'solicitud', 'aprobacion.comprobacion'];

export type EstadoSolicitud = 'pendiente' | 'aprobada' | 'rechazada';
export type ResumenSolicitud = {
  id: number;
  estado: EstadoSolicitud;
  tipo: 'colegio' | 'universidad';
  razon_social: string;
  nit: string;
  ciudad: string | null;
  sede: string;
  representante: string;
  cargo: string | null;
  origen: string;
  institucion_existente: boolean;
  email: string;
  telefono: string;
  cuenta_existente: boolean;
  creada_en: string | null;
  notificacion_estado: string | null;
};
export type DetalleSolicitud = ResumenSolicitud & {
  correo_verificado_en: string | null;
  requiere_activacion: boolean;
  activada_en: string | null;
  institucion_id: number | null;
  sede_id: number | null;
  /** Falso cuando el registro dejó la sede en blanco: `sede` trae entonces solo un aviso. */
  sede_declarada?: boolean;
  acceso_habilitado?: boolean;
  puede_renovar_activacion?: boolean;
  decision: { estado: string; en: string; administrador_id: number | null; responsable?: string | null; motivo: string | null } | null;
  notificacion: { estado: string; detalle: string | null; reintentable?: boolean } | null;
  comprobacion?: string | null;
  comparacion?: { mismo_nit: InstitucionComparada | null; parecidas: InstitucionComparada[] };
};
export type InstitucionComparada = z.infer<typeof institucionComparada>;
export type UnionInstitucional = {
  institucion_id: number;
  campos: Partial<Record<'nombre' | 'tipo' | 'ciudad', 'guardado' | 'recibido'>>;
  sede_id?: number;
  nivel?: 'principal' | 'apoyo';
  sedes?: number[];
};
async function leerJson<T>(respuesta: Response, esquema: { safeParse: (dato: unknown) => { success: boolean; data?: T } }): Promise<T> {
  const resultado = esquema.safeParse(await respuesta.json().catch(() => null));
  if (!resultado.success || resultado.data === undefined) throw new ErrorSesion(0);
  return resultado.data;
}

const institucionComparada = z.object({
  id: z.number().int(), nombre: z.string(), tipo: z.enum(['colegio', 'universidad']), nit: z.string().nullable(), ciudad: z.string().nullable(),
  sedes: z.array(z.object({ id: z.number().int(), nombre: z.string() })),
  graduaciones: z.number().int(), tiene_principal: z.boolean(),
});

const resumenSolicitud = z.object({
  id: z.number().int(),
  estado: z.enum(['pendiente', 'aprobada', 'rechazada']),
  tipo: z.enum(['colegio', 'universidad']),
  razon_social: z.string(),
  nit: z.string(),
  ciudad: z.string().nullable(),
  sede: z.string(),
  representante: z.string(),
  cargo: z.string().nullable(),
  origen: z.string(),
  institucion_existente: z.boolean(),
  email: z.string(),
  telefono: z.string(),
  cuenta_existente: z.boolean(),
  creada_en: z.string().nullable(),
  notificacion_estado: z.string().nullable(),
});
const paginaSolicitudes = z.object({
  data: z.array(resumenSolicitud),
  hayMas: z.boolean(),
  total: z.number().int().nonnegative(),
  ultimaPagina: z.number().int().positive(),
  desde: z.number().nullable().optional(),
  hasta: z.number().nullable().optional(),
});
const detalleSolicitud = z.object({
  data: resumenSolicitud.extend({
    correo_verificado_en: z.string().nullable(),
    requiere_activacion: z.boolean(),
    activada_en: z.string().nullable(),
    institucion_id: z.number().int().nullable(),
    sede_id: z.number().int().nullable(),
    sede_declarada: z.boolean().optional(),
    acceso_habilitado: z.boolean().optional(),
    puede_renovar_activacion: z.boolean().optional(),
    decision: z.object({
      estado: z.string(),
      en: z.string(),
      administrador_id: z.number().int().nullable(),
      responsable: z.string().nullish(),
      motivo: z.string().nullable(),
    }).nullable(),
    notificacion: z.object({
      estado: z.string(),
      detalle: z.string().nullable(),
      reintentable: z.boolean().optional(),
    }).nullable(),
    comprobacion: z.string().nullish(),
    comparacion: z.object({ mismo_nit: institucionComparada.nullable(), parecidas: z.array(institucionComparada) }).optional(),
  }),
});
export async function listarSolicitudesInstitucionales(
  estado: EstadoSolicitud, pagina: number, signal: AbortSignal, buscar = '',
) {
  const parametros = new URLSearchParams({ estado, page: String(pagina) });
  if (buscar) parametros.set('buscar', buscar);
  const respuesta = await solicitar(`${rutaSolicitudes}?${parametros}`, signal);
  return leerJson(respuesta, paginaSolicitudes);
}

export async function consultarSolicitudInstitucional(id: number, signal: AbortSignal) {
  const respuesta = await solicitar(`${rutaSolicitudes}/${id}`, signal);
  return leerJson(respuesta, detalleSolicitud);
}

export async function decidirSolicitudInstitucional(
  id: number, decision: 'aprobacion' | 'rechazo', cuerpo: { motivo: string } | { comprobacion: string; union?: UnionInstitucional },
) {
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  const respuesta = await solicitar(`${rutaSolicitudes}/${id}/${decision}`, signal, cuerpo, camposSolicitud);
  return leerJson(respuesta, detalleSolicitud);
}

export async function reintentarAvisoInstitucional(id: number, renovacion = false) {
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  await solicitar(`${rutaSolicitudes}/${id}/${renovacion ? 'renovacion-activacion' : 'notificacion'}`, signal, {}, camposSolicitud);
}

const graduandoOperativo = z.object({
  id: z.number().int(),
  nombre_completo: z.string(),
  documento: z.string().nullable().optional(),
  tipo_documento: z.string().nullish(),
  correo: z.string().nullish(),
  inscripciones: z.array(z.object({ id: z.number().int(), institucion: z.string(), ceremonia: z.string(), fecha: z.string(), evento: z.string().nullish(), programa: z.string().nullish() })).optional(),
  inscripciones_total: z.number().int().optional(),
  homonimo: z.boolean(),
  vinculo: z.object({
    id: z.number().int(),
    estado: z.enum(['activo', 'anulado']),
    origen: z.string().optional(),
    cuenta_id: z.number().int(),
    cuenta_nombre: z.string().nullable(),
    cuenta_correo: z.string().nullable(),
    decidida_en: z.string().nullable(),
    anulado_en: z.string().nullable(),
    motivo: z.string().nullable(),
  }).nullable(),
  anteriores: z.array(z.object({
    id: z.number().int(),
    estado: z.enum(['activo', 'anulado']),
    cuenta_id: z.number().int(),
    cuenta_nombre: z.string().nullable(),
    cuenta_correo: z.string().nullable(),
    decidida_en: z.string().nullable(),
    anulado_en: z.string().nullable(),
    motivo: z.string().nullable(),
  })),
});
const paginaGraduandos = z.object({
  data: z.array(graduandoOperativo),
  hayMas: z.boolean(),
  total: z.number().int().optional(),
  desde: z.number().nullish(),
  hasta: z.number().nullish(),
});
const paginaCuentasGraduando = z.object({
  data: z.array(z.object({
    id: z.number().int(),
    nombre: z.string(),
    correo: z.string(),
    tipo_documento: z.string().nullish(),
    numero_documento: z.string().nullish(),
  })),
  hayMas: z.boolean(),
  total: z.number().int().optional(),
});
const vinculoGraduandoCreado = z.object({
  data: z.object({
    id: z.number().int(),
    estado: z.literal('activo'),
    graduando: z.object({
      id: z.number().int(),
      nombre_completo: z.string(),
      homonimo: z.boolean(),
    }),
    cuenta: z.object({
      id: z.number().int(),
      nombre: z.string(),
      correo: z.string(),
    }),
    decidida_en: z.string().nullable(),
    administrador: z.object({
      id: z.number().int(),
      nombre: z.string(),
    }),
  }),
});
export type GraduandoOperativo = z.infer<typeof graduandoOperativo>;
export type VinculoGraduandoCreado = z.infer<typeof vinculoGraduandoCreado>['data'];
const rutaVinculos = '/api/administracion/vinculos-graduandos';

export async function listarGraduandosOperativos(pagina: number, signal: AbortSignal, buscar = '', vinculacion = '') {
  const respuesta = await solicitar(`${rutaVinculos}/graduandos?${new URLSearchParams({ page: String(pagina), ...(buscar ? { buscar } : {}), ...(vinculacion ? { vinculacion } : {}) })}`, signal);
  return leerJson(respuesta, paginaGraduandos);
}

export async function listarCuentasGraduando(pagina: number, signal: AbortSignal, buscar = '') {
  const respuesta = await solicitar(`${rutaVinculos}/cuentas?${new URLSearchParams({ page: String(pagina), ...(buscar ? { buscar } : {}) })}`, signal);
  return leerJson(respuesta, paginaCuentasGraduando);
}

export async function vincularGraduando(graduandoId: number, cuentaId: number) {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  const respuesta = await solicitar(rutaVinculos, signal, {
    graduando_id: graduandoId,
    cuenta_id: cuentaId,
  });
  return leerJson(respuesta, vinculoGraduandoCreado);
}

const vinculoAnulado = z.object({
  data: z.object({
    id: z.number().int(),
    estado: z.literal('anulado'),
    cuenta_id: z.number().int(),
    cuenta_nombre: z.string().nullable(),
    anulado_en: z.string().nullable(),
    motivo: z.string().nullable(),
  }),
});
const correccionVinculo = vinculoGraduandoCreado.extend({
  anterior: z.object({
    id: z.number().int().nullable(),
    estado: z.literal('anulado'),
    cuenta_id: z.number().int().nullable(),
    cuenta_nombre: z.string().nullable(),
    graduando_id: z.number().int().nullable(),
  }),
});

export async function anularVinculoGraduando(id: number, motivo: string) {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  const respuesta = await solicitar(`${rutaVinculos}/${id}/anulacion`, signal, { motivo });
  return leerJson(respuesta, vinculoAnulado);
}

export async function corregirVinculoGraduando(id: number, cuentaId: number, motivo: string) {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  const respuesta = await solicitar(`${rutaVinculos}/${id}/correccion`, signal, { motivo, cuenta_id: cuentaId });
  return leerJson(respuesta, correccionVinculo);
}

export function mensajeSesion(error: unknown): string {
  if (error instanceof ErrorSesion) {
    switch (error.estado) {
      case 401: return 'Tu sesión terminó. Inicia sesión de nuevo.';
      case 403: return error.aviso || 'Tu cuenta no tiene acceso a MasterExpress Control.';
      case 409: return 'Ya hay una sesión iniciada. Recarga la página para continuar.';
      case 419: return 'La protección de la sesión venció. Inténtalo de nuevo.';
      case 422: return 'El correo o la contraseña no permiten iniciar sesión.';
      case 429: return error.espera
        ? `Demasiados intentos. Espera ${Math.ceil(error.espera)} segundos antes de volver a intentar.`
        : 'Demasiados intentos. Espera un momento antes de volver a intentar.';
      case 0: return 'No pudimos conectar con el servicio. Comprueba la conexión y vuelve a intentar.';
    }
  }
  return 'El servicio de acceso no pudo completar la solicitud. Inténtalo de nuevo.';
}
