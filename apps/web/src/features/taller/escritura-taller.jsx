import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { cerrarEnvio, intencionNueva, operarTaller, prepararEnvio } from './cliente-taller';
import { guardarPendiente, leerPendiente, listarPendientes, partesDeLlave, quitarPendiente } from './pendientes-taller';
import { enlace, secundario } from './piezas-taller';

// * Memoria de la pestaña, por cuenta y destino. Es la única fuente de la intención incierta: el formulario
// * no guarda una copia propia. Lo incierto se guarda además en el navegador para sobrevivir a una recarga.
const memoria = new Map();
const oyentes = new Set();
const enCurso = new Set();
const montadas = new Map();
const hidratadas = new Set();
const renovando = new Map();
const TOPE_RENOVAR = 5000;
const textoRecargado = 'Se envió, pero no se sabe si quedó guardado. Toca «Comprobar resultado» antes de anotar otra vez.';
const textoSinAlmacen = 'Este navegador no permitió guardar la operación antes de enviarla, así que no se envió. Libera espacio o permite el almacenamiento y vuelve a intentar. Lo que escribiste sigue en el formulario.';
const textoSinConexion = 'No se registró: no hay conexión y no se envió nada. Lo que escribiste sigue en el formulario; envíalo tú cuando vuelva la red.';
const textoSinReenvio = 'Sin conexión: no se reenvió nada. La operación anterior sigue por comprobar; hazlo cuando vuelva la red.';

// ---------------------------------------------------------------- Confirmación única

let cuentaVisible = null;
let confirmacion = null;
// * En el celular el aviso ocupa su propio lugar en la página. Flotando taparía los botones y los campos.
let avisoEnPagina = null;
const oyentesAviso = new Set();
const ANCHO_CELULAR = '(max-width: 921px)';

function fijarAvisoEnPagina(aviso) {
  avisoEnPagina = aviso;
  oyentesAviso.forEach(oir => oir());
}

/** Retira la confirmación a la vista: al cambiar de artículo, ceremonia, sección o cuenta no se arrastra. */
export function cerrarConfirmacion() {
  if (confirmacion !== null) avisar.quitar(confirmacion);
  confirmacion = null;
  if (avisoEnPagina) fijarAvisoEnPagina(null);
}

/** Solo la cuenta que está en pantalla recibe confirmaciones. */
export function useConfirmacionesDe(actorId) {
  useEffect(() => {
    cuentaVisible = String(actorId);
    return () => { cuentaVisible = null; cerrarConfirmacion(); };
  }, [actorId]);
}

// * Sale fuera del formulario: sobrevive aunque el registro lo haga desaparecer. Nunca hay dos a la vez.
function mostrarAviso(id, tono, titulo, detalle, duracion) {
  cerrarConfirmacion();
  confirmacion = id;
  if (window.matchMedia(ANCHO_CELULAR).matches) fijarAvisoEnPagina({ id, tono, titulo, detalle });
  else avisar[tono === 'exito' ? 'exito' : 'peligro'](titulo, detalle || undefined, { id, ...(duracion ? { duration: duracion } : {}) });
}

// * Dice qué se hizo, con qué prenda, cuántas y para quién. El comprobante se consulta en el Historial.
function anunciar(clave, entrada, recibo) {
  if (clave.split(':')[0] !== cuentaVisible) return;
  // * Una pendiente guardada por una versión anterior no trae título: habla el resumen del servidor.
  const detalle = entrada.titulo ? entrada.detalle : recibo.resumen;
  mostrarAviso('taller-' + entrada.intencion, 'exito', entrada.titulo || entrada.descripcion || 'Guardado',
    [recibo.recuperada && 'Ya estaba guardado: no se anotó dos veces.', detalle].filter(Boolean).join(' '), recibo.recuperada ? 10000 : 0);
}

// * Un rechazo se lee dentro del formulario. Si la actualización lo retira de la pantalla, se avisa fuera.
function avisarRechazo(clave, error, descripcion) {
  if (montadas.has(clave) || memoria.get(clave)?.incierta || clave.split(':')[0] !== cuentaVisible) return;
  mostrarAviso('taller-rechazo-' + clave, 'error', 'No se guardó',
    [descripcion, Object.values(error.mensajes ?? {})[0] ?? mensajeEscritura(error)].filter(Boolean).join(': '), 10000);
}

