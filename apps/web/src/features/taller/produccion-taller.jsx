import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Factory, Shirt, UserRound, UsersRound } from 'lucide-react';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo, GrupoEtiquetas } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { accesoRetirado, cantidadEntera, datosAutorizados, etiquetasFabricacion, useTaller, validarCantidad } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import { LlevarAlInventario } from './inventario-taller';
import { useRegreso } from './regreso-taller';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { buttonVariants } from '@/shared/ui/button';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { filtrosProduccion } from './filtros-produccion';

const control = 'campo-base bg-card';
const primario = buttonVariants();
const secundario = buttonVariants({ variant: 'outline' });
const etiquetasCampo = { color: 'Color', talla: 'Talla', medida_prenda: 'Medida de la prenda', bordado: 'Bordado', texto: 'Texto' };
const ejemplosCampo = { color: 'azul', talla: 'M', medida_prenda: '1,20 m de largo', bordado: 'María Gómez', texto: 'Promoción 2027' };
// * Lo que normalmente es distinto en cada persona. El color suele compartirse.
const camposPersonales = ['bordado', 'texto', 'medida_prenda', 'talla'];
const textoCancelada = 'La ceremonia está cancelada: no se prepara nada nuevo. El historial y las devoluciones siguen disponibles.';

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

function Barra({ listas, total, cancelada }) {
  const porcentaje = total > 0 ? Math.round((listas / total) * 100) : 0;
  return <div>
    <div className="h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${listas} de ${total} listas`}>
      <div className="h-full bg-exito" style={{ width: `${porcentaje}%` }} />
    </div>
    <p className="mt-2 text-sm">{listas} de {total} listas.{!cancelada && (total - listas <= 0 ? ' No falta ninguna.' : total - listas === 1 ? ' Falta 1.' : ` Faltan ${total - listas}.`)}</p>
  </div>;
}

export function ColaProduccion({ actorId, filtros, alAbrir, alFiltrar, alPaginar, titulo, volvioDe }) {
  const consulta = useTaller(actorId, 'produccion', filtros, true);
  const datos = datosAutorizados(consulta);
  useRegreso(volvioDe && 'abrir-trabajo-' + volvioDe, Boolean(datos));
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Producción" icono={Factory} ayuda={<AyudaModulo id="produccion-taller" />}
      descripcion="Primero lo que tiene unidades pendientes, desde el plazo más próximo." acciones={<button type="button" className={secundario} onClick={() => alFiltrar({ vista: 'articulos', trabajo: '', q: '' })}>Artículos</button>} />
    <form className="panel-busqueda" onSubmit={evento => { evento.preventDefault(); alFiltrar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), page: '' }); }}>
      <label htmlFor="buscar-produccion">Institución, ceremonia o prenda
        <input id="buscar-produccion" name="q" type="search" placeholder="Ejemplo: toga, Colegio San José" defaultValue={filtros.q || ''} className={control} autoComplete="off" />
      </label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <SelectorVistas etiqueta="Filtros de producción" opciones={filtrosProduccion} actual={filtros.vista || ''} alElegir={vista => alFiltrar({ vista, page: '' })} />
    <Aviso consulta={consulta} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4">No hay trabajos con esos datos.</p>}
    <div className="grid gap-3 xl:grid-cols-2">{datos?.data.map(trabajo => {
      const pendientes = trabajo.cancelada ? 0 : trabajo.saldos.pendientes;
      const riesgo = trabajo.estimacion.riesgo_jornadas > 0;
      return <article key={trabajo.id} className={'flex flex-col rounded-xl border bg-card p-4 ' + (pendientes > 0 && (riesgo || trabajo.plazo_estado === 'vencido') ? 'border-aviso' : '')}>
        <EncabezadoTarjeta estado={trabajo.cancelada ? <EstadoOperativo tono="error">Ceremonia cancelada</EstadoOperativo>
          : <EstadoOperativo tono={pendientes > 0 ? 'info' : 'exito'}>{pendientes > 0 ? `Pendientes ${pendientes} de ${trabajo.saldos.confirmadas}` : 'Todo listo'}</EstadoOperativo>}>
          <h2 className="font-heading text-xl font-semibold">{nombreArticulo(trabajo)}</h2>
        </EncabezadoTarjeta>
        {trabajo.articulo && <p className="break-words font-semibold">{trabajo.finalidad}</p>}
        <p className="mt-1">{trabajo.institucion} · {trabajo.ceremonia}</p>
        <p className="text-sm text-muted-foreground">Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)} · {trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Plazo por definir'}</p>
        <GrupoEtiquetas className="mt-3">
          {pendientes > 0 && trabajo.plazo_estado === 'vencido' && <EstadoOperativo tono="aviso">Plazo vencido</EstadoOperativo>}
          {riesgo && <EstadoOperativo tono="aviso">Riesgo de retraso</EstadoOperativo>}
          {trabajo.diferencias.length > 0 && <EstadoOperativo tono="aviso">Por revisar</EstadoOperativo>}
          {pendientes > 0 && trabajo.estimacion.estado !== 'calculada' && <EstadoOperativo>Sin estimación</EstadoOperativo>}
        </GrupoEtiquetas>
        {trabajo.avisos.map(aviso => <p key={aviso.id} className="mt-2 flex items-start gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />Aviso de material: {aviso.texto}</p>)}
        <div className="mt-auto pt-4"><button type="button" id={'abrir-trabajo-' + trabajo.id} className={buttonVariants({ className: 'sm:w-full' })} aria-label={'Abrir trabajo ' + nombreArticulo(trabajo) + ' · ' + trabajo.finalidad + ' · ' + trabajo.ceremonia} onClick={() => alAbrir(trabajo.id)}>Abrir trabajo</button></div>
      </article>;
    })}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de producción" cambiar={alPaginar} />}
  </>;
}

const textoDespacho = persona => {
  if (persona.prestadas > 0) return `Prestada ${persona.prestadas}${persona.devueltas > 0 ? ` · devuelta ${persona.devueltas}` : ''}`;
  if (persona.entregadas > 0) return `Entregada ${persona.entregadas}`;
  return 'Sin entrega registrada a su nombre';
};

