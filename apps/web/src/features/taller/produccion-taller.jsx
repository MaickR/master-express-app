import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Factory, Shirt } from 'lucide-react';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { cantidadEntera, cerrarEnvio, datosAutorizados, etiquetasFabricacion, intencionNueva, operarTaller, prepararEnvio, useTaller } from './cliente-taller';

const control = 'min-h-11 w-full rounded-md border bg-card px-3 text-base';
const primario = 'min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60';
const secundario = 'min-h-11 rounded-md border px-4 font-semibold disabled:opacity-60';
const etiquetasCampo = { color: 'Color', talla: 'Talla', medida_prenda: 'Medida de la prenda', bordado: 'Bordado', texto: 'Texto' };

function Aviso({ consulta }) {
  if (consulta.isPending) return <p role="status">Consultando…</p>;
  if (consulta.isError) {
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

function useEscritura(actorId) {
  const cliente = useQueryClient();
  const pendiente = useRef(intencionNueva());
  const guardada = useRef(null);
  const [aviso, fijarAviso] = useState('');
  const [recibo, fijarRecibo] = useState(null);
  const enviar = useMutation({
    retry: false,
    mutationFn: async ({ ruta, cuerpo }) => {
      const preparado = prepararEnvio(pendiente.current, guardada.current, cuerpo);
      if (preparado.bloqueada) {
        throw new ErrorSesion(409, undefined, [], 'Hay un resultado por comprobar. Repite esa solicitud o comprueba antes de enviar otros datos.');
      }
      guardada.current = { ruta, intencion: preparado.intencion, cuerpo: preparado.cuerpo, incierta: true };
      try {
        const resultado = await operarTaller(ruta, preparado.cuerpo);
        guardada.current = null;
        pendiente.current = intencionNueva();
        return resultado;
      } catch (error) {
        if (!cerrarEnvio(error)) {
          guardada.current = null;
          pendiente.current = intencionNueva();
        }
        throw error;
      }
    },
    onSuccess: async resultado => {
      fijarRecibo(resultado);
      fijarAviso('');
      await cliente.invalidateQueries({ queryKey: ['taller', actorId] });
    },
    onError: error => fijarAviso(error instanceof ErrorSesion && error.aviso ? error.aviso : 'No se pudo registrar.'),
  });
  async function comprobar() {
    const intencion = guardada.current?.intencion;
    if (!intencion || enviar.isPending) return;
    try {
      const respuesta = await solicitar('/api/taller/operaciones/' + intencion, AbortSignal.timeout(15000));
      fijarRecibo(await respuesta.json());
      fijarAviso('');
      guardada.current = null;
      pendiente.current = intencionNueva();
      await cliente.invalidateQueries({ queryKey: ['taller', actorId] });
    } catch (error) {
      if (error instanceof ErrorSesion && error.estado === 404) fijarAviso('Esa operación no quedó registrada. Puedes confirmarla de nuevo.');
      else if (error instanceof ErrorSesion && [401, 403].includes(error.estado)) fijarAviso('No tienes autorización para comprobarla. Eso no confirma que no se haya guardado.');
      else fijarAviso('Todavía no se pudo comprobar el resultado.');
    }
  }
  return {
    enviar, aviso, recibo, comprobar,
    repetir: () => { if (guardada.current && !enviar.isPending) void enviar.mutate({ ruta: guardada.current.ruta, cuerpo: guardada.current.cuerpo }); },
    incierta: Boolean(guardada.current?.incierta),
  };
}

function Recuperacion({ escritura }) {
  if (!escritura.aviso && !escritura.recibo) return null;
  return <div className="grid gap-2">
    {escritura.aviso && <p role="alert">{escritura.aviso}</p>}
    {(escritura.incierta || escritura.aviso) && <div className="flex flex-wrap gap-2">
      <button type="button" className={secundario} disabled={escritura.enviar.isPending} onClick={escritura.repetir}>Repetir la misma operación</button>
      <button type="button" className={secundario} disabled={escritura.enviar.isPending} onClick={() => void escritura.comprobar()}>Comprobar resultado</button>
    </div>}
    {escritura.recibo && <p role="status" className="rounded-lg border p-3">Constancia {escritura.recibo.constancia}. {escritura.recibo.resumen}</p>}
  </div>;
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
        {trabajo.colectivo.en_elaboracion > 0 || trabajo.individual.en_elaboracion > 0
          ? <Avance actorId={actorId} trabajo={trabajo} origen="en_elaboracion" destino="lista" titulo="Registrar unidades listas" principal />
          : null}
        {trabajo.colectivo.por_hacer > 0 || trabajo.individual.por_hacer > 0
          ? <Avance actorId={actorId} trabajo={trabajo} origen="por_hacer" destino="en_elaboracion" titulo="Iniciar elaboración" principal={trabajo.colectivo.en_elaboracion === 0 && trabajo.individual.en_elaboracion === 0} />
          : null}
        <details className="rounded-xl border bg-card p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">Asignar a graduandos</summary>
          <Asignar actorId={actorId} trabajo={trabajo} />
        </details>
        <details className="rounded-xl border bg-card p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">Corregir una prenda lista</summary>
          <Retrabajo actorId={actorId} trabajo={trabajo} />
        </details>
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

function Avance({ actorId, trabajo, origen, destino, titulo, principal }) {
  const escritura = useEscritura(actorId);
  const [cantidad, fijarCantidad] = useState('');
  const [ambito, fijarAmbito] = useState('colectivo');
  const [personas, fijarPersonas] = useState([]);
  const elegibles = trabajo.asignaciones.filter(persona => persona.estado === origen);
  const colectivo = trabajo.colectivo[origen === 'lista' ? 'listas' : origen];
  const numero = ambito === 'individual'
    ? elegibles.filter(persona => personas.includes(persona.registro_id)).reduce((suma, persona) => suma + persona.cantidad, 0)
    : cantidadEntera(cantidad);
  const disponible = ambito === 'individual' ? elegibles.reduce((suma, persona) => suma + persona.cantidad, 0) : colectivo;
  const errorCantidad = ambito === 'colectivo' && cantidad !== '' && numero === null ? 'Escribe un número entero mayor que cero, sin puntos ni signos.' : '';
  const valido = numero !== null && numero >= 1 && numero <= disponible;
  const clase = principal ? primario : secundario;
  return <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (!valido || escritura.enviar.isPending) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avances', cuerpo: {
      revision: trabajo.revision, ambito, origen, destino, cantidad: numero, registros: ambito === 'individual' ? personas : [],
    } });
  }}>
    <h2 className="font-heading text-lg font-semibold">{titulo}</h2>
    <p className="text-sm">La ceremonia, la prenda y el responsable ya están definidos.</p>
    {colectivo > 0 && elegibles.length > 0 && <div className="flex flex-wrap gap-2">
      <button type="button" className={secundario} aria-pressed={ambito === 'colectivo'} onClick={() => fijarAmbito('colectivo')}>Del grupo colectivo</button>
      <button type="button" className={secundario} aria-pressed={ambito === 'individual'} onClick={() => fijarAmbito('individual')}>De graduandos</button>
    </div>}
    {ambito === 'colectivo' && <label className="grid max-w-xs gap-1 text-sm font-semibold" htmlFor={'cantidad-' + origen}>Cantidad
      <input id={'cantidad-' + origen} inputMode="numeric" className={control} value={cantidad} onChange={evento => fijarCantidad(evento.target.value)} aria-invalid={Boolean(errorCantidad)} />
    </label>}
    {ambito === 'individual' && <fieldset className="grid gap-2"><legend className="text-sm font-semibold">Personas</legend>
      {elegibles.map(persona => <label key={persona.registro_id} className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={personas.includes(persona.registro_id)} onChange={evento => fijarPersonas(actual => evento.target.checked ? [...actual, persona.registro_id] : actual.filter(id => id !== persona.registro_id))} />
        <span className="break-words">{persona.nombre}{persona.programa ? ` · ${persona.programa}` : ''}</span>
      </label>)}
    </fieldset>}
    <p role="status">{errorCantidad || (valido ? `Se pasarán ${numero} de ${etiquetasFabricacion[origen]} a ${etiquetasFabricacion[destino]}.` : `Hay ${disponible} ${etiquetasFabricacion[origen] === 'En elaboración' ? 'en elaboración' : etiquetasFabricacion[origen].toLowerCase()}.`)}</p>
    <button type="submit" className={clase} disabled={!valido || escritura.enviar.isPending}>{escritura.enviar.isPending ? 'Registrando…' : 'Confirmar'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Asignar({ actorId, trabajo }) {
  const escritura = useEscritura(actorId);
  const [buscar, fijarBuscar] = useState('');
  const [elegidas, fijarElegidas] = useState([]);
  const [spec, fijarSpec] = useState({});
  const personas = useTaller(actorId, 'ceremonias/' + trabajo.ceremonia_id + '/inscritos', { q: buscar }, true);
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
      <input id="buscar-asignar" className={control} value={buscar} onChange={evento => fijarBuscar(evento.target.value)} />
    </label>
    <ul className="grid gap-2">{disponibles.map(persona => <li key={persona.id}><label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5" checked={elegidas.includes(persona.id)} onChange={evento => fijarElegidas(actual => evento.target.checked ? [...actual, persona.id] : actual.filter(id => id !== persona.id))} />
      <span>{persona.nombre} · {persona.programa || 'Sin programa'}</span>
    </label></li>)}</ul>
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
  const escritura = useEscritura(actorId);
  const [causa, fijarCausa] = useState('retrabajo');
  const [cantidad, fijarCantidad] = useState('');
  const numero = cantidadEntera(cantidad);
  const destino = causa === 'reposicion' ? 'por_hacer' : 'en_elaboracion';
  const valido = numero !== null && numero <= trabajo.colectivo.listas;
  return <form className="mt-3 grid gap-3" onSubmit={evento => {
    evento.preventDefault();
    if (!valido || escritura.enviar.isPending) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avances', cuerpo: {
      revision: trabajo.revision, ambito: 'colectivo', origen: 'lista', destino, cantidad: numero, registros: [], causa,
    } });
  }}>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="causa-correccion">Motivo
      <select id="causa-correccion" className={control} value={causa} onChange={evento => fijarCausa(evento.target.value)}>
        <option value="retrabajo">Retrabajo: vuelven a elaboración</option>
        <option value="reposicion">Reposición: vuelven a por hacer</option>
      </select>
    </label>
    <label className="grid max-w-xs gap-1 text-sm font-semibold" htmlFor="cantidad-correccion">Cantidad del grupo
      <input id="cantidad-correccion" className={control} value={cantidad} onChange={evento => fijarCantidad(evento.target.value)} />
    </label>
    <button type="submit" className={secundario} disabled={!valido || escritura.enviar.isPending}>Confirmar corrección</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Reconocer({ actorId, trabajo }) {
  const escritura = useEscritura(actorId);
  return <form onSubmit={evento => { evento.preventDefault(); if (!escritura.enviar.isPending) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/reconocimiento', cuerpo: { revision: trabajo.revision } }); }}>
    <button type="submit" className={secundario} disabled={escritura.enviar.isPending}>Ya revisé el cambio</button>
    <p className="mt-2 text-sm">Revisar el cambio no modifica la cantidad confirmada.</p>
    <Recuperacion escritura={escritura} />
  </form>;
}

function AvisoManual({ actorId, trabajo, aviso }) {
  const escritura = useEscritura(actorId);
  return <form className="rounded-lg border p-3" onSubmit={evento => { evento.preventDefault(); if (!escritura.enviar.isPending) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avisos/' + aviso.id + '/cierre', cuerpo: { revision: trabajo.revision } }); }}>
    <p>Aviso manual: {aviso.texto}</p>
    <button type="submit" className={'mt-2 ' + secundario} disabled={escritura.enviar.isPending}>Cerrar aviso</button>
    <p className="mt-2 text-sm">Cerrar el aviso no cambia cantidades ni existencias.</p>
    <Recuperacion escritura={escritura} />
  </form>;
}

function CapacidadYAviso({ actorId, trabajo }) {
  const escritura = useEscritura(actorId);
  const aviso = useEscritura(actorId);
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

export function PreparacionCeremonia({ actorId, ceremoniaId }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/necesidades', {}, true);
  const articulos = useTaller(actorId, 'articulos', { estado: 'activos', q: '' }, true);
  const responsables = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/responsables', {}, true);
  const datos = datosAutorizados(consulta);
  return <section className="grid gap-3">
    <h2 className="font-heading text-lg font-semibold">Preparación</h2>
    <p className="text-sm">Inscritos, estimación y prendas confirmadas son cantidades distintas.</p>
    <Aviso consulta={consulta} />
    <ul className="grid gap-3">{datos?.data.map(fila => <li key={fila.id}><Necesidad actorId={actorId} ceremoniaId={ceremoniaId} fila={fila} articulos={datosAutorizados(articulos)?.data ?? []} responsables={datosAutorizados(responsables)?.data ?? []} /></li>)}</ul>
    <NuevaNecesidad actorId={actorId} ceremoniaId={ceremoniaId} articulos={datosAutorizados(articulos)?.data ?? []} responsables={datosAutorizados(responsables)?.data ?? []} />
  </section>;
}

function Necesidad({ actorId, ceremoniaId, fila, articulos, responsables }) {
  const escritura = useEscritura(actorId);
  const [estado, fijarEstado] = useState(fila.estado_necesidad);
  const confirmada = fila.estado_necesidad === 'confirmado';
  return <article className="rounded-xl border bg-card p-4">
    <h3 className="font-semibold">{nombreArticulo(fila)}</h3>
    <p className="text-sm">{confirmada ? `Confirmadas ${fila.saldos.confirmadas}. Listas ${fila.saldos.listas}.` : fila.estado_necesidad === 'no_requerido' ? 'No requerido' : 'Por definir'}</p>
    <form className="mt-3 grid gap-3" onSubmit={evento => {
      evento.preventDefault();
      if (escritura.enviar.isPending) return;
      const formulario = new FormData(evento.currentTarget);
      void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id, cuerpo: {
        revision: fila.revision, estado, articulo_id: formulario.get('articulo') ? Number(formulario.get('articulo')) : null,
        cantidad: estado === 'confirmado' ? cantidadEntera(formulario.get('cantidad')) : null,
        plazo: String(formulario.get('plazo') ?? '') || null,
        responsable_id: formulario.get('responsable') ? Number(formulario.get('responsable')) : null,
        causa: String(formulario.get('causa') ?? ''),
      } });
    }}>
      {!confirmada && <label className="grid gap-1 text-sm font-semibold" htmlFor={'decision-' + fila.id}>Decisión
        <select id={'decision-' + fila.id} className={control} value={estado} onChange={evento => fijarEstado(evento.target.value)}>
          <option value="por_definir">Por definir</option><option value="no_requerido">No requerido</option><option value="confirmado">Confirmado</option>
        </select>
      </label>}
      {!confirmada && estado === 'confirmado' && <>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'articulo-' + fila.id}>Artículo
          <select id={'articulo-' + fila.id} name="articulo" className={control} defaultValue={fila.referencia ? articulos.find(item => item.referencia === fila.referencia)?.id ?? '' : ''}>
            <option value="">Elige el artículo</option>
            {articulos.map(articulo => <option key={articulo.id} value={articulo.id}>{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'cantidad-' + fila.id}>Cantidad<input id={'cantidad-' + fila.id} name="cantidad" className={control} defaultValue={fila.saldos.confirmadas ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'plazo-' + fila.id}>Plazo<input id={'plazo-' + fila.id} name="plazo" type="date" className={control} defaultValue={fila.plazo ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'responsable-' + fila.id}>Responsable
          <select id={'responsable-' + fila.id} name="responsable" className={control} defaultValue=""><option value="">Sin responsable</option>{responsables.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}</select>
        </label>
      </>}
      {confirmada && <>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'cantidad-' + fila.id}>Cantidad confirmada<input id={'cantidad-' + fila.id} name="cantidad" className={control} defaultValue={fila.saldos.confirmadas ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'plazo-' + fila.id}>Plazo<input id={'plazo-' + fila.id} name="plazo" type="date" className={control} defaultValue={fila.plazo ?? ''} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'causa-' + fila.id}>Por qué cambia<input id={'causa-' + fila.id} name="causa" className={control} required /></label>
      </>}
      <button type="submit" className={secundario} disabled={escritura.enviar.isPending}>{confirmada ? 'Corregir cantidad' : 'Guardar decisión'}</button>
      <Recuperacion escritura={escritura} />
    </form>
  </article>;
}

function NuevaNecesidad({ actorId, ceremoniaId, articulos, responsables }) {
  const escritura = useEscritura(actorId);
  const [estado, fijarEstado] = useState('por_definir');
  return <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.enviar.isPending) return;
    const formulario = new FormData(evento.currentTarget);
    void escritura.enviar.mutate({ ruta: '/api/taller/ceremonias/' + ceremoniaId + '/necesidades', cuerpo: {
      finalidad: String(formulario.get('finalidad') ?? ''), articulo_id: formulario.get('articulo') ? Number(formulario.get('articulo')) : null,
      estado, cantidad: estado === 'confirmado' ? cantidadEntera(formulario.get('cantidad')) : null,
      plazo: String(formulario.get('plazo') ?? '') || null, responsable_id: formulario.get('responsable') ? Number(formulario.get('responsable')) : null,
    } });
  }}>
    <h3 className="font-semibold">Nueva necesidad</h3>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="finalidad">Para qué se prepara<input id="finalidad" name="finalidad" className={control} required /></label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="estado-necesidad">Decisión
      <select id="estado-necesidad" className={control} value={estado} onChange={evento => fijarEstado(evento.target.value)}>
        <option value="por_definir">Por definir</option><option value="no_requerido">No requerido</option><option value="confirmado">Confirmado</option>
      </select>
    </label>
    {estado !== 'por_definir' && <label className="grid gap-1 text-sm font-semibold" htmlFor="articulo-necesidad">Artículo
      <select id="articulo-necesidad" name="articulo" className={control}><option value="">Sin artículo</option>{articulos.map(articulo => <option key={articulo.id} value={articulo.id}>{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</option>)}</select>
    </label>}
    {estado === 'confirmado' && <>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="cantidad-necesidad">Cantidad<input id="cantidad-necesidad" name="cantidad" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="plazo-necesidad">Plazo<input id="plazo-necesidad" name="plazo" type="date" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="responsable-necesidad">Responsable
        <select id="responsable-necesidad" name="responsable" className={control}><option value="">Sin responsable</option>{responsables.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}</select>
      </label>
    </>}
    <button type="submit" className={primario} disabled={escritura.enviar.isPending}>Guardar necesidad</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

export function ArticulosPreparacion({ actorId, titulo, alVolver }) {
  const [busqueda, fijarBusqueda] = useState('');
  const consulta = useTaller(actorId, 'articulos', { q: busqueda, estado: 'todos' }, true);
  const escritura = useEscritura(actorId);
  const estado = useEscritura(actorId);
  const datos = datosAutorizados(consulta);
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Artículos" icono={Shirt} ayuda={<AyudaModulo id="articulos-taller" />}
      descripcion="La referencia identifica la prenda. Un artículo inactivo conserva el trabajo ya hecho." />
    <form className="flex flex-wrap items-end gap-3" onSubmit={evento => { evento.preventDefault(); fijarBusqueda(String(new FormData(evento.currentTarget).get('q') ?? '').trim()); }}>
      <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-articulo">Nombre o referencia<input id="buscar-articulo" name="q" className={control} /></label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <Aviso consulta={consulta} />
    <ul className="grid gap-2">{datos?.data.map(articulo => <li key={articulo.id} className="rounded-xl border bg-card p-4">
      <p className="font-semibold">{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</p>
      <p className="text-sm">Referencia {articulo.referencia} · {articulo.unidad} · {articulo.activo ? 'Activo' : 'Inactivo'}</p>
      <p className="text-sm">{articulo.campos.map(campo => etiquetasCampo[campo] || campo).join(', ') || 'Sin características adicionales'}</p>
      <button type="button" className={'mt-3 ' + secundario} disabled={estado.enviar.isPending} onClick={() => void estado.enviar.mutate({ ruta: '/api/taller/articulos/' + articulo.id + '/estado', cuerpo: { revision: articulo.revision, activo: !articulo.activo } })}>{articulo.activo ? 'Desactivar' : 'Activar'}</button>
    </li>)}</ul>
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
