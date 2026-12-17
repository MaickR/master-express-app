import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Factory, Shirt } from 'lucide-react';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { accesoRetirado, cantidadEntera, cerrarEnvio, datosAutorizados, etiquetasFabricacion, intencionNueva, operarTaller, prepararEnvio, useTaller } from './cliente-taller';

const resultadoIncierto = 'No se pudo confirmar el resultado. Puede que la autorización haya cambiado. Eso no demuestra que la operación no se haya guardado.';

const control = 'min-h-11 w-full rounded-md border bg-card px-3 text-base';
const primario = 'min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60';
const secundario = 'min-h-11 rounded-md border px-4 font-semibold disabled:opacity-60';
const etiquetasCampo = { color: 'Color', talla: 'Talla', medida_prenda: 'Medida de la prenda', bordado: 'Bordado', texto: 'Texto' };

function Aviso({ consulta }) {
  if (consulta.isPending) return <p role="status">Consultando…</p>;
  if (consulta.isError) {
    if (accesoRetirado(consulta.error)) return <p role="alert">Esa información ya no está en tu autorización.</p>;
    const red = consulta.error instanceof ErrorSesion && consulta.error.estado === 0;
    return <div role="alert" className="rounded-lg border border-error px-4 py-3 text-sm">
      <p>{red ? 'Sin conexión. Esta consulta no se actualizó.' : 'No se pudo consultar. Revisa la conexión y vuelve a intentar.'}</p>
      {!red && <button type="button" className={'mt-3 ' + secundario} onClick={() => void consulta.refetch()}>Reintentar</button>}
    </div>;
  }
  if (consulta.isFetching) return <p role="status" className="text-sm text-muted-foreground">Consultando cambios…</p>;
  return null;
}

function nombreArticulo(trabajo) {
  return [trabajo.articulo, trabajo.variante].filter(Boolean).join(' ') || trabajo.finalidad;
}

function textoEspecificacion(especificacion) {
  if (!especificacion) return null;
  return Object.entries(especificacion).map(([clave, valor]) => `${etiquetasCampo[clave] || clave}: ${valor}`).join(' · ');
}

const memoriaOperacion = new Map();
const oyentesOperacion = new Set();
function publicarOperacion(clave, valor) {
  memoriaOperacion.set(clave, valor);
  const pendiente = [...memoriaOperacion.values()].some(item => item?.incierta);
  if (pendiente) document.body.dataset.recuperacion = 'pendiente';
  else delete document.body.dataset.recuperacion;
  oyentesOperacion.forEach(oir => oir());
}
function mensajeDe(error) {
  if (!(error instanceof ErrorSesion)) return 'No se pudo registrar.';
  if ([401, 403, 404, 419].includes(error.estado)) return resultadoIncierto;
  if (error.estado === 0 || error.estado >= 500) return 'No se pudo confirmar si la operación quedó guardada. Comprueba el resultado antes de registrarla otra vez.';
  return error.aviso || 'No se pudo registrar.';
}
function useOperacionGuardada(clave) {
  const [, refrescar] = useState(0);
  useEffect(() => {
    const oir = () => refrescar(valor => valor + 1);
    oyentesOperacion.add(oir);
    return () => oyentesOperacion.delete(oir);
  }, []);
  return memoriaOperacion.get(clave) ?? null;
}

function useEscritura(actorId, trabajoId = 'general', nombre = 'operacion') {
  const cliente = useQueryClient();
  const clave = actorId + ':' + trabajoId + ':' + nombre;
  const pendiente = useRef(intencionNueva());
  const guardada = useRef(null);
  const ocupado = useRef(false);
  const [aviso, fijarAviso] = useState('');
  const [recibo, fijarRecibo] = useState(null);
  const enviar = useMutation({
    retry: false,
    mutationFn: async ({ ruta, cuerpo }) => {
      if (ocupado.current) throw new ErrorSesion(409, undefined, [], 'Esa solicitud ya se está enviando.');
      ocupado.current = true;
      const preparado = prepararEnvio(pendiente.current, guardada.current, cuerpo);
      if (preparado.bloqueada) {
        throw new ErrorSesion(409, undefined, [], 'Hay un resultado por comprobar. Repite esa solicitud o comprueba antes de enviar otros datos.');
      }
      guardada.current = { ruta, intencion: preparado.intencion, cuerpo: preparado.cuerpo, incierta: true };
      publicarOperacion(clave, { ...guardada.current, aviso: '', recibo: null });
      try {
        const resultado = await operarTaller(ruta, preparado.cuerpo);
        guardada.current = null;
        pendiente.current = intencionNueva();
        publicarOperacion(clave, { incierta: false, aviso: '', recibo: resultado, ruta, cuerpo: preparado.cuerpo, intencion: preparado.intencion });
        return resultado;
      } catch (error) {
        const mensaje = mensajeDe(error);
        if (!cerrarEnvio(error)) {
          guardada.current = null;
          pendiente.current = intencionNueva();
          publicarOperacion(clave, { incierta: false, aviso: mensaje, recibo: null });
        } else {
          publicarOperacion(clave, { ...guardada.current, aviso: mensaje, recibo: null });
        }
        throw error;
      } finally {
        ocupado.current = false;
      }
    },
    onSuccess: async () => { await cliente.invalidateQueries({ queryKey: ['taller', actorId] }); },
    onError: error => fijarAviso(mensajeDe(error)),
  });
  const guardadaVisible = useOperacionGuardada(clave);
  async function comprobar() {
    const intencion = guardada.current?.intencion ?? guardadaVisible?.intencion;
    if (!intencion || enviar.isPending) return;
    try {
      const respuesta = await solicitar('/api/taller/operaciones/' + intencion, AbortSignal.timeout(15000));
      const resultado = await respuesta.json();
      fijarRecibo(resultado);
      fijarAviso('');
      guardada.current = null;
      pendiente.current = intencionNueva();
      publicarOperacion(clave, { incierta: false, aviso: '', recibo: resultado, intencion });
      await cliente.invalidateQueries({ queryKey: ['taller', actorId] });
    } catch (error) {
      fijarAviso(error instanceof ErrorSesion && [401, 403, 404, 419].includes(error.estado)
        ? resultadoIncierto
        : 'Todavía no se pudo comprobar el resultado.');
    }
  }
  const incierta = Boolean(guardada.current?.incierta || guardadaVisible?.incierta);
  return {
    enviar, aviso: aviso || guardadaVisible?.aviso || '', recibo: recibo || guardadaVisible?.recibo || null, comprobar,
    repetir: () => {
      const previa = guardada.current ?? guardadaVisible;
      if (previa?.ruta && previa.cuerpo && !enviar.isPending) void enviar.mutate({ ruta: previa.ruta, cuerpo: previa.cuerpo });
    },
    incierta,
  };
}