/**
 * El aviso en el celular: una franja pegada a la cabecera que empuja la pantalla en vez de cubrirla. Se queda a la
 * vista al desplazarse y no se cierra sola: al quitarse movería los botones justo cuando se van a tocar.
 */
export function AvisoEnPagina() {
  const [, refrescar] = useState(0);
  const marco = useRef(null);
  useEffect(() => {
    const oir = () => refrescar(valor => valor + 1);
    oyentesAviso.add(oir);
    return () => { oyentesAviso.delete(oir); };
  }, []);
  // ! El navegador compensa por su cuenta lo que aparece más arriba. Aquí lo impediría: la franja taparía lo que se veía.
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    raiz.style.overflowAnchor = 'none';
    return () => { raiz.style.overflowAnchor = ''; };
  }, []);
  const aviso = avisoEnPagina;
  const id = aviso?.id;
  useLayoutEffect(() => {
    if (!id || !marco.current) return undefined;
    const raiz = document.documentElement;
    const cabecera = document.querySelector('.panel-cabecera')?.getBoundingClientRect().height ?? 0;
    marco.current.style.top = cabecera + 'px';
    // * Lo que se lleve a la vista mientras tanto queda debajo del aviso, no detrás.
    raiz.style.scrollPaddingTop = marco.current.offsetHeight + 'px';
    return () => { raiz.style.scrollPaddingTop = ''; };
  }, [id]);
  const exito = aviso?.tono === 'exito';
  const Icono = exito ? CheckCircle2 : AlertTriangle;
  return <div role="status" aria-label="Avisos" ref={marco} data-aviso-taller={aviso ? '' : undefined} className={aviso ? 'sticky z-10 -mx-4 !-mt-4 mb-8 sm:-mx-6 sm:!-mt-6 sm:mb-10' : 'sr-only'}>
    {aviso && <div key={id} className={'flex items-start gap-2 border-b-2 py-1 pl-4 pr-2 text-base sm:pl-6 ' + (exito ? 'border-exito bg-exito-suave' : 'border-error bg-error-suave')}>
      <Icono className={'mt-2.5 size-5 shrink-0 ' + (exito ? 'text-exito' : 'text-error')} aria-hidden="true" />
      <div className="min-w-0 flex-1 py-2 [overflow-wrap:anywhere]"><p className="font-semibold">{aviso.titulo}</p>{aviso.detalle && <p>{aviso.detalle}</p>}</div>
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-muted" aria-label="Cerrar aviso" onClick={cerrarConfirmacion}><X className="size-5" aria-hidden="true" /></button>
    </div>}
  </div>;
}

/** Operaciones de la cuenta que siguen sin resultado, también las guardadas por otra ventana. */
export function contarPendientes(actorId) {
  return listarPendientes(actorId + ':').length;
}

/** Une las partes de un resumen legible de la operación. */
export function resumirContexto(...partes) {
  return partes.filter(Boolean).join(' · ');
}

const restaurada = guardada => ({
  ruta: guardada.ruta, intencion: guardada.intencion, cuerpo: guardada.cuerpo, descripcion: guardada.descripcion,
  contexto: guardada.contexto, titulo: guardada.titulo, detalle: guardada.detalle, creada: guardada.creada, incierta: true, aviso: textoRecargado, recibo: null,
});

/** Trae a la memoria la pendiente guardada de un formulario, si la memoria no tiene ya una incierta. */
function adoptar(clave) {
  if (enCurso.has(clave) || memoria.get(clave)?.incierta) return memoria.get(clave);
  const guardada = leerPendiente(clave);
  if (guardada) memoria.set(clave, restaurada(guardada));
  return memoria.get(clave);
}

/** Recupera una sola vez las pendientes de la cuenta que ingresó. Las de otras cuentas no se leen. */
function hidratar(actorId) {
  const cuenta = String(actorId);
  if (hidratadas.has(cuenta)) return;
  hidratadas.add(cuenta);
  for (const guardada of listarPendientes(cuenta + ':')) {
    if (!memoria.has(guardada.clave)) memoria.set(guardada.clave, restaurada(guardada));
  }
}

