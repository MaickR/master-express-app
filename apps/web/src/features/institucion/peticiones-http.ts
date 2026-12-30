import { useRef, useState } from 'react';
import type { z } from 'zod';
import { ErrorSesion, mensajeSesion, solicitar } from '@/features/acceso/cliente-sesion';

export async function leer<T extends z.ZodTypeAny>(ruta: string, contrato: T, signal: AbortSignal): Promise<z.infer<T>> {
  const respuesta = await solicitar(ruta, signal);
  const lectura = contrato.safeParse(await respuesta.json().catch(() => null));
  if (!lectura.success) throw new ErrorSesion(0);
  return lectura.data;
}

/** Envía un cuerpo JSON y valida la respuesta. Sin conexión no sale nada del equipo. */
export async function enviar<T extends z.ZodTypeAny>(ruta: string, cuerpo: object, contrato: T, campos: readonly string[] = [], espera = 30000): Promise<z.infer<T>> {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(espera);
  await solicitar('/sanctum/csrf-cookie', signal);
  const respuesta = await solicitar(ruta, signal, cuerpo, campos, undefined, espera > 30000 ? espera : undefined);
  if (respuesta.status === 204) return undefined;
  const lectura = contrato.safeParse(await respuesta.json().catch(() => null));
  if (!lectura.success) throw new ErrorSesion(0);
  return lectura.data;
}

export const parametros = (filtros: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(filtros).filter(([, valor]) => valor !== undefined && valor !== '').map(([clave, valor]) => [clave, String(valor)])).toString();

/** Al perder el permiso o el registro, lo que estaba en pantalla deja de mostrarse. */
export const accesoPerdido = (error: unknown) => error instanceof ErrorSesion && [401, 403, 404, 419].includes(error.estado);

export function mensajeInstitucion(error: unknown): string {
  if (error instanceof ErrorSesion) {
    if (error.aviso) return error.aviso;
    switch (error.estado) {
      case 0: return 'Sin respuesta del servicio. Comprueba la conexión y vuelve a intentar.';
      case 403: return 'Tu acceso cambió. Pregúntale a Master Express.';
      case 404: return 'Ya no está disponible.';
      case 422: return Object.values(error.mensajes)[0] ?? 'Revisa los datos marcados.';
      case 401: case 419: case 429: return mensajeSesion(error);
    }
  }
  return 'No pudimos completar la solicitud. Vuelve a intentar.';
}

type Envio<T> = { cuerpo: Record<string, unknown>; ejecutar: (cuerpo: Record<string, unknown>) => Promise<T>; alLograr: (resultado: T) => void };

/**
 * Un envío a la vez y con identificador propio. Si no hubo respuesta, el resultado queda «por comprobar»:
 * el formulario no se edita y reintentar repite la misma operación, así nada se duplica.
 */
export function useEnvio<T>(alFallar?: (error: ErrorSesion) => boolean | void) {
  const enCurso = useRef(false);
  const ultimo = useRef<Envio<T> | null>(null);
  const [ocupado, ocupar] = useState(false);
  const [incierto, marcarIncierto] = useState(false);
  const [aviso, avisar] = useState('');
  const [errores, marcarErrores] = useState<Readonly<Record<string, string>>>({});

  async function despachar(envio: Envio<T>) {
    if (enCurso.current) return;
    enCurso.current = true;
    ultimo.current = envio;
    ocupar(true);
    avisar('');
    marcarErrores({});
    try {
      const resultado = await envio.ejecutar(envio.cuerpo);
      ultimo.current = null;
      marcarIncierto(false);
      envio.alLograr(resultado);
    } catch (fallo) {
      const error = fallo instanceof ErrorSesion ? fallo : new ErrorSesion(0);
      const sinRespuesta = [0, 502, 504].includes(error.estado) && navigator.onLine;
      marcarIncierto(sinRespuesta);
      marcarErrores(error.mensajes);
      if (!alFallar?.(error)) avisar(sinRespuesta ? 'No sabemos si se guardó. Toca «Volver a intentar»: no se repite.' : mensajeInstitucion(error));
    } finally {
      enCurso.current = false;
      ocupar(false);
    }
  }

  return {
    ocupado, incierto, aviso, errores, avisar,
    /** `cuerpo` se completa con su `operation_id`; el mismo contenido sin confirmar conserva el suyo. */
    enviar: (cuerpo: Record<string, unknown>, ejecutar: Envio<T>['ejecutar'], alLograr: Envio<T>['alLograr']) =>
      despachar({ cuerpo: { ...cuerpo, operation_id: crypto.randomUUID() }, ejecutar, alLograr }),
    enviarSinClave: (ejecutar: () => Promise<T>, alLograr: Envio<T>['alLograr']) => despachar({ cuerpo: {}, ejecutar, alLograr }),
    reintentar: () => { if (ultimo.current) void despachar(ultimo.current); },
    limpiar: () => { ultimo.current = null; marcarIncierto(false); avisar(''); marcarErrores({}); },
    /** Al corregir un campo se van su error y el aviso general, que ya no describe lo escrito. */
    quitarError: (campo: string) => { avisar(''); marcarErrores(actual => Object.fromEntries(Object.entries(actual).filter(([clave]) => clave !== campo))); },
  };
}