function Recuperacion({ escritura }) {
  if (!escritura.aviso && !escritura.recibo && !escritura.incierta) return null;
  return <div className="grid gap-2">
    {escritura.aviso && <p role="alert">{escritura.aviso}</p>}
    {escritura.incierta && <div className="flex flex-wrap gap-2">
      <button type="button" className={secundario} disabled={escritura.enviar.isPending} onClick={escritura.repetir}>Repetir la misma operación</button>
      <button type="button" className={secundario} disabled={escritura.enviar.isPending} onClick={() => void escritura.comprobar()}>Comprobar resultado</button>
    </div>}
    {escritura.recibo && <p role="status" className="rounded-lg border p-3">Constancia {escritura.recibo.constancia}. {escritura.recibo.resumen}</p>}
  </div>;
}

const repeticionActiva = new Set();

function RecuperacionPersistente({ actorId, trabajoId, ocultar }) {
  const cliente = useQueryClient();
  const clave = nombre => actorId + ':' + trabajoId + ':' + nombre;
  const entradas = [
    ['listas', useOperacionGuardada(clave('listas'))],
    ['elaborar', useOperacionGuardada(clave('elaborar'))],
    ['retrabajo', useOperacionGuardada(clave('retrabajo'))],
    ['asignar', useOperacionGuardada(clave('asignar'))],
    ['necesidad', useOperacionGuardada(clave('necesidad'))],
  ].filter(([, entrada]) => entrada?.recibo || entrada?.incierta);
  async function comprobar(nombre, entrada) {
    try {
      const respuesta = await solicitar('/api/taller/operaciones/' + entrada.intencion, AbortSignal.timeout(15000));
      const resultado = await respuesta.json();
      publicarOperacion(clave(nombre), { incierta: false, aviso: '', recibo: resultado, intencion: entrada.intencion });
      await cliente.invalidateQueries({ queryKey: ['taller', actorId] });
    } catch (error) {
      publicarOperacion(clave(nombre), { ...entrada, aviso: error instanceof ErrorSesion && [401, 403, 404, 419].includes(error.estado)
        ? resultadoIncierto
        : 'Todavía no se pudo comprobar el resultado.' });
    }
  }
  async function repetir(nombre, entrada) {
    const id = clave(nombre);
    if (repeticionActiva.has(id) || !entrada.ruta || !entrada.cuerpo) return;
    repeticionActiva.add(id);
    try {
      const resultado = await operarTaller(entrada.ruta, entrada.cuerpo);
      publicarOperacion(id, { incierta: false, aviso: '', recibo: resultado, intencion: entrada.intencion });
      await cliente.invalidateQueries({ queryKey: ['taller', actorId] });
    } catch (error) {
      const definitivo = !cerrarEnvio(error);
      publicarOperacion(id, definitivo
        ? { incierta: false, aviso: mensajeDe(error), recibo: null }
        : { ...entrada, aviso: mensajeDe(error) });
    } finally {
      repeticionActiva.delete(id);
    }
  }
  if (ocultar || !entradas.length) return null;
  return <div className="grid gap-2">{entradas.map(([nombre, entrada]) => <div key={nombre} className="grid gap-2">
    {entrada.aviso && <p role="status">{entrada.aviso}</p>}
    {entrada.incierta && <div className="flex flex-wrap gap-2">
      <button type="button" className={secundario} onClick={() => void repetir(nombre, entrada)}>Repetir la misma operación</button>
      <button type="button" className={secundario} onClick={() => void comprobar(nombre, entrada)}>Comprobar resultado</button>
    </div>}
    {entrada.recibo && <p role="status" className="rounded-lg border p-3">Constancia {entrada.recibo.constancia}. {entrada.recibo.resumen}</p>}
  </div>)}</div>;
}

function Barra({ listas, total }) {
  const porcentaje = total > 0 ? Math.round((listas / total) * 100) : 0;
  return <div>
    <div className="h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${listas} de ${total} listas`}>
      <div className="h-full bg-exito" style={{ width: `${porcentaje}%` }} />
    </div>
    <p className="mt-2 text-sm">{listas} de {total} listas. Faltan {Math.max(0, total - listas)}.</p>
  </div>;
}

