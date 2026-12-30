import { useId, type ComponentProps, type ComponentType, type ReactNode } from 'react';
import { Building2, ChevronDown, ChevronRight, CloudOff, type LucideIcon } from 'lucide-react';
import { CampoFecha as CampoFechaJs } from '@/shared/components/campo-fecha';
import { CampoHora as CampoHoraJs } from '@/shared/components/campo-hora';
import { CampoImporte as CampoImporteJs } from '@/shared/components/campo-importe';
import { Aviso } from '@/shared/components/aviso';
import { soloCantidad, soloCelular } from '@/shared/utils/numeros-escritos';
import { AyudaModulo as AyudaJs } from '@/shared/components/bienvenida-rol';
import ConfirmacionJs from '@/shared/components/confirmacion-accion';
import { SelectorVistas as SelectorJs } from '@/shared/components/selector-vistas';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { accesoPerdido, mensajeInstitucion } from './peticiones-http';

type Suelto = Record<string, unknown> & { children?: ReactNode };
const Ventana = Dialog as ComponentType<Suelto>;
const Contenido = DialogContent as unknown as ComponentType<Suelto>;
const Cabecera = DialogHeader as unknown as ComponentType<Suelto>;
const Titulo = DialogTitle as unknown as ComponentType<Suelto>;
const Descripcion = DialogDescription as unknown as ComponentType<Suelto>;
const Fecha = CampoFechaJs as unknown as ComponentType<Suelto>;
const Hora = CampoHoraJs as unknown as ComponentType<Suelto>;
const Importe = CampoImporteJs as unknown as ComponentType<Suelto>;
export { Aviso };

export const AyudaModulo = AyudaJs as ComponentType<{ id: string }>;
export const SelectorVistas = SelectorJs as unknown as ComponentType<{
  etiqueta: string; actual: string; modo?: 'filtro' | 'vista'; className?: string;
  opciones: { id: string; nombre: string; icono: LucideIcon; cantidad?: number }[]; alElegir: (id: string) => void;
}>;
export const Confirmacion = ConfirmacionJs as unknown as ComponentType<{
  abierta: boolean; cambiar: (abierta: boolean) => void; titulo: string; descripcion: string; detalle?: ReactNode; accion?: string; confirmar: () => void; amplia?: boolean; peligro?: boolean;
}>;

type Variante = 'default' | 'outline' | 'ghost' | 'destructive' | 'link';
/** Botón de 48 px: completo y centrado en teléfono, a su medida en computador. */
export function Boton({ variante = 'default', icono: Icono, ancho = false, className, children, ...props }: ComponentProps<'button'> & { variante?: Variante; icono?: LucideIcon; ancho?: boolean }) {
  return <button type="button" {...props} className={cn(buttonVariants({ variant: variante }), 'min-h-12 w-full text-base', ancho ? 'sm:w-full' : 'sm:w-auto', className)}>
    {Icono && <Icono aria-hidden="true" className="size-5 shrink-0" />}{children}
  </button>;
}

export function Dialogo({ abierto, cerrar, titulo, descripcion, amplio = false, bloqueado = false, children }: {
  abierto: boolean; cerrar: () => void; titulo: string; descripcion?: string; amplio?: boolean; bloqueado?: boolean; children: ReactNode;
}) {
  return <Ventana open={abierto} onOpenChange={(valor: boolean) => { if (!valor && !bloqueado) cerrar(); }}>
    <Contenido className={cn('max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl p-4 [overflow-wrap:anywhere] sm:p-6', amplio && 'sm:max-w-2xl')}
      {...(descripcion ? {} : { 'aria-describedby': undefined })}>
      <Cabecera className="pr-10 text-left">
        <Titulo className="text-xl leading-snug">{titulo}</Titulo>
        {descripcion && <Descripcion className="text-base">{descripcion}</Descripcion>}
      </Cabecera>
      {children}
    </Contenido>
  </Ventana>;
}

type BaseCampo = { etiqueta: string; ayuda?: ReactNode; error?: string; opcional?: boolean; className?: string };

function Marco({ id, etiqueta, ayuda, error, opcional, className, children }: BaseCampo & { id: string; children: ReactNode }) {
  return <div className={cn('grid min-w-0 content-start gap-2', className)}>
    <label htmlFor={id} className="text-base font-semibold">{etiqueta}{opcional && <span className="font-normal text-muted-foreground"> (opcional)</span>}</label>
    {children}
    {error ? <p id={id + '-error'} role="alert" className="text-sm font-medium text-error">{error}</p>
      : ayuda && <div id={id + '-ayuda'} className="text-sm text-muted-foreground">{ayuda}</div>}
  </div>;
}

const describe = (id: string, error?: string, ayuda?: ReactNode) => error ? id + '-error' : ayuda ? id + '-ayuda' : undefined;
export const control = 'campo-base min-h-12 bg-card !text-base';

