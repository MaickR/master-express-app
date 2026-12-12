import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, Home, LogOut, Package, Receipt, RefreshCw, UserRound, UsersRound } from 'lucide-react';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Button } from '@/shared/ui/button';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { useBorradoresComerciales, VistaBorradoresComerciales } from './borradores-comerciales';
import VentasVendedor from './ventas-vendedor';
import { listarPaquetes } from './cliente-paquetes';
import { leerComercial, rutaVendedor, useConsultaVendedor } from './consultas-vendedor';
import { CatalogoVendedor, EstadoConsulta, FichaCeremonia, MisCeremonias, MisGraduandos } from './vistas-vendedor';
import { ContextoCopiaVendedor, useCopiaVendedor } from './copia-vendedor';

const comerciales = [
  { id: 'ceremonias', label: 'Mis ceremonias', icon: CalendarDays },
  { id: 'graduandos', label: 'Mis graduandos', icon: UsersRound },
  { id: 'catalogo', label: 'Catálogo de paquetes', icon: Package },
  { id: 'ventas', label: 'Ventas y recibos', icon: Receipt },
];
const pendientes = { id: 'pendientes', label: 'Operaciones pendientes', icon: RefreshCw };
const grupos = [
  { id: 'inicio', label: 'Inicio', destinos: [{ id: 'panel', label: 'Panel Principal', icon: Home }] },
  { id: 'gestion', label: 'Gestión comercial', destinos: comerciales },
  { id: 'operacion', label: 'Operación', destinos: [pendientes] },
  { id: 'cuenta', label: 'Cuenta', destinos: [
    { id: 'perfil', label: 'Mi perfil', icon: UserRound, url: '/MiPerfil?panel=vendedor' },
    { id: 'salir', label: 'Cerrar sesión', icon: LogOut },
  ] },
];
const secciones = new Set(['panel', ...comerciales.map(destino => destino.id), pendientes.id]);

function InicioVendedor({ identidad, ir }) {
  const actorId = identidad.id;
  const inscripciones = useConsultaVendedor(actorId, ['inscripciones', 1],
    signal => leerComercial('inscripciones', signal, { page: 1, cuenta_consulta: actorId }));
  const proxima = useConsultaVendedor(actorId, ['proxima-ceremonia'],
    signal => leerComercial('ceremonias', signal, { programacion: 'proxima', cuenta_consulta: actorId }));
  const puedeAtender = inscripciones.datos?.total > 0;
  const catalogo = useConsultaVendedor(actorId, ['catalogo', 1],
    signal => listarPaquetes(1, { estado: 'activo', cuenta_consulta: String(actorId) }, signal), puedeAtender);
  const ficha = proxima.datos?.data[0];
  return <>
    <EncabezadoOperativo nivel={1} titulo="Panel Principal" icono={Home}
      descripcion={'Hola, ' + identidad.nombre + '. Consulta tu programación y atiende tus inscripciones asignadas.'}
      acciones={puedeAtender && catalogo.datos?.meta.total > 0 && <Button type="button" className="min-h-11" asChild>
        <Link to={rutaVendedor('ventas', { nueva: 1 })}><Receipt aria-hidden="true" /> Registrar venta</Link>
      </Button>} />
    <section aria-labelledby="operacion-vendedor" className="space-y-2">
      <h2 id="operacion-vendedor" className="font-heading text-lg font-semibold">Estado de operación</h2>
      {inscripciones.estado === 'sin-red'
        ? <p role="status">Sin conexión. Puedes abrir los borradores de este dispositivo en Operaciones pendientes.</p>
        : <EstadoConsulta consulta={inscripciones} cargando="Consultando tus asignaciones…" />}
      {inscripciones.datos && <p role="status">{inscripciones.datos.total
        ? 'Tienes inscripciones asignadas disponibles para atención.'
        : 'Todavía no tienes inscripciones asignadas disponibles para atención. Un administrador puede asignártelas.'}</p>}
      {puedeAtender && catalogo.datos?.meta.total === 0 && <p role="status">El catálogo no tiene paquetes activos para registrar una venta.</p>}
      {puedeAtender && catalogo.estado === 503 && <p role="status">El catálogo de paquetes todavía no está habilitado.</p>}
    </section>
    <section aria-labelledby="accesos-vendedor" className="space-y-3">
      <h2 id="accesos-vendedor" className="font-heading text-lg font-semibold">Accesos rápidos</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {[...comerciales, pendientes].map(({ id, label, icon: Icono }) =>
          <button key={id} type="button" className="panel-acceso min-h-11 text-left" onClick={() => ir(id)}>
            <Icono aria-hidden="true" className="size-4 shrink-0" /> {label}
          </button>)}
      </div>
    </section>
    {proxima.disponible && <section aria-labelledby="proxima-ceremonia" className="space-y-3">
      <h2 id="proxima-ceremonia" className="font-heading text-lg font-semibold">Próxima ceremonia asignada</h2>
      {inscripciones.estado !== 503 && <EstadoConsulta consulta={proxima} cargando="Consultando programación…" vacio="No tienes una próxima ceremonia asignada." />}
      {ficha && <FichaCeremonia ceremonia={ficha} acciones={<Button asChild variant="outline" className="min-h-11">
        <Link to={rutaVendedor('ceremonias', { institucion_id: ficha.institucion_id, desde: ficha.fecha, hasta: ficha.fecha })}>Consultar programación</Link>
      </Button>} />}
    </section>}
  </>;
}

