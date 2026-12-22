import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, CalendarDays, Factory, GraduationCap, Home } from 'lucide-react';
import { cerrarConfirmacion, contarPendientes, PendientesDeComprobar, useConfirmacionesDe } from './escritura-taller';
import { claseOpcion, esquemas, InventarioTaller, irA, PrendasFisicas } from './inventario-taller';
import { useRegreso } from './regreso-taller';
import { ArticulosPreparacion, ColaProduccion, DetalleProduccion, PrendasDePersona, PreparacionCeremonia } from './produccion-taller';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Paginador } from '@/shared/components/paginador';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { accesoRetirado, datosAutorizados, etiquetasEstado, useTaller } from './cliente-taller';

const grupos = [{
  id: 'trabajo',
  destinos: [
    { id: 'panel', label: 'Panel Principal', icon: Home },
    { id: 'ceremonias', label: 'Ceremonias', icon: CalendarDays },
    { id: 'produccion', label: 'Producción', icon: Factory },
    { id: 'inventario', label: 'Inventario', icon: Boxes },
  ],
}];

function leer(parametros, clave) {
  return parametros.get(clave) ?? '';
}

function contexto(fila) {
  const sitio = fila.lugar || fila.lugar_evento;
  const lugar = [sitio, fila.sede].filter(Boolean).join(' · ');
  return [fechaColombiana(String(fila.fecha).slice(0, 10)), horaColombiana(fila.hora), lugar].filter(Boolean).join(' · ');
}

function AvisoConsulta({ consulta, generado }) {
  const conexion = useEstadoConexion();
  if (!conexion.red && consulta.data) {
    return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm">Sin conexión. Esta información puede estar desactualizada. Se consultó {fechaColombiana(generado)}</p>;
  }
  if (!conexion.red && !consulta.data) {
    return <p role="status" className="rounded-lg border px-4 py-3 text-sm">Sin conexión. Cuando vuelva la red verás tus ceremonias.</p>;
  }
  if (consulta.isError && datosAutorizados(consulta)) {
    return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm">No se pudo actualizar. Esta información puede estar desactualizada.</p>;
  }
  if (consulta.isError) {
    const sesion = consulta.error instanceof ErrorSesion && [401, 403, 419].includes(consulta.error.estado);
    const fuera = accesoRetirado(consulta.error) && consulta.error?.estado === 404;
    return <div role="alert" className="rounded-lg border border-error px-4 py-3 text-sm">
      <p>{sesion ? 'Tu sesión ya no está disponible. Vuelve a ingresar.' : fuera ? 'Esa información ya no está en tu autorización.' : 'No se pudo consultar. Revisa la conexión y vuelve a intentar.'}</p>
      {!sesion && !fuera && <button type="button" className="mt-3 min-h-11 rounded-md border px-4 font-semibold" onClick={() => void consulta.refetch()}>Reintentar</button>}
    </div>;
  }
  if (consulta.isPending) return <p role="status">Consultando…</p>;
  if (consulta.isFetching) return <p role="status" className="text-sm text-muted-foreground">Consultando cambios…</p>;
  return null;
}

function Conteos({ fila }) {
  return <div className="mt-3 flex flex-wrap gap-2">
    <EstadoOperativo tono="info" continuo>{fila.inscritos_efectivos === 1 ? '1 inscrito' : `${fila.inscritos_efectivos} inscritos`}</EstadoOperativo>
    {fila.inscripciones_provisionales > 0 && <EstadoOperativo tono="aviso" continuo>{fila.inscripciones_provisionales === 1 ? '1 provisional' : `${fila.inscripciones_provisionales} provisionales`}</EstadoOperativo>}
    <EstadoOperativo continuo>{fila.estimacion_asistentes === null ? 'Sin estimación' : `Estimación ${fila.estimacion_asistentes}`}</EstadoOperativo>
    {fila.necesidades === 0 && fila.inscritos_efectivos > 0 && ['proximo', 'en_ejecucion'].includes(fila.estado) && <EstadoOperativo tono="aviso" continuo>Sin necesidades definidas</EstadoOperativo>}
  </div>;
}

