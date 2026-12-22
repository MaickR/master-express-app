import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, CalendarDays, Factory, GraduationCap, Home } from 'lucide-react';
import { PendientesDeComprobar } from './escritura-taller';
import { InventarioTaller, PrendasFisicas } from './inventario-taller';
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
    return <p role="status" className="rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm">Sin conexión. Esta información puede estar desactualizada. Se consultó {fechaColombiana(generado)}.</p>;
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
    <button type="button" className="mt-4 min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground" onClick={() => alAbrir(fila.id)}>Ver ceremonia</button>
  </article>;
}

function Campo({ id, etiqueta, children }) {
  return <label className="grid min-w-[min(100%,14rem)] flex-1 gap-1 text-sm font-semibold" htmlFor={id}>{etiqueta}{children}</label>;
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
  function actualizar(cambios) {
    const siguiente = new URLSearchParams(parametros);
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor === undefined || valor === null || valor === '') siguiente.delete(clave);
      else siguiente.set(clave, String(valor));
    }
    fijarParametros(siguiente);
  }
  useEffect(() => {
    titulo.current?.focus();
  }, [seccion, ceremonia, inscrito, leer(parametros, 'trabajo'), leer(parametros, 'vista'), leer(parametros, 'articulo'), leer(parametros, 'movimiento')]);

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

  return <PanelOperativo grupos={grupos} activo={seccion} rol="Taller" codigoRol="inventario" nombre={identidad.nombre}
    alSeleccionar={id => actualizar({ seccion: id === 'panel' ? '' : id, ceremonia: '', inscrito: '', trabajo: '', vista: '', pagina: '', paginaPersonas: '', q: '', buscar: '', articulo: '', movimiento: '', tipo: '', ubicacion: '' })}>
    <div className="panel-pagina space-y-4">
      <PendientesDeComprobar actorId={identidad.id} />
      {seccion === 'panel' && <>
        <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Panel Principal" icono={Home} ayuda={<AyudaModulo id="panel-taller" />}
          descripcion="Revisa las próximas ceremonias que te autorizaron." />
        <AvisoConsulta consulta={panel} generado={datosAutorizados(panel)?.generado_en} />
        {datosAutorizados(panel)?.ambito === 'vacio' && <p className="rounded-xl border bg-card p-4">Todavía no tienes ceremonias autorizadas. Pide a Administración que te conceda la ceremonia en la que vas a trabajar.</p>}
        {datosAutorizados(panel)?.produccion && <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['Pendientes', datosAutorizados(panel).produccion.pendientes, 'pendiente'],
            ['Listas', datosAutorizados(panel).produccion.listas, 'listas'],
            ['Por revisar', datosAutorizados(panel).produccion.revisiones, 'revision'],
            ['Riesgo de retraso', datosAutorizados(panel).produccion.con_riesgo, 'riesgo'],
          ].map(([etiqueta, valor, vista]) => <button key={vista} type="button" className="rounded-xl border bg-card p-4 text-left" onClick={() => actualizar({ seccion: 'produccion', vista, trabajo: '' })}>
            <span className="block text-sm text-muted-foreground">{etiqueta}</span>
            <span className="mt-1 block font-heading text-3xl font-bold tabular-nums">{valor}</span>
          </button>)}
        </div>}
        {datosAutorizados(panel)?.produccion?.sin_estimacion > 0 && <button type="button" className="min-h-11 font-semibold underline" onClick={() => actualizar({ seccion: 'produccion', vista: 'sin_estimacion' })}>{datosAutorizados(panel).produccion.sin_estimacion === 1 ? 'Hay 1 trabajo sin estimación.' : `Hay ${datosAutorizados(panel).produccion.sin_estimacion} trabajos sin estimación.`}</button>}
        {datosAutorizados(panel)?.ambito === 'con_ceremonias' && datosAutorizados(panel).ceremonias.length === 0 && <p className="rounded-xl border bg-card p-4">No hay ceremonias próximas. En Ceremonias puedes revisar el historial y las canceladas.</p>}
        <div className="grid gap-3">{datosAutorizados(panel)?.ceremonias.map(fila => <TarjetaCeremonia key={fila.id} fila={fila} alAbrir={id => actualizar({ seccion: 'ceremonias', ceremonia: id })} />)}</div>
        {datosAutorizados(panel)?.hay_mas && <button type="button" className="min-h-11 font-semibold underline" onClick={() => actualizar({ seccion: 'ceremonias' })}>Ver todas las ceremonias</button>}
        <p className="text-sm text-muted-foreground">Los inscritos de cada ceremonia no son prendas. Las cantidades de producción salen solo de necesidades confirmadas.</p>
      </>}
      {seccion === 'inventario' && <InventarioTaller actorId={identidad.id} titulo={titulo} actualizar={actualizar} filtros={{
        vista: leer(parametros, 'vista'), ubicacion: leer(parametros, 'ubicacion'), articulo: leer(parametros, 'articulo'), movimiento: leer(parametros, 'movimiento'),
        q: leer(parametros, 'q'), tipo: leer(parametros, 'tipo'), pagina: leer(parametros, 'pagina'),
      }} />}
      {seccion === 'ceremonias' && !ceremonia && <Agenda parametros={parametros} actualizar={actualizar} consulta={agenda} titulo={titulo} />}
      {seccion === 'produccion' && leer(parametros, 'vista') === 'articulos' && <ArticulosPreparacion actorId={identidad.id} titulo={titulo} alVolver={() => actualizar({ vista: '', trabajo: '' })} />}
      {seccion === 'produccion' && leer(parametros, 'vista') !== 'articulos' && !leer(parametros, 'trabajo') && <ColaProduccion actorId={identidad.id} titulo={titulo}
        filtros={{ q: leer(parametros, 'q'), vista: leer(parametros, 'vista'), page: leer(parametros, 'pagina') || '1' }}
        alAbrir={id => actualizar({ trabajo: id })} alFiltrar={cambios => actualizar(cambios)} alPaginar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
      {seccion === 'produccion' && leer(parametros, 'trabajo') && <DetalleProduccion actorId={identidad.id} trabajoId={leer(parametros, 'trabajo')} titulo={titulo} alVolver={() => actualizar({ trabajo: '' })} />}
      {seccion === 'ceremonias' && ceremonia && !inscrito && <Graduandos consulta={personas} detalle={detalle} titulo={titulo} actorId={identidad.id} ceremoniaId={ceremonia}
        buscar={leer(parametros, 'buscar')} alBuscar={valor => actualizar({ buscar: valor, paginaPersonas: '' })}
        alPaginar={pagina => actualizar({ paginaPersonas: pagina <= 1 ? '' : pagina })}
        alVolver={() => actualizar({ ceremonia: '', inscrito: '', buscar: '', paginaPersonas: '' })}
        alAbrir={id => actualizar({ inscrito: id })} alAbrirTrabajo={id => actualizar({ seccion: 'produccion', trabajo: id, ceremonia: '', buscar: '', paginaPersonas: '' })} />}
      {seccion === 'ceremonias' && ceremonia && inscrito && <Persona consulta={persona} detalle={detalle} titulo={titulo} actorId={identidad.id} ceremoniaId={ceremonia} registroId={inscrito}
        alVolver={() => actualizar({ inscrito: '' })} />}
    </div>
  </PanelOperativo>;
}

