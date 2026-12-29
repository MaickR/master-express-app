import { useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Users, CalendarDays, DollarSign, GraduationCap,
  Shield, Factory,
  ClipboardList, BarChart3, Wallet, PiggyBank, Home, Mail, Trash2,
  ArrowUpRight, Building2, Inbox, Link2, Boxes, QrCode, UserRoundCheck
} from "lucide-react";
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import PanelOperativo from "@/shared/components/PanelOperativo";
import GestionEventos from "@/features/ceremonias/GestionEventos";
import PapeleraPaquetes from "@/features/ventas/papelera-paquetes";
import GestionPrecios from "@/features/ventas/GestionPrecios";
import GestionGastos from "@/features/finanzas/GestionGastos";
import GestionGraduandos from "@/features/graduandos/gestion-graduandos";
import Reportes from "@/features/reportes/Reportes";
import ResumenFinanciero from "@/features/finanzas/ResumenFinanciero";
import IndicadorDetallado from "@/shared/components/indicador-detallado";
import { usarFinanzas } from "@/features/ventas/cliente-comercial";
import AsignacionesComerciales from '@/features/ventas/asignaciones-comerciales';
import ConsultaAdministrativaLocal, { useCopiaAdministrativa } from './consulta-administrativa-local';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useConciliacion } from '@/features/finanzas/conciliacion';
import { usarResumen } from "./cliente-resumen";
import { formatoCOP, estadoTotalGastos, usarTotalGastos } from "@/features/finanzas/cliente-gastos";
import GestionCuentasInternas from "@/features/personal/GestionCuentasInternas";
import GestionCorreos from "@/features/correo/GestionCorreos";
import AdminSolicitudes from "@/features/institucion/admin-solicitudes";
import AdminInstituciones from "@/features/institucion/admin-instituciones";
import VinculacionGraduandos from "@/features/paneles/VinculacionGraduandos.jsx";
import MediosDePago from './medios-de-pago';
import GraduandosPorUnir from '@/features/graduandos/admin-por-unir';
import ConcesionesTaller from "@/features/taller/concesiones-taller";
import SupervisionTaller from "@/features/taller/supervision-taller";
import InventarioAdminTaller from "@/features/taller/inventario-admin-taller";

const TABS = [
  { id: "panel",         label: "Panel Principal",     icon: Home,          group: "inicio" },
  { id: "eventos",       label: "Eventos",              icon: CalendarDays,  group: "gestion" },
  { id: "precios",       label: "Paquetes",             icon: DollarSign,    group: "gestion" },
  { id: "medios-de-pago", label: "Medios de pago",      icon: QrCode,        group: "financiero" },
  { id: "gastos",        label: "Gastos",               icon: Wallet,        group: "financiero" },
  { id: "resumen",       label: "Resumen Financiero",   icon: PiggyBank,     group: "financiero" },
  { id: "registros",     label: "Registros de Graduandos", icon: ClipboardList, group: "datos" },
  { id: "reportes",      label: "Reportes",                icon: BarChart3,     group: "datos" },
  { id: "exportar",      label: "Exportar a Excel",        icon: ClipboardList, group: "datos" },
  { id: "cuentas-internas", label: "Cuentas internas",       icon: Shield,        group: "gestion" },
  { id: "acceso-taller", label: "Acceso de Taller", icon: Shield, group: "gestion" },
  { id: "produccion-taller", label: "Producción de Taller", icon: Factory, group: "gestion" },
  { id: "inventario-taller", label: "Inventario de Taller", icon: Boxes, group: "gestion" },
  { id: "solicitudes-institucionales", label: "Solicitudes de instituciones", icon: Inbox, group: "gestion" },
  { id: "instituciones-activas", label: "Instituciones", icon: Building2, group: "gestion" },
  { id: "asignaciones", label: "Asignaciones de vendedores", icon: Link2, group: "gestion" },
  { id: "graduandos-por-unir", label: "Graduandos por unir", icon: UserRoundCheck, group: "gestion" },
  { id: "vinculacion-graduandos", label: "Vinculación de cuentas de graduandos", icon: Link2, group: "gestion" },
  { id: "correos",         label: "Comunicaciones", icon: Mail,          group: "datos" },
  { id: "papelera",        label: "Papelera",             icon: Trash2,        group: "datos" },
];

const GROUPS = [
  { id: "inicio",      label: "Inicio" },
  { id: "gestion",     label: "Gestión" },
  { id: "financiero",  label: "Financiero" },
  { id: "datos",       label: "Datos" },
];

const gruposNavegacion = GROUPS.map(grupo => ({
  ...grupo, destinos: TABS.filter(tab => tab.group === grupo.id),
}));

