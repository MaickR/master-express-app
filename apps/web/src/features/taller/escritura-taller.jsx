import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { cerrarEnvio, intencionNueva, operarTaller, prepararEnvio } from './cliente-taller';

// * Memoria de la pestaña, por cuenta y destino. Sobrevive a desmontar el formulario, no a recargar.
// * Es la única fuente de la intención incierta: el formulario no guarda una copia propia.
const memoria = new Map();
const oyentes = new Set();
const enCurso = new Set();
const montadas = new Map();

function avisar() {
  const pendiente = [...memoria.values()].some(entrada => entrada?.incierta);
  if (pendiente) document.body.dataset.recuperacion = 'pendiente';
  else delete document.body.dataset.recuperacion;
  oyentes.forEach(oir => oir());
}

function publicar(clave, valor) {
  if (valor === null) memoria.delete(clave);
  else memoria.set(clave, valor);
  avisar();
}

function useMemoria() {
  const [, refrescar] = useState(0);
  useEffect(() => {
    const oir = () => refrescar(valor => valor + 1);
    oyentes.add(oir);
    return () => { oyentes.delete(oir); };
  }, []);
}

const textoIncierto = 'No se pudo confirmar el resultado. Eso no demuestra que la operación no se haya guardado.';

export function mensajeEscritura(error) {
  if (!(error instanceof ErrorSesion)) return 'No se pudo registrar.';
  if ([401, 419].includes(error.estado)) return 'Tu sesión terminó. ' + textoIncierto;
  if ([403, 404].includes(error.estado)) return 'Puede que tu autorización haya cambiado. ' + textoIncierto;
  if (error.estado === 0 || error.estado >= 500) return 'Sin respuesta del servidor. ' + textoIncierto + ' Comprueba el resultado antes de registrar otra vez.';
  if (error.estado === 429) {
    const espera = error.espera ? ` Espera ${error.espera} segundos y vuelve a intentar.` : ' Espera un momento y vuelve a intentar.';
    return 'Se hicieron muchos registros seguidos y este no se guardó.' + espera + ' Lo que escribiste sigue en el formulario.';
  }
  if (error.estado === 422 && Object.keys(error.mensajes ?? {}).length) return 'Revisa los datos marcados.';
  return error.aviso || 'No se pudo registrar. Revisa los datos y vuelve a intentar.';
}

async function enviarGuardada(clave, entrada) {
  enCurso.add(clave);
  avisar();
  try {
    const resultado = await operarTaller(entrada.ruta, entrada.cuerpo);
    publicar(clave, { incierta: false, aviso: '', recibo: resultado, intencion: entrada.intencion, descripcion: entrada.descripcion });
    return resultado;
  } catch (error) {
    publicar(clave, cerrarEnvio(error)
      ? { ...entrada, incierta: true, aviso: mensajeEscritura(error) }
      : { incierta: false, aviso: mensajeEscritura(error), recibo: null, descripcion: entrada.descripcion, campos: error instanceof ErrorSesion ? error.mensajes : {} });
    throw error;
  } finally {
    enCurso.delete(clave);
    avisar();
  }
}

/** Lee la constancia de la intención guardada. No vuelve a enviar nada. */
async function comprobarGuardada(clave) {
  const entrada = memoria.get(clave);
  if (!entrada?.intencion || enCurso.has(clave)) return;
  enCurso.add(clave);
  avisar();
  try {
    const respuesta = await solicitar('/api/taller/operaciones/' + entrada.intencion, AbortSignal.timeout(15000));
    const resultado = await respuesta.json();
    publicar(clave, { incierta: false, aviso: '', recibo: resultado, intencion: entrada.intencion, descripcion: entrada.descripcion });
  } catch (error) {
    const ausente = error instanceof ErrorSesion && error.estado === 404;
    const sesion = error instanceof ErrorSesion && [401, 403, 419].includes(error.estado);
    publicar(clave, { ...entrada, aviso: ausente
      ? 'No aparece una constancia de esa operación. Si sigues autorizado, repite la misma operación: no se registrará dos veces.'
      : sesion ? 'Tu sesión o tu autorización ya no permiten comprobarlo. Vuelve a ingresar con la misma cuenta.'
        : 'Todavía no se pudo comprobar el resultado. Revisa la conexión.' });
  } finally {
    enCurso.delete(clave);
    avisar();
  }
}

