import { useQuery } from '@tanstack/react-query';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { paneles } from '@/features/acceso/destinos';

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
  const disponible = conexion.red && !conexion.apiInaccesible;
  const consulta = useQuery({
    queryKey: ['comercial', actorId, ...clave],
    queryFn: ({ signal }) => leer(signal),
    enabled: habilitada && disponible,
    retry: false, refetchInterval: intervalo,
    gcTime: 0,
    refetchOnReconnect: 'always',
    refetchOnWindowFocus: 'always',
  });
  const estado = !conexion.red ? 'sin-red' : conexion.apiInaccesible ? 'sin-servicio'
    : consulta.error instanceof ErrorSesion ? consulta.error.estado : 'error';
  return { ...consulta, estado, disponible, datos: disponible && consulta.isSuccess ? consulta.data : undefined };
}

export function useInscripcionAsignada(actorId, id) {
  const registro = /^[1-9]\d{0,19}$/.test(id ?? '') ? id : '';
  return useConsultaVendedor(actorId, ['inscripcion', registro],
    signal => leerComercial('inscripciones/' + registro, signal), Boolean(registro));
}
