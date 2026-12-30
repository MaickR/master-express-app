import type { ReactNode } from 'react';
import { CalendarDays, CalendarPlus, Check, Clock, Images, Map as Mapa, MapPin, Search, School, ShoppingBag, X } from 'lucide-react';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import { diasQueFaltan, fechaLarga, horaCorta } from '@/features/institucion/fechas';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AyudaModulo, Boton } from '@/features/institucion/piezas';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Aviso } from '@/shared/components/aviso';
import { buttonVariants } from '@/shared/ui/button';
import { cn } from '@/shared/lib/utils';
import { comoLlegar, descargarCalendario } from './calendario';
import { Escenario } from './escenario';
import { recibido, type Ceremonia } from './portal-contrato';
import type { Portal } from './portal-comun';

const deLaSemana = new Intl.DateTimeFormat('es-CO', { weekday: 'long', timeZone: 'UTC' });
const conDia = (fecha: string) => { const dia = deLaSemana.format(new Date(fecha + 'T00:00:00Z')); return dia[0].toLocaleUpperCase('es-CO') + dia.slice(1) + ' ' + fechaLarga(fecha); };
const sedeVisible = (sede: string | null) => !sede || sede === 'Principal' ? '' : /^sede\s/i.test(sede) ? sede : 'Sede ' + sede;

export function Inicio({ portal, sigue }: { portal: Portal; sigue?: ReactNode }) {
  const { cuenta, union, ceremonias } = portal.inicio;
  const persona = nombreHumano(cuenta.nombre).split(/\s+/)[0];
  const [primera, ...otras] = ceremonias;
  return <>
    <EncabezadoOperativo nivel={1} titulo={persona ? 'Hola, ' + persona : 'Hola'} referencia={portal.titulo} ayuda={<AyudaModulo id="portal-graduando" />}
      descripcion={primera ? [primera.institucion, primera.programa].filter(Boolean).join(' · ') : union === 'unida' ? 'Tu cuenta ya está unida a tu graduación.' : 'Tu cuenta está lista.'} />
    {ceremonias.map(ceremonia => ceremonia.cambio && <CambioDeProgramacion key={ceremonia.id} portal={portal} ceremonia={ceremonia} varias={ceremonias.length > 1} />)}
    {primera?.estado === 'cancelada' && <Aviso>Tu ceremonia fue cancelada. <span className="font-normal">No tienes que pagar nada más. Lo que compraste y pagaste sigue guardado. Master Express te dirá qué sigue.</span></Aviso>}
    {sigue}
    {primera ? <Principal ceremonia={primera} /> : union === 'unida' ? <SinCeremonia /> : <SinUnir portal={portal} />}
    {otras.length > 0 && <section aria-labelledby="otras-ceremonias" className="grid gap-3">
      <h2 id="otras-ceremonias" className="font-heading text-xl font-semibold">Tus otras ceremonias</h2>
      <ul className="grid gap-4 lg:grid-cols-2">{otras.map(ceremonia => <li key={ceremonia.id} className="grid content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <EstadoCeremonia ceremonia={ceremonia} />
        <h3 className="font-heading text-lg font-semibold [overflow-wrap:anywhere]">{ceremonia.nombre}</h3>
        <Datos ceremonia={ceremonia} conInstitucion />
        {['por_venir', 'hoy'].includes(ceremonia.estado) && <Acciones ceremonia={ceremonia} />}
      </li>)}</ul>
    </section>}
  </>;
}

/** Tarjeta grande: el texto a la izquierda y el auditorio a la derecha. En celular, el dibujo va arriba. */
function Tarjeta({ etiqueta, children, dibujo }: { etiqueta: string; children: ReactNode; dibujo?: ReactNode }) {
  return <article aria-label={etiqueta} className="grid overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-[1.15fr_1fr]">
    <div className="grid content-center gap-4 p-4 sm:p-6 md:order-first lg:p-7">{children}</div>
    <div className="relative order-first min-h-52 overflow-hidden bg-[#1f3350] md:order-last md:min-h-80"><Escenario />{dibujo}</div>
  </article>;
}
const Titular = ({ children }: { children: ReactNode }) => <h2 className="font-heading text-2xl font-bold leading-tight tracking-tight sm:text-3xl [overflow-wrap:anywhere]">{children}</h2>;

