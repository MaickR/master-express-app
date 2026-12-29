import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeftRight, ChevronDown, ChevronRight, LogOut, Menu, UserRound } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/shared/ui/sheet";
import { paneles } from "@/features/acceso/destinos";
import { useSesion } from "@/features/acceso/contexto-sesion";
import { nombreHumano } from "@/features/acceso/nombre-humano";
import { AvatarIniciales } from "@/shared/components/composicion-operativa";
import SelectorTema from "@/shared/components/selector-tema";
import ConfirmacionAccion from "@/shared/components/confirmacion-accion";
import IndicadorConexion from "@/shared/components/indicador-conexion";
import { BienvenidaRol } from "@/shared/components/bienvenida-rol";

/**
 * @typedef {{ id: string, label: string, icon: import("lucide-react").LucideIcon, url?: string }} Destino
 * @typedef {{ id: string, label?: string, destinos: Destino[] }} Grupo
 */

/** @param {{ grupos: Grupo[], activo: string, alSeleccionar?: (id: string) => void, alCerrar?: (id: string) => void }} props */
function NavegacionPanel({ grupos, activo, alSeleccionar, alCerrar }) {
  return (
    <nav aria-label="Navegación del panel" className="panel-navegacion">
      {grupos.map(grupo => (
        <div key={grupo.id}>
          {grupo.label && <p className="panel-navegacion__grupo">{grupo.label}</p>}
          <ul className="space-y-1">
            {grupo.destinos.map(({ id, label, icon: Icono, url }) => {
              const actual = id === activo ? "page" : undefined;
              const contenido = (
                <>
                  <Icono aria-hidden="true" className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1">{label}</span>
                  {actual && <ChevronRight aria-hidden="true" className="size-4 shrink-0" />}
                </>
              );
              return (
                <li key={id}>
                  {url ? (
                    <Link to={url} aria-current={actual} onClick={() => alCerrar?.(id)} className="panel-navegacion__destino">
                      {contenido}
                    </Link>
                  ) : (
                    <button type="button" aria-current={actual} className="panel-navegacion__destino"
                      onClick={() => { alSeleccionar?.(id); alCerrar?.(id); }}>
                      {contenido}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Con entidad, bajo la marca va a quién representa la persona. */
function MarcaPanel({ entidad }) {
  return (
    <div className="panel-marca">
      <img src="/master-express.png" alt="" width="44" height="44" />
      <span className="min-w-0">MasterExpress <strong>Control</strong>{entidad && <span className="mt-1 block font-normal [overflow-wrap:anywhere]">{entidad}</span>}</span>
    </div>
  );
}

/**
 * @param {{
 *   grupos: Grupo[], activo: string, rol: string, codigoRol?: string, nombre: string,
 *   alSeleccionar?: (id: string) => void, avatar?: React.ReactNode, alAbrirPerfil?: () => void,
 *   children: React.ReactNode, sincronizacion?: any, estadoRetornoPerfil?: object, avisoAlCerrar?: () => string, entidad?: string, menuAbajo?: boolean
 * }} props
 */
export default function PanelOperativo({ grupos, activo, rol, codigoRol, nombre, alSeleccionar, avatar, alAbrirPerfil, children, sincronizacion, estadoRetornoPerfil, avisoAlCerrar, entidad, menuAbajo = false }) {
  // * Un panel puede pedir confirmación antes de salir cuando deja algo pendiente; sin aviso, sale como siempre.
  const [avisoSalida, fijarAvisoSalida] = useState("");
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const { pathname } = ubicacion;
  const { estado, cerrar } = useSesion();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const activadorMenu = useRef(null);
  const contenido = useRef(null);
  const enfocarAlCerrarMenu = useRef(false);
  const enfocarAlCerrarCuenta = useRef(false);
  const seccion = grupos.flatMap(grupo => grupo.destinos).find(destino => destino.id === activo)?.label || rol;
  const identidad = estado.tipo === "autenticado" ? estado.identidad : null;
  const persona = nombreHumano(nombre, identidad?.correo);
  const nombreVisible = persona || "Mi cuenta";
  const variosRoles = estado.tipo === "autenticado" && new Set(estado.identidad.roles).size > 1;

  const rolPerfil = estado.tipo === "autenticado"
    ? estado.identidad.roles.find(codigo => paneles[codigo].nombre === rol) : null;

  function enfocarTitulo() {
    const titulo = contenido.current?.querySelector('[data-titulo-operativo]') ?? contenido.current?.querySelector('h1[tabindex="-1"]');
    titulo?.focus();
    return Boolean(titulo);
  }

  // * Un fundido breve avisa del cambio de sección sin volver a montar la pantalla.
  const seccionVista = useRef(activo);
  useEffect(() => {
    if (seccionVista.current === activo) return;
    seccionVista.current = activo;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    contenido.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
  }, [activo]);

  useEffect(() => {
    const escritorio = window.matchMedia("(min-width: 1024px)");
    const cerrarAlAmpliar = () => {
      if (escritorio.matches) setMenuAbierto(false);
    };
    escritorio.addEventListener("change", cerrarAlAmpliar);
    return () => escritorio.removeEventListener("change", cerrarAlAmpliar);
  }, []);

  return (
    <div className="panel-operativo" data-rol={rol} data-menu-abajo={menuAbajo || undefined}>
      {codigoRol && identidad && <BienvenidaRol codigo={codigoRol} identidad={identidad} />}
      <a href="#contenido-panel" className="panel-salto">Saltar al contenido</a>
      <aside className="panel-lateral hidden lg:flex">
        <MarcaPanel entidad={entidad} />
        <NavegacionPanel grupos={grupos} activo={activo} alSeleccionar={alSeleccionar} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="panel-cabecera">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            {/* Con pocas secciones el menú va abajo, al alcance del pulgar. */}
            {!menuAbajo && <Sheet open={menuAbierto} onOpenChange={setMenuAbierto}>
              <SheetTrigger asChild>
                <button ref={activadorMenu} type="button" aria-label="Abrir menú del panel" className="panel-icono-boton lg:hidden">
                  <Menu aria-hidden="true" className="size-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" aria-describedby={undefined}
                onCloseAutoFocus={evento => {
                  const enfocarDestino = enfocarAlCerrarMenu.current;
                  enfocarAlCerrarMenu.current = false;
                  if (enfocarDestino && enfocarTitulo()) {
                    evento.preventDefault();
                    return;
                  }
                  const activador = activadorMenu.current;
                  if (activador?.getClientRects().length) {
                    evento.preventDefault();
                    activador.focus({ preventScroll: true });
                  }
                }}
                className="panel-menu-movil w-[90vw] max-w-80 gap-0 bg-sidebar p-0 sm:max-w-80 motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none">
                <SheetTitle className="sr-only">Menú del panel</SheetTitle>
                <MarcaPanel entidad={entidad} />
                <NavegacionPanel grupos={grupos} activo={activo} alSeleccionar={alSeleccionar}
                  alCerrar={id => {
                    enfocarAlCerrarMenu.current = id !== activo;
                    setMenuAbierto(false);
                  }} />
              </SheetContent>
            </Sheet>}
            <div className="hidden min-w-0 min-[400px]:block">
              <p className="truncate text-xs font-medium text-muted-foreground lg:hidden">MasterExpress Control</p>
              <p className="truncate text-sm font-semibold sm:text-base">{seccion}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <IndicadorConexion sincronizacion={sincronizacion} rol={rolPerfil} />
            <SelectorTema className="size-[44px]" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="panel-cuenta" aria-label="Menú de cuenta">
                  {avatar || (persona
                    ? <AvatarIniciales nombre={persona} nombres={identidad?.nombres} apellidos={identidad?.apellidos} className="panel-avatar size-[36px] font-bold" />
                    : <span aria-hidden="true" className="panel-avatar size-[36px]"><UserRound className="size-4" /></span>)}
                  <span className="panel-cuenta__identidad">
                    <span className="block truncate text-sm font-semibold leading-snug">{nombreVisible}</span>
                    <span className="block truncate text-xs text-muted-foreground">{rol}</span>
                  </span>
                  <ChevronDown aria-hidden="true" className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12}
                className="panel-cuenta-menu motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none"
                onCloseAutoFocus={evento => {
                  const enfocarDestino = enfocarAlCerrarCuenta.current;
                  enfocarAlCerrarCuenta.current = false;
                  if (!enfocarDestino) return;
                  if ((alAbrirPerfil && enfocarTitulo()) || pathname !== "/MiPerfil") evento.preventDefault();
                }}>
                <DropdownMenuLabel className="px-3 py-2 [overflow-wrap:anywhere]">
                  <span className="block">{nombreVisible}</span>
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{rol}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {(alAbrirPerfil || estado.tipo === "autenticado") && (
                  <DropdownMenuItem className="panel-cuenta-menu__accion" onSelect={() => {
                    enfocarAlCerrarCuenta.current = true;
                    if (alAbrirPerfil) alAbrirPerfil();
                    else navegar(rolPerfil ? "/MiPerfil?panel=" + rolPerfil : "/MiPerfil", {
                      state: { origenPerfil: { ruta: pathname + ubicacion.search, estado: estadoRetornoPerfil ?? ubicacion.state } },
                    });
                  }}>
                    <UserRound aria-hidden="true" /> {persona ? "Mi perfil" : "Completar perfil"}
                  </DropdownMenuItem>
                )}
                {variosRoles && (
                  <DropdownMenuItem asChild className="panel-cuenta-menu__accion">
                    <Link to="/"><ArrowLeftRight aria-hidden="true" /> Cambiar de panel</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="panel-cuenta-menu__accion" onSelect={() => {
                  const aviso = avisoAlCerrar?.() ?? "";
                  if (aviso) fijarAvisoSalida(aviso);
                  else void cerrar();
                }}>
                  <LogOut aria-hidden="true" /> Cerrar sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="contenido-panel" ref={contenido} tabIndex={-1} className="panel-contenido">{children}</main>
        {menuAbajo && <nav aria-label="Navegación del panel" className="panel-abajo lg:hidden">
          {grupos.flatMap(grupo => grupo.destinos).map(({ id, label, icon: Icono }) =>
            <button key={id} type="button" aria-current={id === activo ? "page" : undefined} onClick={() => alSeleccionar?.(id)}><Icono aria-hidden="true" className="size-6" />{label}</button>)}
        </nav>}
        {avisoAlCerrar && <ConfirmacionAccion abierta={avisoSalida !== ""} cambiar={abierta => { if (!abierta) fijarAvisoSalida(""); }}
          titulo="Cerrar sesión con operaciones sin confirmar" descripcion={avisoSalida} accion="Cerrar sesión" confirmar={() => { fijarAvisoSalida(""); void cerrar(); }} />}
      </div>
    </div>
  );
}
