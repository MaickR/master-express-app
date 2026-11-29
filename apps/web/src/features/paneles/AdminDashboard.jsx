import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/integrations/base44/base44Client";
import {
  Users, CalendarDays, DollarSign, GraduationCap,
  Shield,
  ClipboardList, BarChart3, Wallet, PiggyBank, Home, Mail, Trash2,
  ArrowUpRight, Building2, Link2
} from "lucide-react";
import PanelOperativo from "@/shared/components/PanelOperativo";
import IndicadoresPanel from "@/shared/components/IndicadoresPanel";
import GestionEventos from "@/features/ceremonias/GestionEventos";
import { consultarEventos } from "@/features/ceremonias/cliente-eventos";
import GestionPrecios from "@/features/ventas/GestionPrecios";
import GestionGastos from "@/features/finanzas/GestionGastos";
import { listarGraduandos } from "@/features/graduandos/cliente-graduandos";
import GestionGraduandos from "@/features/graduandos/gestion-graduandos";
import Reportes from "@/features/reportes/Reportes";
import ResumenFinanciero from "@/features/finanzas/ResumenFinanciero";
import { estadoTotalGastos, usarTotalGastos } from "@/features/finanzas/cliente-gastos";
import GestionCuentasInternas from "@/features/personal/GestionCuentasInternas";
import ExportarExcel from "@/features/graduandos/ExportarExcel";
import GestionCorreos from "@/features/correo/GestionCorreos";
import PapeleraGraduandos from "@/features/graduandos/PapeleraGraduandos";
import SolicitudesInstitucionales from "@/features/paneles/SolicitudesInstitucionales.jsx";
import VinculacionGraduandos from "@/features/paneles/VinculacionGraduandos.jsx";

const TABS = [
  { id: "panel",         label: "Panel Principal",     icon: Home,          group: "inicio" },
  { id: "eventos",       label: "Eventos",              icon: CalendarDays,  group: "gestion" },
  { id: "precios",       label: "Paquetes",             icon: DollarSign,    group: "gestion" },
  { id: "gastos",        label: "Gastos",               icon: Wallet,        group: "financiero" },
  { id: "resumen",       label: "Resumen Financiero",   icon: PiggyBank,     group: "financiero" },
  { id: "registros",     label: "Registros de Graduandos", icon: ClipboardList, group: "datos" },
  { id: "reportes",      label: "Reportes",                icon: BarChart3,     group: "datos" },
  { id: "exportar",      label: "Exportar a Excel",        icon: ClipboardList, group: "datos" },
  { id: "cuentas-internas", label: "Cuentas internas",       icon: Shield,        group: "gestion" },
  { id: "solicitudes-institucionales", label: "Solicitudes institucionales", icon: Building2, group: "gestion" },
  { id: "vinculacion-graduandos", label: "Vinculación de graduandos", icon: Link2, group: "gestion" },
  { id: "correos",         label: "Correos Electrónicos", icon: Mail,          group: "datos" },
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
  const [activeTab, setActiveTab] = useState("panel");
  const colaboradores = useQuery({
    queryKey: ["colaboradores-activos", identidad.id],
    queryFn: () => base44.entities.Colaborador.filter({ activo: true }),
    enabled: activeTab === "panel", gcTime: 0, retry: false,
  });
  const gastos = usarTotalGastos(identidad.id, activeTab === "panel");
  const graduandosOperativos = useQuery({
    queryKey: ["gestion-graduandos", identidad.id, "resumen"],
    queryFn: ({ signal }) => listarGraduandos(1, {}, signal),
    enabled: activeTab === "panel", gcTime: 0, retry: false,
    refetchOnWindowFocus: "always", refetchOnReconnect: "always",
  });
  const programacion = useQuery({
    queryKey: ["programacion", identidad.id, "listado", "activa", 1, {}],
    queryFn: ({ signal }) => consultarEventos(1, signal, { vista: "activa" }),
    enabled: activeTab === "panel",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    gcTime: 0,
    retry: false,
  });
  const activeTabDef = TABS.find(t => t.id === activeTab);

  // Renderiza solo el tab activo — sin key animada para evitar re-mount
  const renderContent = () => {
    switch (activeTab) {
      case "panel":           return <PanelHome graduandosOperativos={graduandosOperativos} colaboradores={colaboradores} programacion={programacion} gastos={gastos} onNavigate={setActiveTab} />;
      case "eventos":         return <GestionEventos actorId={identidad.id} />;
      case "precios":         return <GestionPrecios actorId={identidad.id} />;
      case "gastos":          return <GestionGastos actorId={identidad.id} />;
      case "resumen":         return <ResumenFinanciero actorId={identidad.id} />;
      case "registros":       return <GestionGraduandos actorId={identidad.id} />;
      case "reportes":        return <Reportes actorId={identidad.id} />;
      case "exportar":        return <ExportarExcel />;
      case "cuentas-internas": return <GestionCuentasInternas actorId={identidad.id} />;
      case "solicitudes-institucionales": return <SolicitudesInstitucionales />;
      case "vinculacion-graduandos": return <VinculacionGraduandos actorId={identidad.id} />;
      case "correos":         return <GestionCorreos />;
      case "papelera":        return <PapeleraGraduandos />;
      default:                return null;
    }
  };

  return (
    <PanelOperativo grupos={gruposNavegacion} activo={activeTab} rol="Administrador" nombre={identidad.nombre}
      alSeleccionar={setActiveTab}>
      <div className="panel-pagina">
        {activeTab !== "panel" && activeTab !== "cuentas-internas" && <h1 className="sr-only" tabIndex={-1}>{activeTabDef?.label}</h1>}
        {renderContent()}
      </div>
    </PanelOperativo>
  );
}