function TarjetaCeremonia({ fila, alAbrir }) {
  return <article className="rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="break-words font-heading text-xl font-semibold">{fila.nombre}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{fila.institucion}</p>
        <p className="mt-1 break-words text-sm">{contexto(fila) || 'Fecha por definir'}</p>
      </div>
      <EstadoOperativo tono={fila.estado === 'cancelado' ? 'error' : 'neutro'} continuo>{etiquetasEstado[fila.estado]}</EstadoOperativo>
    </div>
    <Conteos fila={fila} />
    <button type="button" id={'ver-ceremonia-' + fila.id} className="mt-4 min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground" aria-label={'Ver ceremonia ' + fila.nombre + ' · ' + fila.institucion} onClick={() => alAbrir(fila.id)}>Ver ceremonia</button>
  </article>;
}

function Campo({ id, etiqueta, children, clase = 'grid gap-1 text-sm font-semibold' }) {
  return <label className={'min-w-[min(100%,14rem)] flex-1 ' + clase} htmlFor={id}>{etiqueta}{children}</label>;
}

const control = 'min-h-11 w-full rounded-md border bg-card px-3 text-base';
// * El selector de calendario nativo toma el foco dentro del campo: el contorno se muestra en todo el control.
const controlFecha = control + ' focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring';