/** Corrige las características de una persona o quita su asignación antes de que la prenda esté lista. */
function CorregirAsignacion({ actorId, trabajo, persona, alCerrar }) {
  const escritura = useEscritura(actorId, trabajo.id, 'corregir-' + persona.registro_id, 'Corregir la asignación de un graduando');
  const [spec, fijarSpec] = useState(() => persona.especificacion ?? {});
  const [causa, fijarCausa] = useState('');
  const [error, fijarError] = useState('');
  const [quitar, fijarQuitar] = useState(false);
  useEffect(() => { if (escritura.recibo) alCerrar(); }, [escritura.recibo]);
  const enviar = accion => {
    if (escritura.ocupada) return;
    if (!causa.trim()) { fijarError('Escribe por qué se corrige.'); return; }
    fijarError('');
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/asignaciones/' + persona.registro_id, cuerpo: {
      revision: trabajo.revision, accion, causa: causa.trim(), especificacion: accion === 'especificacion' ? spec : {},
    }, contexto: resumirContexto(nombreArticulo(trabajo), persona.nombre, trabajo.ceremonia) });
  };
  const idCausa = 'causa-asignacion-' + persona.registro_id;
  const servidor = escritura.campos ?? {};
  return <form className="mt-3 grid gap-3 border-t pt-3" noValidate onSubmit={evento => { evento.preventDefault(); if (trabajo.campos.length) enviar('especificacion'); }}>
    <CamposEspecificacion campos={trabajo.campos} valor={spec} alCambiar={fijarSpec} prefijo={'corregir-' + persona.registro_id + '-'} />
    <ErrorCampo id={'error-especificacion-' + persona.registro_id} texto={servidor.especificacion} />
    <label className="grid gap-1 text-sm font-semibold" htmlFor={idCausa}>Por qué se corrige
      <input id={idCausa} placeholder="Ejemplo: cambió la talla" className={control} value={causa} maxLength={120} onChange={evento => { fijarCausa(evento.target.value); fijarError(''); }} aria-invalid={Boolean(error || servidor.causa)} />
      <ErrorCampo id={'error-' + idCausa} texto={error || servidor.causa} />
    </label>
    <div className="flex flex-wrap gap-2">
      {trabajo.campos.length > 0 && <button type="submit" className={primario} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Guardar corrección'}</button>}
      {persona.estado === 'por_hacer' && <button type="button" className={secundario} disabled={escritura.ocupada} onClick={() => { if (!causa.trim()) { fijarError('Escribe por qué se corrige.'); return; } fijarQuitar(true); }}>Quitar asignación</button>}
    </div>
    <ConfirmacionAccion abierta={quitar} cambiar={fijarQuitar} titulo="Quitar la asignación" accion="Quitar asignación"
      descripcion={`${persona.nombre} dejará de tener esta prenda asignada. La prenda vuelve al grupo y se puede asignar a otra persona.`}
      confirmar={() => { fijarQuitar(false); enviar('quitar'); }} />
    <Recuperacion escritura={escritura} />
  </form>;
}

/** Quién espera una prenda de este trabajo y qué hay que hacerle, sin abrir ficha por ficha. */
function GraduandosDelTrabajo({ actorId, trabajo }) {
  const [abierta, fijarAbierta] = useState(null);
  if (trabajo.asignaciones.length === 0) return null;
  return <section className="grid gap-3" aria-labelledby="titulo-graduandos-trabajo">
    <h2 id="titulo-graduandos-trabajo" className="font-heading text-lg font-semibold">Graduandos de este trabajo ({trabajo.asignaciones.length})</h2>
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{trabajo.asignaciones.map(persona => {
      const { bordado, ...resto } = persona.especificacion ?? {};
      const corregible = !trabajo.cancelada && trabajo.integridad !== 'inconsistente' && persona.estado !== 'lista';
      const editando = corregible && abierta === persona.registro_id;
      return <li key={persona.registro_id} className={'flex flex-col rounded-xl border bg-card p-4' + (editando ? ' sm:col-span-2 xl:col-span-3' : '')}>
        <EncabezadoTarjeta estado={<EstadoOperativo tono={persona.estado === 'lista' ? 'exito' : 'info'}>{etiquetasFabricacion[persona.estado]} · {persona.cantidad}</EstadoOperativo>}><p className="font-semibold">{persona.nombre}</p></EncabezadoTarjeta>
        {persona.programa && <p className="text-sm text-muted-foreground">{persona.programa}</p>}
        {bordado && <p className="mt-2 break-words"><span className="text-sm text-muted-foreground">Bordado </span><strong className="text-lg">{bordado}</strong></p>}
        {textoEspecificacion(resto) && <p className="mt-1 break-words text-sm">{textoEspecificacion(resto)}</p>}
        {persona.especificacion_anterior && <p className="mt-2 rounded-lg border border-aviso bg-aviso-suave p-2 text-sm">La especificación cambió después de empezar esta prenda. Revísala.</p>}
        <GrupoEtiquetas className="mt-3"><EstadoOperativo frase>{textoDespacho(persona)}</EstadoOperativo></GrupoEtiquetas>
        {corregible && <div className="mt-auto pt-3"><button type="button" className={buttonVariants({ variant: 'outline', className: 'sm:w-full' })} aria-expanded={editando} aria-label={(editando ? 'Cerrar sin guardar la corrección de ' : 'Corregir la asignación de ') + persona.nombre} onClick={() => fijarAbierta(editando ? null : persona.registro_id)}>{editando ? 'Cerrar sin guardar' : 'Corregir'}</button></div>}
        {editando && <CorregirAsignacion actorId={actorId} trabajo={trabajo} persona={persona} alCerrar={() => fijarAbierta(null)} />}
      </li>;
    })}</ul>
  </section>;
}

/** Una línea del historial en lenguaje de Taller: de dónde sale cada cantidad y quién la movió. */
function textoHistorial(fila) {
  if (fila.tipo === 'necesidad') {
    const { cantidad_anterior: antes, cantidad_nueva: despues } = fila;
    if (fila.asignadas) return `${fila.asignadas === 1 ? 'Se asignó 1' : `Se asignaron ${fila.asignadas}`} a graduandos dentro de las confirmadas; no aumenta la cantidad.`;
    if (antes === null && despues !== null) return despues === 1 ? 'Se confirmó 1.' : `Se confirmaron ${despues}.`;
    if (antes !== null && despues !== null && antes !== despues) return `Confirmadas de ${antes} a ${despues}: ${fila.causa}.`;
    return fila.causa.endsWith('.') ? fila.causa : fila.causa + '.';
  }
  const grupo = fila.ambito === 'individual' ? 'de graduandos' : 'del grupo colectivo';
  return `${fila.cantidad} ${grupo} de ${etiquetasFabricacion[fila.origen]} a ${etiquetasFabricacion[fila.destino]}.${fila.causa ? ` ${fila.causa}.` : ''}`;
}