export function ColaProduccion({ actorId, filtros, alAbrir, alFiltrar, alPaginar, titulo }) {
  const consulta = useTaller(actorId, 'produccion', filtros, true);
  const datos = datosAutorizados(consulta);
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Producción" icono={Factory} ayuda={<AyudaModulo id="produccion-taller" />}
      descripcion="El trabajo más próximo al plazo aparece primero." acciones={<button type="button" className={secundario} onClick={() => alFiltrar({ vista: 'articulos', trabajo: '', q: '' })}>Artículos</button>} />
    <form className="flex flex-wrap items-end gap-3" onSubmit={evento => { evento.preventDefault(); alFiltrar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), page: '' }); }}>
      <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-produccion">Institución, ceremonia o prenda
        <input id="buscar-produccion" name="q" defaultValue={filtros.q || ''} className={control} autoComplete="off" />
      </label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filtros de producción">
      {[['', 'Todo'], ['pendiente', 'Pendientes'], ['listas', 'Listas'], ['revision', 'Por revisar'], ['riesgo', 'Riesgo'], ['sin_estimacion', 'Sin estimación']].map(([vista, etiqueta]) =>
        <button key={etiqueta} type="button" className={secundario} aria-pressed={(filtros.vista || '') === vista} onClick={() => alFiltrar({ vista, page: '' })}>{etiqueta}</button>)}
    </div>
    <Aviso consulta={consulta} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4">No hay trabajos con esos datos.</p>}
    <div className="grid gap-3">{datos?.data.map(trabajo => <article key={trabajo.id} className="rounded-xl border bg-card p-4">
      <h2 className="break-words font-heading text-xl font-semibold">{nombreArticulo(trabajo)}</h2>
      <p className="mt-1">{trabajo.institucion} · {trabajo.ceremonia}</p>
      <p className="text-sm text-muted-foreground">Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)} · {trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Plazo por definir'}</p>
      <p className="mt-3 font-semibold">Avance {trabajo.saldos.avance} · Pendientes {trabajo.saldos.pendientes}</p>
      {trabajo.estimacion.estado !== 'calculada' && <p className="mt-2 flex items-start gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{trabajo.estimacion.texto}</p>}
      {trabajo.estimacion.riesgo_jornadas > 0 && <p className="mt-2 flex items-start gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{trabajo.estimacion.texto}</p>}
      <button type="button" className={'mt-4 ' + primario} onClick={() => alAbrir(trabajo.id)}>Abrir trabajo</button>
    </article>)}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de producción" cambiar={alPaginar} />}
  </>;
}

export function DetalleProduccion({ actorId, trabajoId, alVolver, titulo }) {
  const consulta = useTaller(actorId, 'produccion/' + trabajoId, {}, Boolean(trabajoId));
  const historial = useTaller(actorId, 'produccion/' + trabajoId + '/historial', {}, Boolean(trabajoId));
  const trabajo = datosAutorizados(consulta)?.data;
  const [verHistorial, fijarHistorial] = useState(8);
  const filas = datosAutorizados(historial)?.data ?? [];
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={trabajo ? nombreArticulo(trabajo) : 'Trabajo'} icono={Shirt} ayuda={<AyudaModulo id="avance-taller" />}
      descripcion={trabajo ? `${trabajo.institucion} · ${trabajo.ceremonia}` : 'Prepara y registra el avance.'} />
    <Aviso consulta={consulta} />
    <RecuperacionPersistente actorId={actorId} trabajoId={trabajoId} ocultar={accesoRetirado(consulta.error) || accesoRetirado(historial.error)} />
    {trabajo && <>
      <section className="grid gap-2 rounded-xl border bg-card p-4" aria-label="Identificación del trabajo">
        <p>Referencia {trabajo.referencia || 'sin referencia'}</p>
        <p>Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)}</p>
        <p>{trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Plazo por definir'}</p>
        <p>{trabajo.responsable ? `Responsable ${trabajo.responsable}` : 'Sin responsable'}</p>
      </section>
      <section className="grid gap-3 rounded-xl border bg-card p-4" aria-label="Avance">
        <div className="flex flex-wrap gap-2">
          <EstadoOperativo tono="info">Confirmadas {trabajo.saldos.confirmadas ?? 0}</EstadoOperativo>
          <EstadoOperativo tono="exito">Listas {trabajo.saldos.listas}</EstadoOperativo>
          <EstadoOperativo>Pendientes {trabajo.saldos.pendientes}</EstadoOperativo>
        </div>
        <Barra listas={trabajo.saldos.listas} total={trabajo.saldos.confirmadas ?? 0} />
        <p className="text-sm">Por hacer {trabajo.saldos.por_hacer}. En elaboración {trabajo.saldos.en_elaboracion}.</p>
      </section>
      <section className="grid gap-2" aria-label="Avisos">
        {trabajo.estimacion.riesgo_jornadas > 0 && <p className="flex gap-2 rounded-lg border border-aviso bg-aviso-suave p-3"><AlertTriangle className="size-5 shrink-0" aria-hidden="true" />{trabajo.estimacion.texto}</p>}
        {trabajo.plazo_estado === 'vencido' && trabajo.saldos.pendientes > 0 && <p className="rounded-lg border border-aviso bg-aviso-suave p-3">El plazo de preparación ya pasó.</p>}
        {trabajo.estimacion.estado !== 'calculada' && <p className="rounded-lg border p-3">{trabajo.estimacion.texto}</p>}
        {trabajo.diferencias.map(texto => <p key={texto} className="rounded-lg border p-3" role="status">{texto}</p>)}
        {trabajo.avisos.map(aviso => <AvisoManual key={aviso.id} actorId={actorId} trabajo={trabajo} aviso={aviso} />)}
        {trabajo.diferencias.length > 0 && <Reconocer actorId={actorId} trabajo={trabajo} />}
      </section>
      <section className="grid gap-3 sm:grid-cols-2" aria-label="Distribución">
        <div className="rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Grupo colectivo</h2>
          <p className="mt-2">Por hacer {trabajo.colectivo.por_hacer}</p>
          <p>En elaboración {trabajo.colectivo.en_elaboracion}</p>
          <p>Listas {trabajo.colectivo.listas}</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Graduandos</h2>
          <p className="mt-2">Por hacer {trabajo.individual.por_hacer}</p>
          <p>En elaboración {trabajo.individual.en_elaboracion}</p>
          <p>Listas {trabajo.individual.listas}</p>
        </div>
      </section>
      {textoEspecificacion(trabajo.especificacion) && <p>Especificación del grupo: {textoEspecificacion(trabajo.especificacion)}</p>}
      {trabajo.integridad === 'inconsistente' ? <p role="alert">Las cantidades no cuadran. No registres otro avance.</p> : <>
        <Avance actorId={actorId} trabajo={trabajo} origen="en_elaboracion" destino="lista" titulo="Registrar unidades listas" nombre="listas" principal={trabajo.colectivo.en_elaboracion > 0 || trabajo.individual.en_elaboracion > 0} />
        <Avance actorId={actorId} trabajo={trabajo} origen="por_hacer" destino="en_elaboracion" titulo="Iniciar elaboración" nombre="elaborar" principal={trabajo.colectivo.en_elaboracion === 0 && trabajo.individual.en_elaboracion === 0 && (trabajo.colectivo.por_hacer > 0 || trabajo.individual.por_hacer > 0)} />
        {trabajo.colectivo.por_hacer > 0 && <details className="rounded-xl border bg-card p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">Asignar a graduandos</summary>
          <Asignar actorId={actorId} trabajo={trabajo} />
        </details>}
        {(trabajo.colectivo.listas > 0 || trabajo.individual.listas > 0) && <details className="rounded-xl border bg-card p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">Corregir una prenda lista</summary>
          <Retrabajo actorId={actorId} trabajo={trabajo} />
        </details>}
        <details className="rounded-xl border bg-card p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">Capacidad y materiales</summary>
          <CapacidadYAviso actorId={actorId} trabajo={trabajo} />
        </details>
      </>}
      <section aria-label="Historial">
        <h2 className="font-heading text-lg font-semibold">Historial</h2>
        <Aviso consulta={historial} />
        <ul className="mt-2 grid gap-2">{filas.slice(0, verHistorial).map(fila => <li key={fila.id} className="rounded-lg border p-3 text-sm">
          {fechaColombiana(fila.fecha.slice(0, 10))} {horaColombiana(fila.fecha.slice(11, 19))}: {fila.cantidad} de {etiquetasFabricacion[fila.origen]} a {etiquetasFabricacion[fila.destino]}. {fila.actor}.{fila.causa ? ` ${fila.causa}.` : ''}
        </li>)}</ul>
        {filas.length > verHistorial && <button type="button" className={'mt-3 ' + secundario} onClick={() => fijarHistorial(valor => valor + 8)}>Ver más movimientos</button>}
      </section>
    </>}
  </>;
}

