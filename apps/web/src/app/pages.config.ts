import { createElement, type ComponentType } from 'react';
import type { Identidad, RolDeSesion } from '@/features/acceso/cliente-sesion';
import { paneles } from '@/features/acceso/destinos';
import PortalGraduando from '@/features/acceso/portal-graduando';
import PortalInstitucion from '@/features/acceso/portal-institucion.jsx';
import ConsultaComercial from '@/features/ventas/consulta-comercial';
import MiPerfil from '@/features/personal/mi-perfil';
import AdminDashboard from '@/features/paneles/AdminDashboard';
import Layout from './Layout';

type PropsPantalla = { identidad: Identidad };

export const paginasPrivadas: Array<{ ruta: string; rol: RolDeSesion; Pantalla: ComponentType<PropsPantalla> }> = [
  { ruta: '/MiPerfil', rol: 'administrador', Pantalla: MiPerfil },
  { ruta: paneles.administrador.ruta, rol: 'administrador', Pantalla: AdminDashboard },
  {
    ruta: paneles.colaborador.ruta, rol: 'colaborador',
    Pantalla: ({ identidad }) => createElement(Layout, { identidad }),
  },
  {
    ruta: '/RegistroGraduando', rol: 'colaborador',
    Pantalla: ({ identidad }) => createElement(Layout, { identidad }),
  },
  { ruta: paneles.vendedor.ruta, rol: 'vendedor', Pantalla: ConsultaComercial },
  { ruta: paneles.finanzas.ruta, rol: 'finanzas', Pantalla: ConsultaComercial },
  { ruta: paneles.graduando.ruta, rol: 'graduando', Pantalla: PortalGraduando },
  { ruta: paneles.institucion.ruta, rol: 'institucion', Pantalla: PortalInstitucion },
];