/** @param {{ identidad: import('@/features/acceso/cliente-sesion').Identidad }} props */
export default function PanelVendedor({ identidad }) {
  return <PanelCuenta key={identidad.id} identidad={identidad} />;
}

function PanelCuenta({ identidad }) {
  const { cerrar } = useSesion();
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const destino = parametros.get('seccion');
  const seccion = secciones.has(destino) ? destino : 'panel';
  const ultimaSeccion = useRef(seccion);
  const historial = useRef(new Map());
  const copia = useCopiaVendedor(identidad.id);
  const borradores = useBorradoresComerciales(identidad.id);

  useEffect(() => {
    historial.current.set(seccion, { url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state });
    if (ultimaSeccion.current !== seccion) {
      ultimaSeccion.current = seccion;
      document.querySelector('#contenido-panel [data-titulo-operativo]')?.focus();
    }
  }, [seccion, ubicacion]);

  function elegir(id) {
    if (id === 'salir') return void cerrar();
    if (id === seccion) return;
    const anterior = historial.current.get(id);
    const seleccion = { borrador: parametros.get('borrador'), registro_id: parametros.get('registro_id'), paquete_id: parametros.get('paquete_id') };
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

  return <ContextoCopiaVendedor.Provider value={copia}>
    <PanelOperativo grupos={grupos} activo={seccion} rol="Vendedor" nombre={identidad.nombre} alSeleccionar={elegir} sincronizacion={copia}>
      <div className="panel-pagina space-y-6">
        {seccion === 'panel' && <InicioVendedor identidad={identidad} ir={elegir} />}
        {seccion === 'ceremonias' && <MisCeremonias actorId={identidad.id} />}
        {seccion === 'graduandos' && <MisGraduandos actorId={identidad.id} />}
        {seccion === 'catalogo' && <CatalogoVendedor actorId={identidad.id} />}
        {seccion === 'ventas' && <VentasVendedor actorId={identidad.id} borradores={borradores} />}
        {seccion === 'pendientes' && <>
          <EncabezadoOperativo nivel={1} titulo="Operaciones pendientes" icono={RefreshCw}
            descripcion="Revisa borradores y recupera envíos de este dispositivo." />
          <VistaBorradoresComerciales actorId={identidad.id} borradores={borradores} />
        </>}
      </div>
    </PanelOperativo>
  </ContextoCopiaVendedor.Provider>;
}
