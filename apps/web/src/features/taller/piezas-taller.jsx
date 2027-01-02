import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Minus, Plus } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { soloCantidad } from '@/shared/utils/numeros-escritos';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { accesoRetirado, CANTIDAD_MAXIMA } from './cliente-taller';

export const control = 'campo-base bg-card !text-base';
// * Botones de Taller: letra y altura mayores que las comunes. cn resuelve qué tamaño manda.
const boton = (className, opciones = {}) => cn(buttonVariants(opciones), className);
export const primario = boton('min-h-12 text-base');
export const secundario = boton('min-h-12 text-base', { variant: 'outline' });
export const peligroso = boton('min-h-12 text-base', { variant: 'destructive' });
export const enlace = boton('text-base sm:justify-self-start', { variant: 'link' });
// * El botón de una tarjeta va abajo y a todo el ancho en cualquier pantalla.
export const primarioTarjeta = boton('min-h-12 text-base sm:w-full');
export const secundarioTarjeta = boton('min-h-12 text-base sm:w-full', { variant: 'outline' });
const paso = boton('size-14 [&_svg]:size-6', { variant: 'outline', size: 'icon' });
export const etiqueta = 'grid gap-2 text-base font-semibold';

export const prendas = cantidad => cantidad === 1 ? '1 prenda' : `${cantidad} prendas`;
/** Termina en punto lo que alguien escribió, sin repetirlo. */
export const conPunto = texto => /[.!?]$/.test(texto) ? texto : texto + '.';
const etiquetasCampo = { color: 'Color', talla: 'Talla', medida_prenda: 'Medida de la prenda', bordado: 'Bordado', texto: 'Texto' };
export const nombreCampo = campo => etiquetasCampo[campo] || campo;
/** «Estolas azules» dentro de una frase: estolas azules. Una sigla se deja igual. */
export function enFrase(nombre) {
  return /^\p{Lu}\p{Ll}/u.test(nombre) ? nombre[0].toLocaleLowerCase('es-CO') + nombre.slice(1) : nombre;
}

export function textoEspecificacion(especificacion) {
  if (!especificacion) return '';
  return Object.entries(especificacion).filter(([, valor]) => valor).map(([clave, valor]) => `${nombreCampo(clave)}: ${valor}`).join(' · ');
}

export function ErrorCampo({ id, texto }) {
  if (!texto) return null;
  return <span id={id} role="alert" className="aparece flex items-start gap-2 text-base font-normal text-error"><AlertTriangle className="mt-1 size-4 shrink-0" aria-hidden="true" />{texto}</span>;
}

/** Una sola elección entre pocas. Cada opción dice en una frase qué significa: [valor, nombre, explicación]. */
export function OpcionesClaras({ id, nombre, titulo, opciones, valor, alCambiar, error, className = 'lg:grid-cols-3' }) {
  return <fieldset aria-describedby={error ? id + '-error' : undefined}><legend className="mb-3 text-base font-semibold">{titulo}</legend>
    <div className={cn('grid gap-3', className)}>{opciones.map(([opcion, texto, explica]) => <label key={opcion} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border p-3 text-base transition duration-150 hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-muted">
      <input type="radio" name={nombre} value={opcion} checked={valor === opcion} className="mt-0.5 size-6 shrink-0 accent-primary" onChange={() => alCambiar(opcion)} />
      <span className="min-w-0"><strong className="block">{texto}</strong><span className="block text-muted-foreground">{explica}</span></span>
    </label>)}</div>
    {error && <div className="mt-2"><ErrorCampo id={id + '-error'} texto={error} /></div>}
  </fieldset>;
}

/** Contenido que se abre y se pliega con el elemento nativo: funciona con teclado y sin JavaScript. */
export function Plegable({ titulo, children, abierto = false, id, paso }) {
  // * Lo plegado consulta solo cuando se abre por primera vez.
  const [visto, ver] = useState(abierto);
  return <details id={id} data-paso={paso} className="plegable" open={abierto} onToggle={evento => { if (evento.currentTarget.open) ver(true); }}>
    <summary>{titulo}<ChevronDown aria-hidden="true" /></summary>
    <div>{typeof children === 'function' ? visto && children() : children}</div>
  </details>;
}

/** Marca junto al botón que se acaba de tocar. Qué se hizo, con qué prenda y para quién lo dice el aviso. */
export function Guardado({ escritura }) {
  if (!escritura.recibo || escritura.incierta) return null;
  return <p key={escritura.recibo.constancia ?? escritura.recibo.resumen} className="confirma flex items-start gap-2 rounded-lg bg-exito-suave p-3 font-semibold text-exito"><CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />Guardado</p>;
}

/**
 * Cantidad con botones grandes para sumar y restar. También se puede escribir. Con rapidas ofrece debajo 5, 10 y «Todas».
 * Vacío se ve vacío: la indicación nunca es una cifra, porque parecería ya escrita.
 */
