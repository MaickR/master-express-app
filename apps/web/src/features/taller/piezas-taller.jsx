import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, CircleDashed, Minus, PackageOpen, Plus, Scissors, Shirt } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { Metrica } from '@/shared/components/metrica';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { soloCantidad } from '@/shared/utils/numeros-escritos';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';
import { accesoRetirado, CANTIDAD_MAXIMA } from './cliente-taller';

export const control = 'campo-base bg-card !text-base';
// * Botones de Taller: letra y altura mayores que las comunes. cn resuelve qué tamaño manda.
const boton = (className, opciones = {}) => cn(buttonVariants(opciones), className);
export const primario = boton('min-h-12 text-base');
export const secundario = boton('min-h-12 text-base', { variant: 'outline' });
export const enlace = boton('text-base sm:justify-self-start', { variant: 'link' });
// * El botón de una tarjeta va abajo y a todo el ancho en cualquier pantalla.
export const primarioTarjeta = boton('min-h-12 text-base sm:w-full');
export const secundarioTarjeta = boton('min-h-12 text-base sm:w-full', { variant: 'outline' });
const paso = boton('size-14 [&_svg]:size-6', { variant: 'outline', size: 'icon' });
export const etiqueta = 'grid gap-2 text-base font-semibold';

export const prendas = cantidad => cantidad === 1 ? '1 prenda' : `${cantidad} prendas`;
/** «Se prestaron 3 prendas de toga negra»: el título de un aviso, con la acción en singular y en plural. */
export const seHizo = (cantidad, una, varias, nombre) => `${cantidad === 1 ? una : varias} ${prendas(cantidad)} de ${enFrase(nombre)}`;
/** Termina en punto lo que alguien escribió, sin repetirlo. */
export const conPunto = texto => /[.!?]$/.test(texto) ? texto : texto + '.';
export const avance = ({ listas, confirmadas }) => `${listas} de ${confirmadas ?? 0} ${confirmadas === 1 ? 'terminada' : 'terminadas'}`;

export function nombreArticulo(trabajo) {
  return [trabajo.articulo, trabajo.variante].filter(Boolean).join(' ') || trabajo.finalidad;
}

const etiquetasCampo = { color: 'Color', talla: 'Talla', medida_prenda: 'Medida de la prenda', bordado: 'Bordado', texto: 'Texto' };
export const nombreCampo = campo => etiquetasCampo[campo] || campo;
const indicacionesCampo = { color: 'Escribe el color', talla: 'Escribe la talla', medida_prenda: 'Escribe la medida', bordado: 'Escribe qué se borda', texto: 'Escribe el texto' };

/** «Estolas azules» dentro de una frase: estolas azules. Una sigla se deja igual. */
export function enFrase(nombre) {
  return /^\p{Lu}\p{Ll}/u.test(nombre) ? nombre[0].toLocaleLowerCase('es-CO') + nombre.slice(1) : nombre;
}

// * Lo que se fabrica se hace. Lo que ya viene hecho solo se alista.
export const seHace = trabajo => ['elaborado', 'personalizado'].includes(trabajo.modalidad);
export function accionDe(trabajo) {
  const pendiente = trabajo.situacion === 'vigente' && trabajo.saldos.pendientes > 0;
  return `${!pendiente ? 'Ver' : seHace(trabajo) ? 'Hacer' : 'Alistar'} ${enFrase(nombreArticulo(trabajo))}`;
}

export function textoEspecificacion(especificacion) {
  if (!especificacion) return '';
  return Object.entries(especificacion).filter(([, valor]) => valor).map(([clave, valor]) => `${nombreCampo(clave)}: ${valor}`).join(' · ');
}

