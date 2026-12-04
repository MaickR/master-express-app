import { useEffect, useRef, useState } from 'react';
import { Home, LogOut, Receipt, RefreshCw, UserRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import BorradoresComerciales from './borradores-comerciales';
import { Ventas } from './consulta-comercial';

const grupos = [
  { id: 'inicio', label: 'Inicio', destinos: [
    { id: 'panel', label: 'Panel Principal', icon: Home },
  ] },
  { id: 'gestion', label: 'Gestión comercial', destinos: [
    { id: 'ventas', label: 'Ventas y recibos', icon: Receipt },
  ] },
  { id: 'operacion', label: 'Operación', destinos: [
    { id: 'pendientes', label: 'Operaciones pendientes', icon: RefreshCw },
  ] },
  { id: 'cuenta', label: 'Cuenta', destinos: [
    { id: 'perfil', label: 'Mi perfil', icon: UserRound, url: '/MiPerfil?panel=vendedor' },
    { id: 'salir', label: 'Cerrar sesión', icon: LogOut },
  ] },
];

/** @param {{ identidad: import('@/features/acceso/cliente-sesion').Identidad }} props */
export default function PanelVendedor({ identidad }) {
  const { cerrar } = useSesion();
  const [seccion, fijarSeccion] = useState('panel');
  const primera = useRef(true);
  const conexion = useEstadoConexion();
  const ambito = useQuery({
    queryKey: ['comercial', identidad.id, 'inscripciones', 1],
    queryFn: async ({ signal }) => (await solicitar('/api/comercial/inscripciones?page=1', signal)).json(),
    retry: false,
    gcTime: 0,
  });

  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    document.querySelector('#contenido-panel [data-titulo-operativo]')?.focus();
  }, [seccion]);

  function elegir(id) {
    if (id === 'salir') {
      void cerrar();
      return;
    }
    fijarSeccion(id);
  }

  const sinAsignaciones = ambito.isSuccess && ambito.data.total === 0;
  const comercioApagado = ambito.isError && ambito.error instanceof ErrorSesion && ambito.error.estado === 503;
  const estadoConexion = !conexion.red
    ? 'Sin conexión. Los borradores de este dispositivo siguen disponibles.'
    : conexion.apiInaccesible
      ? 'El servicio no responde. Espera un momento y vuelve a comprobar.'
      : conexion.conectado
        ? 'La conexión con el servicio está disponible.'
        : 'Comprobando la conexión.';
  const mensajeAmbito = comercioApagado
    ? 'La operación comercial todavía no está disponible.'
    : ambito.isError
      ? 'No fue posible consultar tus inscripciones.'
      : sinAsignaciones
        ? 'Todavía no tienes inscripciones asignadas. Un administrador puede asignarte la atención.'
        : ambito.isSuccess
          ? 'Registra la venta con una inscripción asignada y un paquete activo.'
          : 'Consultando tus inscripciones asignadas…';

  return (
    <PanelOperativo grupos={grupos} activo={seccion} rol="Vendedor" nombre={identidad.nombre} alSeleccionar={elegir}>
      <div className="panel-pagina space-y-6">
        {seccion === 'panel' && <>
          <EncabezadoOperativo nivel={1} titulo="Panel del vendedor" icono={Home}
            descripcion="Atiendes las inscripciones que un administrador te asignó." />
          <section className="space-y-3" aria-label="Estado de la operación">
            <p role="status">{mensajeAmbito}</p>
            <p>{estadoConexion}</p>
            {ambito.isError && <button type="button" className="panel-accion" onClick={() => ambito.refetch()}>Reintentar</button>}
          </section>
        </>}
        {(seccion === 'panel' || seccion === 'ventas') && <Ventas actorId={identidad.id} rol="vendedor" />}
        {(seccion === 'panel' || seccion === 'pendientes') && <BorradoresComerciales actorId={identidad.id} />}
      </div>
    </PanelOperativo>
  );
}