export function DetalleProduccion({ actorId, trabajoId, alVolver, titulo, alAbrirCeremonia, alAbrirArticulo }) {
  const consulta = useTaller(actorId, 'produccion/' + trabajoId, {}, Boolean(trabajoId));
  const historial = useTaller(actorId, 'produccion/' + trabajoId + '/historial', {}, Boolean(trabajoId));
  const trabajo = datosAutorizados(consulta)?.data;
  const [verHistorial, fijarHistorial] = useState(8);
  const filas = datosAutorizados(historial)?.data ?? [];
  return <>
    <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={alVolver}><ArrowLeft aria-hidden="true" />Volver a producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={trabajo ? nombreArticulo(trabajo) : 'Trabajo'} icono={Shirt} ayuda={<AyudaModulo id="avance-taller" />}
      descripcion={trabajo ? `${trabajo.institucion} · ${trabajo.ceremonia}` : 'Prepara y registra el avance.'} />
    <Aviso consulta={consulta} />
    {trabajo && <>
      <section className="grid gap-2 rounded-xl border bg-card p-4" aria-label="Identificación del trabajo">
        <p>Referencia {trabajo.referencia || 'sin referencia'}</p>
        <p>Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)}</p>
        <p>{trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Plazo por definir'}</p>
        <p>{trabajo.responsable ? `Responsable ${trabajo.responsable}` : 'Sin responsable'}</p>
        <div className="flex flex-wrap gap-2">
          {alAbrirCeremonia && <button type="button" className={secundario} onClick={() => alAbrirCeremonia(trabajo.ceremonia_id)}>Ver la ceremonia</button>}
          {alAbrirArticulo && trabajo.articulo_id && <button type="button" className={secundario} onClick={() => alAbrirArticulo(trabajo.articulo_id)}>Ver existencias del artículo</button>}
        </div>
      </section>
      <section className="grid gap-3 rounded-xl border bg-card p-4" aria-label="Avance">
        <GrupoEtiquetas>
          <EstadoOperativo tono="info">Confirmadas {trabajo.saldos.confirmadas ?? 0}</EstadoOperativo>
          <EstadoOperativo tono="exito">Listas {trabajo.saldos.listas}</EstadoOperativo>
          {!trabajo.cancelada && <EstadoOperativo>Pendientes {trabajo.saldos.pendientes}</EstadoOperativo>}
        </GrupoEtiquetas>
        <Barra listas={trabajo.saldos.listas} total={trabajo.saldos.confirmadas ?? 0} cancelada={trabajo.cancelada} />
        <p className="text-sm">{trabajo.cancelada ? 'Al cancelar quedaban sin terminar: ' : ''}Por hacer {trabajo.saldos.por_hacer}. En elaboración {trabajo.saldos.en_elaboracion}.</p>
      </section>
      {trabajo.cancelada && <p role="status" className="rounded-lg border border-error p-3 font-semibold">{textoCancelada}</p>}
      <section className="grid gap-2" aria-label="Avisos">
        {trabajo.estimacion.riesgo_jornadas > 0 && <p className="flex gap-2 rounded-lg border border-aviso bg-aviso-suave p-3"><AlertTriangle className="size-5 shrink-0" aria-hidden="true" />{trabajo.estimacion.texto}</p>}
        {!trabajo.cancelada && trabajo.plazo_estado === 'vencido' && trabajo.saldos.pendientes > 0 && <p className="rounded-lg border border-aviso bg-aviso-suave p-3">El plazo de preparación ya pasó.</p>}
        {!trabajo.cancelada && trabajo.estimacion.estado !== 'calculada' && <p className="rounded-lg border p-3">{trabajo.estimacion.texto}</p>}
        {trabajo.diferencias.map(texto => <p key={texto} className="rounded-lg border p-3" role="status">{texto}</p>)}
        {trabajo.avisos.map(aviso => <AvisoManual key={aviso.id} actorId={actorId} trabajo={trabajo} aviso={aviso} />)}
        {trabajo.por_reconocer && <Reconocer actorId={actorId} trabajo={trabajo} />}
      </section>
      <GraduandosDelTrabajo actorId={actorId} trabajo={trabajo} />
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
      {trabajo.integridad === 'inconsistente' ? <p role="alert">Las cantidades no cuadran. No registres otro avance.</p> : !trabajo.cancelada && <>
        <Avance actorId={actorId} trabajo={trabajo} origen="en_elaboracion" destino="lista" titulo="Registrar unidades listas" nombre="listas" principal={trabajo.colectivo.en_elaboracion > 0 || trabajo.individual.en_elaboracion > 0} />
        <Avance actorId={actorId} trabajo={trabajo} origen="por_hacer" destino="en_elaboracion" titulo="Iniciar elaboración" nombre="elaborar" principal={trabajo.colectivo.en_elaboracion === 0 && trabajo.individual.en_elaboracion === 0 && (trabajo.colectivo.por_hacer > 0 || trabajo.individual.por_hacer > 0)} />
        {trabajo.colectivo.por_hacer > 0 && <details className="rounded-xl border bg-card px-4 py-1 open:pb-4">
          <summary className="cursor-pointer py-3 font-semibold">Asignar a graduandos</summary>
          <Asignar actorId={actorId} trabajo={trabajo} />
        </details>}
        {(trabajo.colectivo.listas > 0 || trabajo.individual.listas > 0) && <details className="rounded-xl border bg-card px-4 py-1 open:pb-4">
          <summary className="cursor-pointer py-3 font-semibold">Corregir una prenda lista</summary>
          {trabajo.corregibles === 0
            ? <p className="mt-3 text-sm">Las prendas listas de este trabajo ya entraron al inventario o salieron para la ceremonia. Taller todavía no tiene un paso para rehacerlas: avisa a Administración.</p>
            : <Retrabajo actorId={actorId} trabajo={trabajo} />}
        </details>}
        <details className="rounded-xl border bg-card px-4 py-1 open:pb-4">
          <summary className="cursor-pointer py-3 font-semibold">Capacidad y materiales</summary>
          <CapacidadYAviso actorId={actorId} trabajo={trabajo} />
        </details>
      </>}
      {trabajo.integridad !== 'inconsistente' && <LlevarAlInventario actorId={actorId} trabajo={trabajo} />}
      <section aria-label="Historial">
        <h2 className="font-heading text-lg font-semibold">Historial</h2>
        <Aviso consulta={historial} />
        <ul className="mt-2 grid gap-2">{filas.slice(0, verHistorial).map(fila => <li key={fila.clave ?? fila.id} className="rounded-lg border p-3 text-sm">
          {fechaColombiana(fila.fecha.slice(0, 10))} {horaColombiana(fila.fecha.slice(11, 19))}: {textoHistorial(fila)} {fila.actor}.
        </li>)}</ul>
        {filas.length > verHistorial && <button type="button" className={'mt-3 ' + secundario} onClick={() => fijarHistorial(valor => valor + 8)}>Ver más del historial</button>}
      </section>
    </>}
  </>;
}

