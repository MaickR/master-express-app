import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Clock3, Info, TriangleAlert } from 'lucide-react';
import { z } from 'zod';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { partirResumen, plazo } from './armar-pedido';
import { accesoRetirado, cerrarEnvio, intencionNueva, prepararEnvio } from './cliente-taller';
import { secundario } from './piezas-taller';

const n = z.number().int().nonnegative();
const id = n.positive();
const meta = z.object({ current_page: id, last_page: id, total: n });
export const urgencia = z.enum(['atrasado', 'urgente', 'pronto', 'con_tiempo']);
export const identidad = { articulo_id: id, nombre: z.string(), talla: z.string().nullable(), familia: z.string(), hace: z.boolean(), vuelve: z.boolean() };
export const prenda = z.object({ ...identidad, pedidas: n, listas: n, faltan: n, salieron: n, por_volver: n, perdidas: n, contada: z.boolean(), por_dia: n.nullable() });
const ceremoniaElegida = z.object({ id, nombre: z.string(), institucion: z.string(), fecha: z.string() });

export const contratos = {
  pedidos: z.object({
    conteos: z.object({ falta: n, taller: n, sin_prendas: n }), meta,
    data: z.array(z.object({
      ceremonia_id: id, ceremonia: z.string(), institucion: z.string(), fecha: z.string(), hora: z.string().nullable(), cancelada: z.boolean(), urgencia,
      graduandos: n, esperados: n.nullable(), pidio: z.array(z.string()), prendas: z.array(prenda), nuevos: n,
    })),
  }),
  detalle: z.object({
    ceremonia: z.object({
      id, nombre: z.string(), institucion: z.string(), fecha: z.string(), hora: z.string().nullable(), lugar: z.string().nullable(),
      situacion: z.enum(['proxima', 'pasada', 'cancelada']), lista_para: z.string(), pidio: z.array(z.string()), esperados: n.nullable(),
    }),
    pedido: z.object({ revision: n, enviado: z.boolean() }),
    prendas: z.array(z.object({ ...identidad, pedidas: n, salieron: n, salieron_sin_nombre: n, terminadas: n.nullable(), contada: z.boolean(), alcanzan: n.nullable() })),
    personas: z.array(z.object({
      registro_id: id, nombre: z.string(), grupo: z.string().nullable(), impedimento: z.enum(['por_confirmar', 'repetida']).nullable(), llego_despues: z.boolean(),
      compro: z.array(z.string()), ya_no_compro: z.array(z.string()), prendas: z.array(z.object({ articulo_id: id, cantidad: id, salio: z.boolean() })),
    })),
    componentes_por_definir: n,
  }),
  tablero: z.object({ data: z.array(z.object({
    ceremonia_id: id, ceremonia: z.string(), institucion: z.string(), fecha: z.string(), dias: z.number().int(), lista_para: z.string(), urgencia, prendas: z.array(prenda),
  })) }),
  bodega: z.object({
    lugares: z.array(z.object({ id, nombre: z.string() })),
    data: z.array(z.object({
      ...identidad, activa: z.boolean(), material: z.boolean(), contada: z.boolean(), guardadas: n, pedidas: n, prestadas: n, danadas: n, por_revisar: n,
      lugares: z.array(z.object({ id, nombre: z.string(), contada: z.boolean(), revision: id.nullable(), guardadas: n, separadas: n })),
    })),
  }),
  componentes: z.object({
    prendas: z.array(z.object({ familia: z.string(), nombre: z.string() })),
    data: z.array(z.object({ clave: z.string(), paquete_id: id, paquete: z.string(), activo: z.boolean(), componente: z.string(), definida: z.boolean(), familia: z.string().nullable() })),
  }),
  personas: z.object({ data: z.array(z.object({ id, nombre: z.string(), activa: z.boolean(), limitada: z.boolean(), ceremonias: z.array(ceremoniaElegida), huella: z.string() })) }),
  ceremonias: z.object({ data: z.array(ceremoniaElegida), meta }),
};
const recibo = z.object({ resumen: z.string(), recuperada: z.boolean().optional() });

/** Consulta de Taller desde Administración. Se revisa sola cada medio minuto, al volver a la pestaña y al recuperar la red. */
export function useAdminTaller(actorId, recurso, esquema, filtros = {}, opciones = {}) {
  const { comprobar } = useSesion();
  const consulta = useQuery({
    queryKey: ['taller-admin', actorId, recurso, filtros],
    retry: false, gcTime: 0, refetchInterval: 30000, refetchIntervalInBackground: false, refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
    ...opciones,
    queryFn: async ({ signal }) => {
      const parametros = new URLSearchParams(Object.entries(filtros).filter(([, valor]) => valor).map(([clave, valor]) => [clave, String(valor)]));
      const respuesta = await solicitar('/api/administracion/taller/' + recurso + (parametros.size ? '?' + parametros : ''), signal);
      return esquema.parse(await respuesta.json());
    },
  });
  const sesionCerrada = consulta.error instanceof ErrorSesion && [401, 403, 419].includes(consulta.error.estado);
  useEffect(() => { if (sesionCerrada) void comprobar(); }, [sesionCerrada, comprobar]);
  return { ...consulta, datos: accesoRetirado(consulta.error) ? undefined : consulta.data };
}

const CAMPOS = ['nombre', 'clase', 'ubicacion_id', 'tallas', 'prendas', 'cantidad', 'componente', 'familia', 'ceremonias', 'limitada'];