/** @param {{ identidad: import('@/features/acceso/cliente-sesion').Identidad }} props */
export default function AdminDashboard({ identidad }) {
  const retorno = useLocation().state?.retornoPerfil;
  const [activeTab, setActiveTab] = useState(TABS.some(tab => tab.id === retorno?.seccion) ? retorno.seccion : "panel");
  const [filtroPendiente, fijarFiltroPendiente] = useState(retorno?.filtroPendiente ?? "");
  const [etiquetasContexto, fijarEtiquetasContexto] = useState(retorno?.etiquetasContexto);
  const [origenEvento, fijarOrigenEvento] = useState(retorno?.origenEvento ?? null);
  const [regresoEvento, fijarRegresoEvento] = useState(retorno?.regresoEvento ?? null);
  const conexion = useEstadoConexion();
  const resumen = usarResumen(identidad.id);
  const sincronizacion = useCopiaAdministrativa(identidad.id, conexion.conectado, resumen.isSuccess ? resumen.data : null);
  const contexto = typeof filtroPendiente === 'object' ? filtroPendiente : undefined;
  const activeTabDef = TABS.find(t => t.id === activeTab);
  function navegar(destino, filtro = "", origen = null, etiquetas) {
    fijarOrigenEvento(origen);
    fijarEtiquetasContexto(etiquetas);
    fijarRegresoEvento(null);
    fijarFiltroPendiente(filtro);
    setActiveTab(destino);
    if (filtro && typeof filtro === 'object') {
      requestAnimationFrame(() => document.querySelector('#contenido-panel [data-titulo-operativo]')?.focus());
    }
  }

  // Renderiza solo el tab activo — sin key animada para evitar re-mount
  const renderContent = () => {
    switch (activeTab) {
      case "panel":           return <PanelHome actorId={identidad.id} onNavigate={navegar} />;
      case "eventos":         return <GestionEventos actorId={identidad.id} estadoInicial={contexto ? "" : filtroPendiente} ambitoInicial={contexto} navegar={navegar} regreso={regresoEvento} />;
      case "precios":         return <GestionPrecios actorId={identidad.id} />;
      case "medios-de-pago":  return <MediosDePago actorId={identidad.id} />;
      case "gastos":          return <GestionGastos actorId={identidad.id} contexto={contexto} />;
      case "resumen":         return <ResumenFinanciero actorId={identidad.id} navegar={navegar} atencionInicial={filtroPendiente} />;
      case "registros":       return <GestionGraduandos actorId={identidad.id} contexto={contexto} etiquetasContexto={etiquetasContexto} />;
      case "reportes":        return <Reportes actorId={identidad.id} inicial={contexto ? "gastos" : filtroPendiente || undefined} contexto={contexto} />;
      case "exportar":        return <Reportes actorId={identidad.id} exportar />;
      case "cuentas-internas": return <GestionCuentasInternas actorId={identidad.id} />;
      case "acceso-taller": return <ConcesionesTaller actorId={identidad.id} />;
      case "produccion-taller": return <SupervisionTaller actorId={identidad.id} />;
      case "inventario-taller": return <InventarioAdminTaller actorId={identidad.id} />;
      case "solicitudes-institucionales": return <AdminSolicitudes key={typeof filtroPendiente === "string" ? filtroPendiente : ""} actorId={identidad.id} navegar={navegar} inicial={typeof filtroPendiente === "string" ? filtroPendiente : ""} />;
      case "instituciones-activas": return <AdminInstituciones actorId={identidad.id} navegar={navegar} />;
      case "asignaciones": return <AsignacionesComerciales actorId={identidad.id} contexto={contexto} />;
      case "graduandos-por-unir": return <GraduandosPorUnir actorId={identidad.id} navegar={navegar} />;
      case "vinculacion-graduandos": return <VinculacionGraduandos actorId={identidad.id} navegar={navegar} estadoInicial={filtroPendiente} />;
      case "correos":         return <GestionCorreos actorId={identidad.id} />;
      case "papelera":        return <PapeleraPaquetes actorId={identidad.id} />;
      default:                return null;
    }
  };

  return (
    <PanelOperativo grupos={gruposNavegacion} activo={activeTab} rol="Administrador" codigoRol="administrador" nombre={identidad.nombre}
      estadoRetornoPerfil={{ retornoPerfil: { seccion: activeTab, filtroPendiente, etiquetasContexto, origenEvento, regresoEvento } }}
      alSeleccionar={navegar} sincronizacion={sincronizacion}>
      <div className="panel-pagina">
        {origenEvento && conexion.red && !conexion.apiInaccesible && <button type="button" className="panel-accion mb-4"
          onClick={() => {
            navegar('eventos');
            fijarRegresoEvento(origenEvento);
          }}>Volver al detalle del evento</button>}
        {activeTab !== "panel" && activeTab !== "cuentas-internas" && activeTab !== "acceso-taller" && activeTab !== "produccion-taller" && activeTab !== "inventario-taller" && activeTab !== "medios-de-pago" && <h1 className="sr-only" tabIndex={-1}>{activeTabDef?.label}</h1>}
        {conexion.red && !conexion.apiInaccesible ? renderContent() : <ConsultaAdministrativaLocal copia={sincronizacion.copia} />}
      </div>
    </PanelOperativo>
  );
}