function Avance({ actorId, trabajo, origen, destino, titulo, nombre, principal, causa = null, maximo = null }) {
  const escritura = useEscritura(actorId, trabajo.id, nombre, titulo);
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
  const enGrupo = ambito === 'individual' ? elegibles.reduce((suma, persona) => suma + persona.cantidad, 0) : colectivo;
  const disponible = maximo === null ? enGrupo : Math.min(enGrupo, maximo);
  const errorCantidad = ambito === 'colectivo' && cantidad !== '' && numero === null ? 'Escribe un número entero mayor que cero, sin puntos ni signos.' : '';
  const valido = numero !== null && numero >= 1 && numero <= disponible && (ambito === 'colectivo' ? colectivo > 0 : personas.length > 0);
  const clase = principal ? primario : secundario;
  return <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (!valido || escritura.ocupada) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avances', cuerpo: {
      revision: trabajo.revision, ambito, origen, destino, cantidad: numero, registros: ambito === 'individual' ? personas : [], causa,
    }, contexto: resumirContexto(nombreArticulo(trabajo), `${numero} · ${etiquetasFabricacion[origen]} → ${etiquetasFabricacion[destino]}`, trabajo.ceremonia) });
  }}>
    <h2 className="font-heading text-lg font-semibold">{titulo}</h2>
    {colectivo > 0 && elegibles.length > 0 && <SelectorVistas etiqueta="De dónde salen" actual={ambito} alElegir={fijarAmbito}
      opciones={[{ id: 'colectivo', nombre: 'Del grupo colectivo', icono: UsersRound }, { id: 'individual', nombre: 'De graduandos', icono: UserRound }]} />}
    {ambito === 'colectivo' && colectivo > 0 && <label className="grid max-w-xs gap-1 text-sm font-semibold" htmlFor={'cantidad-' + nombre}>Cantidad
      <input id={'cantidad-' + nombre} placeholder="Ejemplo: 10" inputMode="numeric" className={control} value={cantidad} onChange={evento => fijarCantidad(evento.target.value)} aria-invalid={Boolean(errorCantidad)} />
    </label>}
    {ambito === 'individual' && <fieldset className="grid gap-2"><legend className="text-sm font-semibold">Personas</legend>
      {elegibles.map(persona => <label key={persona.registro_id} className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={personas.includes(persona.registro_id)} onChange={evento => fijarPersonas(actual => evento.target.checked ? [...actual, persona.registro_id] : actual.filter(id => id !== persona.registro_id))} />
        <span className="break-words">{persona.nombre}{persona.programa ? ` · ${persona.programa}` : ''}</span>
      </label>)}
    </fieldset>}
    <p role="status">{errorCantidad || (valido ? `Se pasarán ${numero} de ${etiquetasFabricacion[origen]} a ${etiquetasFabricacion[destino]}.` : `Hay ${disponible} ${origen === 'en_elaboracion' ? 'en elaboración' : origen === 'lista' ? (disponible === 1 ? 'lista' : 'listas') : 'por hacer'}.`)}</p>
    <button type="submit" className={clase} disabled={!valido || escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Confirmar'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function Asignar({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'asignar', 'Asignar prendas a graduandos');
  const [buscar, fijarBuscar] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const [elegidas, fijarElegidas] = useState([]);
  const [spec, fijarSpec] = useState({});
  const [porConfirmar, fijarPorConfirmar] = useState(false);
  useEffect(() => { if (escritura.recibo) { fijarElegidas([]); fijarSpec({}); fijarBuscar(''); fijarPagina(1); } }, [escritura.recibo]);
  const personas = useTaller(actorId, 'ceremonias/' + trabajo.ceremonia_id + '/inscritos', { q: buscar, page: String(pagina) }, true);
  const disponibles = (datosAutorizados(personas)?.data ?? []).filter(persona => persona.clasificacion === 'efectivo' && persona.coincidencia !== 'indistinguible' && !trabajo.asignaciones.some(item => item.registro_id === persona.id));
  const valido = elegidas.length > 0 && elegidas.length <= trabajo.colectivo.por_hacer;
  const repetidas = elegidas.length > 1 ? camposPersonales.filter(campo => trabajo.campos.includes(campo) && (spec[campo] ?? '').trim()) : [];
  const enviar = () => void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/asignaciones', cuerpo: {
    revision: trabajo.revision, cantidad: elegidas.length, registros: elegidas, especificacion: spec,
  }, contexto: resumirContexto(nombreArticulo(trabajo), elegidas.length === 1 ? '1 graduando' : `${elegidas.length} graduandos`, trabajo.ceremonia) });
  return <form className="mt-3 grid gap-3" onSubmit={evento => {
    evento.preventDefault();
    if (!valido || escritura.ocupada) return;
    if (repetidas.length) fijarPorConfirmar(true);
    else enviar();
  }}>
    <p className="text-sm">Puedes asignar {trabajo.colectivo.por_hacer} del grupo. Esto no aumenta las confirmadas.</p>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="buscar-asignar">Nombre del graduando
      <input id="buscar-asignar" placeholder="Ejemplo: María Gómez" className={control} value={buscar} onChange={evento => { fijarBuscar(evento.target.value); fijarPagina(1); }} />
    </label>
    <ul className="grid gap-2">{disponibles.map(persona => <li key={persona.id}><label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5" checked={elegidas.includes(persona.id)} onChange={evento => fijarElegidas(actual => evento.target.checked ? [...actual, persona.id] : actual.filter(id => id !== persona.id))} />
      <span>{persona.nombre} · {persona.programa || 'Sin programa'}</span>
    </label></li>)}</ul>
    {datosAutorizados(personas)?.last_page > 1 && <Paginador pagina={datosAutorizados(personas).current_page} ultima={datosAutorizados(personas).last_page} total={datosAutorizados(personas).total} desde={datosAutorizados(personas).from} hasta={datosAutorizados(personas).to} ocupado={personas.isFetching} etiqueta="Páginas de graduandos para asignar" cambiar={fijarPagina} />}
    <CamposEspecificacion campos={trabajo.campos} valor={spec} alCambiar={fijarSpec} />
    {elegidas.length > 1 && trabajo.campos.length > 0 && <p className="text-sm">Las características se aplican iguales a las {elegidas.length} personas. Si alguna es distinta, asigna de a una.</p>}
    <button type="submit" className={secundario} disabled={!valido || escritura.ocupada}>Asignar seleccionados</button>
    <ConfirmacionAccion abierta={porConfirmar} cambiar={fijarPorConfirmar} titulo="¿Lo mismo para todas las personas?" accion="Asignar igual a todas"
      descripcion={`Las ${elegidas.length} personas quedarán con ${repetidas.map(campo => `${etiquetasCampo[campo]}: ${spec[campo].trim()}`).join(' · ')}. Si alguna es distinta, cancela y asigna de a una.`}
      confirmar={() => { fijarPorConfirmar(false); enviar(); }} />
    <Recuperacion escritura={escritura} />
  </form>;
}

function CamposEspecificacion({ campos, valor, alCambiar, prefijo = '' }) {
  if (!campos?.length) return null;
  return <fieldset className="grid gap-2"><legend className="text-sm font-semibold">Características de la prenda</legend>
    {campos.map(campo => <label key={campo} className="grid gap-1 text-sm font-semibold" htmlFor={prefijo + 'campo-' + campo}>{etiquetasCampo[campo] || campo}
      <input id={prefijo + 'campo-' + campo} placeholder={'Ejemplo: ' + ejemplosCampo[campo]} className={control} value={valor[campo] || ''} onChange={evento => alCambiar({ ...valor, [campo]: evento.target.value })} />
    </label>)}
  </fieldset>;
}

function Retrabajo({ actorId, trabajo }) {
  const [causa, fijarCausa] = useState('retrabajo');
  const destino = causa === 'reposicion' ? 'por_hacer' : 'en_elaboracion';
  const limitadas = trabajo.corregibles !== undefined && trabajo.corregibles < trabajo.saldos.listas;
  return <div className="mt-3 grid gap-3">
    {limitadas && <p className="text-sm">Solo se {trabajo.corregibles === 1 ? 'puede corregir 1' : `pueden corregir ${trabajo.corregibles}`}: las demás ya entraron al inventario o salieron para la ceremonia.</p>}
    <label className="grid gap-1 text-sm font-semibold" htmlFor="causa-correccion">Motivo
      <select id="causa-correccion" className={control} value={causa} onChange={evento => fijarCausa(evento.target.value)}>
        <option value="retrabajo">Retrabajo: vuelven a elaboración</option>
        <option value="reposicion">Reposición: vuelven a por hacer</option>
      </select>
    </label>
    <Avance actorId={actorId} trabajo={trabajo} origen="lista" destino={destino} titulo="Confirmar corrección" nombre="retrabajo" principal={false} causa={causa} maximo={trabajo.corregibles ?? null} />
  </div>;
}

