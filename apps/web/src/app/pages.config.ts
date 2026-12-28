import { createElement, type ComponentType } from 'react';
import type { Identidad, RolDeSesion } from '@/features/acceso/cliente-sesion';
import { paneles } from '@/features/acceso/destinos';
import PortalGraduando from '@/features/acceso/portal-graduando';
import PortalInstitucion from '@/features/acceso/portal-institucion.jsx';
import PanelFinanzas from '@/features/finanzas/panel-finanzas';
import PanelTaller from '@/features/taller/panel-taller';
import PanelVendedor from '@/features/ventas/panel-vendedor';
import MiPerfil from '@/features/personal/mi-perfil';
import AdminDashboard from '@/features/paneles/AdminDashboard';
import Layout from './Layout';

type PropsPantalla = { identidad: Identidad };

export const paginasPrivadas: Array<{ ruta: string; rol: RolDeSesion | null; Pantalla: ComponentType<PropsPantalla> }> = [
  { ruta: '/MiPerfil', rol: null, Pantalla: MiPerfil },
  { ruta: paneles.administrador.ruta, rol: 'administrador', Pantalla: AdminDashboard },
  {
    ruta: paneles.colaborador.ruta, rol: 'colaborador',
    Pantalla: ({ identidad }) => createElement(Layout, { identidad }),
  },
  {
    ruta: '/RegistroGraduando', rol: 'colaborador',
    Pantalla: ({ identidad }) => createElement(Layout, { identidad }),
  },
  { ruta: paneles.vendedor.ruta, rol: 'vendedor', Pantalla: PanelVendedor },
  { ruta: paneles.finanzas.ruta, rol: 'finanzas', Pantalla: PanelFinanzas },
  { ruta: paneles.inventario.ruta, rol: 'inventario', Pantalla: PanelTaller },
  { ruta: paneles.graduando.ruta, rol: 'graduando', Pantalla: PortalGraduando },
  { ruta: paneles.institucion.ruta, rol: 'institucion', Pantalla: PortalInstitucion },
];