// ─── Panel Home ───────────────────────────────────────────────────────────────
function PanelHome({ actorId, onNavigate }) {
  const resumen = usarResumen(actorId);
  const gastos = usarTotalGastos(actorId);
  const comercial = usarFinanzas(actorId);
  const conciliacion = useConciliacion(actorId);
  const corte = conciliacion.isSuccess && conciliacion.data.disponible ? conciliacion.data : null;
  const cifras = comercial.isSuccess ? comercial.data : null;
  const moneda = n => n == null ? 'Sin información disponible' : formatoCOP(n);
  const datos = resumen.isError ? null : resumen.data;
  const pendientes = [
    ['Solicitudes de graduación por decidir', 'Mira lo que piden y responde.', CalendarDays, datos?.peticiones_por_decidir, 'solicitudes-institucionales'],
    ['Instituciones nuevas por revisar', 'Comprueba quién pide la cuenta y decide.', Building2, datos?.solicitudes_pendientes, 'solicitudes-institucionales', 'registros'],
    ['Graduandos por unir', 'Compara lo que escribió cada persona con el listado.', UserRoundCheck, datos ? datos.graduandos?.por_unir ?? 0 : undefined, 'graduandos-por-unir'],
    ['Graduandos sin vínculo de cuenta', 'Abre los registros que aún requieren vinculación.', Link2, datos?.graduandos?.sin_vinculo, 'vinculacion-graduandos', 'sin_vinculo'],
    ['Ventas con saldo pendiente', 'Consulta las ventas con cobro pendiente.', Wallet, cifras?.pendientes, 'resumen', 'saldo-pendiente'],
    ['Abonos por confirmar', 'Revisa los recibos pendientes de confirmación.', PiggyBank, corte?.abonos_pendientes, 'resumen', 'abonos-por-confirmar'],
    ['Eventos próximos', 'Consulta la programación por realizar.', CalendarDays, datos?.eventos?.proximos, 'eventos', 'proximo'],
  ];
  const valor = dato => dato ?? (resumen.isPending ? 'Cargando…' : 'Sin información disponible');
  const totales = gastos.isError ? null : gastos.data;
  const indicadores = [
    ['Graduandos', valor(datos?.graduandos?.total), GraduationCap, 'Personas registradas en la operación.', [
      ['Personas', datos?.graduandos?.total], ['Sin vínculo de cuenta', datos?.graduandos?.sin_vinculo],
      ['Vinculados', datos?.graduandos && datos.graduandos.total - datos.graduandos.sin_vinculo],
      ['Inscripciones', datos?.graduandos?.inscripciones]], 'registros', 'Ver graduandos'],
    ['Colaboradores', valor(datos?.colaboradores?.total), Users, 'Cuentas con el rol Colaborador.', [
      ['Activos', datos?.colaboradores?.activos], ['Suspendidos', datos?.colaboradores?.suspendidos]], 'cuentas-internas', 'Ver cuentas internas'],
    ['Eventos', valor(datos?.eventos?.total), CalendarDays, 'Programación e historial según la fecha de Bogotá.', [
      ['Próximos', datos?.eventos?.proximos], ['En ejecución', datos?.eventos?.en_ejecucion],
      ['Finalizados', datos?.eventos?.finalizados], ['Cancelados', datos?.eventos?.cancelados],
      ['Ceremonias', datos?.eventos?.ceremonias]], 'eventos', 'Ver eventos'],
    ['Pagos', comercial.isSuccess ? cifras.operaciones : 'Sin información disponible', PiggyBank, 'Ventas clasificadas por el saldo que queda después de los abonos confirmados.', [['Ventas pagadas', cifras?.completas], ['Ventas con saldo', cifras?.pendientes], ['Abonos por confirmar', corte?.abonos_pendientes], ['Cartera', moneda(corte?.cartera_cop ?? cifras?.saldo_cop)]], 'resumen', 'Ver resumen financiero'],
    ['Ingresos', moneda(cifras?.recaudado_cop), DollarSign, 'Recaudos con confirmación registrada. No incluye ventas que todavía no se han cobrado.', [['Recaudos confirmados', moneda(corte?.recaudado_cop ?? cifras?.recaudado_cop)], ['Abonos registrados', moneda(corte?.abonado_cop ?? cifras?.abonado_cop)], ['Fecha de corte', fechaColombiana(corte?.corte) || null], ...(corte?.recaudos_por_medio ?? []).map(fila => ['Medio · ' + fila.medio, moneda(fila.importe_cop)])], 'resumen', 'Ver resumen financiero'],
    ['Gastos', estadoTotalGastos(gastos), Wallet, 'Gastos registrados durante toda la operación.', [
      ['Vigentes', totales && formatoCOP(totales.registrados_cop)], ['Anulados', totales && formatoCOP(totales.anulados_cop)], ['Pagados', moneda(corte?.gastos_pagados_cop)], ['Pendientes de pago', moneda(corte?.gastos_pendientes_cop)], ...(corte?.gastos_por_categoria ?? []).map(fila => ['Categoría · ' + fila.categoria, moneda(fila.importe_cop)])], 'gastos', 'Ver gastos'],
  ];

  return (
    <div className="space-y-7">
      <EncabezadoOperativo nivel={1} titulo="Panel de administración" icono={Home} ayuda={<AyudaModulo id="panel-admin" />}
        descripcion="Consulta el estado de la operación y abre los pendientes que requieren tu atención." />

      <section aria-labelledby="indicadores-admin" className="space-y-3">
        <h2 id="indicadores-admin" className="font-heading text-lg font-semibold">Indicadores de la operación</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] sm:gap-4">{indicadores.map(([titulo, importe, icono, descripcion, filas, destino, accion]) =>
          <IndicadorDetallado key={titulo} titulo={titulo} valor={importe} icono={icono} descripcion={descripcion} filas={filas}
            accion={accion} alAbrir={() => onNavigate(destino)} />)}</div>
        {resumen.isError && <p role="alert">No se pudo consultar la operación. <button type="button" className="underline" onClick={() => resumen.refetch()}>Volver a intentar</button></p>}
        {comercial.isError && <p role="alert">No se pudo consultar pagos e ingresos. <button type="button" className="underline" onClick={() => comercial.refetch()}>Volver a intentar</button></p>}
        {gastos.isError && <p role="alert" className="text-sm text-error">No se pudo consultar el total de gastos. <button className="underline" type="button" onClick={() => gastos.refetch()}>Volver a intentar</button></p>}
      </section>

      <section className="min-w-0 space-y-3" aria-labelledby="pendientes-admin">
        <h2 id="pendientes-admin" className="font-heading text-lg font-semibold">Pendientes de atención</h2>
        <ul className="overflow-hidden rounded-xl border bg-card">
          {pendientes.filter(([, , , cantidad]) => cantidad > 0).map(([etiqueta, descripcion, Icono, cantidad, destino, filtro]) =>
            <li key={etiqueta} className="border-b last:border-b-0">
              <button type="button" className="flex min-h-16 w-full items-center gap-3 p-3 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4"
                onClick={() => onNavigate(destino, filtro)}>
                <span className="panel-indicador__icono shrink-0"><Icono className="size-4" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{etiqueta}</span>
                  <span className="block text-xs text-muted-foreground sm:text-sm">{descripcion}</span>
                </span>
                <strong className="min-w-8 rounded-full bg-[hsl(var(--primary-suave))] px-2 py-1 text-center tabular-nums text-[hsl(var(--primary-suave-foreground))]">{cantidad}</strong>
                <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>)}
          {pendientes.every(([, , , n]) => n === 0) && <li className="p-4 text-sm text-exito">Todo al día.</li>}
          {pendientes.some(([, , , n]) => n == null) && <li className="p-4 text-sm text-muted-foreground" role="status">{resumen.isPending || comercial.isPending || conciliacion.isPending ? 'Consultando pendientes…' : 'Hay pendientes que no se pudieron consultar.'}</li>}
        </ul>
      </section>

      <section aria-labelledby="accesos-admin" className="space-y-3">
        <h2 id="accesos-admin" className="font-heading text-lg font-semibold">Accesos rápidos</h2>
        <div className="grid grid-cols-1 gap-3 [overflow-wrap:anywhere] sm:grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] 2xl:grid-cols-4">
          {[
            { id: "eventos", label: "Gestionar eventos", desc: "Consulta y crea eventos de graduación.", icon: CalendarDays },
            { id: "gastos", label: "Gestionar gastos", desc: "Consulta y registra gastos operativos.", icon: Wallet },
            { id: "registros", label: "Ver registros de graduandos", desc: "Consulta los registros de la operación.", icon: ClipboardList },
            { id: "vinculacion-graduandos", label: "Vincular graduandos", desc: "Relaciona una cuenta con su identidad operativa.", icon: Link2 },
          ].map(action => (
            <button key={action.id} type="button" onClick={() => onNavigate(action.id)} className="panel-acceso h-full">
              <span className="panel-indicador__icono shrink-0">
                <action.icon aria-hidden="true" className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{action.label}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{action.desc}</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