export function CamposEspecificacion({ campos, valor, alCambiar, prefijo = '' }) {
  if (!campos?.length) return null;
  return <fieldset className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"><legend className="mb-3 text-base font-semibold">Cómo es la prenda</legend>
    {campos.map(campo => <label key={campo} className={etiqueta} htmlFor={prefijo + 'campo-' + campo}>{nombreCampo(campo)}
      <input id={prefijo + 'campo-' + campo} placeholder={indicacionesCampo[campo]} className={control} value={valor[campo] || ''} autoComplete="off" onChange={evento => alCambiar({ ...valor, [campo]: evento.target.value })} />
    </label>)}
  </fieldset>;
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
 * Cantidad con botones grandes para sumar y restar. También se puede escribir. Sin máximo conocido no ofrece «Todas».
 * Vacío se ve vacío: la indicación nunca es una cifra, porque parecería ya escrita.
 */
export function Contador({ id, nombre, valor, alCambiar, maximo, cero = false, error, ayuda }) {
  const numero = /^\d+$/.test(valor) ? Number(valor) : 0;
  const tope = maximo ?? CANTIDAD_MAXIMA;
  const poner = nuevo => alCambiar(nuevo <= 0 ? (cero ? '0' : '') : String(Math.min(nuevo, tope)));
  return <div className="grid content-start gap-2">
    <label className="text-base font-semibold" htmlFor={id}>{nombre}</label>
    <div className="flex items-center gap-3">
      <button type="button" className={paso} aria-label="Quitar una" disabled={numero <= 0 && !(cero && valor === '')} onClick={() => poner(numero - 1)}><Minus aria-hidden="true" /></button>
      <input id={id} inputMode="numeric" autoComplete="off" placeholder="Vacío" className={control + ' !min-h-14 max-w-36 flex-1 px-2 text-center !text-2xl font-bold tabular-nums placeholder:text-base placeholder:font-normal'} value={valor}
        onChange={evento => alCambiar(soloCantidad(evento.target.value))} aria-invalid={Boolean(error)} aria-describedby={id + '-ayuda'} />
      <button type="button" className={paso} aria-label="Sumar una" disabled={numero >= tope} onClick={() => poner(numero + 1)}><Plus aria-hidden="true" /></button>
      {maximo > 1 && <button type="button" className={boton('min-h-14 w-auto px-2 text-base', { variant: 'link' })} onClick={() => poner(maximo)}>Todas ({maximo})</button>}
    </div>
    <span id={id + '-ayuda'}>{error ? <ErrorCampo texto={error} /> : <span className="text-base text-muted-foreground">{ayuda}</span>}</span>
  </div>;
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

// ---------------------------------------------------------------- Cifras de prendas

const cifras = [
  { id: 'total', nombre: 'Prendas en total', icono: Shirt },
  { id: 'por_hacer', nombre: 'Sin empezar', icono: CircleDashed },
  { id: 'en_elaboracion', nombre: 'Empezadas', icono: Scissors },
  { id: 'listas', nombre: 'Terminadas', icono: CheckCircle2 },
  { id: 'ya_hechas', nombre: 'Ya vienen hechas', icono: PackageOpen },
];
export const cifraValida = cifra => cifras.some(({ id }) => id === cifra) ? cifra : 'total';

/** Si un trabajo suma en la cifra elegida. Es la misma regla con la que se cuentan. */
export const enCifra = (trabajo, cifra) => trabajo.estado_necesidad === 'confirmado' && trabajo.modalidad !== 'consumible'
  && (cifra === 'total' || (cifra === 'ya_hechas' ? !seHace(trabajo) : trabajo.saldos[cifra] > 0));

/** Las prestadas y las que llegan hechas no tienen avance: se dice de dónde salen. */
export const comoSale = trabajo => `${trabajo.saldos.confirmadas === 1 ? 'Ya viene hecha: se' : 'Ya vienen hechas: se'} ${trabajo.se_presta ? (trabajo.saldos.confirmadas === 1 ? 'presta' : 'prestan') : trabajo.saldos.confirmadas === 1 ? 'entrega' : 'entregan'} desde la bodega.`;

function queCuenta(datos, cifra, ambito) {
  const origen = `Son de las ${datos.se_hacen} que se hacen en el Taller.`;
  return {
    total: `Todas las prendas que se necesitan ${ambito}. ${datos.se_hacen} se hacen en el Taller y ${datos.ya_hechas} ya vienen hechas, para prestar o entregar. No cuenta materiales como tela o hilo.`,
    por_hacer: `Prendas ${ambito} que nadie ha empezado a preparar. ${origen}`,
    en_elaboracion: `Prendas ${ambito} que ya se empezaron y todavía no están terminadas. ${origen}`,
    listas: `Prendas ${ambito} que ya están terminadas, también las que ya se entregaron. ${origen}`,
    ya_hechas: `Prendas ${ambito} que se prestan o llegan hechas. Salen de la bodega: no hay que empezarlas ni terminarlas.`,
  }[cifra];
}

/** Las cifras de prendas, iguales en Hoy, la ficha, Producción y Administración. Sin empezar + Empezadas + Terminadas + Ya vienen hechas = total. */
export function CifrasPrendas({ datos, actual, alElegir, ambito }) {
  const elegida = cifraValida(actual);
  return <section aria-label="Cuántas prendas" className="grid gap-3">
    <div className="grid grid-cols-2 gap-3 max-lg:[&>:first-child]:col-span-2 lg:grid-cols-5">
      {cifras.map(({ id, nombre, icono }) => <Metrica key={id} etiqueta={nombre} icono={icono} valor={datos?.[id]} sinDato="Consultando…"
        seleccionada={alElegir ? id === elegida : undefined} alAbrir={alElegir ? () => alElegir(id) : undefined} />)}
    </div>
    {datos && <p key={elegida} role="status" className="aparece text-base text-muted-foreground">{queCuenta(datos, elegida, ambito)}</p>}
  </section>;
}

/** La misma regla del servidor para la ficha: no cuenta material ni lo que no se ha decidido. */
export function sumarPrendas(trabajos) {
  const suma = { total: 0, por_hacer: 0, en_elaboracion: 0, listas: 0, se_hacen: 0, ya_hechas: 0 };
  for (const trabajo of trabajos) {
    if (trabajo.estado_necesidad !== 'confirmado' || trabajo.modalidad === 'consumible') continue;
    const total = trabajo.saldos.confirmadas ?? 0;
    suma.total += total;
    for (const estado of ['por_hacer', 'en_elaboracion', 'listas']) suma[estado] += trabajo.saldos[estado];
    suma[seHace(trabajo) ? 'se_hacen' : 'ya_hechas'] += total;
  }
  return suma;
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
