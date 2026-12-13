import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { consultarSesion, ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

let redActual = { red: navigator.onLine, ciclo: 0 };
function leerRed() {
  const red = navigator.onLine;
  if (redActual.red !== red) redActual = { red, ciclo: redActual.ciclo + Number(red) };
  return redActual;
}

function suscribir(avisar) {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
}

export function useEstadoConexion() {
  const { red, ciclo } = useSyncExternalStore(suscribir, leerRed);
  const salud = useQuery({
    queryKey: ['salud-laravel', ciclo],
    enabled: red, retry: false, networkMode: 'always', staleTime: 15000, gcTime: 0, refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      try {
        const { id, roles, cambio_clave_pendiente } = await consultarSesion(AbortSignal.any([signal, AbortSignal.timeout(5000)]));
        return { id, roles, cambio_clave_pendiente };
      } catch (error) {
        if (!(error instanceof ErrorSesion) || ![401, 403, 419].includes(error.estado)) throw error;
        return null;
      }
    },
  });
  return {
    red, ciclo, conectado: red && salud.isSuccess, verificando: red && salud.isFetching,
    apiInaccesible: red && salud.isError,
    servicioSinRespuesta: red && salud.isError && salud.error instanceof ErrorSesion && [0, 502, 504].includes(salud.error.estado),
    identidad: salud.isSuccess ? salud.data : undefined, comprobar: salud.refetch,
  };
}

export default function IndicadorConexion({ sincronizacion, rol }) {
  const conexion = useEstadoConexion();
  const { copia, guardando, fallo, guardar } = sincronizacion ?? {};
  const comercial = rol === 'vendedor' && sincronizacion;
  const estado = !conexion.red ? 'Sin conexión'
    : conexion.apiInaccesible ? (comercial ? 'Servidor no disponible' : 'API no disponible')
    : comercial && conexion.identidad === null ? 'Sesión requerida'
    : guardando ? 'Sincronizando'
    : fallo ? (comercial ? 'Fallo de actualización' : 'Error de sincronización')
    : copia?.vencida ? 'Información desactualizada'
    : conexion.conectado ? 'Conectado' : 'Comprobando conexión';
  const Icono = guardando || (!conexion.conectado && conexion.verificando && !conexion.apiInaccesible) ? LoaderCircle
    : conexion.conectado ? Wifi : WifiOff;

  return <Popover>
    <PopoverTrigger asChild><button type="button" className="panel-icono-boton" aria-label={'Conectividad · ' + estado}>
      <Icono className="size-5" aria-hidden="true" />
    </button></PopoverTrigger>
    <PopoverContent aria-label="Conectividad" align="end" collisionPadding={10}
      className="max-h-[var(--radix-popover-content-available-height)] w-[min(19rem,calc(100vw-1.25rem))] space-y-2 overflow-y-auto text-sm">
      <p className="font-semibold" role="status">{estado}</p>
      <p>Red del dispositivo {conexion.red ? 'disponible' : 'sin conexión'}. Servidor {conexion.conectado ? 'disponible' : 'sin respuesta verificada'}.</p>
      {!sincronizacion && rol && <p>{rol === 'vendedor'
        ? 'Los borradores comerciales de este dispositivo se sincronizan desde tu panel.'
        : 'La consulta de información y los cambios de cuenta requieren conexión.'}</p>}
      {comercial ? <>
        <p>{copia?.vencida ? 'Copia vencida.' : copia ? 'Copia disponible.' : 'Sin copia local.'}</p>
        {copia && <>
          <p>Última actualización · {fechaColombiana(copia.sincronizadaEn)}</p>
          <p>Vigencia hasta · {fechaColombiana(copia.venceEn)}</p>
          <p>Programación activa asignada · {copia.ceremonias.length} ceremonias, {copia.inscripciones.length} inscripciones y {copia.paquetes.length} paquetes activos.</p>
        </>}
        {fallo && <p role="status">{fallo}</p>}
        <Button type="button" variant="outline" className="min-h-11" disabled={guardando || !sincronizacion.disponible}
          onClick={() => void guardar()}><RefreshCw aria-hidden="true" /> {copia ? 'Actualizar copia' : 'Preparar copia'}</Button>
      </> : sincronizacion && <>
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
