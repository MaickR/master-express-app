import { useEffect, useRef } from 'react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, Home, Package, Receipt, RefreshCw, UsersRound } from 'lucide-react';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { useBorradoresComerciales, VistaBorradoresComerciales } from './borradores-comerciales';
import VentasVendedor from './ventas-vendedor';
import { rutaVendedor } from './consultas-vendedor';
import InicioVendedor from './inicio-vendedor';
import { CatalogoVendedor, MisCeremonias, MisGraduandos, VolverAlOrigen } from './vistas-vendedor';
import { ContextoCopiaVendedor, useCopiaVendedor } from './copia-vendedor';

const comerciales = [
  { id: 'ceremonias', label: 'Ceremonias', icon: CalendarDays },
  { id: 'graduandos', label: 'Graduandos', icon: UsersRound },
  { id: 'catalogo', label: 'Catálogo de paquetes', icon: Package },
  { id: 'ventas', label: 'Ventas y recibos', icon: Receipt },
];
const pendientes = { id: 'pendientes', label: 'Operaciones pendientes', icon: RefreshCw };
const grupos = [
  { id: 'inicio', destinos: [{ id: 'panel', label: 'Inicio', icon: Home }] },
  { id: 'graduaciones', label: 'Graduaciones', icon: CalendarDays, destinos: comerciales.slice(0, 2) },
  { id: 'ventas', label: 'Ventas y pagos', icon: Receipt, destinos: [...comerciales.slice(2), pendientes] },
];
const secciones = new Set(['panel', ...comerciales.map(destino => destino.id), pendientes.id]);

/** @param {{ identidad: import('@/features/acceso/cliente-sesion').Identidad }} props */
export default function PanelVendedor({ identidad }) {
  return <PanelCuenta key={identidad.id} identidad={identidad} />;
}

function PanelCuenta({ identidad }) {
  const { comprobar } = useSesion();
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const destino = parametros.get('seccion');
  const seccion = secciones.has(destino) ? destino : 'panel';
  const ultimaSeccion = useRef(seccion);
  const historial = useRef(new Map());
  const copia = useCopiaVendedor(identidad.id);
  const borradores = useBorradoresComerciales(identidad.id);

  // Una pestaña oculta puede conocer el rechazo antes de recuperar el foco.
  useEffect(() => {
    if (copia.sesionRechazada) void comprobar();
  }, [copia.sesionRechazada, comprobar]);

  useEffect(() => {
    historial.current.set(seccion, { url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state });
    if (ultimaSeccion.current !== seccion) {
      ultimaSeccion.current = seccion;
      document.querySelector('#contenido-panel [data-titulo-operativo]')?.focus();
    }
  }, [seccion, ubicacion]);

  function elegir(id) {
    if (id === seccion) return;
    const anterior = historial.current.get(id);
    const seleccion = Object.fromEntries(['borrador', 'registro_id', 'paquete_id', 'paquetes', 'nueva', 'contexto_ceremonia', 'alta_operativa']
      .filter(campo => parametros.get(campo)).map(campo => [campo, parametros.get(campo)]));
    if (seccion === 'ventas' && id === 'catalogo') {
      const filtrosCatalogo = new URLSearchParams(anterior?.url.split('?')[1]);
      navegar(rutaVendedor(id, { buscar: filtrosCatalogo.get('buscar'), ...seleccion }), {
        state: { origen: { seccion, url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state } },
      });
      return;
    }
    const origen = ubicacion.state?.origen;
    if (seccion === 'catalogo' && id === 'ventas' && origen?.seccion === 'ventas') {
      navegar(origen.url, { state: origen.estado });
      return;
    }
    navegar(anterior?.url ?? rutaVendedor(id), { state: anterior?.estado });
  }

  if (copia.sesionRechazada) return <p role="status">Comprobando el acceso a tu cuenta…</p>;
  return <ContextoCopiaVendedor.Provider value={copia}>
    <PanelOperativo grupos={grupos} activo={seccion} rol="Vendedor" codigoRol="vendedor" nombre={identidad.nombre} alSeleccionar={elegir} sincronizacion={copia}>
      <div className="panel-pagina space-y-6">
        {seccion === 'panel' && <InicioVendedor identidad={identidad} borradores={borradores} />}
        {seccion === 'ceremonias' && <MisCeremonias actorId={identidad.id} />}
        {seccion === 'graduandos' && <MisGraduandos actorId={identidad.id} />}
        {seccion === 'catalogo' && <CatalogoVendedor actorId={identidad.id} />}
        {seccion === 'ventas' && <VentasVendedor actorId={identidad.id} borradores={borradores} />}
        {seccion === 'pendientes' && <>
          <EncabezadoOperativo ayuda={<AyudaModulo id="pendientes-vendedor" />} nivel={1} titulo="Operaciones pendientes" icono={RefreshCw}
            acciones={<VolverAlOrigen origen={ubicacion.state?.origen} />} />
          <VistaBorradoresComerciales actorId={identidad.id} borradores={borradores} />
        </>}
      </div>
    </PanelOperativo>
  </ContextoCopiaVendedor.Provider>;
}