function Reconocer({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'reconocer', 'Revisar un cambio de la ceremonia');
  return <form onSubmit={evento => { evento.preventDefault(); if (!escritura.ocupada) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/reconocimiento', cuerpo: { revision: trabajo.revision }, contexto: resumirContexto(nombreArticulo(trabajo), trabajo.ceremonia) }); }}>
    <button type="submit" className={secundario} disabled={escritura.ocupada}>Ya revisé el cambio</button>
    <p className="mt-2 text-sm">Revisar el cambio no modifica la cantidad confirmada.</p>
    <Recuperacion escritura={escritura} />
  </form>;
}

function AvisoManual({ actorId, trabajo, aviso }) {
  const escritura = useEscritura(actorId, trabajo.id, 'cerrar-aviso-' + aviso.id, 'Cerrar un aviso de material');
  return <form className="rounded-lg border p-3" onSubmit={evento => { evento.preventDefault(); if (!escritura.ocupada) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avisos/' + aviso.id + '/cierre', cuerpo: { revision: trabajo.revision }, contexto: resumirContexto(aviso.texto, nombreArticulo(trabajo), trabajo.ceremonia) }); }}>
    <p>Aviso manual: {aviso.texto}</p>
    <button type="submit" className={'mt-2 ' + secundario} disabled={escritura.ocupada}>Cerrar aviso</button>
    <p className="mt-2 text-sm">Cerrar el aviso no cambia cantidades ni existencias.</p>
    <Recuperacion escritura={escritura} />
  </form>;
}

function CapacidadYAviso({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'capacidad', 'Guardar la capacidad');
  const aviso = useEscritura(actorId, trabajo.id, 'aviso', 'Publicar un aviso de material');
  const recursos = useTaller(actorId, 'capacidades', {}, true);
  const compatibles = (datosAutorizados(recursos)?.data ?? []).filter(recurso => recurso.unidad === trabajo.unidad);
  const [fechas, fijarFechas] = useState([]);
  const [dia, fijarDia] = useState('');
  const [recursoId, fijarRecurso] = useState('');
  const formularioCapacidad = useRef(null);
  const formularioAviso = useRef(null);
  useEffect(() => { if (escritura.recibo) { formularioCapacidad.current?.reset(); fijarFechas([]); fijarDia(''); fijarRecurso(''); } }, [escritura.recibo]);
  useEffect(() => { if (aviso.recibo) formularioAviso.current?.reset(); }, [aviso.recibo]);
  return <div className="mt-3 grid gap-4">
    {trabajo.recurso && <p>Recurso actual: {trabajo.recurso.nombre}. {trabajo.recurso.unidades_por_jornada} por jornada. Jornadas: {trabajo.recurso.jornadas.map(fecha => fechaColombiana(fecha)).join(', ') || 'ninguna'}.</p>}
    <form ref={formularioCapacidad} className="grid gap-3" onSubmit={evento => {
      evento.preventDefault();
      if (escritura.ocupada) return;
      const datos = new FormData(evento.currentTarget);
      const cuerpo = recursoId
        ? { revision: trabajo.revision, capacidad_id: Number(recursoId) }
        : { revision: trabajo.revision, nombre: String(datos.get('nombre') ?? ''), unidades_por_jornada: cantidadEntera(datos.get('ritmo')), jornadas: fechas };
      if (!recursoId && (cuerpo.unidades_por_jornada === null || fechas.length === 0 || !cuerpo.nombre)) return;
      void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/capacidad', cuerpo, contexto: resumirContexto(nombreArticulo(trabajo), trabajo.ceremonia) });
    }}>
      <h3 className="font-semibold">Capacidad</h3>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="recurso-existente">Usar un recurso ya declarado
        <select id="recurso-existente" className={control} value={recursoId} onChange={evento => fijarRecurso(evento.target.value)}>
          <option value="">Declarar uno nuevo</option>
          {compatibles.map(recurso => <option key={recurso.id} value={recurso.id}>{recurso.nombre} · {recurso.unidades_por_jornada} por jornada</option>)}
        </select>
      </label>
      {!recursoId && <>
        <label className="grid gap-1 text-sm font-semibold" htmlFor="equipo">Nombre del equipo<input id="equipo" placeholder="Ejemplo: Costura" name="nombre" className={control} /></label>
        <label className="grid gap-1 text-sm font-semibold" htmlFor="ritmo">Unidades por jornada<input id="ritmo" placeholder="Ejemplo: 20" name="ritmo" className={control} /></label>
        <div className="panel-busqueda">
          <label htmlFor="dia-jornada">Jornada<CampoFecha id="dia-jornada" value={dia} onChange={evento => fijarDia(evento.target.value)} /></label>
          <button type="button" className={secundario} onClick={() => { if (dia && !fechas.includes(dia)) fijarFechas([...fechas, dia].sort()); fijarDia(''); }}>Agregar jornada</button>
        </div>
        <ul>{fechas.map(fecha => <li key={fecha} className="flex min-h-11 items-center justify-between gap-2"><span>{fechaColombiana(fecha)}</span><button type="button" className={buttonVariants({ variant: 'link', className: 'w-auto' })} onClick={() => fijarFechas(fechas.filter(item => item !== fecha))}>Quitar</button></li>)}</ul>
      </>}
      <button type="submit" className={secundario} disabled={escritura.ocupada}>{recursoId ? 'Usar este recurso' : 'Guardar capacidad'}</button>
      <Recuperacion escritura={escritura} />
    </form>
    <form ref={formularioAviso} className="grid gap-3" onSubmit={evento => {
      evento.preventDefault();
      const texto = String(new FormData(evento.currentTarget).get('texto') ?? '').trim();
      if (!texto || aviso.ocupada) return;
      void aviso.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avisos', cuerpo: { revision: trabajo.revision, texto }, contexto: resumirContexto(texto, nombreArticulo(trabajo), trabajo.ceremonia) });
    }}>
      <h3 className="font-semibold">Aviso manual de material</h3>
      <p className="text-sm">Es una nota para el equipo: no cambia cantidades ni existencias.</p>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="aviso-material">Qué falta<input id="aviso-material" placeholder="Ejemplo: tela azul" name="texto" className={control} maxLength={240} /></label>
      <button type="submit" className={secundario} disabled={aviso.ocupada}>Publicar aviso</button>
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
      <input id={'buscar-' + id} placeholder="Ejemplo: toga azul" className={control} value={buscar} autoComplete="off" onChange={evento => { fijarBuscar(evento.target.value); fijarPagina(1); }} />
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

export function PreparacionCeremonia({ actorId, ceremoniaId, ceremonia, cancelada, alAbrirTrabajo }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/necesidades', {}, true);
  const responsables = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/responsables', {}, true);
  const datos = datosAutorizados(consulta);
  const personas = datosAutorizados(responsables)?.data ?? [];
  // * Una sola edición abierta a la vez: lo demás se lee.
  const [abierta, fijarAbierta] = useState(null);
  return <section className="grid gap-3" aria-labelledby="titulo-necesidades">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="titulo-necesidades" className="scroll-mt-20 font-heading text-xl font-semibold">Necesidades</h2>
      {!cancelada && <button type="button" className={secundario} aria-expanded={abierta === 'nueva'} onClick={() => fijarAbierta(actual => actual === 'nueva' ? null : 'nueva')}>Agregar necesidad</button>}
    </div>
    <p className="text-sm text-muted-foreground">{cancelada ? textoCancelada : 'Inscritos, estimación y prendas confirmadas son cantidades distintas.'}</p>
    <Aviso consulta={consulta} />
    {abierta === 'nueva' && <NuevaNecesidad actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={ceremonia} responsables={personas} alGuardar={() => fijarAbierta(null)} />}
    {datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4">Todavía no hay necesidades en esta ceremonia.</p>}
    <ul className="grid gap-3 lg:grid-cols-2">{datos?.data.map(fila => <li key={fila.id} className={abierta === fila.id ? 'lg:col-span-2' : ''}>
      <Necesidad actorId={actorId} fila={fila} responsables={personas} abierta={!cancelada && abierta === fila.id} alAbrirTrabajo={alAbrirTrabajo}
        alAlternar={abrir => fijarAbierta(abrir ? fila.id : null)} />
    </li>)}</ul>
  </section>;
}

function articuloDe(fila) {
  return fila.articulo_id ? { id: fila.articulo_id, nombre: fila.articulo || 'Artículo', variante: fila.variante, campos: fila.campos } : null;
}

function valoresNecesidad(fila) {
  return {
    estado: fila.estado_necesidad, cantidad: fila.saldos.confirmadas === null ? '' : String(fila.saldos.confirmadas),
    plazo: fila.plazo ?? '', responsable: fila.responsable_id === null ? '' : String(fila.responsable_id), causa: '',
    especificacion: fila.especificacion ?? {}, cambiarEspecificacion: false, articulo: articuloDe(fila),
  };
}

function ErrorCampo({ id, texto }) {
  if (!texto) return null;
  return <span id={id} className="flex items-start gap-1 text-sm font-normal text-error"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{texto}</span>;
}

/**
 * Corrige o resuelve una necesidad. La edición abierta no se descarta si otra persona cambia la revisión:
 * se avisa y el guardado se comprueba contra la revisión en que se basó la edición.
 */
function Necesidad({ actorId, fila, responsables, abierta, alAlternar, alAbrirTrabajo }) {
  const escritura = useEscritura(actorId, fila.id, 'necesidad', 'Guardar la necesidad');
  const [valores, fijarValores] = useState(() => valoresNecesidad(fila));
  const [base, fijarBase] = useState(fila.revision);
  const [editado, fijarEditado] = useState(false);
  const [errores, fijarErrores] = useState({});
  const confirmada = fila.estado_necesidad === 'confirmado';
  const propia = escritura.recibo?.trabajo?.revision === fila.revision;
  const cambioExterno = fila.revision !== base && editado && !propia;
  useEffect(() => {
    if (fila.revision === base) return;
    if (!editado || propia) {
      fijarValores(valoresNecesidad(fila));
      fijarBase(fila.revision);
      fijarEditado(false);
      fijarErrores({});
    }
  }, [fila.revision, propia]);
  const cambiar = cambios => {
    // * Una constancia anterior no se muestra junto a una edición nueva.
    if (escritura.recibo && !escritura.incierta) escritura.limpiar();
    fijarValores(actual => ({ ...actual, ...cambios }));
    fijarEditado(true);
  };
  const piso = fila.saldos.en_elaboracion + fila.saldos.listas + (fila.individual?.por_hacer ?? 0);
  const servidor = escritura.campos ?? {};
  const error = campo => errores[campo] || servidor[campo] || '';
  function guardar(evento) {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const nuevos = {};
    const cuerpo = { revision: base, causa: valores.causa.trim() };
    const pideCantidad = confirmada || valores.estado === 'confirmado';
    if (pideCantidad) {
      const { valor, error: problema } = validarCantidad(valores.cantidad);
      if (problema) nuevos.cantidad = problema;
      else if (confirmada && valor < piso) nuevos.cantidad = `No puede ser menor que ${piso}: hay prendas empezadas, listas o asignadas.`;
      else cuerpo.cantidad = valor;
    }
    if (confirmada) {
      if (!cuerpo.causa) nuevos.causa = 'Escribe por qué cambia la necesidad.';
      cuerpo.plazo = valores.plazo || null;
      if (valores.cambiarEspecificacion) cuerpo.especificacion = valores.especificacion;
    } else {
      cuerpo.estado = valores.estado;
      if (valores.estado === 'confirmado') {
        if (!valores.articulo) nuevos.articulo_id = 'Elige el artículo antes de confirmar.';
        cuerpo.articulo_id = valores.articulo?.id ?? null;
        cuerpo.plazo = valores.plazo || null;
        cuerpo.responsable_id = valores.responsable ? Number(valores.responsable) : null;
        if (valores.articulo?.campos?.length) cuerpo.especificacion = valores.especificacion;
      }
    }
    fijarErrores(nuevos);
    // ! Un valor inválido detiene el guardado completo: no se omite para guardar los demás campos.
    if (Object.keys(nuevos).length) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id, cuerpo, contexto: resumirContexto(nombreArticulo(fila), fila.finalidad, fila.ceremonia) }, {
      onSuccess: recibo => {
        if (!recibo?.trabajo) return;
        fijarValores(valoresNecesidad(recibo.trabajo));
        fijarBase(recibo.trabajo.revision);
        fijarEditado(false);
        fijarErrores({});
        alAlternar(false);
      },
    });
  }
  const alternar = () => {
    if (abierta) { fijarValores(valoresNecesidad(fila)); fijarBase(fila.revision); fijarEditado(false); fijarErrores({}); }
    alAlternar(!abierta);
  };
  const idCantidad = 'cantidad-' + fila.id;
  return <article className="flex h-full flex-col rounded-xl border bg-card p-4">
    <EncabezadoTarjeta estado={<EstadoOperativo tono={confirmada ? 'exito' : fila.estado_necesidad === 'no_requerido' ? 'neutro' : 'aviso'}>{confirmada ? 'Confirmada' : fila.estado_necesidad === 'no_requerido' ? 'No requerido' : 'Por definir'}</EstadoOperativo>}><h3 className="font-semibold">{nombreArticulo(fila)}</h3></EncabezadoTarjeta>
    {fila.articulo && <p className="break-words text-sm">{fila.finalidad}</p>}
    {confirmada && <p className="text-sm">Confirmadas {fila.saldos.confirmadas} · Listas {fila.saldos.listas}</p>}
    {confirmada && <p className="text-sm text-muted-foreground">{fila.plazo ? `Plazo ${fechaColombiana(fila.plazo)}` : 'Plazo por definir'} · {fila.responsable ? `Responsable ${fila.responsable}` : 'Sin responsable'}</p>}
    <div className="mt-auto flex flex-wrap gap-2 pt-3">
      {!fila.cancelada && <button type="button" className={secundario} aria-expanded={abierta} aria-label={(abierta ? 'Cerrar sin guardar ' : confirmada ? 'Editar ' : 'Definir ') + nombreArticulo(fila) + ' · ' + fila.finalidad} onClick={alternar}>{abierta ? 'Cerrar sin guardar' : confirmada ? 'Editar' : 'Definir'}</button>}
      {confirmada && alAbrirTrabajo && <button type="button" className={secundario} aria-label={'Ver trabajo ' + nombreArticulo(fila) + ' · ' + fila.finalidad} onClick={() => alAbrirTrabajo(fila.id)}>Ver trabajo</button>}
    </div>
    {abierta && <>
    {cambioExterno && <div role="status" className="mt-3 grid gap-2 rounded-lg border border-aviso bg-aviso-suave p-3 text-sm">
      <p>Esta necesidad cambió mientras la editabas. Tus cambios siguen aquí. Al guardar se comprobará si todavía se pueden aplicar.</p>
      <button type="button" className={secundario} onClick={() => { fijarValores(valoresNecesidad(fila)); fijarBase(fila.revision); fijarEditado(false); fijarErrores({}); escritura.limpiar(); }}>Cargar los datos actuales</button>
    </div>}
    <form className="mt-3 grid gap-3" noValidate aria-busy={escritura.ocupada} onSubmit={guardar}>
      {!confirmada && <label className="grid gap-1 text-sm font-semibold" htmlFor={'decision-' + fila.id}>Decisión
        <select id={'decision-' + fila.id} className={control} value={valores.estado} onChange={evento => cambiar({ estado: evento.target.value })}>
          <option value="por_definir">Por definir</option><option value="no_requerido">No requerido</option><option value="confirmado">Confirmado</option>
        </select>
      </label>}
      {!confirmada && valores.estado === 'confirmado' && <>
        <SelectorArticulo actorId={actorId} id={'articulo-' + fila.id} elegido={valores.articulo} alElegir={articulo => cambiar({ articulo })} />
        <ErrorCampo id={'error-articulo-' + fila.id} texto={error('articulo_id')} />
      </>}
      {(confirmada || valores.estado === 'confirmado') && <label className="grid gap-1 text-sm font-semibold" htmlFor={idCantidad}>{confirmada ? 'Cantidad confirmada' : 'Cantidad'}
        <input id={idCantidad} placeholder="Ejemplo: 50" inputMode="numeric" className={control} value={valores.cantidad} onChange={evento => cambiar({ cantidad: evento.target.value })}
          aria-invalid={Boolean(error('cantidad'))} aria-describedby={error('cantidad') ? 'error-' + idCantidad : undefined} />
        <ErrorCampo id={'error-' + idCantidad} texto={error('cantidad')} />
      </label>}
      {(confirmada || valores.estado === 'confirmado') && <label className="grid gap-1 text-sm font-semibold" htmlFor={'plazo-' + fila.id}>Plazo
        <CampoFecha id={'plazo-' + fila.id} value={valores.plazo} onChange={evento => cambiar({ plazo: evento.target.value })} />
        <ErrorCampo id={'error-plazo-' + fila.id} texto={error('plazo')} />
      </label>}
      {!confirmada && valores.estado === 'confirmado' && <>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'responsable-' + fila.id}>Responsable
          <select id={'responsable-' + fila.id} className={control} value={valores.responsable} onChange={evento => cambiar({ responsable: evento.target.value })}><option value="">Sin responsable</option>{responsables.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}</select>
        </label>
        <CamposEspecificacion campos={valores.articulo?.campos} valor={valores.especificacion} alCambiar={especificacion => cambiar({ especificacion })} />
      </>}
      {confirmada && <>
        <label className="grid gap-1 text-sm font-semibold" htmlFor={'causa-' + fila.id}>Por qué cambia
          <input id={'causa-' + fila.id} placeholder="Ejemplo: aumentaron los graduandos" className={control} value={valores.causa} maxLength={180} onChange={evento => cambiar({ causa: evento.target.value })}
            aria-invalid={Boolean(error('causa'))} aria-describedby={error('causa') ? 'error-causa-' + fila.id : undefined} />
          <ErrorCampo id={'error-causa-' + fila.id} texto={error('causa')} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5" checked={valores.cambiarEspecificacion} onChange={evento => cambiar({ cambiarEspecificacion: evento.target.checked })} />Cambiar características</label>
        {valores.cambiarEspecificacion && <CamposEspecificacion campos={fila.campos} valor={valores.especificacion} alCambiar={especificacion => cambiar({ especificacion })} />}
      </>}
      <button type="submit" className={primario} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : confirmada ? 'Guardar corrección' : 'Guardar decisión'}</button>
      <Recuperacion escritura={escritura} />
    </form>
    </>}
  </article>;
}

function NuevaNecesidad({ actorId, ceremoniaId, ceremonia, responsables, alGuardar }) {
  const escritura = useEscritura(actorId, 'ceremonia-' + ceremoniaId, 'nueva-necesidad', 'Guardar una necesidad nueva');
  const [estado, fijarEstado] = useState('por_definir');
  const [articulo, fijarArticulo] = useState(null);
  const [spec, fijarSpec] = useState({});
  const [errores, fijarErrores] = useState({});
  const servidor = escritura.campos ?? {};
  // * Se cierra cuando consta el registro, también si se confirmó al comprobarlo. Un fallo no borra nada.
  useEffect(() => { if (escritura.recibo) alGuardar(); }, [escritura.recibo]);
  return <form noValidate className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const formulario = new FormData(evento.currentTarget);
    const nuevos = {};
    const finalidad = String(formulario.get('finalidad') ?? '').trim();
    if (!finalidad) nuevos.finalidad = 'Escribe para qué se prepara.';
    let cantidad = null;
    if (estado === 'confirmado') {
      const revisada = validarCantidad(formulario.get('cantidad'));
      if (revisada.error) nuevos.cantidad = revisada.error;
      cantidad = revisada.valor;
      if (!articulo) nuevos.articulo_id = 'Elige el artículo antes de confirmar.';
    }
    fijarErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    const cuerpo = {
      finalidad, estado,
      articulo_id: estado === 'por_definir' ? null : (articulo?.id ?? null),
      cantidad,
      plazo: estado === 'confirmado' ? String(formulario.get('plazo') ?? '') || null : null,
      responsable_id: estado === 'confirmado' && formulario.get('responsable') ? Number(formulario.get('responsable')) : null,
    };
    if (estado === 'confirmado' && articulo?.campos?.length) cuerpo.especificacion = spec;
    void escritura.enviar.mutate({ ruta: '/api/taller/ceremonias/' + ceremoniaId + '/necesidades', cuerpo, contexto: resumirContexto(finalidad, articulo?.nombre, ceremonia) });
  }}>
    <h3 className="font-semibold">Nueva necesidad</h3>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="finalidad">Para qué se prepara
      <input id="finalidad" placeholder="Ejemplo: togas de los graduandos" name="finalidad" className={control} maxLength={120} aria-invalid={Boolean(errores.finalidad || servidor.finalidad)} />
      <ErrorCampo id="error-finalidad" texto={errores.finalidad || servidor.finalidad} />
    </label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="estado-necesidad">Decisión
      <select id="estado-necesidad" className={control} value={estado} onChange={evento => fijarEstado(evento.target.value)}>
        <option value="por_definir">Por definir</option><option value="no_requerido">No requerido</option><option value="confirmado">Confirmado</option>
      </select>
    </label>
    {estado !== 'por_definir' && <SelectorArticulo actorId={actorId} id="articulo-necesidad" elegido={articulo} alElegir={fijarArticulo} />}
    <ErrorCampo id="error-articulo-necesidad" texto={errores.articulo_id || servidor.articulo_id} />
    {estado === 'confirmado' && <>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="cantidad-necesidad">Cantidad
        <input id="cantidad-necesidad" placeholder="Ejemplo: 50" name="cantidad" inputMode="numeric" className={control} aria-invalid={Boolean(errores.cantidad || servidor.cantidad)} />
        <ErrorCampo id="error-cantidad-necesidad" texto={errores.cantidad || servidor.cantidad} />
      </label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="plazo-necesidad">Plazo<CampoFecha id="plazo-necesidad" name="plazo" /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="responsable-necesidad">Responsable
        <select id="responsable-necesidad" name="responsable" className={control}><option value="">Sin responsable</option>{responsables.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}</select>
      </label>
      <CamposEspecificacion campos={articulo?.campos} valor={spec} alCambiar={fijarSpec} />
    </>}
    <button type="submit" className={primario} disabled={escritura.ocupada}>Guardar necesidad</button>
    <Recuperacion escritura={escritura} />
  </form>;
}

