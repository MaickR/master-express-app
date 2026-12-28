import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Boxes, CalendarDays, ClipboardList, Factory, GraduationCap, Home, Shirt } from 'lucide-react';
import { cerrarConfirmacion, contarPendientes, PendientesDeComprobar, useConfirmacionesDe } from './escritura-taller';
import { esquemas, InventarioTaller, irA, PrendasFisicas } from './inventario-taller';
import { useRegreso } from './regreso-taller';
import { ArticulosPreparacion, ColaProduccion, DetalleProduccion, PrendasDePersona, PreparacionCeremonia } from './produccion-taller';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo, GrupoEtiquetas } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Paginador } from '@/shared/components/paginador';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { accesoRetirado, datosAutorizados, etiquetasEstado, useTaller } from './cliente-taller';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Metrica } from '@/shared/components/metrica';
import { SelectorVistas } from '@/shared/components/selector-vistas';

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
      {!sesion && !fuera && <button type="button" className={buttonVariants({ variant: 'outline', className: 'mt-3' })} onClick={() => void consulta.refetch()}>Reintentar</button>}
    </div>;
  }
  if (consulta.isPending) return <p role="status">Consultando…</p>;
  if (consulta.isFetching) return <p role="status" className="text-sm text-muted-foreground">Consultando cambios…</p>;
  return null;
}

function Conteos({ fila }) {
  return <GrupoEtiquetas className="mt-3">
    <EstadoOperativo tono="info">{fila.inscritos_efectivos === 1 ? '1 inscrito' : `${fila.inscritos_efectivos} inscritos`}</EstadoOperativo>
    {fila.inscripciones_provisionales > 0 && <EstadoOperativo tono="aviso">{fila.inscripciones_provisionales === 1 ? '1 provisional' : `${fila.inscripciones_provisionales} provisionales`}</EstadoOperativo>}
    <EstadoOperativo>{fila.estimacion_asistentes === null ? 'Sin estimación' : `Estimación ${fila.estimacion_asistentes}`}</EstadoOperativo>
    {fila.necesidades === 0 && fila.inscritos_efectivos > 0 && ['proximo', 'en_ejecucion'].includes(fila.estado) && <EstadoOperativo tono="aviso">Sin necesidades definidas</EstadoOperativo>}
  </GrupoEtiquetas>;
}

function TarjetaCeremonia({ fila, alAbrir }) {
  return <article className="flex h-full flex-col rounded-xl border bg-card p-4">
    <EncabezadoTarjeta estado={<EstadoOperativo tono={fila.estado === 'cancelado' ? 'error' : 'neutro'}>{etiquetasEstado[fila.estado]}</EstadoOperativo>}>
        <h2 className="break-words font-heading text-xl font-semibold">{fila.nombre}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{fila.institucion}</p>
        <p className="mt-1 break-words text-sm">{contexto(fila) || 'Fecha por definir'}</p>
    </EncabezadoTarjeta>
    <Conteos fila={fila} />
    <div className="mt-auto pt-4"><button type="button" id={'ver-ceremonia-' + fila.id} className={buttonVariants({ className: 'sm:w-full' })} aria-label={'Ver ceremonia ' + fila.nombre + ' · ' + fila.institucion} onClick={() => alAbrir(fila.id)}>Ver ceremonia</button></div>
  </article>;
}

function Campo({ id, etiqueta, children, clase = '' }) {
  return <label className={clase} htmlFor={id}>{etiqueta}{children}</label>;
}