export function Contador({ id, nombre, valor, alCambiar, maximo, cero = false, rapidas = false, error, ayuda, disabled = false }) {
  const numero = /^\d+$/.test(valor) ? Number(valor) : 0;
  const tope = maximo ?? CANTIDAD_MAXIMA;
  const poner = nuevo => alCambiar(nuevo <= 0 ? (cero ? '0' : '') : String(Math.min(nuevo, tope)));
  return <div className="grid content-start gap-2">
    <label className="text-base font-semibold" htmlFor={id}>{nombre}</label>
    <div className="flex items-center gap-3">
      <button type="button" className={paso} aria-label="Quitar una" disabled={disabled || (numero <= 0 && !(cero && valor === ''))} onClick={() => poner(numero - 1)}><Minus aria-hidden="true" /></button>
      <input id={id} inputMode="numeric" autoComplete="off" placeholder="Vacío" disabled={disabled} className={control + ' !min-h-14 max-w-36 flex-1 px-2 text-center !text-2xl font-bold tabular-nums placeholder:text-base placeholder:font-normal'} value={valor}
        onChange={evento => alCambiar(soloCantidad(evento.target.value))} aria-invalid={Boolean(error)} aria-describedby={id + '-ayuda'} />
      <button type="button" className={paso} aria-label="Sumar una" disabled={disabled || numero >= tope} onClick={() => poner(numero + 1)}><Plus aria-hidden="true" /></button>
    </div>
    {rapidas && maximo > 1 && <div className="flex flex-wrap gap-2">
      {[5, 10].filter(una => una < maximo).map(una => <button key={una} type="button" disabled={disabled} className={boton('min-h-12 !w-auto min-w-14 text-base', { variant: 'outline' })} onClick={() => poner(una)}>{una}</button>)}
      <button type="button" disabled={disabled} className={boton('min-h-12 !w-auto text-base', { variant: 'outline' })} onClick={() => poner(maximo)}>Todas ({maximo})</button></div>}
    <span id={id + '-ayuda'} className="empty:hidden">{error ? <ErrorCampo texto={error} /> : ayuda && <span className="text-base text-muted-foreground">{ayuda}</span>}</span>
  </div>;
}

/** Ventana de una operación. No se cierra mientras se guarda. El foco queda en el título o, si algo sale de la cuenta, en «Cancelar». */
export function Ventana({ titulo, descripcion, quieta = false, cerrar, children }) {
  return <Dialog open onOpenChange={abierta => { if (!abierta && !quieta) cerrar(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-auto rounded-lg p-4 text-base [overflow-wrap:anywhere] sm:p-6"
      onOpenAutoFocus={evento => { evento.preventDefault(); (evento.currentTarget.querySelector('[data-foco]') ?? evento.currentTarget).focus(); }}>
      <DialogHeader className="text-left"><DialogTitle className="pe-10 text-xl leading-snug">{titulo}</DialogTitle><DialogDescription className="text-base text-foreground">{descripcion}</DialogDescription></DialogHeader>
      {children}
    </DialogContent>
  </Dialog>;
}

export function AvisoConsulta({ consulta, noExiste = 'Esto ya no existe o no tienes permiso para verlo.' }) {
  const conexion = useEstadoConexion();
  const marco = 'rounded-lg border px-4 py-3 text-base ';
  if (!conexion.red) {
    return <p role="status" className={marco + 'border-aviso bg-aviso-suave'}>{consulta.data?.generado_en
      ? `Sin conexión. Lo que ves es de ${fechaColombiana(consulta.data.generado_en)} y puede haber cambiado.` : 'Sin conexión. Cuando vuelva la red se mostrará aquí.'}</p>;
  }
  if (consulta.isError) {
    const estado = consulta.error instanceof ErrorSesion ? consulta.error.estado : null;
    if (accesoRetirado(consulta.error)) return <p role="alert" className={marco + 'border-error'}>{estado === 404 ? noExiste : 'Tu sesión terminó. Vuelve a ingresar.'}</p>;
    if (estado === 429) return <p role="status" className={marco + 'border-aviso bg-aviso-suave'}>Hubo muchas consultas seguidas. Espera un momento: se vuelve a consultar solo.</p>;
    if (consulta.data) return <p role="status" className={marco + 'border-aviso bg-aviso-suave'}>No se pudo consultar de nuevo. Lo que ves puede haber cambiado.</p>;
    return <div role="alert" className={marco + 'grid gap-3 border-error'}>
      <p>No se pudo consultar. Revisa la conexión y vuelve a intentar.</p>
      <button type="button" className={secundario + ' sm:justify-self-start'} onClick={() => void consulta.refetch()}>Intentar de nuevo</button>
    </div>;
  }
  if (consulta.isPending) return <p role="status">Consultando…</p>;
  return null;
}

/** Avance de un trabajo. La barra crece con suavidad cuando se registra algo. */
export function Barra({ listas, total }) {
  const porcentaje = total > 0 ? Math.round((listas / total) * 100) : 0;
  const [ancho, fijarAncho] = useState(porcentaje);
  useEffect(() => { fijarAncho(porcentaje); }, [porcentaje]);
  return <div className="h-4 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${listas} de ${total} terminadas`}>
    <div className="h-full rounded-full bg-exito transition-[width] duration-500 ease-out" style={{ width: `${ancho}%` }} />
  </div>;
}