export default function PanelTaller({ identidad }) {
  const [parametros, fijarParametros] = useSearchParams();
  const titulo = useRef(null);
  const pedida = leer(parametros, 'seccion');
  const seccion = ['ceremonias', 'produccion', 'inventario'].includes(pedida) ? pedida : 'panel';
  const ceremonia = leer(parametros, 'ceremonia');
  const inscrito = leer(parametros, 'inscrito');
  const disponible = identidad.roles.includes('inventario') && !identidad.cambio_clave_pendiente;
  // * Lo último abierto en cada lista, para volver al mismo punto.
  const origen = useRef({});
  useConfirmacionesDe(identidad.id);
  function actualizar(cambios) {
    const siguiente = new URLSearchParams(parametros);
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor === undefined || valor === null || valor === '') siguiente.delete(clave);
      else siguiente.set(clave, String(valor));
    }
    fijarParametros(siguiente);
  }
  const destinoActual = [seccion, ceremonia, inscrito, ...['trabajo', 'vista', 'articulo', 'movimiento', 'de'].map(clave => leer(parametros, clave))].join('|');
  useEffect(() => {
    titulo.current?.focus();
    cerrarConfirmacion();
  }, [destinoActual]);

  const avisoAlCerrar = () => {
    const total = contarPendientes(identidad.id);
    if (total === 0) return '';
    return `${total === 1 ? 'Hay 1 operación sin confirmar' : `Hay ${total} operaciones sin confirmar`}. Si sales, ${total === 1 ? 'queda guardada' : 'quedan guardadas'} en este navegador sin vencimiento y podrás comprobarlas al volver a ingresar con esta cuenta. En un equipo compartido, compruébalas antes de salir.`;
  };

  const panel = useTaller(identidad.id, 'panel', {}, disponible && seccion === 'panel');
  const agenda = useTaller(identidad.id, 'ceremonias', {
    q: leer(parametros, 'q'), institucion_id: leer(parametros, 'institucion'), sede_id: leer(parametros, 'sede'),
    fecha: leer(parametros, 'fecha'), programacion: leer(parametros, 'programacion') || 'vigente', page: leer(parametros, 'pagina') || '1',
  }, disponible && seccion === 'ceremonias' && !ceremonia);
  const detalle = useTaller(identidad.id, 'ceremonias/' + ceremonia, {}, disponible && seccion === 'ceremonias' && Boolean(ceremonia));
  const personas = useTaller(identidad.id, 'ceremonias/' + ceremonia + '/inscritos', {
    q: leer(parametros, 'buscar'), page: leer(parametros, 'paginaPersonas') || '1',
  }, disponible && seccion === 'ceremonias' && Boolean(ceremonia) && !inscrito);
  const persona = useTaller(identidad.id, 'ceremonias/' + ceremonia + '/inscritos/' + inscrito, {}, disponible && Boolean(ceremonia && inscrito));

  const abrirArticulo = (articulo, ubicacion = '') => actualizar({ seccion: 'inventario', articulo, ubicacion, vista: '', ceremonia: '', inscrito: '', trabajo: '', q: '', buscar: '', pagina: '', paginaPersonas: '', de: '', parte: '' });

  return <PanelOperativo grupos={grupos} activo={seccion} rol="Taller" codigoRol="inventario" nombre={identidad.nombre} avisoAlCerrar={avisoAlCerrar}
    alSeleccionar={id => { origen.current = {}; actualizar({ seccion: id === 'panel' ? '' : id, ceremonia: '', inscrito: '', trabajo: '', vista: '', pagina: '', paginaPersonas: '', q: '', buscar: '', articulo: '', movimiento: '', tipo: '', ubicacion: '', de: '', parte: '' }); }}>
    <div className="panel-pagina space-y-4">
      <PendientesDeComprobar actorId={identidad.id} />
      {seccion === 'panel' && <PanelPrincipal identidad={identidad} disponible={disponible} consulta={panel} titulo={titulo} actualizar={actualizar} />}
      {seccion === 'inventario' && <InventarioTaller actorId={identidad.id} titulo={titulo} actualizar={actualizar} filtros={{
        vista: leer(parametros, 'vista'), ubicacion: leer(parametros, 'ubicacion'), articulo: leer(parametros, 'articulo'), movimiento: leer(parametros, 'movimiento'),
        q: leer(parametros, 'q'), tipo: leer(parametros, 'tipo'), pagina: leer(parametros, 'pagina'), de: leer(parametros, 'de'),
      }} />}
      {seccion === 'ceremonias' && !ceremonia && <Agenda parametros={parametros} actualizar={actualizar} consulta={agenda} titulo={titulo}
        volvioDe={origen.current.ceremonia} alAbrir={id => { origen.current = { ceremonia: id }; actualizar({ ceremonia: id }); }} />}
      {seccion === 'produccion' && leer(parametros, 'vista') === 'articulos' && <ArticulosPreparacion actorId={identidad.id} titulo={titulo} alVolver={() => actualizar({ vista: '', trabajo: '' })} />}
      {seccion === 'produccion' && leer(parametros, 'vista') !== 'articulos' && !leer(parametros, 'trabajo') && <ColaProduccion actorId={identidad.id} titulo={titulo}
        filtros={{ q: leer(parametros, 'q'), vista: leer(parametros, 'vista'), page: leer(parametros, 'pagina') || '1' }}
        volvioDe={origen.current.trabajo} alAbrir={id => { origen.current.trabajo = id; actualizar({ trabajo: id }); }} alFiltrar={cambios => actualizar(cambios)} alPaginar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
      {seccion === 'produccion' && leer(parametros, 'trabajo') && <DetalleProduccion key={leer(parametros, 'trabajo')} actorId={identidad.id} trabajoId={leer(parametros, 'trabajo')} titulo={titulo} alVolver={() => actualizar({ trabajo: '' })}
        alAbrirCeremonia={id => actualizar({ seccion: 'ceremonias', ceremonia: id, trabajo: '', vista: '', q: '', pagina: '' })} alAbrirArticulo={abrirArticulo} />}
      {seccion === 'ceremonias' && ceremonia && !inscrito && <Graduandos consulta={personas} detalle={detalle} titulo={titulo} actorId={identidad.id} ceremoniaId={ceremonia}
        parte={leer(parametros, 'parte')} alCambiarParte={parte => actualizar({ parte: parte === 'necesidades' ? '' : parte })}
        buscar={leer(parametros, 'buscar')} alBuscar={valor => actualizar({ buscar: valor, paginaPersonas: '' })}
        alPaginar={pagina => actualizar({ paginaPersonas: pagina <= 1 ? '' : pagina })}
        alVolver={() => actualizar({ ceremonia: '', inscrito: '', buscar: '', paginaPersonas: '', parte: '' })}
        volvioDe={origen.current.inscrito} alAbrir={id => { origen.current.inscrito = id; actualizar({ inscrito: id }); }} alContar={abrirArticulo}
        alAbrirTrabajo={id => actualizar({ seccion: 'produccion', trabajo: id, ceremonia: '', buscar: '', paginaPersonas: '', vista: '', q: '', parte: '' })} />}
      {seccion === 'ceremonias' && ceremonia && inscrito && <Persona consulta={persona} detalle={detalle} titulo={titulo} actorId={identidad.id} ceremoniaId={ceremonia} registroId={inscrito}
        alVolver={() => actualizar({ inscrito: '' })} />}
    </div>
  </PanelOperativo>;
}