function Avance({ actorId, trabajo, origen, destino, titulo, nombre, principal, causa = null }) {
  const escritura = useEscritura(actorId, trabajo.id, nombre);
  const elegibles = trabajo.asignaciones.filter(persona => persona.estado === origen);
  const colectivo = trabajo.colectivo[origen === 'lista' ? 'listas' : origen] ?? 0;
  const [ambito, fijarAmbito] = useState(colectivo > 0 ? 'colectivo' : 'individual');
  const [cantidad, fijarCantidad] = useState('');
  const [personas, fijarPersonas] = useState([]);
  useEffect(() => {
    if (colectivo === 0 && elegibles.length > 0) fijarAmbito('individual');
    if (elegibles.length === 0 && colectivo > 0) fijarAmbito('colectivo');
  }, [colectivo, elegibles.length]);
  useEffect(() => { if (escritura.recibo) { fijarCantidad(''); fijarPersonas([]); } }, [escritura.recibo]);
  if (colectivo === 0 && elegibles.length === 0) return null;
  const numero = ambito === 'individual'
    ? elegibles.filter(persona => personas.includes(persona.registro_id)).reduce((suma, persona) => suma + persona.cantidad, 0)
    : cantidadEntera(cantidad);
  const disponible = ambito === 'individual' ? elegibles.reduce((suma, persona) => suma + persona.cantidad, 0) : colectivo;
  const errorCantidad = ambito === 'colectivo' && cantidad !== '' && numero === null ? 'Escribe un número entero mayor que cero, sin puntos ni signos.' : '';
  const valido = numero !== null && numero >= 1 && numero <= disponible && (ambito === 'colectivo' ? colectivo > 0 : personas.length > 0);
  const clase = principal ? primario : secundario;
  return <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (!valido || escritura.enviar.isPending) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avances', cuerpo: {
      revision: trabajo.revision, ambito, origen, destino, cantidad: numero, registros: ambito === 'individual' ? personas : [], causa,
    } });
  }}>
    <h2 className="font-heading text-lg font-semibold">{titulo}</h2>
    <p className="text-sm">La ceremonia, la prenda y el responsable ya están definidos.</p>
    {colectivo > 0 && elegibles.length > 0 && <div className="flex flex-wrap gap-2">
      <button type="button" className={secundario} aria-pressed={ambito === 'colectivo'} onClick={() => fijarAmbito('colectivo')}>Del grupo colectivo</button>
      <button type="button" className={secundario} aria-pressed={ambito === 'individual'} onClick={() => fijarAmbito('individual')}>De graduandos</button>
    </div>}
    {ambito === 'colectivo' && colectivo > 0 && <label className="grid max-w-xs gap-1 text-sm font-semibold" htmlFor={'cantidad-' + nombre}>Cantidad
      <input id={'cantidad-' + nombre} inputMode="numeric" className={control} value={cantidad} onChange={evento => fijarCantidad(evento.target.value)} aria-invalid={Boolean(errorCantidad)} />
    </label>}
    {ambito === 'individual' && <fieldset className="grid gap-2"><legend className="text-sm font-semibold">Personas</legend>
      {elegibles.map(persona => <label key={persona.registro_id} className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={personas.includes(persona.registro_id)} onChange={evento => fijarPersonas(actual => evento.target.checked ? [...actual, persona.registro_id] : actual.filter(id => id !== persona.registro_id))} />
        <span className="break-words">{persona.nombre}{persona.programa ? ` · ${persona.programa}` : ''}</span>
      </label>)}
    </fieldset>}
    <p role="status">{errorCantidad || (valido ? `Se pasarán ${numero} de ${etiquetasFabricacion[origen]} a ${etiquetasFabricacion[destino]}.` : `Hay ${disponible} ${origen === 'en_elaboracion' ? 'en elaboración' : origen === 'lista' ? (disponible === 1 ? 'lista' : 'listas') : 'por hacer'}.`)}</p>
    <button type="submit" className={clase} disabled={!valido || escritura.enviar.isPending}>{escritura.enviar.isPending ? 'Registrando…' : 'Confirmar'}</button>
    {escritura.aviso && !escritura.incierta && <p role="alert">{escritura.aviso}</p>}
  </form>;
}

