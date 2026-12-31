import { useEffect, useRef } from 'react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, CloudUpload, HandCoins, Home, Package, Receipt, ShoppingBag, UsersRound } from 'lucide-react';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { useBorradoresComerciales, VistaBorradoresComerciales } from './borradores-comerciales';
import VentasVendedor, { RecibosVendedor } from './ventas-vendedor';
import Vender from './vender';
import { rutaVendedor } from './consultas-vendedor';
import InicioVendedor from './inicio-vendedor';
import { CatalogoVendedor, MisCeremonias, MisGraduandos, VolverAlOrigen } from './vistas-vendedor';
import { ContextoCopiaVendedor, useCopiaVendedor } from './copia-vendedor';

const grupos = [
  { id: 'inicio', destinos: [{ id: 'panel', label: 'Inicio', icon: Home }] },
  { id: 'vender', destinos: [{ id: 'vender', label: 'Vender', icon: ShoppingBag }] },
  { id: 'graduaciones', label: 'Graduaciones', icon: CalendarDays, destinos: [
    { id: 'ceremonias', label: 'Ceremonias', icon: CalendarDays }, { id: 'graduandos', label: 'Graduandos', icon: UsersRound }] },
  { id: 'ventas', label: 'Mis ventas', icon: HandCoins, destinos: [
    { id: 'ventas', label: 'Ventas y saldos', icon: HandCoins }, { id: 'recibos', label: 'Recibos', icon: Receipt },
    { id: 'catalogo', label: 'Paquetes', icon: Package }, { id: 'pendientes', label: 'Sin enviar', icon: CloudUpload }] },
];
const secciones = new Set(grupos.flatMap(grupo => grupo.destinos.map(destino => destino.id)));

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
    // Vender siempre empieza limpio. Las demás vuelven a su lista con sus filtros, no a una venta que se dejó abierta.
    const guardada = historial.current.get(id);
    const anterior = id === 'vender' || /[?&](venta_id|nueva)=/.test(guardada?.url ?? '') ? undefined : guardada;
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
        {seccion === 'vender' && <Vender actorId={identidad.id} filas={borradores.filas} />}
        {seccion === 'recibos' && <RecibosVendedor actorId={identidad.id} />}
        {seccion === 'pendientes' && <>
          <EncabezadoOperativo ayuda={<AyudaModulo id="pendientes-vendedor" />} nivel={1} titulo="Sin enviar" descripcion="Lo que guardaste en este equipo y falta terminar o enviar." icono={CloudUpload}
            acciones={<VolverAlOrigen origen={ubicacion.state?.origen} />} />
          <VistaBorradoresComerciales actorId={identidad.id} borradores={borradores} />
        </>}
      </div>
    </PanelOperativo>
  </ContextoCopiaVendedor.Provider>;
}