// ─── Panel Home ───────────────────────────────────────────────────────────────
function PanelHome({ graduandosOperativos, colaboradores, programacion, gastos, onNavigate }) {
  /** @type {React.ComponentProps<typeof IndicadoresPanel>["indicadores"]} */
  const indicadores = [
    { label: "Graduandos", value: graduandosOperativos.data?.total ?? (graduandosOperativos.isFetching ? "Cargando…" : "Sin consulta"), icon: GraduationCap },
    { label: "Colaboradores", value: colaboradores.data?.length ?? (colaboradores.isFetching ? "Cargando…" : "Sin consulta"), icon: Users },
    { label: "Eventos activos", value: programacion.data?.total ?? (programacion.isFetching ? "Cargando…" : "Sin consulta"), icon: CalendarDays },
    { label: "Gastos registrados vigentes", value: estadoTotalGastos(gastos), icon: Wallet, tono: "neutro" },
  ];

  return (
    <div className="space-y-7">
      <div className="panel-portada">
        <div>
          <h1 tabIndex={-1}>Panel de administración</h1>
          <p>Consulta los registros, las ceremonias y los resultados de la operación.</p>
        </div>
      </div>

      <section aria-labelledby="indicadores-admin" className="space-y-3">
        <h2 id="indicadores-admin" className="font-heading text-lg font-semibold">Indicadores de la operación</h2>
        <IndicadoresPanel indicadores={indicadores} />
        {programacion.isError && <p role="alert" className="text-sm text-error">No se pudo consultar el total de eventos activos. <button className="underline" type="button" onClick={() => programacion.refetch()}>Volver a intentar</button></p>}
        {gastos.isError && <p role="alert" className="text-sm text-error">No se pudo consultar el total de gastos. <button className="underline" type="button" onClick={() => gastos.refetch()}>Volver a intentar</button></p>}
      </section>

      <section aria-labelledby="accesos-admin" className="space-y-3">
        <h2 id="accesos-admin" className="font-heading text-lg font-semibold">Accesos rápidos</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {[
            { id: "eventos", label: "Gestionar eventos", desc: "Consulta y crea eventos de graduación.", icon: CalendarDays },
            { id: "gastos", label: "Gestionar gastos", desc: "Consulta y registra gastos operativos.", icon: Wallet },
            { id: "registros", label: "Ver registros de graduandos", desc: "Consulta los registros de la operación.", icon: ClipboardList },
            { id: "vinculacion-graduandos", label: "Vincular graduandos", desc: "Relaciona una cuenta con su identidad operativa.", icon: Link2 },
          ].map(action => (
            <button key={action.id} type="button" onClick={() => onNavigate(action.id)} className="panel-acceso">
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