function Asignar({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'asignar');
  const [buscar, fijarBuscar] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const [elegidas, fijarElegidas] = useState([]);
  const [spec, fijarSpec] = useState({});
  useEffect(() => { if (escritura.recibo) { fijarElegidas([]); fijarSpec({}); } }, [escritura.recibo]);
  const personas = useTaller(actorId, 'ceremonias/' + trabajo.ceremonia_id + '/inscritos', { q: buscar, page: String(pagina) }, true);
  const disponibles = (datosAutorizados(personas)?.data ?? []).filter(persona => persona.clasificacion === 'efectivo' && persona.coincidencia !== 'indistinguible' && !trabajo.asignaciones.some(item => item.registro_id === persona.id));
  const valido = elegidas.length > 0 && elegidas.length <= trabajo.colectivo.por_hacer;
  return <form className="mt-3 grid gap-3" onSubmit={evento => {
    evento.preventDefault();
    if (!valido || escritura.enviar.isPending) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/asignaciones', cuerpo: {
      revision: trabajo.revision, cantidad: elegidas.length, registros: elegidas, especificacion: spec,
    } });
  }}>
    <p className="text-sm">Puedes asignar {trabajo.colectivo.por_hacer} del grupo. Esto no aumenta las confirmadas.</p>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="buscar-asignar">Nombre del graduando
      <input id="buscar-asignar" className={control} value={buscar} onChange={evento => { fijarBuscar(evento.target.value); fijarPagina(1); }} />
    </label>
    <ul className="grid gap-2">{disponibles.map(persona => <li key={persona.id}><label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5" checked={elegidas.includes(persona.id)} onChange={evento => fijarElegidas(actual => evento.target.checked ? [...actual, persona.id] : actual.filter(id => id !== persona.id))} />
      <span>{persona.nombre} · {persona.programa || 'Sin programa'}</span>
    </label></li>)}</ul>
    {datosAutorizados(personas)?.last_page > 1 && <Paginador pagina={datosAutorizados(personas).current_page} ultima={datosAutorizados(personas).last_page} total={datosAutorizados(personas).total} desde={datosAutorizados(personas).from} hasta={datosAutorizados(personas).to} ocupado={personas.isFetching} etiqueta="Páginas de graduandos para asignar" cambiar={fijarPagina} />}
    <CamposEspecificacion campos={trabajo.campos} valor={spec} alCambiar={fijarSpec} />
    <button type="submit" className={secundario} disabled={!valido || escritura.enviar.isPending}>Asignar seleccionados</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function CamposEspecificacion({ campos, valor, alCambiar }) {
  if (!campos?.length) return null;
  return <fieldset className="grid gap-2"><legend className="text-sm font-semibold">Características de la prenda</legend>
    {campos.map(campo => <label key={campo} className="grid gap-1 text-sm font-semibold" htmlFor={'campo-' + campo}>{etiquetasCampo[campo] || campo}
      <input id={'campo-' + campo} className={control} value={valor[campo] || ''} onChange={evento => alCambiar({ ...valor, [campo]: evento.target.value })} />
    </label>)}
  </fieldset>;
}

function Retrabajo({ actorId, trabajo }) {
  const [causa, fijarCausa] = useState('retrabajo');
  const destino = causa === 'reposicion' ? 'por_hacer' : 'en_elaboracion';
  return <div className="mt-3 grid gap-3">
    <label className="grid gap-1 text-sm font-semibold" htmlFor="causa-correccion">Motivo
      <select id="causa-correccion" className={control} value={causa} onChange={evento => fijarCausa(evento.target.value)}>
        <option value="retrabajo">Retrabajo: vuelven a elaboración</option>
        <option value="reposicion">Reposición: vuelven a por hacer</option>
      </select>
    </label>
    <Avance actorId={actorId} trabajo={trabajo} origen="lista" destino={destino} titulo="Confirmar corrección" nombre="retrabajo" principal={false} causa={causa} />
  </div>;
}

