import React, { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeftRight, ChevronDown, LogOut, Menu, UserRound } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/shared/ui/sheet";
import { paneles } from "@/features/acceso/destinos";
import { useSesion } from "@/features/acceso/contexto-sesion";
import { nombreHumano } from "@/features/acceso/nombre-humano";
import { AvatarIniciales } from "@/shared/components/composicion-operativa";
import SelectorTema from "@/shared/components/selector-tema";
import ConfirmacionAccion from "@/shared/components/confirmacion-accion";
import IndicadorConexion from "@/shared/components/indicador-conexion";
import { BienvenidaRol } from "@/shared/components/bienvenida-rol";

/**
 * @typedef {{ id: string, label: string, icon: import("lucide-react").LucideIcon, url?: string, cifra?: number, cifraDe?: string }} Destino
 * @typedef {{ id: string, label?: string, icon?: import("lucide-react").LucideIcon, destinos: Destino[], directo?: boolean }} Grupo
 * cifra: cuántos pendientes tiene ese destino y de qué son. directo: en celular el grupo abre su primera sección, sin hoja.
 */

/** @param {{ destino: Destino, className?: string }} props */
function Cifra({ destino: { cifra, cifraDe }, className = "" }) {
  if (!cifra) return null;
  return <span className={"grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-xs font-bold tabular-nums text-destructive-foreground " + className}>{cifra > 99 ? "99+" : cifra}<span className="sr-only"> {cifraDe}</span></span>;
}

/** @param {{ destino: Destino, activo: string, alElegir: (id: string) => void }} props */
function EnlaceDestino({ destino, activo, alElegir }) {
  const { id, label, icon: Icono, url } = destino;
  const actual = id === activo ? "page" : undefined;
  const contenido = <><Icono aria-hidden="true" className="size-4 shrink-0" /><span className="min-w-0 flex-1">{label}</span><Cifra destino={destino} /></>;
  return url
    ? <Link to={url} aria-current={actual} onClick={() => alElegir(id)} className="panel-navegacion__destino">{contenido}</Link>
    : <button type="button" aria-current={actual} onClick={() => alElegir(id)} className="panel-navegacion__destino">{contenido}</button>;
}

/** Cada grupo se despliega. El de la sección abierta se abre solo; una sección suelta va sin grupo. @param {{ grupos: Grupo[], activo: string, alElegir: (id: string) => void }} props */
function NavegacionPanel({ grupos, activo, alElegir }) {
  const base = useId();
  const grupoActivo = grupos.find(grupo => grupo.destinos.some(destino => destino.id === activo))?.id;
  const [abiertos, abrir] = useState(() => new Set([grupoActivo]));
  useEffect(() => abrir(new Set([grupoActivo])), [grupoActivo]);
  return (
    <nav aria-label="Navegación del panel" className="panel-navegacion">
      <ul className="space-y-1">
        {grupos.map(grupo => {
          if (grupo.destinos.length < 2 || !grupo.label) return grupo.destinos.map(destino => <li key={destino.id}><EnlaceDestino destino={destino} activo={activo} alElegir={alElegir} /></li>);
          const abierto = abiertos.has(grupo.id);
          const Icono = grupo.icon ?? grupo.destinos[0].icon;
          return <li key={grupo.id}>
            <button type="button" aria-expanded={abierto} aria-controls={base + grupo.id} data-activo={grupo.id === grupoActivo || undefined} className="panel-navegacion__grupo"
              onClick={() => abrir(antes => { const nuevos = new Set(antes); if (!nuevos.delete(grupo.id)) nuevos.add(grupo.id); return nuevos; })}>
              <Icono aria-hidden="true" className="size-4 shrink-0" /><span className="min-w-0 flex-1">{grupo.label}</span>
              <ChevronDown aria-hidden="true" className={"size-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none " + (abierto ? "rotate-180" : "")} />
            </button>
            <ul id={base + grupo.id} hidden={!abierto} className="panel-navegacion__secciones">
              {grupo.destinos.map(destino => <li key={destino.id}><EnlaceDestino destino={destino} activo={activo} alElegir={alElegir} /></li>)}
            </ul>
          </li>;
        })}
      </ul>
    </nav>
  );
}

const CASILLAS = 5;