const control = 'campo-base bg-card';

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
  const plegable = masFiltros ? '' : 'max-sm:!hidden';
  useRegreso(volvioDe && 'ver-ceremonia-' + volvioDe, Boolean(datos));
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Ceremonias" icono={CalendarDays} ayuda={<AyudaModulo id="ceremonias-taller" />}
      descripcion="Busca la graduación por institución, nombre, fecha o sede." />
    <form className="panel-filtros xl:!grid-cols-3" onSubmit={evento => {
      evento.preventDefault();
      const datos = new FormData(evento.currentTarget);
      actualizar({ q: String(datos.get('q') ?? '').trim(), fecha: String(datos.get('fecha') ?? ''), pagina: '' });
    }}>
      <Campo id="buscar-ceremonia" etiqueta="Nombre"><input id="buscar-ceremonia" name="q" type="search" placeholder="Ejemplo: Colegio San José" defaultValue={leer(parametros, 'q')} className={control} autoComplete="off" /></Campo>
      <button type="button" className={buttonVariants({ variant: 'outline', className: 'sm:hidden' })} aria-expanded={masFiltros} onClick={() => fijarMasFiltros(valor => !valor)}>{masFiltros ? 'Ocultar filtros' : 'Más filtros' + (activos ? ` (${activos})` : '')}</button>
      <Campo id="fecha-ceremonia" etiqueta="Fecha" clase={plegable}><CampoFecha id="fecha-ceremonia" name="fecha" defaultValue={leer(parametros, 'fecha')} /></Campo>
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
      <Button type="submit">Buscar</Button>
    </form>
    <AvisoConsulta consulta={consulta} generado={datos?.generado_en} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4">No hay ceremonias con esos datos.</p>}
    <div className="grid gap-3 lg:grid-cols-2">{datos?.data.map(fila => <TarjetaCeremonia key={fila.id} fila={fila} alAbrir={alAbrir} />)}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total}
      desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias"
      cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
  </>;
}

const partes = [{ id: 'necesidades', nombre: 'Necesidades', icono: ClipboardList }, { id: 'prendas', nombre: 'Prendas físicas', icono: Shirt }, { id: 'graduandos', nombre: 'Graduandos', icono: GraduationCap }];