function Agenda({ parametros, actualizar, consulta, titulo }) {
  const programacion = leer(parametros, 'programacion') || 'vigente';
  const datos = datosAutorizados(consulta);
  const opciones = datos?.opciones;
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Ceremonias" icono={CalendarDays} ayuda={<AyudaModulo id="ceremonias-taller" />}
      descripcion="Busca la graduación por institución, nombre, fecha o sede." />
    <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2" onSubmit={evento => {
      evento.preventDefault();
      const datos = new FormData(evento.currentTarget);
      actualizar({ q: String(datos.get('q') ?? '').trim(), fecha: String(datos.get('fecha') ?? ''), pagina: '' });
    }}>
      <Campo id="buscar-ceremonia" etiqueta="Nombre"><input id="buscar-ceremonia" name="q" defaultValue={leer(parametros, 'q')} className={control} autoComplete="off" /></Campo>
      <Campo id="fecha-ceremonia" etiqueta="Fecha"><input id="fecha-ceremonia" name="fecha" type="date" defaultValue={leer(parametros, 'fecha')} className={controlFecha} /></Campo>
      <Campo id="institucion-ceremonia" etiqueta="Institución">
        <select id="institucion-ceremonia" className={control} value={leer(parametros, 'institucion')} onChange={evento => actualizar({ institucion: evento.target.value, sede: '', pagina: '' })}>
          <option value="">Todas</option>
          {opciones?.instituciones.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </Campo>
      <Campo id="sede-ceremonia" etiqueta="Sede">
        <select id="sede-ceremonia" className={control} value={leer(parametros, 'sede')} onChange={evento => actualizar({ sede: evento.target.value, pagina: '' })}>
          <option value="">Todas</option>
          {opciones?.sedes.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </Campo>
      <Campo id="programacion-ceremonia" etiqueta="Programación">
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
    <div className="grid gap-3">{datos?.data.map(fila => <TarjetaCeremonia key={fila.id} fila={fila} alAbrir={id => actualizar({ ceremonia: id })} />)}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total}
      desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias"
      cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
  </>;
}

function Graduandos({ consulta, detalle, titulo, buscar, alBuscar, alPaginar, alVolver, alAbrir, alAbrirTrabajo, actorId, ceremoniaId }) {
  const retirado = accesoRetirado(detalle.error) || accesoRetirado(consulta.error);
  const fila = retirado ? undefined : datosAutorizados(detalle)?.data;
  const lista = retirado ? undefined : datosAutorizados(consulta);
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a ceremonias</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila?.nombre ?? 'Ceremonia'} icono={GraduationCap} ayuda={<AyudaModulo id="graduandos-taller" />}
      descripcion={fila ? `${fila.institucion}. ${contexto(fila)}` : 'Consulta los graduandos inscritos.'} />
    {fila && <Conteos fila={fila} />}
    {ceremoniaId && <PreparacionCeremonia actorId={actorId} ceremoniaId={ceremoniaId} />}
    {ceremoniaId && !retirado && <PrendasFisicas actorId={actorId} ceremoniaId={ceremoniaId} alAbrirTrabajo={alAbrirTrabajo} />}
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
          <button type="button" className="mt-4 min-h-11 rounded-md border px-4 font-semibold" onClick={() => alAbrir(persona.id)}>Ver detalle</button>
        </article>
      </li>)}
    </ul>
    {lista && <Paginador pagina={lista.current_page} ultima={lista.last_page} total={lista.total}
      desde={lista.from} hasta={lista.to} ocupado={consulta.isFetching} etiqueta="Páginas de graduandos" cambiar={alPaginar} />}
    <p className="text-sm text-muted-foreground">Buscar un nombre no crea una prenda. La preparación confirmada está aparte.</p>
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