function explicar(error) {
  if (!(error instanceof ErrorSesion)) return 'No se guardó. Lo que escribiste sigue aquí: vuelve a intentar.';
  const [propio] = Object.values(error.mensajes ?? {});
  if (propio) return propio;
  if (error.aviso) return error.aviso;
  if ([401, 419].includes(error.estado)) return 'Tu sesión terminó y no se guardó. Vuelve a ingresar.';
  if (error.estado === 403) return 'Tu cuenta ya no puede hacer este cambio. No se guardó.';
  if (error.estado === 404) return 'Esto ya no está disponible. No se guardó.';
  if (error.estado === 429) return `Se hicieron muchos cambios seguidos y este no se guardó. ${error.espera ? `Espera ${error.espera} segundos` : 'Espera un momento'} y vuelve a intentar.`;
  return 'No se guardó. Revisa lo que escribiste y vuelve a intentar.';
}

/**
 * Guarda un cambio con una intención única: repetirla no lo hace dos veces.
 * ! Sin respuesta no se sabe si quedó guardado. Solo se ofrece repetir exactamente lo mismo hasta saberlo.
 */
export function useGuardar(actorId, alTerminar) {
  const cliente = useQueryClient();
  const siguiente = useRef(intencionNueva());
  const guardada = useRef(null);
  const [fallo, fijarFallo] = useState({ texto: '', incierto: false, conflicto: false });
  const limpio = { texto: '', incierto: false, conflicto: false };
  const envio = useMutation({
    retry: false,
    // ! Sin esto, la librería guarda la escritura sin red y la envía sola después.
    networkMode: 'always',
    mutationFn: async ({ recurso, cuerpo, siguePaso }) => {
      if (!navigator.onLine) {
        fijarFallo({ ...limpio, incierto: Boolean(guardada.current), texto: guardada.current
          ? 'Sin conexión todavía no se puede comprobar. Vuelve a intentar cuando regrese.' : 'No hay conexión y no se envió nada. Lo que escribiste sigue aquí: vuelve a intentar cuando regrese.' });
        return;
      }
      const preparado = prepararEnvio(siguiente.current, guardada.current, recurso, cuerpo);
      if (preparado.bloqueada) return;
      const reintento = Boolean(guardada.current);
      guardada.current = { incierta: true, ruta: recurso, intencion: preparado.intencion, cuerpo: preparado.cuerpo, siguePaso };
      fijarFallo(limpio);
      let resultado;
      try {
        const signal = AbortSignal.timeout(30000);
        await solicitar('/sanctum/csrf-cookie', signal);
        const respuesta = await solicitar('/api/administracion/taller/' + recurso, signal, preparado.cuerpo, CAMPOS, undefined, 30000);
        resultado = recibo.parse(await respuesta.json());
      } catch (error) {
        const sinSaber = cerrarEnvio(error, reintento) && !(error instanceof ErrorSesion && [401, 403, 404, 419].includes(error.estado));
        if (!sinSaber) { guardada.current = null; siguiente.current = intencionNueva(); }
        const conflicto = error instanceof ErrorSesion && error.estado === 409;
        fijarFallo({ incierto: sinSaber, conflicto, texto: sinSaber ? 'No recibimos respuesta y no se sabe si quedó guardado. Toca «Comprobar»: no se guardará dos veces.' : explicar(error) });
        if (conflicto) void cliente.invalidateQueries({ queryKey: ['taller-admin', actorId] });
        return;
      }
      guardada.current = null;
      siguiente.current = intencionNueva();
      avisar.exito(...partirResumen(resultado.resumen, siguePaso));
      void cliente.invalidateQueries({ queryKey: ['taller-admin', actorId] });
      alTerminar?.(resultado);
    },
  });
  return {
    enviar: (recurso, cuerpo, siguePaso = '') => { if (!envio.isPending) envio.mutate({ recurso, cuerpo, siguePaso }); },
    comprobar: () => { if (guardada.current && !envio.isPending) envio.mutate({ recurso: guardada.current.ruta, cuerpo: guardada.current.cuerpo, siguePaso: guardada.current.siguePaso }); },
    ocupado: envio.isPending, bloqueado: envio.isPending || fallo.incierto, fallo, olvidar: () => { if (!fallo.incierto) fijarFallo(limpio); },
  };
}

/** Qué pasó con lo que se quiso guardar y qué hacer. */
export function FalloAlGuardar({ guardar }) {
  const { texto, incierto } = guardar.fallo;
  if (!texto) return null;
  return <div className="grid gap-3">
    <p role="alert" className="text-base">{texto}</p>
    {incierto && <button type="button" className={secundario + ' sm:justify-self-start'} disabled={guardar.ocupado} onClick={guardar.comprobar}>{guardar.ocupado ? 'Comprobando…' : 'Comprobar'}</button>}
  </div>;
}

const SIMBOLOS = { error: TriangleAlert, aviso: Clock3, info: Info };

/** Rojo, naranja o azul según los días que faltan, siempre con símbolo y palabra. */
export function Urgencia({ valor }) {
  const { tono, nombre } = plazo(valor);
  const Icono = SIMBOLOS[tono];
  return <EstadoOperativo tono={tono}><Icono aria-hidden="true" />{nombre}</EstadoOperativo>;
}
export const Terminadas = () => <EstadoOperativo tono="exito"><CircleCheck aria-hidden="true" />Terminadas</EstadoOperativo>;
export const Vacio = ({ children }) => <p className="rounded-xl border bg-card p-4 text-base">{children}</p>;