function Reconocer({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'reconocer');
  return <form onSubmit={evento => { evento.preventDefault(); if (!escritura.enviar.isPending) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/reconocimiento', cuerpo: { revision: trabajo.revision } }); }}>
    <button type="submit" className={secundario} disabled={escritura.enviar.isPending}>Ya revisé el cambio</button>
    <p className="mt-2 text-sm">Revisar el cambio no modifica la cantidad confirmada.</p>
    <Recuperacion escritura={escritura} />
  </form>;
}

function AvisoManual({ actorId, trabajo, aviso }) {
  const escritura = useEscritura(actorId, trabajo.id, 'cerrar-aviso-' + aviso.id);
  return <form className="rounded-lg border p-3" onSubmit={evento => { evento.preventDefault(); if (!escritura.enviar.isPending) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avisos/' + aviso.id + '/cierre', cuerpo: { revision: trabajo.revision } }); }}>
    <p>Aviso manual: {aviso.texto}</p>
    <button type="submit" className={'mt-2 ' + secundario} disabled={escritura.enviar.isPending}>Cerrar aviso</button>
    <p className="mt-2 text-sm">Cerrar el aviso no cambia cantidades ni existencias.</p>
    <Recuperacion escritura={escritura} />
  </form>;
}

function CapacidadYAviso({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'capacidad');
  const aviso = useEscritura(actorId, trabajo.id, 'aviso');
  const recursos = useTaller(actorId, 'capacidades', {}, true);
  const compatibles = (datosAutorizados(recursos)?.data ?? []).filter(recurso => recurso.unidad === trabajo.unidad);
  const [fechas, fijarFechas] = useState([]);
  const [dia, fijarDia] = useState('');
  const [recursoId, fijarRecurso] = useState('');
  return <div className="mt-3 grid gap-4">
    {trabajo.recurso && <p>Recurso actual: {trabajo.recurso.nombre}. {trabajo.recurso.unidades_por_jornada} por jornada. Jornadas: {trabajo.recurso.jornadas.map(fecha => fechaColombiana(fecha)).join(', ') || 'ninguna'}.</p>}
    <form className="grid gap-3" onSubmit={evento => {
      evento.preventDefault();
      if (escritura.enviar.isPending) return;
      const datos = new FormData(evento.currentTarget);
      const cuerpo = recursoId
        ? { revision: trabajo.revision, capacidad_id: Number(recursoId) }
        : { revision: trabajo.revision, nombre: String(datos.get('nombre') ?? ''), unidades_por_jornada: cantidadEntera(datos.get('ritmo')), jornadas: fechas };
      if (!recursoId && (cuerpo.unidades_por_jornada === null || fechas.length === 0 || !cuerpo.nombre)) return;
      void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/capacidad', cuerpo });
    }}>
      <h3 className="font-semibold">Capacidad</h3>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="recurso-existente">Usar un recurso ya declarado
        <select id="recurso-existente" className={control} value={recursoId} onChange={evento => fijarRecurso(evento.target.value)}>
          <option value="">Declarar uno nuevo</option>
          {compatibles.map(recurso => <option key={recurso.id} value={recurso.id}>{recurso.nombre} · {recurso.unidades_por_jornada} por jornada</option>)}
        </select>
      </label>
      {!recursoId && <>
        <label className="grid gap-1 text-sm font-semibold" htmlFor="equipo">Nombre del equipo<input id="equipo" name="nombre" className={control} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor="ritmo">Unidades por jornada<input id="ritmo" name="ritmo" className={control} /></label>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm font-semibold" htmlFor="dia-jornada">Jornada<input id="dia-jornada" type="date" className={control} value={dia} onChange={evento => fijarDia(evento.target.value)} /></label>
          <button type="button" className={secundario} onClick={() => { if (dia && !fechas.includes(dia)) fijarFechas([...fechas, dia].sort()); fijarDia(''); }}>Agregar jornada</button>
        </div>
        <ul>{fechas.map(fecha => <li key={fecha} className="flex min-h-11 items-center justify-between gap-2"><span>{fechaColombiana(fecha)}</span><button type="button" className="underline" onClick={() => fijarFechas(fechas.filter(item => item !== fecha))}>Quitar</button></li>)}</ul>
      </>}
      <button type="submit" className={secundario} disabled={escritura.enviar.isPending}>{recursoId ? 'Usar este recurso' : 'Guardar capacidad'}</button>
      <Recuperacion escritura={escritura} />
    </form>
    <form className="grid gap-3" onSubmit={evento => {
      evento.preventDefault();
      const texto = String(new FormData(evento.currentTarget).get('texto') ?? '').trim();
      if (!texto || aviso.enviar.isPending) return;
      void aviso.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avisos', cuerpo: { revision: trabajo.revision, texto } });
    }}>
      <h3 className="font-semibold">Aviso manual de material</h3>
      <p className="text-sm">No afirma existencias.</p>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="aviso-material">Qué falta<input id="aviso-material" name="texto" className={control} maxLength={240} /></label>
      <button type="submit" className={secundario} disabled={aviso.enviar.isPending}>Publicar aviso</button>
      <Recuperacion escritura={aviso} />
    </form>
  </div>;
}

function SelectorArticulo({ actorId, id, elegido, alElegir }) {
  const [buscar, fijarBuscar] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const consulta = useTaller(actorId, 'articulos', { estado: 'activos', q: buscar, page: String(pagina) }, true);
  const datos = datosAutorizados(consulta);
  const filas = datos?.data ?? [];
  const visible = elegido?.id && !filas.some(item => item.id === elegido.id) ? [elegido, ...filas] : filas;
  return <div className="grid gap-2">
    <label className="grid gap-1 text-sm font-semibold" htmlFor={'buscar-' + id}>Buscar artículo
      <input id={'buscar-' + id} className={control} value={buscar} autoComplete="off" onChange={evento => { fijarBuscar(evento.target.value); fijarPagina(1); }} />
    </label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor={id}>Artículo
      <select id={id} name="articulo" className={control} value={elegido?.id ?? ''} onChange={evento => {
        const siguiente = evento.target.value ? Number(evento.target.value) : null;
        alElegir(visible.find(item => item.id === siguiente) ?? null);
      }}>
        <option value="">Sin artículo</option>
        {visible.map(articulo => <option key={articulo.id} value={articulo.id}>{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</option>)}
      </select>
    </label>
    {datos?.last_page > 1 && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de artículos para la necesidad" cambiar={fijarPagina} />}
    <Aviso consulta={consulta} />
  </div>;
}

export function PreparacionCeremonia({ actorId, ceremoniaId }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/necesidades', {}, true);
  const responsables = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/responsables', {}, true);
  const datos = datosAutorizados(consulta);
  const personas = datosAutorizados(responsables)?.data ?? [];
  return <section className="grid gap-3">
    <h2 className="font-heading text-lg font-semibold">Preparación</h2>
    <p className="text-sm">Inscritos, estimación y prendas confirmadas son cantidades distintas.</p>
    <Aviso consulta={consulta} />
    <ul className="grid gap-3">{datos?.data.map(fila => <li key={fila.id}><Necesidad actorId={actorId} fila={fila} responsables={personas} /></li>)}</ul>
    <NuevaNecesidad actorId={actorId} ceremoniaId={ceremoniaId} responsables={personas} />
  </section>;
}

function Necesidad({ actorId, fila, responsables }) {
  const escritura = useEscritura(actorId, fila.id, 'necesidad');
  const [estado, fijarEstado] = useState(fila.estado_necesidad);
  const [spec, fijarSpec] = useState(fila.especificacion ?? {});
  const [cambiarSpec, fijarCambio] = useState(false);
  const [articulo, fijarArticulo] = useState(fila.articulo_id ? { id: fila.articulo_id, nombre: fila.articulo || 'Artículo', variante: fila.variante } : null);
  const confirmada = fila.estado_necesidad === 'confirmado';
  useEffect(() => {
    fijarEstado(fila.estado_necesidad);
    fijarSpec(fila.especificacion ?? {});
    fijarCambio(false);
    fijarArticulo(fila.articulo_id ? { id: fila.articulo_id, nombre: fila.articulo || 'Artículo', variante: fila.variante } : null);
  }, [fila.revision]);
  return <article className="rounded-xl border bg-card p-4">
    <h3 className="font-semibold">{nombreArticulo(fila)}</h3>
    <p className="text-sm">{confirmada ? `Confirmadas ${fila.saldos.confirmadas}. Listas ${fila.saldos.listas}.` : fila.estado_necesidad === 'no_requerido' ? 'No requerido' : 'Por definir'}</p>
    <form key={fila.revision} className="mt-3 grid gap-3" onSubmit={evento => {
      evento.preventDefault();
      if (escritura.enviar.isPending) return;
      const formulario = new FormData(evento.currentTarget);
      const cuerpo = { revision: fila.revision, causa: String(formulario.get('causa') ?? '') };
      if (!confirmada) cuerpo.estado = estado;
      if (!confirmada && estado === 'confirmado') {
        cuerpo.articulo_id = articulo?.id ?? null;
        if ((articulo?.campos || fila.campos)?.length) cuerpo.especificacion = spec;
      }
      if (estado === 'confirmado' || confirmada) {
        const cantidad = cantidadEntera(formulario.get('cantidad'));
        if (cantidad) cuerpo.cantidad = cantidad;
      }
      if (evento.currentTarget.elements.namedItem('plazo')) cuerpo.plazo = String(formulario.get('plazo') ?? '') || null;
      if (evento.currentTarget.elements.namedItem('responsable')) {
        const responsable = String(formulario.get('responsable') ?? '');
        cuerpo.responsable_id = responsable ? Number(responsable) : null;
      }
      if (cambiarSpec) cuerpo.especificacion = spec;
      void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id, cuerpo });
    }}>
      {!confirmada && <label className="grid gap-1 text-sm font-semibold" htmlFor={'decision-' + fila.id}>Decisión
        <select id={'decision-' + fila.id} className={control} value={estado} onChange={evento => fijarEstado(evento.target.value)}>
          <option value="por_definir">Por definir</option><option value="no_requerido">No requerido</option><option value="confirmado">Confirmado</option>
        </select>
      </label>}
      {!confirmada && estado === 'confirmado' && <>
        <SelectorArticulo actorId={actorId} id={'articulo-' + fila.id} elegido={articulo} alElegir={fijarArticulo} />
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'cantidad-' + fila.id}>Cantidad<input id={'cantidad-' + fila.id} name="cantidad" className={control} defaultValue={fila.saldos.confirmadas ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'plazo-' + fila.id}>Plazo<input id={'plazo-' + fila.id} name="plazo" type="date" className={control} defaultValue={fila.plazo ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'responsable-' + fila.id}>Responsable
          <select id={'responsable-' + fila.id} name="responsable" className={control} defaultValue={fila.responsable_id ?? ''}><option value="">Sin responsable</option>{responsables.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}</select>
        </label>
        <CamposEspecificacion campos={articulo?.campos || fila.campos} valor={spec} alCambiar={fijarSpec} />
      </>}
      {confirmada && <>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'cantidad-' + fila.id}>Cantidad confirmada<input id={'cantidad-' + fila.id} name="cantidad" className={control} defaultValue={fila.saldos.confirmadas ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'plazo-' + fila.id}>Plazo<input id={'plazo-' + fila.id} name="plazo" type="date" className={control} defaultValue={fila.plazo ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'causa-' + fila.id}>Por qué cambia<input id={'causa-' + fila.id} name="causa" className={control} required /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5" checked={cambiarSpec} onChange={evento => fijarCambio(evento.target.checked)} />Cambiar características</label>
        {cambiarSpec && <CamposEspecificacion campos={fila.campos} valor={spec} alCambiar={fijarSpec} />}
      </>}
      <button type="submit" className={secundario} disabled={escritura.enviar.isPending}>{confirmada ? 'Guardar corrección' : 'Guardar decisión'}</button>
      <Recuperacion escritura={escritura} />
    </form>
  </article>;
}

function NuevaNecesidad({ actorId, ceremoniaId, responsables }) {
  const escritura = useEscritura(actorId, ceremoniaId, 'nueva-necesidad');
  const [estado, fijarEstado] = useState('por_definir');
  const [articulo, fijarArticulo] = useState(null);
  const [spec, fijarSpec] = useState({});
  useEffect(() => { if (escritura.recibo) { fijarEstado('por_definir'); fijarArticulo(null); fijarSpec({}); } }, [escritura.recibo]);
  return <form key={escritura.recibo?.constancia ?? 'nueva'} className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.enviar.isPending) return;
    const formulario = new FormData(evento.currentTarget);
    const cuerpo = {
      finalidad: String(formulario.get('finalidad') ?? ''), estado,
      articulo_id: estado === 'por_definir' ? null : (articulo?.id ?? null),
      cantidad: estado === 'confirmado' ? cantidadEntera(formulario.get('cantidad')) : null,
      plazo: String(formulario.get('plazo') ?? '') || null,
      responsable_id: formulario.get('responsable') ? Number(formulario.get('responsable')) : null,
    };
    if (estado === 'confirmado' && articulo?.campos?.length) cuerpo.especificacion = spec;
    void escritura.enviar.mutate({ ruta: '/api/taller/ceremonias/' + ceremoniaId + '/necesidades', cuerpo });
  }}>
    <h3 className="font-semibold">Nueva necesidad</h3>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="finalidad">Para qué se prepara<input id="finalidad" name="finalidad" className={control} required /></label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="estado-necesidad">Decisión
      <select id="estado-necesidad" className={control} value={estado} onChange={evento => fijarEstado(evento.target.value)}>
        <option value="por_definir">Por definir</option><option value="no_requerido">No requerido</option><option value="confirmado">Confirmado</option>
      </select>
    </label>
    {estado !== 'por_definir' && <SelectorArticulo actorId={actorId} id="articulo-necesidad" elegido={articulo} alElegir={fijarArticulo} />}
    {estado === 'confirmado' && <>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="cantidad-necesidad">Cantidad<input id="cantidad-necesidad" name="cantidad" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="plazo-necesidad">Plazo<input id="plazo-necesidad" name="plazo" type="date" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="responsable-necesidad">Responsable
        <select id="responsable-necesidad" name="responsable" className={control}><option value="">Sin responsable</option>{responsables.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}</select>
      </label>
      <CamposEspecificacion campos={articulo?.campos} valor={spec} alCambiar={fijarSpec} />
    </>}
    <button type="submit" className={primario} disabled={escritura.enviar.isPending}>Guardar necesidad</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

