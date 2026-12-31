import { z } from 'zod';
import { ErrorSesion, mensajeSesion, solicitar } from '@/features/acceso/cliente-sesion';

const ruta = '/api/administracion/paquetes';
const maximoPrecio = 4294967295;
export const referenciaValida = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
export const precioValido = (precio: string) => /^[0-9]{1,10}$/.test(precio) && Number(precio) <= maximoPrecio;
export const formatoCop = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0,
});
const contratoPaquete = z.object({
  id: z.string(),
  referencia: z.string(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  precio: z.number().int().min(0).max(maximoPrecio),
  moneda: z.literal('COP'),
  componentes: z.array(z.object({ tipo: z.enum(['producto', 'servicio']), nombre: z.string(), cantidad: z.number().int().positive() })),
  activo: z.boolean(),
  // Sin definir no es cero: nadie ha dicho cuántas fotos trae.
  fotos_digitales: z.number().int().nullish(), fotos_impresas: z.number().int().nullish(), vende_portal: z.boolean().optional(),
  retirado_en: z.string().datetime().nullish(),
  revision: z.number().int(),
  actualizado_en: z.string().datetime().nullable(),
});
const contratoListado = z.object({
  data: z.array(contratoPaquete),
  meta: z.object({ total: z.number().int(), last_page: z.number().int(), from: z.number().nullish(), to: z.number().nullish() }),
  papelera_disponible: z.boolean().optional(),
});

export type Paquete = z.infer<typeof contratoPaquete>;
type DatosPaquete = { nombre: string; descripcion: string | null; precio: string; fotos_digitales: number | null; fotos_impresas: number | null; vende_portal: boolean };

export const cuantasFotos = (cantidad?: number | null) => cantidad ?? 'Sin definir';
/** Una prenda tiene que pasar por Taller antes de la ceremonia. */
export const traePrenda = (componentes: { nombre: string }[]) => componentes.some(uno => /toga|birrete|estola/i.test(uno.nombre));

async function leer<T>(respuesta: Response, contrato: z.ZodType<T>): Promise<T> {
  const resultado = contrato.safeParse(await respuesta.json().catch(() => null));
  if (!resultado.success) throw new ErrorSesion(0);
  return resultado.data;
}

export async function listarPaquetes(pagina: number, filtros: Record<string, string>, signal: AbortSignal, papelera = false) {
  const parametros = new URLSearchParams({ page: String(pagina) });
  for (const [campo, valor] of Object.entries(filtros)) if (valor.trim()) parametros.set(campo, valor.trim());
  return leer(await solicitar(`${ruta}${papelera ? '/papelera' : ''}?${parametros}`, signal), contratoListado);
}

export async function consultarPaqueteActivo(id: string, signal: AbortSignal, cuenta?: number) {
  const consulta = cuenta ? '?cuenta_consulta=' + cuenta : '';
  const { data } = await leer(await solicitar(`${ruta}/${encodeURIComponent(id)}${consulta}`, signal), z.object({ data: contratoPaquete }));
  if (!data.activo || data.retirado_en) throw new ErrorSesion(404);
  return data;
}

async function guardar(destino: string, datos: object) {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  return leer(
    await solicitar(destino, signal, datos, ['referencia', 'nombre', 'descripcion', 'precio', 'revision', 'activo', 'fotos_digitales', 'fotos_impresas', 'vende_portal']),
    z.object({ data: contratoPaquete }),
  );
}

export function guardarPaquete(datos: DatosPaquete, referencia: string, paquete?: Paquete) {
  return paquete
    ? guardar(`${ruta}/${paquete.id}`, { ...datos, revision: paquete.revision })
    : guardar(ruta, { ...datos, referencia });
}

export function cambiarEstadoPaquete(paquete: Paquete) {
  return guardar(`${ruta}/${paquete.id}/estado`, { activo: !paquete.activo, revision: paquete.revision });
}

export async function retirarPaquete(paquete: Paquete) {
  if (!navigator.onLine) throw new ErrorSesion(0);
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  return leer(await solicitar(`${ruta}/${paquete.id}/retiro`, signal, { revision: paquete.revision }),
    z.object({ referenciado: z.boolean().nullable(), en_papelera: z.boolean().optional() }));
}

export function restaurarPaquete(paquete: Paquete) {
  return guardar(`${ruta}/${paquete.id}/restauracion`, { revision: paquete.revision });
}

export function mensajePaquetes(error: unknown): string {
  if (error instanceof ErrorSesion) {
    switch (error.estado) {
      case 403: return 'Tu cuenta no tiene acceso al catálogo de paquetes.';
      case 404: return 'El paquete ya no está disponible. Actualiza la lista.';
      case 409: return 'El paquete cambió en otra sesión. Cierra y vuelve a abrirlo para revisar los cambios.';
      case 422: return 'Revisa los campos marcados e intenta de nuevo.';
      case 503: return 'El catálogo de paquetes todavía no está disponible.';
      case 401: case 419: case 429: case 0: return mensajeSesion(error);
    }
  }
  return 'No se pudo completar la solicitud. Vuelve a intentar.';
}

/** Consulta paginada completa del subconjunto autorizado por servidor. */
export async function consultarCatalogoActivo(signal: AbortSignal, cuenta?: number): Promise<Paquete[]> {
  const paquetes: Paquete[] = [];
  let pagina = 1;
  let ultima = 1;
  do {
    const resultado = await listarPaquetes(pagina, { estado: 'activo', ...(cuenta ? { cuenta_consulta: String(cuenta) } : {}) }, signal);
    paquetes.push(...resultado.data);
    ultima = resultado.meta.last_page;
    pagina++;
  } while (pagina <= ultima);
  return paquetes;
}
