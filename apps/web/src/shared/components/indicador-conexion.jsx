import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, Wifi, WifiOff } from 'lucide-react';
import { consultarSesion, ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

function suscribir(avisar) {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
}

export function useEstadoConexion() {
  const red = useSyncExternalStore(suscribir, () => navigator.onLine);
  const salud = useQuery({
    queryKey: ['salud-laravel'],
    enabled: red, retry: false, networkMode: 'always', staleTime: 15000, refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      try {
        await consultarSesion(AbortSignal.any([signal, AbortSignal.timeout(5000)]));
      } catch (error) {
        if (!(error instanceof ErrorSesion) || error.estado !== 401) throw error;
      }
      return true;
    },
  });
  return {
    red, conectado: red && salud.isSuccess, verificando: red && salud.isFetching,
    apiInaccesible: red && salud.isError, comprobar: salud.refetch,
  };
}

export default function IndicadorConexion({ sincronizacion, rol }) {
  const conexion = useEstadoConexion();
  const { copia, guardando, fallo, guardar } = sincronizacion ?? {};
  const estado = !conexion.red ? 'Sin conexión'
    : conexion.apiInaccesible ? 'API no disponible'
    : guardando ? 'Sincronizando'
    : fallo ? 'Error de sincronización'
    : copia?.vencida ? 'Información desactualizada'
    : conexion.conectado ? 'Conectado' : 'Comprobando conexión';
  const Icono = guardando || (!conexion.conectado && conexion.verificando && !conexion.apiInaccesible) ? LoaderCircle
    : conexion.conectado ? Wifi : WifiOff;

  return <Popover>
    <PopoverTrigger asChild><button type="button" className="panel-icono-boton" aria-label={'Conectividad · ' + estado}>
      <Icono className="size-5" aria-hidden="true" />
    </button></PopoverTrigger>
    <PopoverContent align="end" collisionPadding={10} className="w-[min(19rem,calc(100vw-1.25rem))] space-y-2 text-sm">
      <p className="font-semibold" role="status">{estado}</p>
      <p>Red del dispositivo {conexion.red ? 'disponible' : 'sin conexión'}. API {conexion.conectado ? 'disponible' : 'sin respuesta verificada'}.</p>
      {!sincronizacion && rol && <p>{rol === 'vendedor'
        ? 'Los borradores comerciales de este dispositivo se sincronizan desde tu panel.'
        : 'La consulta de información y los cambios de cuenta requieren conexión.'}</p>}
      {sincronizacion && <>
        <p>{copia ? 'Última actualización · ' + fechaColombiana(copia.sincronizadaEn) : 'Todavía no hay copia en este dispositivo.'}</p>
        <p>{copia?.vencida ? 'La copia venció.' : copia ? 'Copia disponible.' : 'Copia pendiente.'} Sin conexión puedes consultar la programación básica, el catálogo activo y los indicadores guardados.</p>
        <Button type="button" variant="outline" className="min-h-11" disabled={!conexion.conectado || guardando || !sincronizacion.disponible}
          onClick={() => void guardar()}>Sincronizar ahora</Button>
      </>}
      {conexion.apiInaccesible && <Button type="button" variant="outline" className="min-h-11" disabled={conexion.verificando}
        onClick={() => void conexion.comprobar()}>Comprobar conexión</Button>}
    </PopoverContent>
  </Popover>;
}