export function ArticulosPreparacion({ actorId, titulo, alVolver }) {
  const [busqueda, fijarBusqueda] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const consulta = useTaller(actorId, 'articulos', { q: busqueda, estado: 'todos', page: String(pagina) }, true);
  const escritura = useEscritura(actorId, 'catalogo', 'crear');
  const estado = useEscritura(actorId, 'catalogo', 'estado');
  const datos = datosAutorizados(consulta);
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Artículos" icono={Shirt} ayuda={<AyudaModulo id="articulos-taller" />}
      descripcion="La referencia identifica la prenda. Un artículo inactivo conserva el trabajo ya hecho." />
    <form className="flex flex-wrap items-end gap-3" onSubmit={evento => { evento.preventDefault(); fijarBusqueda(String(new FormData(evento.currentTarget).get('q') ?? '').trim()); fijarPagina(1); }}>
      <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-articulo">Nombre o referencia<input id="buscar-articulo" name="q" className={control} /></label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <Aviso consulta={consulta} />
    <ul className="grid gap-2">{datos?.data.map(articulo => <li key={articulo.id} className="rounded-xl border bg-card p-4">
      <p className="font-semibold">{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</p>
      <p className="text-sm">Referencia {articulo.referencia} · {articulo.unidad} · {articulo.activo ? 'Activo' : 'Inactivo'}</p>
      <p className="text-sm">{articulo.campos.map(campo => etiquetasCampo[campo] || campo).join(', ') || 'Sin características adicionales'}</p>
      <button type="button" className={'mt-3 ' + secundario} disabled={estado.enviar.isPending} onClick={() => void estado.enviar.mutate({ ruta: '/api/taller/articulos/' + articulo.id + '/estado', cuerpo: { revision: articulo.revision, activo: !articulo.activo } })}>{articulo.activo ? 'Desactivar' : 'Activar'}</button>
    </li>)}    </ul>
    {datos?.last_page > 1 && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de artículos" cambiar={fijarPagina} />}
    <Recuperacion escritura={estado} />
    <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
      evento.preventDefault();
      if (escritura.enviar.isPending) return;
      const formulario = new FormData(evento.currentTarget);
      const campos = ['color', 'talla', 'medida_prenda', 'bordado', 'texto'].filter(campo => formulario.get(campo) === 'on');
      void escritura.enviar.mutate({ ruta: '/api/taller/articulos', cuerpo: {
        nombre: String(formulario.get('nombre') ?? ''), referencia: String(formulario.get('referencia') ?? ''),
        variante: String(formulario.get('variante') ?? ''), unidad_base: String(formulario.get('unidad') ?? 'pieza'),
        modalidad: String(formulario.get('modalidad')), campos,
      } });
    }}>
      <h2 className="font-semibold">Nuevo artículo</h2>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="nombre-articulo">Nombre<input id="nombre-articulo" name="nombre" className={control} required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="referencia-articulo">Referencia<input id="referencia-articulo" name="referencia" className={control} required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="variante-articulo">Variante<input id="variante-articulo" name="variante" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="unidad-articulo">Unidad<input id="unidad-articulo" name="unidad" className={control} defaultValue="pieza" required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="modalidad-articulo">Modalidad
        <select id="modalidad-articulo" name="modalidad" className={control} defaultValue="personalizado">
          <option value="personalizado">Personalizado</option><option value="elaborado">Elaborado</option><option value="reutilizable">Reutilizable</option><option value="consumible">Consumible</option><option value="terminado">Terminado</option>
        </select>
      </label>
      <fieldset className="flex flex-wrap gap-3"><legend className="text-sm font-semibold">Campos que aplican</legend>
        {Object.entries(etiquetasCampo).map(([campo, etiqueta]) => <label key={campo} className="flex min-h-11 items-center gap-2"><input type="checkbox" name={campo} className="size-5" />{etiqueta}</label>)}
      </fieldset>
      <button type="submit" className={primario} disabled={escritura.enviar.isPending}>Crear artículo</button>
      <Recuperacion escritura={escritura} />
    </form>
  </>;
}

export function PrendasDePersona({ actorId, ceremoniaId, registroId }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inscritos/' + registroId + '/preparacion', {}, Boolean(ceremoniaId && registroId));
  const datos = datosAutorizados(consulta)?.data;
  if (!datos) return <Aviso consulta={consulta} />;
  return <section className="mt-4 grid gap-2">
    <h2 className="font-semibold">Prendas de esta inscripción</h2>
    {datos.aviso && <p role="status">{datos.aviso}</p>}
    {datos.prendas.length === 0 && !datos.aviso && <p>Todavía no tiene prendas asignadas.</p>}
    <ul className="grid gap-2">{datos.prendas.map(prenda => <li key={prenda.id} className="rounded-lg border p-3">
      <p className="font-semibold">{prenda.articulo}{prenda.variante ? ` · ${prenda.variante}` : ''}</p>
      <p className="text-sm">{etiquetasFabricacion[prenda.estado] || prenda.estado} · {prenda.cantidad}</p>
      {textoEspecificacion(prenda.especificacion) && <p className="text-sm">{textoEspecificacion(prenda.especificacion)}</p>}
    </li>)}</ul>
  </section>;
}