function FilaArticulo({ actorId, articulo }) {
  const estado = useEscritura(actorId, 'articulo-' + articulo.id, 'estado', articulo.activo ? 'Desactivar un artículo' : 'Activar un artículo');
  return <div className="flex h-full flex-col rounded-xl border bg-card p-4">
    <EncabezadoTarjeta estado={<EstadoOperativo tono={articulo.activo ? 'exito' : 'neutro'}>{articulo.activo ? 'Activo' : 'Inactivo'}</EstadoOperativo>}>
      <p className="font-semibold">{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</p>
      <p className="text-sm">Referencia {articulo.referencia} · {articulo.unidad}</p>
    </EncabezadoTarjeta>
    <p className="text-sm">{articulo.campos.map(campo => etiquetasCampo[campo] || campo).join(', ') || 'Sin características adicionales'}</p>
    <div className="mt-auto pt-3"><button type="button" className={secundario} disabled={estado.ocupada} onClick={() => void estado.enviar.mutate({ ruta: '/api/taller/articulos/' + articulo.id + '/estado', cuerpo: { revision: articulo.revision, activo: !articulo.activo }, contexto: resumirContexto(articulo.nombre, articulo.referencia) })}>{articulo.activo ? 'Desactivar' : 'Activar'}</button></div>
    <Recuperacion escritura={estado} />
  </div>;
}

const modalidades = {
  personalizado: ['Personalizado', 'Se elabora para una persona, con bordado o medida propios.'],
  elaborado: ['Elaborado', 'Se fabrica en Taller y sirve para cualquiera.'],
  reutilizable: ['Reutilizable', 'Se presta y vuelve después de la ceremonia.'],
  consumible: ['Consumible', 'Material que se gasta al trabajar.'],
  terminado: ['Terminado', 'Llega listo y se entrega.'],
};

export function ArticulosPreparacion({ actorId, titulo, alVolver }) {
  const [busqueda, fijarBusqueda] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const consulta = useTaller(actorId, 'articulos', { q: busqueda, estado: 'todos', page: String(pagina) }, true);
  const [creando, fijarCreando] = useState(false);
  const datos = datosAutorizados(consulta);
  return <>
    <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={alVolver}><ArrowLeft aria-hidden="true" />Volver a producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Artículos" icono={Shirt} ayuda={<AyudaModulo id="articulos-taller" />}
      descripcion="La referencia identifica la prenda. Un artículo inactivo conserva el trabajo ya hecho."
      acciones={<button type="button" className={primario} aria-expanded={creando} onClick={() => fijarCreando(valor => !valor)}>Nuevo artículo</button>} />
    <NuevoArticulo actorId={actorId} abierto={creando} alGuardar={() => fijarCreando(false)} />
    <form className="panel-busqueda" onSubmit={evento => { evento.preventDefault(); fijarBusqueda(String(new FormData(evento.currentTarget).get('q') ?? '').trim()); fijarPagina(1); }}>
      <label htmlFor="buscar-articulo">Nombre o referencia<input id="buscar-articulo" name="q" type="search" placeholder="Ejemplo: toga azul" className={control} /></label>
      <button type="submit" className={secundario}>Buscar</button>
    </form>
    <Aviso consulta={consulta} />
    <ul className="grid gap-2 lg:grid-cols-2">{datos?.data.map(articulo => <li key={articulo.id}><FilaArticulo actorId={actorId} articulo={articulo} /></li>)}</ul>
    {datos?.last_page > 1 && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de artículos" cambiar={fijarPagina} />}
  </>;
}

function NuevoArticulo({ actorId, abierto, alGuardar }) {
  const escritura = useEscritura(actorId, 'catalogo', 'crear', 'Crear un artículo');
  const [modalidad, fijarModalidad] = useState('');
  const [error, fijarError] = useState('');
  const formularioRef = useRef(null);
  useEffect(() => { if (abierto) formularioRef.current?.querySelector('input')?.focus(); }, [abierto]);
  useEffect(() => { if (escritura.recibo) { formularioRef.current?.reset(); fijarModalidad(''); fijarError(''); alGuardar(); } }, [escritura.recibo]);
  // * Cerrado se oculta sin desmontarse: lo escrito y la recuperación de un envío dudoso se conservan.
  return <form ref={formularioRef} hidden={!abierto && !escritura.incierta} className="grid gap-3 rounded-xl border-2 border-primary/40 bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    if (!modalidad) { fijarError('Elige la modalidad.'); return; }
    const formulario = new FormData(evento.currentTarget);
    const campos = ['color', 'talla', 'medida_prenda', 'bordado', 'texto'].filter(campo => formulario.get(campo) === 'on');
    const nombre = String(formulario.get('nombre') ?? '');
    const referencia = String(formulario.get('referencia') ?? '');
    void escritura.enviar.mutate({ ruta: '/api/taller/articulos', cuerpo: {
      nombre, referencia, variante: String(formulario.get('variante') ?? ''), unidad_base: String(formulario.get('unidad') ?? 'pieza'),
      modalidad, campos,
    }, contexto: resumirContexto(nombre, referencia) });
  }}>
    <h2 className="font-heading text-lg font-semibold">Nuevo artículo</h2>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="nombre-articulo">Nombre<input id="nombre-articulo" placeholder="Ejemplo: Toga" name="nombre" className={control} required /></label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="referencia-articulo">Referencia<input id="referencia-articulo" placeholder="Ejemplo: TOG-AZU" name="referencia" className={control} required /></label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="variante-articulo">Variante<input id="variante-articulo" placeholder="Ejemplo: azul, talla M" name="variante" className={control} /></label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="unidad-articulo">Unidad<input id="unidad-articulo" placeholder="Ejemplo: pieza" name="unidad" className={control} defaultValue="pieza" required /></label>
    <label className="grid gap-1 text-sm font-semibold" htmlFor="modalidad-articulo">Modalidad
      <select id="modalidad-articulo" className={control} value={modalidad} aria-invalid={Boolean(error)} aria-describedby="ayuda-modalidad"
        onChange={evento => { fijarModalidad(evento.target.value); fijarError(''); }}>
        <option value="">Elige la modalidad</option>
        {Object.entries(modalidades).map(([valor, [etiqueta]]) => <option key={valor} value={valor}>{etiqueta}</option>)}
      </select>
      <span id="ayuda-modalidad" className={error ? 'text-error' : 'font-normal text-muted-foreground'}>{error || modalidades[modalidad]?.[1] || 'Define cómo entra, sale y vuelve del inventario.'}</span>
    </label>
    <fieldset className="flex flex-wrap gap-3"><legend className="text-sm font-semibold">Campos que aplican</legend>
      {Object.entries(etiquetasCampo).map(([campo, etiqueta]) => <label key={campo} className="flex min-h-11 items-center gap-2"><input type="checkbox" name={campo} className="size-5" />{etiqueta}</label>)}
    </fieldset>
    <button type="submit" className={primario} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Crear artículo'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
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