function difundir() {
  const pendiente = [...memoria.values()].some(entrada => entrada?.incierta);
  if (pendiente) document.body.dataset.recuperacion = 'pendiente';
  else delete document.body.dataset.recuperacion;
  oyentes.forEach(oir => oir());
}

/**
 * Trae los datos nuevos después de guardar. Hasta que llegan, ningún formulario de la cuenta envía:
 * llevaría la revisión anterior y el servidor lo rechazaría como si otra persona hubiera cambiado el trabajo.
 */
async function renovar(cliente, actorId) {
  const cuenta = String(actorId);
  renovando.set(cuenta, (renovando.get(cuenta) ?? 0) + 1);
  difundir();
  let reloj;
  // * Con una red muy lenta no se deja el formulario bloqueado: pasado el tope, decide el servidor.
  const tope = new Promise(listo => { reloj = setTimeout(listo, TOPE_RENOVAR); });
  try {
    await Promise.race([cliente.invalidateQueries({ queryKey: ['taller', actorId] }), tope]);
  } finally {
    clearTimeout(reloj);
    renovando.set(cuenta, renovando.get(cuenta) - 1);
    difundir();
  }
}

function publicar(clave, valor) {
  if (valor === null) memoria.delete(clave);
  else memoria.set(clave, valor);
  difundir();
}

// * Otra ventana de la misma cuenta guardó o resolvió una pendiente.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', evento => {
    const partes = partesDeLlave(evento.key);
    if (!partes || !hidratadas.has(partes.clave.split(':')[0]) || enCurso.has(partes.clave)) return;
    const actual = memoria.get(partes.clave);
    if (evento.newValue === null && actual?.incierta && actual.intencion === partes.intencion) memoria.delete(partes.clave);
    adoptar(partes.clave);
    difundir();
  });
}

function useMemoria(actorId) {
  hidratar(actorId);
  const [, refrescar] = useState(0);
  useEffect(() => { difundir(); }, [actorId]);
  useEffect(() => {
    const oir = () => refrescar(valor => valor + 1);
    oyentes.add(oir);
    return () => { oyentes.delete(oir); };
  }, []);
}

const textoMarcados = 'Revisa los datos marcados.';
const textoIncierto = 'No se sabe si quedó guardado.';

export function mensajeEscritura(error) {
  if (!(error instanceof ErrorSesion)) return 'No se pudo registrar.';
  if ([401, 419].includes(error.estado)) return 'Tu sesión terminó. ' + textoIncierto;
  if ([403, 404].includes(error.estado)) return 'Puede que tu autorización haya cambiado. ' + textoIncierto;
  if (error.estado === 0 || error.estado >= 500) return 'Sin respuesta del servidor. ' + textoIncierto + ' Toca «Comprobar resultado» antes de anotar otra vez.';
  if (error.estado === 429) {
    const espera = error.espera ? ` Espera ${error.espera} segundos y vuelve a intentar.` : ' Espera un momento y vuelve a intentar.';
    return 'Se hicieron muchos registros seguidos y este no se guardó.' + espera + ' Lo que escribiste sigue en el formulario.';
  }
  if (error.estado === 422 && Object.keys(error.mensajes ?? {}).length) return textoMarcados;
  return error.aviso || 'No se pudo registrar. Revisa los datos y vuelve a intentar.';
}

/** Guarda el resultado confirmado y borra la pendiente del navegador. */
function resolver(clave, entrada, recibo) {
  quitarPendiente(clave, entrada.intencion);
  publicar(clave, { incierta: false, aviso: '', recibo, intencion: entrada.intencion, descripcion: entrada.descripcion });
  anunciar(clave, entrada, recibo);
}

async function enviarGuardada(clave, entrada, reintento) {
  // ! Sin red no se intenta nada: una intención incierta se conserva tal como estaba.
  if (!navigator.onLine) {
    publicar(clave, { ...entrada, incierta: true, aviso: textoSinReenvio });
    throw new ErrorSesion(0);
  }
  enCurso.add(clave);
  difundir();
  try {
    const resultado = await operarTaller(entrada.ruta, entrada.cuerpo);
    resolver(clave, entrada, resultado);
    return resultado;
  } catch (error) {
    // * Un error que no es del cliente de sesión llega sin estado: se trata como falta de respuesta.
    const conocido = error instanceof ErrorSesion ? error : new ErrorSesion(0);
    if (cerrarEnvio(error, reintento)) {
      publicar(clave, { ...entrada, incierta: true, aviso: mensajeEscritura(conocido) });
    } else {
      quitarPendiente(clave, entrada.intencion);
      publicar(clave, { incierta: false, aviso: mensajeEscritura(conocido), recibo: null, descripcion: entrada.descripcion, campos: conocido.mensajes });
    }
    throw error;
  } finally {
    enCurso.delete(clave);
    difundir();
  }
}