/** Ficha de una ceremonia: resumen y un apartado a la vez. */
function Graduandos({ consulta, detalle, titulo, buscar, alBuscar, alPaginar, alVolver, alAbrir, alAbrirTrabajo, alContar, actorId, ceremoniaId, volvioDe, parte, alCambiarParte }) {
  const retirado = accesoRetirado(detalle.error) || accesoRetirado(consulta.error);
  const fila = retirado ? undefined : datosAutorizados(detalle)?.data;
  const lista = retirado ? undefined : datosAutorizados(consulta);
  // * Las mismas consultas de las secciones de abajo: el resumen no calcula por su cuenta.
  const necesidades = datosAutorizados(useTaller(actorId, 'ceremonias/' + ceremoniaId + '/necesidades', {}, Boolean(ceremoniaId) && !retirado))?.data;
  const fisico = datosAutorizados(useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inventario', {}, Boolean(ceremoniaId) && !retirado, esquemas.ceremonia))?.data;
  useRegreso(volvioDe && 'ver-graduando-' + volvioDe, Boolean(lista && necesidades && fisico));
  const actual = partes.some(({ id }) => id === parte) ? parte : 'necesidades';
  // * El destino aparece al cambiar de apartado: el foco se mueve cuando ya está en pantalla.
  const [destino, fijarDestino] = useState('');
  useEffect(() => {
    if (!destino) return undefined;
    const cuadro = requestAnimationFrame(() => { irA(destino); fijarDestino(''); });
    return () => cancelAnimationFrame(cuadro);
  }, [destino, actual]);
  const irAParte = (id, titulo) => { alCambiarParte(id); fijarDestino(titulo); };
  return <>
    <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={alVolver}><ArrowLeft aria-hidden="true" />Volver a ceremonias</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila?.nombre ?? 'Ceremonia'} icono={GraduationCap} ayuda={<AyudaModulo id="graduandos-taller" />}
      descripcion={fila ? `${fila.institucion}. ${contexto(fila)}` : 'Consulta los graduandos inscritos.'} />
    {fila && <Conteos fila={fila} />}
    {!retirado && <ResumenCeremonia necesidades={necesidades} fisico={fisico} inscritos={fila?.inscritos_efectivos} cancelada={fila?.estado === 'cancelado'} parte={actual} alIr={irAParte} />}
    <SelectorVistas modo="vista" etiqueta="Apartados de la ceremonia" opciones={partes} actual={actual} alElegir={alCambiarParte} />
    {actual === 'necesidades' && ceremoniaId && <PreparacionCeremonia actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={fila?.nombre ?? ''} cancelada={fila?.estado === 'cancelado'} alAbrirTrabajo={alAbrirTrabajo} />}
    {actual === 'prendas' && ceremoniaId && !retirado && <PrendasFisicas actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={fila?.nombre ?? ''} alAbrirTrabajo={alAbrirTrabajo} alContar={alContar} />}
    {actual === 'graduandos' && <><h2 id="titulo-graduandos" className="scroll-mt-20 font-heading text-xl font-semibold">Graduandos</h2>
    <AvisoConsulta consulta={detalle.isError ? detalle : consulta} generado={lista?.generado_en ?? datosAutorizados(detalle)?.generado_en} />
    <form className="panel-busqueda" onSubmit={evento => {
      evento.preventDefault();
      alBuscar(String(new FormData(evento.currentTarget).get('buscar') ?? '').trim());
    }}>
      <Campo id="buscar-graduando" etiqueta="Nombre del graduando"><input id="buscar-graduando" name="buscar" type="search" placeholder="Ejemplo: María Gómez" defaultValue={buscar} className={control} autoComplete="off" /></Campo>
      <Button type="submit">Buscar</Button>
    </form>
    {lista?.total === 0 && <p className="rounded-xl border bg-card p-4">{buscar ? 'No hay inscritos con ese nombre.' : 'Esta ceremonia no tiene inscritos.'}</p>}
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {lista?.data.map(persona => <li key={persona.id}>
        <article className="flex h-full flex-col rounded-xl border bg-card p-4">
          <EncabezadoTarjeta estado={persona.clasificacion === 'provisional' && <EstadoOperativo tono="aviso">Provisional</EstadoOperativo>}>
              <h2 className="text-lg font-semibold">{persona.nombre}</h2>
              <p className="text-sm text-muted-foreground">{persona.programa || 'Sin programa'}</p>
          </EncabezadoTarjeta>
          <GrupoEtiquetas className="mt-3">
              {persona.coincidencia === 'distinguible' && <EstadoOperativo tono="info">Otro programa</EstadoOperativo>}
              {persona.coincidencia === 'indistinguible' && <EstadoOperativo tono="aviso">Nombre repetido</EstadoOperativo>}
          </GrupoEtiquetas>
          <div className="mt-auto pt-4"><button type="button" id={'ver-graduando-' + persona.id} className={buttonVariants({ variant: 'outline', className: 'sm:w-full' })} aria-label={'Ver detalle de ' + persona.nombre} onClick={() => alAbrir(persona.id)}>Ver detalle</button></div>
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
    <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={alVolver}><ArrowLeft aria-hidden="true" />Volver a los graduandos</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila?.nombre ?? 'Graduando'} icono={GraduationCap}
      descripcion={ceremonia ? `${ceremonia.institucion}. ${ceremonia.nombre}. ${contexto(ceremonia)}` : 'Detalle de la inscripción.'} />
    <AvisoConsulta consulta={accesoRetirado(consulta.error) ? consulta : detalle.isError ? detalle : consulta} generado={datosAutorizados(consulta)?.generado_en} />
    {fila && <article className="rounded-xl border bg-card p-4">
      <EncabezadoTarjeta estado={<EstadoOperativo tono={fila.clasificacion === 'provisional' ? 'aviso' : 'info'}>{fila.clasificacion === 'provisional' ? 'Provisional' : 'Inscrito'}</EstadoOperativo>}>
        <p>{fila.programa || 'Sin programa'}</p>
      </EncabezadoTarjeta>
      <GrupoEtiquetas className="mt-3">{fila.coincidencia === 'distinguible' && <EstadoOperativo>Se distingue por el programa</EstadoOperativo>}</GrupoEtiquetas>
      {fila.aviso && <p className="mt-3" role="status">{fila.aviso}</p>}
      <PrendasDePersona actorId={actorId} ceremoniaId={ceremoniaId} registroId={registroId} />
    </article>}
  </>;
}

function Cifra({ tono, valor, ...resto }) {
  return <Metrica {...resto} valor={valor} alerta={tono === 'aviso' && valor > 0} />;
}

/** Cómo va la ceremonia, con acceso directo a cada apartado. */
function ResumenCeremonia({ necesidades, fisico, inscritos, cancelada, parte, alIr }) {
  // * Varias cifras llevan al mismo apartado: se marca la que se pulsó.
  const [elegida, elegir] = useState('');
  const actual = parte !== 'prendas' ? parte : ['cubrir', 'faltantes', 'prestadas'].includes(elegida) ? elegida : cancelada ? 'prestadas' : 'cubrir';
  const ir = (cifra, apartado, destino) => () => { elegir(cifra); alIr(apartado, destino); };
  const piezas = fisico?.filter(item => item.admite_inventario);
  const suma = campo => piezas ? piezas.reduce((total, item) => total + item[campo], 0) : null;
  // * Si alguna prenda no tiene conteo, el total de faltantes no se conoce.
  const faltantes = piezas && piezas.every(item => item.faltantes !== null) ? suma('faltantes') : null;
  // * Sin necesidades, unos ceros se leerían como «todo cubierto».
  if (!cancelada && necesidades?.length === 0) {
    return <p className="rounded-xl border border-aviso bg-aviso-suave p-3 text-sm">Esta ceremonia todavía no tiene necesidades definidas. {inscritos === 1 ? 'Hay 1 inscrito.' : inscritos > 0 ? `Hay ${inscritos} inscritos.` : ''}</p>;
  }
  return <nav aria-label="Resumen de la ceremonia" className="grid grid-cols-2 gap-2 max-lg:[&>:last-child:nth-child(odd)]:col-span-2 lg:grid-cols-5">
    {/* * Cancelada: nada queda por cubrir; solo importa lo que aún debe volver. */}
    {!cancelada && <>
    <Cifra etiqueta="Por definir" valor={necesidades ? necesidades.filter(item => item.estado_necesidad === 'por_definir').length : null} tono="aviso" actual={actual === 'necesidades'} alAbrir={ir('necesidades', 'necesidades', 'titulo-necesidades')} />
    <Cifra etiqueta="Prendas por cubrir" valor={suma('por_cubrir')} actual={actual === 'cubrir'} alAbrir={ir('cubrir', 'prendas', 'titulo-prendas-fisicas')} />
    <Cifra etiqueta={faltantes === null && piezas ? 'Faltantes (hay sin contar)' : 'Faltantes'} valor={faltantes} tono="aviso" actual={actual === 'faltantes'} alAbrir={ir('faltantes', 'prendas', 'titulo-prendas-fisicas')} />
    </>}
    <Cifra etiqueta="Prestadas por recibir" valor={suma('pendientes_devolucion')} tono="aviso" actual={actual === 'prestadas'} alAbrir={ir('prestadas', 'prendas', suma('pendientes_devolucion') > 0 ? 'titulo-prestamos-ceremonia' : 'titulo-prendas-fisicas')} />
    <Cifra etiqueta="Graduandos" valor={inscritos} actual={actual === 'graduandos'} alAbrir={ir('graduandos', 'graduandos', 'titulo-graduandos')} />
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
    {porRecibir > 0 && <button type="button" className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-aviso bg-aviso-suave p-3 text-left transition duration-150 hover:shadow-md active:scale-[.99]"
      onClick={() => actualizar({ seccion: 'inventario', ubicacion: custodias[0].ubicacion_id, vista: '', articulo: '' })}>
      <span className="font-semibold">{porRecibir === 1 ? '1 prenda prestada por recibir' : `${porRecibir} prendas prestadas por recibir`}</span>
      <span className="text-sm font-semibold underline">Registrar devoluciones</span>
    </button>}
    {cola?.data.length > 0 && <section className="grid gap-2" aria-labelledby="titulo-atencion">
      <h2 id="titulo-atencion" className="font-heading text-xl font-semibold">Para trabajar, desde el plazo más próximo</h2>
      <ul className="grid gap-2 lg:grid-cols-2">{cola.data.slice(0, 4).map(trabajo => <li key={trabajo.id}>
        <button type="button" className={'opcion-tarjeta content-start gap-1 ' + (trabajo.plazo_estado === 'vencido' || trabajo.estimacion.riesgo_jornadas > 0 ? '!border-aviso' : '')}
          onClick={() => actualizar({ seccion: 'produccion', trabajo: trabajo.id, vista: '' })}>
          <span className="break-words font-semibold">{[trabajo.articulo, trabajo.variante].filter(Boolean).join(' ') || trabajo.finalidad} · {trabajo.finalidad}</span>
          <span className="break-words text-sm">{trabajo.ceremonia}</span>
          <span className="text-sm text-muted-foreground">{trabajo.saldos.pendientes === 1 ? '1 pendiente' : `${trabajo.saldos.pendientes} pendientes`} · {trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Plazo por definir'}</span>
          <span className="mt-auto flex flex-wrap items-center justify-center gap-2 pt-1 empty:hidden">
            {trabajo.plazo_estado === 'vencido' && <EstadoOperativo tono="aviso">Plazo vencido</EstadoOperativo>}
            {trabajo.estimacion.riesgo_jornadas > 0 && <EstadoOperativo tono="aviso">Riesgo de retraso</EstadoOperativo>}
            {trabajo.diferencias.length > 0 && <EstadoOperativo tono="aviso">Por revisar</EstadoOperativo>}
            {trabajo.avisos.length > 0 && <EstadoOperativo tono="aviso">Aviso de material</EstadoOperativo>}
          </span>
        </button>
      </li>)}</ul>
      {cola.total > 4 && <button type="button" className={buttonVariants({ variant: 'link', className: 'justify-self-start' })} onClick={() => abrirCola('pendiente')}>Ver los {cola.total} trabajos pendientes</button>}
    </section>}
    {produccion?.sin_estimacion > 0 && <button type="button" className={buttonVariants({ variant: 'link', className: 'justify-self-start' })} onClick={() => abrirCola('sin_estimacion')}>{produccion.sin_estimacion === 1 ? 'Hay 1 trabajo sin estimación.' : `Hay ${produccion.sin_estimacion} trabajos sin estimación.`}</button>}
    <h2 className="font-heading text-xl font-semibold">Próximas ceremonias</h2>
    {datos?.ambito === 'con_ceremonias' && datos.ceremonias.length === 0 && <p className="rounded-xl border bg-card p-4">No hay ceremonias próximas. En Ceremonias puedes revisar el historial y las canceladas.</p>}
    <div className="grid gap-3 lg:grid-cols-2">{datos?.ceremonias.map(item => <TarjetaCeremonia key={item.id} fila={item} alAbrir={id => actualizar({ seccion: 'ceremonias', ceremonia: id })} />)}</div>
    {datos?.hay_mas && <button type="button" className={buttonVariants({ variant: 'link' })} onClick={() => actualizar({ seccion: 'ceremonias' })}>Ver todas las ceremonias</button>}
    <p className="text-sm text-muted-foreground">Los inscritos de cada ceremonia no son prendas. Las cantidades de producción salen solo de necesidades confirmadas.</p>
  </>;
}