export function Campo({ etiqueta, ayuda, error, opcional, className, indicacion, id: dado, ...props }: BaseCampo & ComponentProps<'input'> & { indicacion?: string }) {
  const propio = useId();
  const id = dado ?? propio;
  return <Marco {...{ id, etiqueta, ayuda, error, opcional, className }}>
    <input autoComplete="off" {...props} id={id} placeholder={indicacion} className={control}
      aria-invalid={Boolean(error)} aria-describedby={describe(id, error, ayuda)} />
  </Marco>;
}

export function CampoTexto({ etiqueta, ayuda, error, opcional, className, indicacion, ...props }: BaseCampo & ComponentProps<'textarea'> & { indicacion?: string }) {
  const id = useId();
  return <Marco {...{ id, etiqueta, ayuda, error, opcional, className }}>
    <textarea rows={3} {...props} id={id} placeholder={indicacion} className={cn(control, 'min-h-24 py-2')}
      aria-invalid={Boolean(error)} aria-describedby={describe(id, error, ayuda)} />
  </Marco>;
}

export function CampoLista({ etiqueta, ayuda, error, opcional, className, children, ...props }: BaseCampo & ComponentProps<'select'>) {
  const id = useId();
  return <Marco {...{ id, etiqueta, ayuda, error, opcional, className }}>
    <select {...props} id={id} className={control} aria-invalid={Boolean(error)} aria-describedby={describe(id, error, ayuda)}>{children}</select>
  </Marco>;
}

/** Celular de diez dígitos. Lo que sobra o no es número no se escribe. */
export function CampoCelular({ alCambiar, ...props }: Omit<ComponentProps<typeof Campo>, 'onChange' | 'type'> & { alCambiar: (valor: string) => void }) {
  return <Campo indicacion="Escribe los 10 dígitos" inputMode="numeric" {...props} type="tel" onChange={evento => alCambiar(soloCelular(evento.target.value))} />;
}

/** Cantidad sin signo ni decimales. */
export function CampoCantidad({ alCambiar, maximo, ...props }: Omit<ComponentProps<typeof Campo>, 'onChange' | 'type'> & { alCambiar: (valor: string) => void; maximo?: number }) {
  return <Campo indicacion="Escribe la cantidad" inputMode="numeric" {...props} type="text" onChange={evento => alCambiar(soloCantidad(evento.target.value, maximo))} />;
}

/** Pesos enteros. Acepta «1.000» y «1000», y los muestra con su formato debajo. */
export function CampoValor({ etiqueta, ayuda, error, opcional, className, indicacion = 'Escribe el valor', valor, alCambiar, disabled }: BaseCampo & { indicacion?: string; valor: string; alCambiar: (valor: string) => void; disabled?: boolean }) {
  const id = useId();
  const dicho = /^[1-9]\d{0,9}$/.test(valor) ? formatoCOP(valor) : ayuda;
  return <Marco {...{ id, etiqueta, ayuda: dicho, error, opcional, className }}>
    <Importe id={id} disabled={disabled} value={valor} cambiar={(escrito: string) => alCambiar(escrito.replace(/[.\s$]/g, '').slice(0, 10))} placeholder={indicacion} autoComplete="off"
      className={control} aria-invalid={Boolean(error)} aria-describedby={describe(id, error, dicho)} />
  </Marco>;
}

const grande = '[&_[data-campo-flotante]]:min-h-12 [&_[data-campo-flotante]]:!text-base';
export function CampoHora({ etiqueta, ayuda, error, opcional, className, valor, alCambiar, disabled }: BaseCampo & { valor: string; alCambiar: (valor: string) => void; disabled?: boolean }) {
  const id = useId();
  return <Marco {...{ id, etiqueta, ayuda, error, opcional, className }}>
    <Hora id={id} disabled={disabled} className={grande} value={valor} onChange={(evento: { target: { value: string } }) => alCambiar(evento.target.value)}
      aria-invalid={Boolean(error)} aria-describedby={describe(id, error, ayuda)} />
  </Marco>;
}

export function CampoFecha({ etiqueta, ayuda, error, opcional, className, ...props }: BaseCampo & { valor?: string; min?: string; max?: string; name?: string; alCambiar?: (valor: string) => void; disabled?: boolean }) {
  const id = useId();
  const { valor, alCambiar, ...resto } = props;
  return <Marco {...{ id, etiqueta, ayuda, error, opcional, className }}>
    <Fecha {...resto} id={id} className={grande} defaultValue={valor} onChange={(evento: { target: { value: string } }) => alCambiar?.(evento.target.value)}
      aria-invalid={Boolean(error)} aria-describedby={describe(id, error, ayuda)} />
  </Marco>;
}

/** Dos o tres opciones a la vista, sin abrir una lista. */
export function Opciones<T extends string>({ etiqueta, opciones, valor, alElegir, error }: {
  etiqueta: string; opciones: readonly { valor: T; etiqueta: string; detalle?: string }[]; valor: T | ''; alElegir: (valor: T) => void; error?: string;
}) {
  return <fieldset className="min-w-0">
    <legend className="mb-2 text-base font-semibold">{etiqueta}</legend>
    <div className="grid gap-2 sm:grid-cols-2">
      {opciones.map(opcion => <button key={opcion.valor} type="button" aria-pressed={valor === opcion.valor} onClick={() => alElegir(opcion.valor)} className="opcion-tarjeta place-content-center !p-3 text-center">
        <span className="text-base font-semibold">{opcion.etiqueta}</span>
        {opcion.detalle && <span className="text-sm text-muted-foreground">{opcion.detalle}</span>}
      </button>)}
    </div>
    {error && <p role="alert" className="mt-2 text-sm font-medium text-error">{error}</p>}
  </fieldset>;
}