/** Pregunta si la intención guardada quedó anotada. No vuelve a enviar nada. */
async function comprobarGuardada(clave) {
  const entrada = memoria.get(clave);
  if (!entrada?.intencion || enCurso.has(clave)) return;
  enCurso.add(clave);
  difundir();
  try {
    const respuesta = await solicitar('/api/taller/operaciones/' + entrada.intencion, AbortSignal.timeout(15000));
    resolver(clave, entrada, await respuesta.json());
  } catch (error) {
    const ausente = error instanceof ErrorSesion && error.estado === 404;
    const sesion = error instanceof ErrorSesion && [401, 403, 419].includes(error.estado);
    publicar(clave, { ...entrada, aviso: ausente
      ? 'No aparece guardado. Si todavía lo necesitas, toca «Volver a enviar la misma operación»: no se anotará dos veces.'
      : sesion ? 'Tu sesión o tu autorización ya no permiten comprobarlo. Vuelve a ingresar con la misma cuenta.'
        : 'Todavía no se pudo comprobar el resultado. Revisa la conexión.' });
  } finally {
    enCurso.delete(clave);
    difundir();
  }
}

function descartarGuardada(clave) {
  const entrada = memoria.get(clave);
  if (entrada?.intencion) quitarPendiente(clave, entrada.intencion);
  publicar(clave, null);
}

/**
 * Escritura de Taller con una intención por operación.
 * Mientras el resultado sea incierto solo se admite repetir la misma ruta y el mismo contenido.
 */