function SinUnir({ portal }: { portal: Portal }) {
  const { union, busqueda } = portal.inicio;
  const buscar = () => portal.ir({ buscar: 1 });
  return <>
    <Tarjeta etiqueta="Tu graduación">
      {union === 'en_revision' ? <>
        <EstadoOperativo tono="info"><Clock aria-hidden="true" />En revisión</EstadoOperativo>
        <Titular>Recibimos tus datos</Titular>
        <p className="text-base">Aquí verás tu graduación cuando esté lista. También te avisamos si falta algo.</p>
        {busqueda && <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">Escribiste: {[busqueda.institucion, busqueda.ciudad, busqueda.programa].join(' · ')}</p>}
        <div className="acciones"><Boton variante="outline" onClick={buscar}>Corregir mis datos</Boton></div>
      </> : union === 'por_corregir' ? <>
        <EstadoOperativo tono="aviso"><Search aria-hidden="true" />Revisa tus datos</EstadoOperativo>
        <Titular>No encontramos tu graduación</Titular>
        <p className="text-base">Revisa tu documento, tu institución y tu programa. Si algo está mal, corrígelo y lo volvemos a buscar.</p>
        <div className="acciones"><Boton icono={Search} onClick={buscar}>Revisar mis datos</Boton></div>
      </> : <>
        <Titular>Encuentra tu graduación</Titular>
        <p className="text-base">Dinos dónde te gradúas y la unimos a tu cuenta. Toma menos de un minuto.</p>
        <div className="acciones"><Boton icono={Search} onClick={buscar}>Buscar mi graduación</Boton></div>
      </>}
    </Tarjeta>
    <section aria-labelledby="que-veras" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 id="que-veras" className="font-heading text-lg font-semibold">¿Qué verás aquí?</h2>
      <ul className="grid gap-2 text-base">
        <li className="flex gap-3"><CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[hsl(var(--interactivo))]" />Fecha, hora y lugar de tu ceremonia</li>
        <li className="flex gap-3"><Images aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[hsl(var(--interactivo))]" />Tus fotos, para verlas y descargarlas</li>
        <li className="flex gap-3"><ShoppingBag aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[hsl(var(--interactivo))]" />Lo que compraste, lo que has pagado y tu saldo</li>
      </ul>
    </section>
  </>;
}

function SinCeremonia() {
  return <Tarjeta etiqueta="Tu graduación">
    <Titular>Todavía no tienes ceremonia</Titular>
    <p className="text-base">Tu cuenta ya está unida. Cuando tu institución te incluya en una ceremonia, la verás aquí con fecha, hora y lugar.</p>
  </Tarjeta>;
}

function Principal({ ceremonia }: { ceremonia: Ceremonia }) {
  const dias = diasQueFaltan(ceremonia.fecha);
  const titulo = { por_venir: 'Tu graduación', hoy: 'Tu ceremonia es hoy', realizada: 'Ya te graduaste. ¡Felicitaciones!', cancelada: 'Ceremonia cancelada' }[ceremonia.estado];
  return <Tarjeta etiqueta="Tu ceremonia" dibujo={ceremonia.estado === 'por_venir' && dias > 0 && <p className="absolute bottom-4 left-4 rounded-xl bg-[#fbf6ea] px-4 py-2.5 text-center leading-tight text-[#16181d]">
    <strong className="block font-heading text-5xl font-bold tabular-nums">{dias}</strong>{dias === 1 ? 'día que falta' : 'días que faltan'}
  </p>}>
    <EstadoCeremonia ceremonia={ceremonia} />
    <Titular>{titulo}</Titular>
    <p className="text-lg font-medium [overflow-wrap:anywhere]">{ceremonia.nombre}</p>
    <Datos ceremonia={ceremonia} />
    {['por_venir', 'hoy'].includes(ceremonia.estado) && <Acciones ceremonia={ceremonia} principal />}
  </Tarjeta>;
}

function EstadoCeremonia({ ceremonia }: { ceremonia: Ceremonia }) {
  switch (ceremonia.estado) {
    case 'hoy': return <EstadoOperativo tono="exito"><CalendarDays aria-hidden="true" />Es hoy</EstadoOperativo>;
    case 'cancelada': return <EstadoOperativo tono="error"><X aria-hidden="true" />Cancelada</EstadoOperativo>;
    case 'realizada': return <EstadoOperativo tono="neutro"><Check aria-hidden="true" />Realizada</EstadoOperativo>;
    case 'por_venir': return <EstadoOperativo tono="exito"><Check aria-hidden="true" />Programada</EstadoOperativo>;
  }
}

function Datos({ ceremonia, conInstitucion = false }: { ceremonia: Ceremonia; conInstitucion?: boolean }) {
  const icono = 'mt-0.5 size-5 shrink-0 text-[hsl(var(--interactivo))]';
  const sede = sedeVisible(ceremonia.sede);
  return <ul className={cn('grid gap-2 text-base [overflow-wrap:anywhere]', ceremonia.estado === 'cancelada' && 'text-muted-foreground')}>
    <li className="flex gap-3"><CalendarDays aria-hidden="true" className={icono} /><strong>{conDia(ceremonia.fecha)}</strong></li>
    <li className="flex gap-3"><Clock aria-hidden="true" className={icono} />{horaCorta(ceremonia.hora) || 'Hora por definir'}</li>
    <li className="flex gap-3"><MapPin aria-hidden="true" className={icono} />{ceremonia.lugar ? [ceremonia.lugar, ceremonia.ciudad].filter(Boolean).join(', ') : 'Lugar por definir'}</li>
    {(conInstitucion || sede) && <li className="flex gap-3"><School aria-hidden="true" className={icono} />{[conInstitucion && ceremonia.institucion, sede].filter(Boolean).join(' · ')}</li>}
  </ul>;
}

function Acciones({ ceremonia, principal = false }: { ceremonia: Ceremonia; principal?: boolean }) {
  return <div className="acciones">
    {ceremonia.lugar && <a href={comoLlegar(ceremonia)} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: principal ? 'default' : 'outline' }), 'min-h-12 text-base')}>
      <Mapa aria-hidden="true" className="size-5" />Cómo llegar
    </a>}
    <Boton variante="outline" icono={CalendarPlus} onClick={() => descargarCalendario(ceremonia)}>Agregar a mi calendario</Boton>
  </div>;
}