function Agenda({ parametros, actualizar, consulta, titulo, volvioDe, alAbrir }) {
  const programacion = leer(parametros, 'programacion') || 'vigente';
  const datos = datosAutorizados(consulta);
  const opciones = datos?.opciones;
  // * En pantallas angostas los filtros se pliegan: la lista se ve sin desplazarse.
  const [masFiltros, fijarMasFiltros] = useState(false);
  const activos = ['fecha', 'institucion', 'sede', 'programacion'].filter(clave => leer(parametros, clave)).length;
  const plegable = 'gap-1 text-sm font-semibold sm:grid ' + (masFiltros ? 'grid' : 'hidden');
  useRegreso(volvioDe && 'ver-ceremonia-' + volvioDe, Boolean(datos));
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Ceremonias" icono={CalendarDays} ayuda={<AyudaModulo id="ceremonias-taller" />}
      descripcion="Busca la graduación por institución, nombre, fecha o sede." />
    <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2" onSubmit={evento => {
      evento.preventDefault();
      const datos = new FormData(evento.currentTarget);
      actualizar({ q: String(datos.get('q') ?? '').trim(), fecha: String(datos.get('fecha') ?? ''), pagina: '' });
    }}>
      <Campo id="buscar-ceremonia" etiqueta="Nombre"><input id="buscar-ceremonia" name="q" defaultValue={leer(parametros, 'q')} className={control} autoComplete="off" /></Campo>
      <button type="button" className="min-h-11 rounded-md border px-4 font-semibold sm:hidden" aria-expanded={masFiltros} onClick={() => fijarMasFiltros(valor => !valor)}>{masFiltros ? 'Ocultar filtros' : 'Más filtros' + (activos ? ` (${activos})` : '')}</button>
      <Campo id="fecha-ceremonia" etiqueta="Fecha" clase={plegable}><input id="fecha-ceremonia" name="fecha" type="date" defaultValue={leer(parametros, 'fecha')} className={controlFecha} /></Campo>
      <Campo id="institucion-ceremonia" etiqueta="Institución" clase={plegable}>
        <select id="institucion-ceremonia" className={control} value={leer(parametros, 'institucion')} onChange={evento => actualizar({ institucion: evento.target.value, sede: '', pagina: '' })}>
          <option value="">Todas</option>
          {opciones?.instituciones.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </Campo>
      <Campo id="sede-ceremonia" etiqueta="Sede" clase={plegable}>
        <select id="sede-ceremonia" className={control} value={leer(parametros, 'sede')} onChange={evento => actualizar({ sede: evento.target.value, pagina: '' })}>
          <option value="">Todas</option>
          {opciones?.sedes.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </Campo>
      <Campo id="programacion-ceremonia" etiqueta="Programación" clase={plegable}>
        <select id="programacion-ceremonia" className={control} value={programacion} onChange={evento => actualizar({ programacion: evento.target.value === 'vigente' ? '' : evento.target.value, pagina: '' })}>
          <option value="vigente">Vigentes</option>
          <option value="historica">Históricas</option>
          <option value="cancelada">Canceladas</option>
        </select>
      </Campo>
      <div className="flex items-end"><button type="submit" className="min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground">Buscar</button></div>
    </form>
    <AvisoConsulta consulta={consulta} generado={datos?.generado_en} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4">No hay ceremonias con esos datos.</p>}
    <div className="grid gap-3">{datos?.data.map(fila => <TarjetaCeremonia key={fila.id} fila={fila} alAbrir={alAbrir} />)}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total}
      desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias"
      cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
  </>;
}

