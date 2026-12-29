import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { avisar } from '@/shared/utils/avisar';
import { consultarSesion, ErrorSesion, esFalloDeServicio, iniciarSesion, mensajeSesion, terminarSesion, type Credenciales } from './cliente-sesion';
import { limpiarConsultas } from '@/shared/pwa/deposito-indexeddb';
import CambioInicial from './cambio-inicial';
import { ContextoSesion, type EstadoSesion } from './contexto-sesion';

const salidaPendiente = 'masterexpress-salida-pendiente';
const cambioSesion = 'masterexpress-cambio-sesion';
const avisoSalidaPendiente = 'Sesión cerrada en este dispositivo. Conéctate para completar el cierre.';

function leerMarca(clave: string) {
  try { return localStorage.getItem(clave); } catch { return null; }
}

function marcar(clave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, valor);
  } catch { /* La sesión en memoria permanece cerrada. */ }
}

function limpiarCopias(id: number) {
  return Promise.allSettled([limpiarConsultas(id), limpiarConsultas(id, 'vendedor')]);
}

export default function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, establecerEstado] = useState<EstadoSesion>({ tipo: 'comprobando' });
  const avisoSalida = useRef<string | number>();
  const consulta = useRef<AbortController>();
  const operacion = useRef<AbortController>();
  const cierreEnCurso = useRef<Promise<void>>();
  const salidaLocal = useRef(false);
  const estadoActual = useRef(estado);
  estadoActual.current = estado;
  const clienteConsultas = useQueryClient();
  const { pathname } = useLocation();
  const navegar = useNavigate();

  const comprobar = useCallback(async () => {
    if (operacion.current || consulta.current) return;
    const control = new AbortController();
    consulta.current = control;
    try {
      if (salidaLocal.current || leerMarca(salidaPendiente)) {
        establecerEstado({ tipo: 'anonimo', aviso: avisoSalidaPendiente });
        if (!navigator.onLine) return;
        await terminarSesion(control.signal);
        if (control.signal.aborted) return;
        salidaLocal.current = false;
        marcar(salidaPendiente, null);
        establecerEstado({ tipo: 'anonimo' });
        return;
      }
      const identidad = await consultarSesion(control.signal);
      if (!control.signal.aborted) {
        const anterior = estadoActual.current;
        if (anterior.tipo === 'autenticado' && (anterior.identidad.id !== identidad.id ||
          anterior.identidad.roles.some(rol => !identidad.roles.includes(rol)) ||
          (!anterior.identidad.cambio_clave_pendiente && identidad.cambio_clave_pendiente))) {
          clienteConsultas.clear();
          void limpiarCopias(anterior.identidad.id);
        }
        establecerEstado({ tipo: 'autenticado', identidad });
      }
    } catch (error) {
      if (control.signal.aborted) return;
      if (salidaLocal.current || leerMarca(salidaPendiente)) return;
      if (error instanceof ErrorSesion && [401, 403, 419].includes(error.estado)) {
        const anterior = estadoActual.current;
        clienteConsultas.clear();
        if (anterior.tipo === 'autenticado') void limpiarCopias(anterior.identidad.id);
        establecerEstado(anterior => ({
          tipo: 'anonimo',
          aviso: error.estado === 403 || anterior.tipo === 'autenticado'
            ? mensajeSesion(error)
            : anterior.tipo === 'anonimo' ? anterior.aviso : undefined,
        }));
      } else {
        const abierta = estadoActual.current;
        const perdidaDeRed = error instanceof ErrorSesion && error.estado === 0;
        const servicioFinanzas = abierta.tipo === 'autenticado' && abierta.identidad.roles.includes('finanzas') &&
          (esFalloDeServicio(error) || (error instanceof ErrorSesion && error.estado === 503));
        const servicioVendedor = abierta.tipo === 'autenticado' && abierta.identidad.roles.includes('vendedor') && esFalloDeServicio(error);
        if (abierta.tipo === 'autenticado' && (perdidaDeRed || servicioFinanzas || servicioVendedor)) {
          void clienteConsultas.invalidateQueries({ queryKey: ['salud-laravel'] });
          return;
        }
        establecerEstado(anterior => anterior.tipo === 'anonimo' || anterior.tipo === 'comprobando'
          ? { tipo: 'anonimo', aviso: mensajeSesion(error) }
          : { tipo: 'error', mensaje: mensajeSesion(error) });
      }
    } finally {
      if (consulta.current === control) consulta.current = undefined;
    }
  }, [clienteConsultas]);

  useEffect(() => {
    if (estadoActual.current.tipo !== 'anonimo') void comprobar();
  }, [comprobar, pathname]);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible' &&
        (estadoActual.current.tipo !== 'anonimo' || salidaLocal.current || leerMarca(salidaPendiente))) void comprobar();
    };
    const alCambiarSesion = (evento: StorageEvent) => {
      if (evento.key !== cambioSesion && !(evento.key === salidaPendiente && evento.newValue)) return;
      consulta.current?.abort();
      consulta.current = undefined;
      if (evento.newValue?.startsWith('actualizar:') && evento.key === cambioSesion) {
        if (estadoActual.current.tipo === 'autenticado') void comprobar();
        return;
      }
      operacion.current?.abort();
      operacion.current = undefined;
      const anterior = estadoActual.current;
      clienteConsultas.clear();
      if (anterior.tipo === 'autenticado') void limpiarCopias(anterior.identidad.id);
      const cerrando = evento.key === salidaPendiente || evento.newValue?.startsWith('salida:');
      salidaLocal.current = false;
      establecerEstado(cerrando ? { tipo: 'anonimo', aviso: leerMarca(salidaPendiente) ? avisoSalidaPendiente : undefined } : { tipo: 'comprobando' });
      if (!cerrando) void comprobar();
    };
    const alRestaurar = (evento: PageTransitionEvent) => {
      if (!evento.persisted) return;
      consulta.current?.abort();
      consulta.current = undefined;
      clienteConsultas.clear();
      establecerEstado({ tipo: 'comprobando' });
      void comprobar();
    };
    window.addEventListener('focus', alVolver);
    window.addEventListener('online', alVolver);
    window.addEventListener('storage', alCambiarSesion);
    window.addEventListener('pageshow', alRestaurar);
    document.addEventListener('visibilitychange', alVolver);
    const intervalo = window.setInterval(alVolver, 30000);

    return () => {
      window.removeEventListener('focus', alVolver);
      window.removeEventListener('online', alVolver);
      window.removeEventListener('storage', alCambiarSesion);
      window.removeEventListener('pageshow', alRestaurar);
      document.removeEventListener('visibilitychange', alVolver);
      window.clearInterval(intervalo);
      consulta.current?.abort();
      operacion.current?.abort();
      consulta.current = undefined;
      operacion.current = undefined;
    };
  }, [comprobar, clienteConsultas]);

  const ejecutar = async (accion: (signal: AbortSignal) => Promise<EstadoSesion>) => {
    if (operacion.current) return;
    consulta.current?.abort();
    const control = new AbortController();
    operacion.current = control;
    try {
      const siguiente = await accion(control.signal);
      if (!control.signal.aborted) {
        clienteConsultas.clear();
        if (siguiente.tipo === 'autenticado' && avisoSalida.current !== undefined) avisar.quitar(avisoSalida.current);
        establecerEstado(siguiente);
      }
    } finally {
      if (operacion.current === control) operacion.current = undefined;
    }
  };

  const iniciar = async (credenciales: Credenciales) => {
    await cierreEnCurso.current;
    return ejecutar(async signal => {
      if (salidaLocal.current || leerMarca(salidaPendiente)) {
        await terminarSesion(signal);
        salidaLocal.current = false;
        marcar(salidaPendiente, null);
      }
      const identidad = await iniciarSesion(credenciales, signal);
      if (!signal.aborted) marcar(cambioSesion, 'entrada:' + crypto.randomUUID());
      return { tipo: 'autenticado', identidad };
    });
  };

  const cerrarSesion = () => ejecutar(async signal => {
    const cuenta = estado.tipo === 'autenticado' ? estado.identidad.id : null;
    salidaLocal.current = true;
    marcar(salidaPendiente, crypto.randomUUID());
    clienteConsultas.clear();
    establecerEstado({ tipo: 'anonimo', aviso: avisoSalidaPendiente });
    const limpiar = cuenta === null ? undefined : limpiarCopias(cuenta);
    try {
      if (!navigator.onLine) return { tipo: 'anonimo', aviso: avisoSalidaPendiente };
      await terminarSesion(signal);
      if (signal.aborted) return { tipo: 'anonimo' };
      salidaLocal.current = false;
      marcar(salidaPendiente, null);
      marcar(cambioSesion, 'salida:' + crypto.randomUUID());
      avisoSalida.current = avisar.exito('Cerraste sesión.', 'Para volver, escribe tu correo y tu contraseña.', { id: 'salida' });
      return { tipo: 'anonimo' };
    } catch {
      return { tipo: 'anonimo', aviso: avisoSalidaPendiente };
    } finally {
      await limpiar;
    }
  });

  const cerrar = async () => {
    if (cierreEnCurso.current) return cierreEnCurso.current;
    cierreEnCurso.current = cerrarSesion();
    try {
      await cierreEnCurso.current;
    } finally {
      cierreEnCurso.current = undefined;
    }
  };

  const finalizarCambioDeCredencial = async (aviso: string) => {
    consulta.current?.abort();
    clienteConsultas.clear();
    establecerEstado({ tipo: 'anonimo', aviso });
    marcar(cambioSesion, 'salida:' + crypto.randomUUID());
    if (estado.tipo === 'autenticado') await limpiarCopias(estado.identidad.id);
  };

  const actualizarIdentidad = async () => {
    consulta.current?.abort();
    consulta.current = undefined;
    marcar(cambioSesion, 'actualizar:' + crypto.randomUUID());
    await comprobar();
  };

  const finalizarCambioInicial = async () => {
    navegar('/', { replace: true });
    await actualizarIdentidad();
    avisar.exito('Contraseña actualizada.', 'Desde ahora entras con la nueva.');
  };

  return <ContextoSesion.Provider value={{ estado, iniciar, cerrar, comprobar, actualizarIdentidad, finalizarCambioDeCredencial }}>
    {estado.tipo === 'autenticado' && estado.identidad.cambio_clave_pendiente
      ? <CambioInicial key={estado.identidad.id} alTerminar={finalizarCambioInicial} alCerrar={() => void cerrar()} alRevalidar={comprobar} />
      : children}
  </ContextoSesion.Provider>;
}