const NOMBRES = { fecha: 'la fecha', hora: 'la hora', lugar: 'el lugar' } as const;
const comoSeLee = (campo: keyof typeof NOMBRES, valor: string | null) => !valor ? 'por definir' : campo === 'fecha' ? conDia(valor) : campo === 'hora' ? horaCorta(valor) : valor;

/** Lo de antes y lo de ahora. Se queda hasta que la persona lo entiende, en cualquier equipo. */
function CambioDeProgramacion({ portal, ceremonia, varias }: { portal: Portal; ceremonia: Ceremonia; varias: boolean }) {
  const envio = useEnvio<unknown>();
  const cambio = ceremonia.cambio;
  if (!cambio) return null;
  const nombres = cambio.campos.map(({ campo }) => NOMBRES[campo]);
  const que = nombres.length > 1 ? nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1] : nombres[0];
  return <Aviso tono="aviso">
    <div className="grid gap-2">
      <strong className="text-lg">{nombres.length > 1 ? 'Cambiaron' : 'Cambió'} {que} de {varias ? ceremonia.nombre : 'tu ceremonia'}</strong>
      <ul className="grid gap-1 font-normal text-foreground">{cambio.campos.map(({ campo, antes, ahora }) =>
        <li key={campo}>Antes: {comoSeLee(campo, antes).replace(/\.$/, '')}. Ahora: <strong>{comoSeLee(campo, ahora)}</strong></li>)}</ul>
      {envio.aviso && <p role="alert" className="font-normal">{envio.aviso}</p>}
      <Boton variante="outline" disabled={envio.ocupado} className="text-foreground"
        onClick={() => envio.enviarSinClave(() => enviar(`/api/mi-graduacion/ceremonias/${ceremonia.id}/entendido`, { huella: cambio.huella }, recibido), portal.refrescar)}>Entendido</Boton>
    </div>
  </Aviso>;
}