export function useEscritura(actorId, ambito, nombre, descripcion) {
  const cliente = useQueryClient();
  const clave = actorId + ':' + ambito + ':' + nombre;
  const nueva = useRef(intencionNueva());
  useMemoria(actorId);
  const refrescar = () => renovar(cliente, actorId);
  const enviar = useMutation({
    retry: false,
    // ! Sin esto, la librería deja la escritura en pausa y la envía sola al volver la red.
    networkMode: 'always',
    mutationFn: async ({ ruta, cuerpo, contexto = '', titulo = '', detalle = '' }) => {
      if (enCurso.has(clave)) throw new ErrorSesion(409, undefined, [], 'Esa solicitud ya se está enviando.');
      const previa = adoptar(clave);
      // ! Una intención ya resuelta (registrada, comprobada o descartada) nunca se usa para otra operación.
      if (previa?.intencion === nueva.current && !previa.incierta) nueva.current = intencionNueva();
      const preparado = prepararEnvio(nueva.current, previa, ruta, cuerpo);
      if (preparado.bloqueada) {
        // ! No se marca como ocupada: el formulario sigue disponible para repetir o comprobar.
        const texto = 'Hay una operación anterior por comprobar. Toca «Comprobar resultado» antes de anotar otra cosa.';
        publicar(clave, { ...previa, aviso: texto });
        throw new ErrorSesion(409, undefined, [], texto);
      }
      const reintento = Boolean(previa?.incierta);
      const entrada = {
        ruta, intencion: preparado.intencion, cuerpo: preparado.cuerpo, incierta: true, aviso: '', recibo: null, descripcion,
        // * Al repetir se conserva lo que decía la operación original, no lo que haya ahora en el formulario.
        contexto: reintento ? previa.contexto : contexto, titulo: reintento ? previa.titulo : titulo, detalle: reintento ? previa.detalle : detalle, creada: reintento ? previa.creada : Date.now(),
      };
      // ! Sin red no se guarda ni se encola nada: lo escrito queda en el formulario y la persona decide cuándo enviar.
      if (!navigator.onLine) {
        const texto = reintento ? textoSinReenvio : textoSinConexion;
        publicar(clave, reintento ? { ...previa, aviso: texto } : { incierta: false, aviso: texto, recibo: null, descripcion });
        throw new ErrorSesion(409, undefined, [], texto);
      }
      // ! Se guarda antes de enviar. Sin esa copia, una recarga podría registrar dos veces: no se envía.
      if (!guardarPendiente(clave, entrada) && !reintento) {
        publicar(clave, { incierta: false, aviso: textoSinAlmacen, recibo: null, descripcion });
        throw new ErrorSesion(409, undefined, [], textoSinAlmacen);
      }
      publicar(clave, entrada);
      try {
        return await enviarGuardada(clave, entrada, reintento);
      } finally {
        const final = memoria.get(clave);
        if (!final?.incierta) nueva.current = intencionNueva();
      }
    },
    onSettled: (_, error) => {
      void refrescar().then(() => { if (error) setTimeout(() => avisarRechazo(clave, error, descripcion), 200); });
    },
  });
  const entrada = memoria.get(clave) ?? null;
  return {
    clave,
    enviar,
    ocupada: enviar.isPending || enCurso.has(clave) || (renovando.get(String(actorId)) ?? 0) > 0,
    aviso: entrada?.aviso || (enviar.error && !entrada?.incierta && !entrada?.recibo ? mensajeEscritura(enviar.error) : ''),
    campos: entrada?.campos ?? {},
    recibo: entrada?.recibo ?? null,
    // * Mientras se envía no se ofrece comprobar ni repetir: todavía puede llegar la respuesta.
    incierta: Boolean(entrada?.incierta) && !enCurso.has(clave),
    comprobar: async () => {
      await comprobarGuardada(clave);
      if (!memoria.get(clave)?.incierta) nueva.current = intencionNueva();
      await refrescar();
    },
    repetir: async () => {
      const previa = memoria.get(clave);
      if (!previa?.incierta || enCurso.has(clave)) return;
      try { await enviarGuardada(clave, previa, true); } catch { /* El aviso queda en la memoria. */ }
      if (!memoria.get(clave)?.incierta) nueva.current = intencionNueva();
      await refrescar();
    },
    descartar: () => { descartarGuardada(clave); nueva.current = intencionNueva(); },
    // * Al corregir un dato se retiran la confirmación anterior y los errores que devolvió el servidor.
    olvidar: () => { const actual = memoria.get(clave); if (actual && !actual.incierta && (actual.recibo || Object.keys(actual.campos ?? {}).length)) { publicar(clave, null); enviar.reset(); } },
    limpiar: () => { if (!memoria.get(clave)?.incierta) publicar(clave, null); enviar.reset(); },
  };
}

/** Lo suficiente para reconocer la operación antes de decidir qué hacer con ella. */
function ResumenPendiente({ entrada }) {
  return <div className="text-base">
    <p className="font-semibold">{entrada.descripcion || 'Operación de Taller'}</p>
    {entrada.contexto && <p className="break-words">{entrada.contexto}</p>}
    {entrada.creada > 0 && <p className="text-muted-foreground">Enviada: {fechaColombiana(new Date(entrada.creada).toISOString())}</p>}
  </div>;
}

function AccionesInciertas({ ocupada, repetir, comprobar, descartar }) {
  const [confirmar, fijarConfirmar] = useState(false);
  return <div className="acciones">
    <button type="button" className={secundario + ' !h-auto max-sm:w-full'} disabled={ocupada} onClick={() => void comprobar()}>Comprobar resultado</button>
    <button type="button" className={secundario + ' !h-auto max-sm:w-full'} disabled={ocupada} onClick={() => void repetir()}>Volver a enviar la misma operación</button>
    <button type="button" className={enlace} disabled={ocupada} onClick={() => fijarConfirmar(true)}>Dejar de comprobar</button>
    <ConfirmacionAccion amplia abierta={confirmar} cambiar={fijarConfirmar} titulo="Dejar de comprobar" accion="Dejar de comprobar"
      descripcion="Esto no deshace nada. Si la operación quedó registrada, aparece en el historial. Revisa el historial antes de registrar otra vez."
      confirmar={() => { fijarConfirmar(false); descartar(); }} />
  </div>;
}