/** En celular y tableta el menú va abajo, al alcance del pulgar. Un grupo abre una hoja con sus secciones, o la primera si es directo; los que no caben van en «Más». */
function BarraInferior({ grupos, activo, alElegir, enfocarTitulo }) {
  const [hoja, abrirHoja] = useState(/** @type {string | null} */ (null));
  const origen = useRef(/** @type {HTMLElement | null} */ (null));
  const eligio = useRef(false);
  const entradas = grupos.length > CASILLAS
    ? [...grupos.slice(0, CASILLAS - 1), { id: "mas", label: "Más", icon: Menu, resto: grupos.slice(CASILLAS - 1), destinos: grupos.slice(CASILLAS - 1).flatMap(grupo => grupo.destinos) }]
    // * Un panel de un solo grupo sin nombre muestra sus secciones, no una hoja.
    : grupos.flatMap(grupo => grupo.label ? [grupo] : grupo.destinos.map(destino => ({ id: destino.id, destinos: [destino] })));
  const abierta = entradas.find(entrada => entrada.id === hoja);
  const elegir = id => { eligio.current = id !== activo; abrirHoja(null); alElegir(id); };
  useEffect(() => {
    const escritorio = window.matchMedia("(min-width: 1024px)");
    const cerrar = () => { if (escritorio.matches) abrirHoja(null); };
    escritorio.addEventListener("change", cerrar);
    return () => escritorio.removeEventListener("change", cerrar);
  }, []);
  return <>
    <nav aria-label="Navegación del panel" className="panel-abajo lg:hidden">
      {entradas.map(entrada => {
        const [primero] = entrada.destinos;
        const solo = entrada.destinos.length === 1;
        const directo = solo || Boolean(entrada.directo);
        const Icono = (solo ? primero.icon : entrada.icon) ?? primero.icon;
        const dentro = entrada.destinos.some(destino => destino.id === activo);
        const contenido = <><Icono aria-hidden="true" className="size-5 shrink-0" /><span>{solo ? primero.label : entrada.label}</span><Cifra destino={primero} className="absolute right-1 top-1" /></>;
        if (solo && primero.url) return <Link key={entrada.id} to={primero.url} aria-current={dentro ? "page" : undefined}>{contenido}</Link>;
        if (directo) return <button key={entrada.id} type="button" aria-current={dentro ? "page" : undefined} onClick={() => alElegir(primero.id)}>{contenido}</button>;
        return <button key={entrada.id} type="button" aria-haspopup="dialog" aria-expanded={hoja === entrada.id} data-activo={dentro || undefined}
          onClick={evento => { origen.current = evento.currentTarget; eligio.current = false; abrirHoja(entrada.id); }}>{contenido}</button>;
      })}
    </nav>
    <Sheet open={Boolean(abierta)} onOpenChange={valor => { if (!valor) abrirHoja(null); }}>
      <SheetContent side="bottom" aria-describedby={undefined} className="panel-hoja motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none"
        onCloseAutoFocus={evento => {
          evento.preventDefault();
          if (!eligio.current || !enfocarTitulo()) origen.current?.focus({ preventScroll: true });
        }}>
        <SheetTitle className="panel-hoja__titulo">{abierta?.id === "mas" ? "Más secciones" : abierta?.label}</SheetTitle>
        <div className="min-h-0 space-y-4 overflow-y-auto">
          {(abierta?.resto ?? (abierta ? [{ ...abierta, label: undefined }] : [])).map(grupo => <section key={grupo.id} aria-label={grupo.label}>
            {grupo.label && <h3 className="panel-hoja__grupo">{grupo.label}</h3>}
            <ul className="grid gap-1 sm:grid-cols-2">{grupo.destinos.map(destino => <li key={destino.id}><EnlaceDestino destino={destino} activo={activo} alElegir={elegir} /></li>)}</ul>
          </section>)}
        </div>
      </SheetContent>
    </Sheet>
  </>;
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
 *   children: React.ReactNode, sincronizacion?: any, estadoRetornoPerfil?: object, avisoAlCerrar?: () => string, entidad?: string
 * }} props
 */
export default function PanelOperativo({ grupos, activo, rol, codigoRol, nombre, alSeleccionar, avatar, alAbrirPerfil, children, sincronizacion, estadoRetornoPerfil, avisoAlCerrar, entidad }) {
  // * Un panel puede pedir confirmación antes de salir cuando deja algo pendiente; sin aviso, sale como siempre.
  const [avisoSalida, fijarAvisoSalida] = useState("");
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const { pathname } = ubicacion;
  const { estado, cerrar } = useSesion();
  const contenido = useRef(null);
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

  const elegir = id => alSeleccionar?.(id);

  return (
    <div className="panel-operativo" data-rol={rol}>
      {codigoRol && identidad && <BienvenidaRol codigo={codigoRol} identidad={identidad} />}
      <a href="#contenido-panel" className="panel-salto">Saltar al contenido</a>
      <aside className="panel-lateral hidden lg:flex">
        <MarcaPanel entidad={entidad} />
        <NavegacionPanel grupos={grupos} activo={activo} alElegir={elegir} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="panel-cabecera">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <div className="min-w-0">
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
        <BarraInferior grupos={grupos} activo={activo} alElegir={elegir} enfocarTitulo={enfocarTitulo} />
        {avisoAlCerrar && <ConfirmacionAccion abierta={avisoSalida !== ""} cambiar={abierta => { if (!abierta) fijarAvisoSalida(""); }}
          titulo="Cerrar sesión con operaciones sin confirmar" descripcion={avisoSalida} accion="Cerrar sesión" confirmar={() => { fijarAvisoSalida(""); void cerrar(); }} />}
      </div>
    </div>
  );
}