function descartarGuardada(clave) {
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
  useMemoria();
  useEffect(() => {
    montadas.set(clave, (montadas.get(clave) ?? 0) + 1);
    avisar();
    return () => {
      const resto = (montadas.get(clave) ?? 1) - 1;
      if (resto > 0) montadas.set(clave, resto);
      else montadas.delete(clave);
      // * El aviso global vuelve a mostrar la operación incierta si su formulario desaparece.
      queueMicrotask(avisar);
    };
  }, [clave]);
  const refrescar = () => cliente.invalidateQueries({ queryKey: ['taller', actorId] });
  const enviar = useMutation({
    retry: false,
    mutationFn: async ({ ruta, cuerpo }) => {
      if (enCurso.has(clave)) throw new ErrorSesion(409, undefined, [], 'Esa solicitud ya se está enviando.');
      const previa = memoria.get(clave);
      // ! Una intención ya resuelta (registrada, comprobada o descartada) nunca se usa para otra operación.
      if (previa?.intencion === nueva.current && !previa.incierta) nueva.current = intencionNueva();
      const preparado = prepararEnvio(nueva.current, previa, ruta, cuerpo);
      if (preparado.bloqueada) {
        // ! No se marca como ocupada: el formulario sigue disponible para repetir o comprobar.
        const texto = 'Hay una operación anterior por comprobar. Compruébala o vuelve a enviar esa misma operación antes de registrar otros datos.';
        publicar(clave, { ...previa, aviso: texto });
        throw new ErrorSesion(409, undefined, [], texto);
      }
      const entrada = { ruta, intencion: preparado.intencion, cuerpo: preparado.cuerpo, incierta: true, aviso: '', recibo: null, descripcion };
      publicar(clave, entrada);
      try {
        return await enviarGuardada(clave, entrada);
      } finally {
        const final = memoria.get(clave);
        if (!final?.incierta) nueva.current = intencionNueva();
      }
    },
    // * La consulta se renueva aparte: el formulario no queda en «Guardando…» mientras llega.
    onSettled: () => { void refrescar(); },
  });
  const entrada = memoria.get(clave) ?? null;
  return {
    enviar,
    ocupada: enviar.isPending || enCurso.has(clave),
    aviso: entrada?.aviso || (enviar.error && !entrada?.incierta ? mensajeEscritura(enviar.error) : ''),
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
      try { await enviarGuardada(clave, previa); } catch { /* El aviso queda en la memoria. */ }
      if (!memoria.get(clave)?.incierta) nueva.current = intencionNueva();
      await refrescar();
    },
    descartar: () => { descartarGuardada(clave); nueva.current = intencionNueva(); },
    limpiar: () => { if (!memoria.get(clave)?.incierta) publicar(clave, null); enviar.reset(); },
  };
}

function Constancia({ recibo }) {
  const referencias = recibo.referencias?.length ? recibo.referencias.join(', ') : null;
  return <div role="status" className="rounded-lg border border-exito bg-exito-suave p-3 text-sm text-foreground">
    <p className="font-semibold">{recibo.recuperada ? 'Resultado comprobado' : 'Registrado'}{referencias ? ` · ${referencias}` : ''}</p>
    <p>{recibo.resumen}</p>
  </div>;
}

const secundario = 'min-h-11 rounded-md border px-4 font-semibold disabled:opacity-60';

function AccionesInciertas({ ocupada, repetir, comprobar, descartar }) {
  const [confirmar, fijarConfirmar] = useState(false);
  return <div className="flex flex-wrap gap-2">
    <button type="button" className={secundario} disabled={ocupada} onClick={() => void comprobar()}>Comprobar resultado</button>
    <button type="button" className={secundario} disabled={ocupada} onClick={() => void repetir()}>Volver a enviar la misma operación</button>
    <button type="button" className="min-h-11 px-2 font-semibold underline disabled:opacity-60" disabled={ocupada} onClick={() => fijarConfirmar(true)}>Dejar de comprobar</button>
    <ConfirmacionAccion abierta={confirmar} cambiar={fijarConfirmar} titulo="Dejar de comprobar" accion="Dejar de comprobar"
      descripcion="Esto no deshace nada. Si la operación quedó registrada, aparece en el historial. Revisa el historial antes de registrar otra vez."
      confirmar={() => { fijarConfirmar(false); descartar(); }} />
  </div>;
}

/** Resultado de un formulario montado: aviso, constancia o recuperación de la misma intención. */
export function Recuperacion({ escritura }) {
  if (!escritura.aviso && !escritura.recibo && !escritura.incierta) return null;
  return <div className="grid gap-2">
    {escritura.aviso && <p role="alert" className="flex items-start gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{escritura.aviso}</p>}
    {escritura.incierta && <AccionesInciertas ocupada={escritura.ocupada} repetir={escritura.repetir} comprobar={escritura.comprobar} descartar={escritura.descartar} />}
    {escritura.recibo && !escritura.incierta && <Constancia recibo={escritura.recibo} />}
  </div>;
}

/** Operaciones inciertas de la cuenta cuyo formulario ya no está en pantalla. */
export function PendientesDeComprobar({ actorId }) {
  const cliente = useQueryClient();
  useMemoria();
  const prefijo = actorId + ':';
  const huerfanas = [...memoria.entries()].filter(([clave, entrada]) => clave.startsWith(prefijo) && entrada?.incierta && !montadas.has(clave) && !enCurso.has(clave));
  if (!huerfanas.length) return null;
  const refrescar = () => cliente.invalidateQueries({ queryKey: ['taller', actorId] });
  return <section aria-label="Operaciones por comprobar" className="grid gap-3 rounded-xl border border-aviso bg-aviso-suave p-4">
    <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-5 shrink-0" aria-hidden="true" />{huerfanas.length === 1 ? 'Hay una operación por comprobar' : `Hay ${huerfanas.length} operaciones por comprobar`}</h2>
    {huerfanas.map(([clave, entrada]) => <div key={clave} className="grid gap-2 rounded-lg border bg-card p-3">
      <p className="font-semibold">{entrada.descripcion || 'Operación de Taller'}</p>
      {entrada.aviso && <p className="text-sm">{entrada.aviso}</p>}
      <AccionesInciertas ocupada={enCurso.has(clave)}
        comprobar={async () => { await comprobarGuardada(clave); await refrescar(); }}
        repetir={async () => { try { await enviarGuardada(clave, memoria.get(clave)); } catch { /* Queda en la memoria. */ } await refrescar(); }}
        descartar={() => descartarGuardada(clave)} />
    </div>)}
  </section>;
}