/** Cierre de un formulario: cancelar y guardar, o repetir el mismo envío si no hubo respuesta. */
export function AccionesEnvio({ envio, accion, ocupadoTexto = 'Guardando…', cancelar, textoCancelar = 'Cancelar', deshabilitado = false, peligro = false }: {
  envio: { ocupado: boolean; incierto: boolean; aviso: string; reintentar: () => void }; accion: string; ocupadoTexto?: string; cancelar?: () => void; textoCancelar?: string; deshabilitado?: boolean; /** Lo que quita, rechaza o cancela. */ peligro?: boolean;
}) {
  return <div className="pie-tarjeta grid gap-3">
    {envio.aviso && <Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
    <div className="acciones flex-wrap-reverse">
      {cancelar && <Boton key="cancelar" variante="outline" disabled={envio.ocupado} onClick={cancelar}>{textoCancelar}</Boton>}
      {envio.incierto
        ? <Boton key="reintentar" disabled={envio.ocupado} onClick={envio.reintentar}>{envio.ocupado ? 'Comprobando…' : 'Volver a intentar'}</Boton>
        : <Boton key="enviar" type="submit" variante={peligro ? 'destructive' : 'default'} disabled={envio.ocupado || deshabilitado}>{envio.ocupado ? ocupadoTexto : accion}</Boton>}
    </div>
  </div>;
}

/** Cargando, sin conexión o fallo. Con el acceso retirado no deja nada anterior a la vista. */
export function EstadoConsulta({ consulta, cargando }: { consulta: { isPending: boolean; isError: boolean; error: unknown; data?: unknown; refetch: () => unknown }; cargando: string }) {
  if (consulta.isPending) return <p role="status" className="rounded-xl border border-border bg-card p-4 text-base text-muted-foreground">{cargando}</p>;
  if (!consulta.isError) return null;
  const conCopia = consulta.data !== undefined && !accesoPerdido(consulta.error);
  return <div role={conCopia ? 'status' : 'alert'} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-base">
    <CloudOff aria-hidden="true" className="size-5 shrink-0 text-aviso" />
    <span className="min-w-0 flex-1">{conCopia ? 'Lo que ves puede estar desactualizado: no pudimos consultar otra vez.' : mensajeInstitucion(consulta.error)}</span>
    <Boton variante="outline" onClick={() => consulta.refetch()}>Volver a intentar</Boton>
  </div>;
}

export function Vacio({ icono: Icono = Building2, titulo, children }: { icono?: LucideIcon; titulo: string; children?: ReactNode }) {
  return <div className="aparece grid justify-items-center gap-2 rounded-xl border border-dashed border-border bg-card p-6 text-center">
    <Icono aria-hidden="true" className="size-8 text-muted-foreground" />
    <p className="text-lg font-semibold">{titulo}</p>
    {children && <div className="grid max-w-prose gap-3 text-base text-muted-foreground">{children}</div>}
  </div>;
}

export function Plegable({ titulo, children, abierto = false }: { titulo: ReactNode; children: ReactNode; abierto?: boolean }) {
  return <details className="plegable" open={abierto || undefined}><summary>{titulo}<ChevronDown aria-hidden="true" /></summary><div>{children}</div></details>;
}

/** Cuánto hay de lo esperado. Lo esperado nunca se suma a lo inscrito. */
export function Avance({ hay, esperados, etiqueta }: { hay: number; esperados: number | null; etiqueta: string }) {
  const parte = esperados ? Math.min(100, Math.round((hay / esperados) * 100)) : 0;
  return <div className="grid gap-2">
    {esperados ? <div role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={esperados} aria-valuenow={Math.min(hay, esperados)} aria-valuetext={`${hay} de ${esperados}`}
      className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: parte + '%' }} /></div> : null}
    <p className="text-base"><strong className="tabular-nums">{esperados ? `${hay} de ${esperados}` : hay}</strong> {etiqueta}</p>
  </div>;
}

export function Fila({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-sm text-muted-foreground">{titulo}</dt><dd className="text-base font-medium [overflow-wrap:anywhere]">{children || '—'}</dd></div>;
}

export function TarjetaTarea({ titulo, detalle, accion, alAbrir }: { titulo: string; detalle: string; accion: string; alAbrir: () => void }) {
  return <button type="button" onClick={alAbrir} className="opcion-tarjeta grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
    <span className="min-w-0"><span className="block text-base font-semibold">{titulo}</span><span className="block text-base text-muted-foreground">{detalle}</span></span>
    <span className="inline-flex items-center justify-center gap-1 font-semibold text-[hsl(var(--interactivo))]">{accion}<ChevronRight aria-hidden="true" className="size-4" /></span>
  </button>;
}
