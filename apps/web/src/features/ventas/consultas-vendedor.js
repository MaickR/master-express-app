import { useQuery } from '@tanstack/react-query';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { paneles } from '@/features/acceso/destinos';
import { useCopiaDisponible } from './copia-vendedor';
import { consultarCopiaVendedor, tieneConsultaLocal } from './consultas-locales-vendedor';

export const maximoPaquetesVenta = 20;

export function idsCarrito(valores) {
  const leer = campo => (typeof valores.get === 'function' ? valores.get(campo) : valores?.[campo]) ?? '';
  const ids = String(leer('paquetes')).split(',').map(id => id.trim()).filter(id => /^[1-9]\d{0,19}$/.test(id));
  const suelto = String(leer('paquete_id'));
  if (/^[1-9]\d{0,19}$/.test(suelto) && !ids.includes(suelto)) ids.push(suelto);
  return ids.filter((id, indice) => ids.indexOf(id) === indice);
}

export function rutaVendedor(seccion, valores = {}) {
  const parametros = new URLSearchParams(seccion === 'panel' ? {} : { seccion });
  for (const [campo, valor] of Object.entries(valores)) {
    if (valor) parametros.set(campo, valor);
  }
  return paneles.vendedor.ruta + (parametros.size ? '?' + parametros : '');
}

export async function leerComercial(recurso, signal, filtros = {}) {
  const parametros = new URLSearchParams(filtros);
  return (await solicitar('/api/comercial/' + recurso + (parametros.size ? '?' + parametros : ''), signal)).json();
}

export function useConsultaVendedor(actorId, clave, leer, habilitada = true, intervalo = false) {
  const conexion = useEstadoConexion();
  const copia = useCopiaDisponible();
  const disponible = copia ? copia.autorizacion : conexion.red && !conexion.apiInaccesible;
  const compatible = habilitada && tieneConsultaLocal(clave[0]);
  const consulta = useQuery({
    queryKey: ['comercial', actorId, conexion.ciclo, ...clave],
    queryFn: async ({ signal }) => {
      try {
        return await leer(signal);
      } catch (error) {
        if (!signal.aborted && copia && error instanceof ErrorSesion) {
          const yaNoDisponible = error.estado === 404 && ['ceremonia', 'inscripcion', 'paquete-activo'].includes(clave[0]) &&
            copia.copia && consultarCopiaVendedor(copia.copia, clave);
          if (yaNoDisponible || [401, 403, 419, 503].includes(error.estado)) copia.invalidar();
        }
        throw error;
      }
    },
    enabled: habilitada && disponible,
    retry: false, refetchInterval: intervalo,
    gcTime: 0,
    refetchOnReconnect: 'always',
    refetchOnWindowFocus: 'always',
  });
  const datosLocales = compatible && copia?.datos ? consultarCopiaVendedor(copia.datos, clave) : undefined;
  const estado = !disponible && compatible && copia?.sinServicio
    ? copia.datos ? datosLocales ? 'local' : 'fuera-copia' : copia.estado
    : !conexion.red ? 'sin-red' : conexion.apiInaccesible ? 'sin-servicio'
    : !disponible && conexion.identidad === undefined ? 'comprobando'
    : !disponible ? 401
    : consulta.error instanceof ErrorSesion ? consulta.error.estado : 'error';
  return { ...consulta, estado, disponible, local: datosLocales ? copia.datos : undefined,
    isFetching: disponible && consulta.isFetching,
    datos: habilitada && disponible && consulta.isSuccess ? consulta.data : datosLocales };
}

export function useInscripcionAsignada(actorId, id) {
  const registro = /^[1-9]\d{0,19}$/.test(id ?? '') ? id : '';
  return useConsultaVendedor(actorId, ['inscripcion', registro],
    signal => leerComercial('inscripciones/' + registro, signal, { cuenta_consulta: actorId }), Boolean(registro));
}