/**
 * Fallo o recuperación de un formulario montado. La confirmación de éxito sale aparte.
 * marcados son los datos que el formulario señala por su cuenta: el motivo de cualquier otro se lee aquí.
 */
export function Recuperacion({ escritura, marcados = [] }) {
  const marco = useRef(null);
  const primera = useRef(true);
  const { clave, incierta } = escritura;
  // * Solo cuenta como «en pantalla» el formulario que muestra su recuperación.
  useEffect(() => {
    montadas.set(clave, (montadas.get(clave) ?? 0) + 1);
    difundir();
    return () => {
      const resto = (montadas.get(clave) ?? 1) - 1;
      if (resto > 0) montadas.set(clave, resto);
      else montadas.delete(clave);
      // * El aviso global vuelve a mostrar la operación incierta si su formulario desaparece.
      // * Un aviso ya resuelto no reaparece al volver: se confundiría con la siguiente operación.
      queueMicrotask(() => {
        if (!montadas.has(clave) && !enCurso.has(clave) && !memoria.get(clave)?.incierta) memoria.delete(clave);
        difundir();
      });
    };
  }, [clave]);
  // * Una operación por comprobar no puede quedar escondida dentro de una sección plegada.
  useEffect(() => {
    const seccion = incierta ? marco.current?.closest('details') : null;
    if (seccion) seccion.open = true;
  }, [incierta]);
  // * En celular el motivo podía quedar bajo el borde de la pantalla. No se mueve nada al abrir la página.
  useEffect(() => {
    const inicial = primera.current;
    primera.current = false;
    if (!inicial && (incierta || (escritura.aviso && escritura.aviso !== textoMarcados))) marco.current?.scrollIntoView({ block: 'nearest' });
  }, [escritura.aviso, incierta]);
  if (!escritura.aviso && !escritura.incierta) return null;
  const sueltos = escritura.aviso === textoMarcados ? Object.entries(escritura.campos).filter(([campo]) => !marcados.includes(campo)).map(([, motivo]) => motivo) : [];
  const texto = sueltos.length === 0 ? escritura.aviso
    : [sueltos.length < Object.keys(escritura.campos).length && textoMarcados, ...new Set(sueltos)].filter(Boolean).join(' ');
  return <div ref={marco} className="grid scroll-mb-6 gap-2">
    {escritura.aviso && <p role="alert" className="flex items-start gap-2 text-base"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{texto}</p>}
    {escritura.incierta && memoria.get(clave) && <ResumenPendiente entrada={memoria.get(clave)} />}
    {escritura.incierta && <AccionesInciertas ocupada={escritura.ocupada} repetir={escritura.repetir} comprobar={escritura.comprobar} descartar={escritura.descartar} />}
  </div>;
}

/** Operaciones inciertas de la cuenta cuyo formulario ya no está en pantalla. */
export function PendientesDeComprobar({ actorId }) {
  const cliente = useQueryClient();
  useMemoria(actorId);
  const prefijo = actorId + ':';
  const huerfanas = [...memoria.entries()].filter(([clave, entrada]) => clave.startsWith(prefijo) && entrada?.incierta && !montadas.has(clave) && !enCurso.has(clave));
  if (!huerfanas.length) return null;
  const refrescar = () => renovar(cliente, actorId);
  return <section aria-label="Operaciones por comprobar" className="grid gap-3 rounded-xl border border-aviso bg-aviso-suave p-4">
    <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-5 shrink-0" aria-hidden="true" />{huerfanas.length === 1 ? 'Hay una operación por comprobar' : `Hay ${huerfanas.length} operaciones por comprobar`}</h2>
    {huerfanas.map(([clave, entrada]) => <div key={clave} className="grid gap-2 rounded-lg border bg-card p-3">
      <ResumenPendiente entrada={entrada} />
      {entrada.aviso && <p className="text-base">{entrada.aviso}</p>}
      <AccionesInciertas ocupada={enCurso.has(clave)}
        comprobar={async () => { await comprobarGuardada(clave); await refrescar(); }}
        repetir={async () => { try { await enviarGuardada(clave, memoria.get(clave), true); } catch { /* Queda en la memoria. */ } await refrescar(); }}
        descartar={() => descartarGuardada(clave)} />
    </div>)}
  </section>;
}