const partes = [['necesidades', 'Necesidades'], ['prendas', 'Prendas físicas'], ['graduandos', 'Graduandos']];

/** Ficha de una ceremonia: resumen y un apartado a la vez. */
function Graduandos({ consulta, detalle, titulo, buscar, alBuscar, alPaginar, alVolver, alAbrir, alAbrirTrabajo, alContar, actorId, ceremoniaId, volvioDe, parte, alCambiarParte }) {
  const retirado = accesoRetirado(detalle.error) || accesoRetirado(consulta.error);
  const fila = retirado ? undefined : datosAutorizados(detalle)?.data;
  const lista = retirado ? undefined : datosAutorizados(consulta);
  // * Las mismas consultas de las secciones de abajo: el resumen no calcula por su cuenta.
  const necesidades = datosAutorizados(useTaller(actorId, 'ceremonias/' + ceremoniaId + '/necesidades', {}, Boolean(ceremoniaId) && !retirado))?.data;
  const fisico = datosAutorizados(useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inventario', {}, Boolean(ceremoniaId) && !retirado, esquemas.ceremonia))?.data;
  useRegreso(volvioDe && 'ver-graduando-' + volvioDe, Boolean(lista && necesidades && fisico));
  const actual = partes.some(([id]) => id === parte) ? parte : 'necesidades';
  // * El destino aparece al cambiar de apartado: el foco se mueve cuando ya está en pantalla.
  const [destino, fijarDestino] = useState('');
  useEffect(() => {
    if (!destino) return undefined;
    const cuadro = requestAnimationFrame(() => { irA(destino); fijarDestino(''); });
    return () => cancelAnimationFrame(cuadro);
  }, [destino, actual]);
  const irAParte = (id, titulo) => { alCambiarParte(id); fijarDestino(titulo); };
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a ceremonias</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila?.nombre ?? 'Ceremonia'} icono={GraduationCap} ayuda={<AyudaModulo id="graduandos-taller" />}
      descripcion={fila ? `${fila.institucion}. ${contexto(fila)}` : 'Consulta los graduandos inscritos.'} />
    {fila && <Conteos fila={fila} />}
    {!retirado && <ResumenCeremonia necesidades={necesidades} fisico={fisico} inscritos={fila?.inscritos_efectivos} cancelada={fila?.estado === 'cancelado'} alIr={irAParte} />}
    <nav aria-label="Apartados de la ceremonia" className="flex flex-wrap gap-2">
      {partes.map(([id, etiqueta]) => <button key={id} type="button" className={claseOpcion} aria-current={id === actual ? 'page' : undefined} onClick={() => alCambiarParte(id)}>{etiqueta}</button>)}
    </nav>
    {actual === 'necesidades' && ceremoniaId && <PreparacionCeremonia actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={fila?.nombre ?? ''} cancelada={fila?.estado === 'cancelado'} alAbrirTrabajo={alAbrirTrabajo} />}
    {actual === 'prendas' && ceremoniaId && !retirado && <PrendasFisicas actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={fila?.nombre ?? ''} alAbrirTrabajo={alAbrirTrabajo} alContar={alContar} />}
    {actual === 'graduandos' && <><h2 id="titulo-graduandos" className="scroll-mt-20 font-heading text-xl font-semibold">Graduandos</h2>
    <AvisoConsulta consulta={detalle.isError ? detalle : consulta} generado={lista?.generado_en ?? datosAutorizados(detalle)?.generado_en} />
    <form className="flex flex-wrap items-end gap-3" onSubmit={evento => {
      evento.preventDefault();
      alBuscar(String(new FormData(evento.currentTarget).get('buscar') ?? '').trim());
    }}>
      <Campo id="buscar-graduando" etiqueta="Nombre del graduando"><input id="buscar-graduando" name="buscar" defaultValue={buscar} className={control} autoComplete="off" /></Campo>
      <button type="submit" className="min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground">Buscar</button>
    </form>
    {lista?.total === 0 && <p className="rounded-xl border bg-card p-4">{buscar ? 'No hay inscritos con ese nombre.' : 'Esta ceremonia no tiene inscritos.'}</p>}
    <ul className="grid gap-3">
      {lista?.data.map(persona => <li key={persona.id}>
        <article className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="break-words text-lg font-semibold">{persona.nombre}</h2>
              <p className="text-sm text-muted-foreground">{persona.programa || 'Sin programa'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {persona.clasificacion === 'provisional' && <EstadoOperativo tono="aviso" continuo>Provisional</EstadoOperativo>}
              {persona.coincidencia === 'distinguible' && <EstadoOperativo tono="info" continuo>Otro programa</EstadoOperativo>}
              {persona.coincidencia === 'indistinguible' && <EstadoOperativo tono="aviso" continuo>Nombre repetido</EstadoOperativo>}
            </div>
          </div>
          <button type="button" id={'ver-graduando-' + persona.id} className="mt-4 min-h-11 rounded-md border px-4 font-semibold" aria-label={'Ver detalle de ' + persona.nombre} onClick={() => alAbrir(persona.id)}>Ver detalle</button>
        </article>
      </li>)}
    </ul>
    {lista && <Paginador pagina={lista.current_page} ultima={lista.last_page} total={lista.total}
      desde={lista.from} hasta={lista.to} ocupado={consulta.isFetching} etiqueta="Páginas de graduandos" cambiar={alPaginar} />}
    <p className="text-sm text-muted-foreground">Buscar un nombre no crea una prenda. La preparación confirmada está aparte.</p>
    </>}
  </>;
}

function Persona({ consulta, detalle, titulo, alVolver, actorId, ceremoniaId, registroId }) {
  const retirado = accesoRetirado(consulta.error) || accesoRetirado(detalle.error);
  const fila = retirado ? undefined : datosAutorizados(consulta)?.data;
  const ceremonia = retirado ? undefined : datosAutorizados(detalle)?.data;
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a los graduandos</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila?.nombre ?? 'Graduando'} icono={GraduationCap}
      descripcion={ceremonia ? `${ceremonia.institucion}. ${ceremonia.nombre}. ${contexto(ceremonia)}` : 'Detalle de la inscripción.'} />
    <AvisoConsulta consulta={accesoRetirado(consulta.error) ? consulta : detalle.isError ? detalle : consulta} generado={datosAutorizados(consulta)?.generado_en} />
    {fila && <article className="rounded-xl border bg-card p-4">
      <p>{fila.programa || 'Sin programa'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <EstadoOperativo tono={fila.clasificacion === 'provisional' ? 'aviso' : 'info'} continuo>{fila.clasificacion === 'provisional' ? 'Provisional' : 'Inscrito'}</EstadoOperativo>
        {fila.coincidencia === 'distinguible' && <EstadoOperativo continuo>Se distingue por el programa</EstadoOperativo>}
      </div>
      {fila.aviso && <p className="mt-3" role="status">{fila.aviso}</p>}
      <PrendasDePersona actorId={actorId} ceremoniaId={ceremoniaId} registroId={registroId} />
    </article>}
  </>;
}

function Cifra({ etiqueta, valor, tono, alAbrir }) {
  const conocido = valor !== null && valor !== undefined;
  return <button type="button" className={'rounded-xl border bg-card p-3 text-left ' + (tono === 'aviso' && conocido && valor > 0 ? 'border-aviso bg-aviso-suave' : '')} onClick={alAbrir}>
    <span className="block font-heading text-2xl font-bold tabular-nums">{conocido ? valor : <><span aria-hidden="true">—</span><span className="sr-only">Sin dato todavía</span></>}</span>
    <span className="block text-sm">{etiqueta}</span>
  </button>;
}

/** Cómo va la ceremonia, con acceso directo a cada apartado. */
function ResumenCeremonia({ necesidades, fisico, inscritos, cancelada, alIr }) {
  const piezas = fisico?.filter(item => item.admite_inventario);
  const suma = campo => piezas ? piezas.reduce((total, item) => total + item[campo], 0) : null;
  // * Si alguna prenda no tiene conteo, el total de faltantes no se conoce.
  const faltantes = piezas && piezas.every(item => item.faltantes !== null) ? suma('faltantes') : null;
  // * Sin necesidades, unos ceros se leerían como «todo cubierto».
  if (!cancelada && necesidades?.length === 0) {
    return <p className="rounded-xl border border-aviso bg-aviso-suave p-3 text-sm">Esta ceremonia todavía no tiene necesidades definidas. {inscritos === 1 ? 'Hay 1 inscrito.' : inscritos > 0 ? `Hay ${inscritos} inscritos.` : ''}</p>;
  }
  return <nav aria-label="Resumen de la ceremonia" className="grid grid-cols-2 gap-2 lg:grid-cols-5">
    {/* * Cancelada: nada queda por cubrir; solo importa lo que aún debe volver. */}
    {!cancelada && <>
    <Cifra etiqueta="Por definir" valor={necesidades ? necesidades.filter(item => item.estado_necesidad === 'por_definir').length : null} tono="aviso" alAbrir={() => alIr('necesidades', 'titulo-necesidades')} />
    <Cifra etiqueta="Prendas por cubrir" valor={suma('por_cubrir')} alAbrir={() => alIr('prendas', 'titulo-prendas-fisicas')} />
    <Cifra etiqueta={faltantes === null && piezas ? 'Faltantes (hay sin contar)' : 'Faltantes'} valor={faltantes} tono="aviso" alAbrir={() => alIr('prendas', 'titulo-prendas-fisicas')} />
    </>}
    <Cifra etiqueta="Prestadas por recibir" valor={suma('pendientes_devolucion')} tono="aviso" alAbrir={() => alIr('prendas', suma('pendientes_devolucion') > 0 ? 'titulo-prestamos-ceremonia' : 'titulo-prendas-fisicas')} />
    <Cifra etiqueta="Graduandos" valor={inscritos} alAbrir={() => alIr('graduandos', 'titulo-graduandos')} />
  </nav>;
}

/** Primero lo que hay que atender, con enlaces al lugar donde se resuelve. */
function PanelPrincipal({ identidad, disponible, consulta, titulo, actualizar }) {
  const datos = datosAutorizados(consulta);
  const produccion = datos?.produccion;
  const cola = datosAutorizados(useTaller(identidad.id, 'produccion', { vista: 'pendiente', page: '1' }, disponible));
  const custodias = datosAutorizados(useTaller(identidad.id, 'inventario/custodias', {}, disponible, esquemas.custodias))?.data ?? [];
  const porRecibir = custodias.reduce((total, fila) => total + fila.pendientes, 0);
  const abrirCola = vista => actualizar({ seccion: 'produccion', vista, trabajo: '' });
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Panel Principal" icono={Home} ayuda={<AyudaModulo id="panel-taller" />}
      descripcion="Lo pendiente de Taller y las próximas ceremonias que te autorizaron." />
    <AvisoConsulta consulta={consulta} generado={datos?.generado_en} />
    {datos?.ambito === 'vacio' && <p className="rounded-xl border bg-card p-4">Todavía no tienes ceremonias autorizadas. Pide a Administración que te conceda la ceremonia en la que vas a trabajar.</p>}
    {produccion && <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
      <Cifra etiqueta="Unidades pendientes" valor={produccion.pendientes} alAbrir={() => abrirCola('pendiente')} />
      <Cifra etiqueta="Unidades listas" valor={produccion.listas} alAbrir={() => abrirCola('listas')} />
      <Cifra etiqueta="Trabajos por revisar" valor={produccion.revisiones} tono="aviso" alAbrir={() => abrirCola('revision')} />
      <Cifra etiqueta="Con riesgo de retraso" valor={produccion.con_riesgo} tono="aviso" alAbrir={() => abrirCola('riesgo')} />
    </div>}
    {porRecibir > 0 && <button type="button" className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-aviso bg-aviso-suave p-3 text-left"
      onClick={() => actualizar({ seccion: 'inventario', ubicacion: custodias[0].ubicacion_id, vista: '', articulo: '' })}>
      <span className="font-semibold">{porRecibir === 1 ? '1 prenda prestada por recibir' : `${porRecibir} prendas prestadas por recibir`}</span>
      <span className="text-sm font-semibold underline">Registrar devoluciones</span>
    </button>}
    {cola?.data.length > 0 && <section className="grid gap-2" aria-labelledby="titulo-atencion">
      <h2 id="titulo-atencion" className="font-heading text-xl font-semibold">Para trabajar, desde el plazo más próximo</h2>
      <ul className="grid gap-2 lg:grid-cols-2">{cola.data.slice(0, 4).map(trabajo => <li key={trabajo.id}>
        <button type="button" className={'grid h-full w-full gap-1 rounded-xl border bg-card p-3 text-left ' + (trabajo.plazo_estado === 'vencido' || trabajo.estimacion.riesgo_jornadas > 0 ? 'border-aviso' : '')}
          onClick={() => actualizar({ seccion: 'produccion', trabajo: trabajo.id, vista: '' })}>
          <span className="break-words font-semibold">{[trabajo.articulo, trabajo.variante].filter(Boolean).join(' ') || trabajo.finalidad} · {trabajo.finalidad}</span>
          <span className="break-words text-sm">{trabajo.ceremonia}</span>
          <span className="text-sm text-muted-foreground">{trabajo.saldos.pendientes === 1 ? '1 pendiente' : `${trabajo.saldos.pendientes} pendientes`} · {trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Plazo por definir'}</span>
          <span className="flex flex-wrap gap-2">
            {trabajo.plazo_estado === 'vencido' && <EstadoOperativo tono="aviso" continuo>Plazo vencido</EstadoOperativo>}
            {trabajo.estimacion.riesgo_jornadas > 0 && <EstadoOperativo tono="aviso" continuo>Riesgo de retraso</EstadoOperativo>}
            {trabajo.diferencias.length > 0 && <EstadoOperativo tono="aviso" continuo>Por revisar</EstadoOperativo>}
            {trabajo.avisos.length > 0 && <EstadoOperativo tono="aviso" continuo>Aviso de material</EstadoOperativo>}
          </span>
        </button>
      </li>)}</ul>
      {cola.total > 4 && <button type="button" className="min-h-11 justify-self-start font-semibold underline" onClick={() => abrirCola('pendiente')}>Ver los {cola.total} trabajos pendientes</button>}
    </section>}
    {produccion?.sin_estimacion > 0 && <button type="button" className="min-h-11 justify-self-start font-semibold underline" onClick={() => abrirCola('sin_estimacion')}>{produccion.sin_estimacion === 1 ? 'Hay 1 trabajo sin estimación.' : `Hay ${produccion.sin_estimacion} trabajos sin estimación.`}</button>}
    <h2 className="font-heading text-xl font-semibold">Próximas ceremonias</h2>
    {datos?.ambito === 'con_ceremonias' && datos.ceremonias.length === 0 && <p className="rounded-xl border bg-card p-4">No hay ceremonias próximas. En Ceremonias puedes revisar el historial y las canceladas.</p>}
    <div className="grid gap-3 lg:grid-cols-2">{datos?.ceremonias.map(item => <TarjetaCeremonia key={item.id} fila={item} alAbrir={id => actualizar({ seccion: 'ceremonias', ceremonia: id })} />)}</div>
    {datos?.hay_mas && <button type="button" className="min-h-11 font-semibold underline" onClick={() => actualizar({ seccion: 'ceremonias' })}>Ver todas las ceremonias</button>}
    <p className="text-sm text-muted-foreground">Los inscritos de cada ceremonia no son prendas. Las cantidades de producción salen solo de necesidades confirmadas.</p>
  </>;
}
