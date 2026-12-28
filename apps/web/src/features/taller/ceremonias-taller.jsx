import { useState } from 'react';
import { ArrowLeft, CalendarDays, ChevronDown, CircleCheck, CircleHelp, ClipboardList, GraduationCap, PackageOpen, Shirt, Undo2, UsersRound } from 'lucide-react';
import { esquemas, irA, PrendasFisicas } from './inventario-taller';
import { useLlegada, useRegreso } from './regreso-taller';
import { PreparacionCeremonia } from './prendas-taller';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo, GrupoEtiquetas } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { Metrica } from '@/shared/components/metrica';
import { Paginador } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { accesoRetirado, datosAutorizados, etiquetasEstado, etiquetasFabricacion, useTaller } from './cliente-taller';
import { AvisoConsulta, control, etiqueta, primario, primarioTarjeta, secundario, textoEspecificacion } from './piezas-taller';

function contexto(fila) {
  const lugar = [fila.lugar || fila.lugar_evento, fila.sede].filter(Boolean).join(' · ');
  return [fechaColombiana(String(fila.fecha).slice(0, 10)), horaColombiana(fila.hora), lugar].filter(Boolean).join(' · ');
}

function Conteos({ fila, className = 'mt-4' }) {
  return <GrupoEtiquetas className={className}>
    <EstadoOperativo tono="info">{fila.inscritos_efectivos === 1 ? '1 graduando confirmado' : `${fila.inscritos_efectivos} graduandos confirmados`}</EstadoOperativo>
    {fila.inscripciones_provisionales > 0 && <EstadoOperativo tono="aviso">{fila.inscripciones_provisionales === 1 ? '1 provisional' : `${fila.inscripciones_provisionales} provisionales`}</EstadoOperativo>}
    {fila.estimacion_asistentes !== null && <EstadoOperativo>Se esperan {fila.estimacion_asistentes}</EstadoOperativo>}
    {fila.necesidades === 0 && fila.inscritos_efectivos > 0 && ['proximo', 'en_ejecucion'].includes(fila.estado) && <EstadoOperativo tono="aviso">Falta decidir las prendas</EstadoOperativo>}
  </GrupoEtiquetas>;
}

const tonoEstado = { proximo: 'info', en_ejecucion: 'exito', finalizado: 'neutro', cancelado: 'error' };

export function TarjetaCeremonia({ fila, alAbrir }) {
  return <article className="flex h-full flex-col rounded-xl border bg-card p-4">
    <EncabezadoTarjeta estado={<EstadoOperativo tono={tonoEstado[fila.estado]}>{etiquetasEstado[fila.estado]}</EstadoOperativo>}>
      <h2 className="break-words font-heading text-xl font-semibold">{fila.nombre}</h2>
      <p className="mt-1 text-base text-muted-foreground">{fila.institucion}</p>
    </EncabezadoTarjeta>
    <p className="mt-2 break-words text-base">{contexto(fila) || 'Todavía sin fecha'}</p>
    <Conteos fila={fila} />
    <div className="mt-auto pt-4"><button type="button" id={'ver-ceremonia-' + fila.id} className={primarioTarjeta} aria-label={'Ver ceremonia ' + fila.nombre + ' · ' + fila.institucion} onClick={() => alAbrir(fila.id)}>Ver ceremonia</button></div>
  </article>;
}

export function Agenda({ filtros, actualizar, consulta, titulo, volvioDe, alAbrir }) {
  const datos = datosAutorizados(consulta);
  const opciones = datos?.opciones;
  // * En pantallas angostas los filtros se pliegan: la lista se ve sin desplazarse.
  const [masFiltros, fijarMasFiltros] = useState(false);
  const activos = ['fecha', 'institucion', 'sede', 'programacion'].filter(clave => filtros[clave]).length;
  const plegable = etiqueta + (masFiltros ? ' aparece' : ' max-lg:!hidden');
  useRegreso(volvioDe && 'ver-ceremonia-' + volvioDe, Boolean(datos));
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Ceremonias" icono={CalendarDays} ayuda={<AyudaModulo id="ceremonias-taller" />}
      descripcion="Busca la graduación por institución, nombre, fecha o sede." />
    <form className="grid items-end gap-4 rounded-xl border bg-card p-4 lg:grid-cols-3" onSubmit={evento => {
      evento.preventDefault();
      const formulario = new FormData(evento.currentTarget);
      actualizar({ q: String(formulario.get('q') ?? '').trim(), fecha: String(formulario.get('fecha') ?? ''), pagina: '' });
    }}>
      <label className={etiqueta} htmlFor="buscar-ceremonia">Nombre<input id="buscar-ceremonia" name="q" type="search" placeholder="Ejemplo: Colegio San José" defaultValue={filtros.q} className={control} autoComplete="off" /></label>
      <button type="button" className={secundario + ' sm:w-full lg:hidden'} aria-expanded={masFiltros} onClick={() => fijarMasFiltros(valor => !valor)}>{masFiltros ? 'Ocultar filtros' : 'Más filtros' + (activos ? ` (${activos})` : '')}</button>
      <label className={plegable} htmlFor="fecha-ceremonia">Fecha<CampoFecha id="fecha-ceremonia" name="fecha" defaultValue={filtros.fecha} placeholder="Cualquier fecha" /></label>
      <label className={plegable} htmlFor="institucion-ceremonia">Institución
        <select id="institucion-ceremonia" className={control} value={filtros.institucion} onChange={evento => actualizar({ institucion: evento.target.value, sede: '', pagina: '' })}>
          <option value="">Todas</option>
          {opciones?.instituciones.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </label>
      <label className={plegable} htmlFor="sede-ceremonia">Sede
        <select id="sede-ceremonia" className={control} value={filtros.sede} onChange={evento => actualizar({ sede: evento.target.value, pagina: '' })}>
          <option value="">Todas</option>
          {opciones?.sedes.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </label>
      <label className={plegable} htmlFor="programacion-ceremonia">Cuáles ver
        <select id="programacion-ceremonia" className={control} value={filtros.programacion || 'vigente'} onChange={evento => actualizar({ programacion: evento.target.value === 'vigente' ? '' : evento.target.value, pagina: '' })}>
          <option value="vigente">Las de hoy y las que vienen</option>
          <option value="historica">Las que ya pasaron</option>
          <option value="cancelada">Las canceladas</option>
        </select>
      </label>
      <button type="submit" className={primarioTarjeta}>Buscar</button>
    </form>
    <AvisoConsulta consulta={consulta} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4 text-base">No hay ceremonias con esos datos.</p>}
    <div className="grid gap-3 lg:grid-cols-2">{datos?.data.map(fila => <TarjetaCeremonia key={fila.id} fila={fila} alAbrir={alAbrir} />)}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total}
      desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias"
      cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
  </>;
}

const partes = [{ id: '', nombre: 'Qué prendas', icono: ClipboardList }, { id: 'prendas', nombre: 'Prendas físicas', icono: Shirt }, { id: 'graduandos', nombre: 'Graduandos', icono: GraduationCap }];

/** Ficha de una ceremonia. La dirección guarda la sección y la cifra elegida: lo resaltado y lo visible no se pueden separar. */
export function FichaCeremonia({ detalle, titulo, actorId, ceremoniaId, filtros, actualizar, alVolver, alAbrirTrabajo, alContar, volvioDe }) {
  const retirado = accesoRetirado(detalle.error);
  const fila = datosAutorizados(detalle)?.data;
  const parte = partes.some(({ id }) => id === filtros.parte) ? filtros.parte : '';
  const cambiarParte = id => actualizar({ parte: id, cifra: '', buscar: '', paginaPersonas: '', inscrito: '', abrir: '', paso: '' });
  return <>
    <button type="button" className={secundario} onClick={alVolver}><ArrowLeft aria-hidden="true" />Volver a ceremonias</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila?.nombre ?? 'Ceremonia'} icono={GraduationCap} ayuda={<AyudaModulo id="graduandos-taller" />}
      descripcion={fila ? `${fila.institucion}. ${contexto(fila)}` : 'Prendas y graduandos de una ceremonia.'} />
    <AvisoConsulta consulta={detalle} noExiste="Esa ceremonia no existe o no tienes permiso para verla." />
    {fila?.estado === 'cancelado' && <p role="status" className="rounded-xl border border-error p-4 text-base font-semibold">Esta ceremonia está cancelada: no se prepara nada nuevo y sus prendas no suman en ninguna cifra. Lo prestado todavía se puede recibir.</p>}
    {fila?.estado === 'finalizado' && <p role="status" className="rounded-xl border bg-card p-4 text-base">Esta ceremonia ya pasó. Sus prendas no suman en las cifras de Hoy.</p>}
    {!retirado && <SelectorVistas modo="vista" etiqueta="Secciones de la ceremonia" opciones={partes} actual={parte} alElegir={cambiarParte} />}
    {fila && <div key={parte} className="aparece grid gap-4">
      {parte === '' && <PreparacionCeremonia actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={fila} cifra={filtros.cifra} alElegirCifra={cifra => actualizar({ cifra, abrir: '' })}
        abrirId={filtros.abrir} volvioDe={volvioDe} alAbrirTrabajo={alAbrirTrabajo} />}
      {parte === 'prendas' && <SeccionFisica actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={fila} cifra={filtros.cifra} alElegirCifra={cifra => actualizar({ cifra, abrir: '', paso: '' })}
        abrirId={filtros.abrir} paso={filtros.paso} alAbrirTrabajo={alAbrirTrabajo} alContar={alContar} />}
      {parte === 'graduandos' && <Graduandos actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={fila} filtros={filtros} actualizar={actualizar} />}
    </div>}
  </>;
}

/** Cifras de una sección con la explicación de la elegida. */
function CifrasSeccion({ etiqueta: nombre, opciones, actual, alElegir }) {
  const elegida = opciones.find(opcion => opcion.id === actual) ?? opciones[0];
  return <section aria-label={nombre} className="grid gap-3">
    <div className={'grid gap-3 ' + (opciones.length === 1 ? '' : 'grid-cols-2 sm:grid-cols-3 max-sm:[&>:last-child:nth-child(odd)]:col-span-2')}>
      {opciones.map(({ id, nombre: titulo, valor, icono, alerta, sinDato = 'Consultando…' }) => <Metrica key={id} etiqueta={titulo} valor={valor} icono={icono} alerta={alerta && valor > 0} sinDato={sinDato}
        seleccionada={id === elegida.id} alAbrir={() => alElegir(id)} />)}
    </div>
    <p key={elegida.id} role="status" className="aparece text-base text-muted-foreground">{elegida.explica}</p>
  </section>;
}

function SeccionFisica({ actorId, ceremoniaId, ceremonia, cifra, alElegirCifra, abrirId, paso, alAbrirTrabajo, alContar }) {
  const fisico = datosAutorizados(useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inventario', {}, true, esquemas.ceremonia))?.data;
  useLlegada(paso, abrirId);
  const cancelada = ceremonia.estado === 'cancelado';
  const piezas = fisico?.filter(item => item.admite_inventario);
  const suma = campo => piezas ? piezas.reduce((total, item) => total + item[campo], 0) : null;
  // * Si alguna prenda no tiene conteo, el total de faltantes no se conoce.
  const faltantes = piezas?.every(item => item.faltantes !== null) ? suma('faltantes') : null;
  const prestadas = suma('pendientes_devolucion');
  const opciones = [
    ...(cancelada ? [] : [
      { id: 'cubrir', nombre: 'Por cubrir', valor: suma('por_cubrir'), icono: PackageOpen, explica: 'Prendas de esta ceremonia que todavía no están apartadas ni han salido.' },
      { id: 'faltantes', nombre: 'Faltantes', valor: faltantes, icono: CircleHelp, alerta: true, sinDato: piezas ? 'Sin contar' : undefined,
        explica: faltantes === null && piezas ? 'No se sabe cuántas faltan porque hay prendas sin contar en el inventario. Cuéntalas en Inventario.' : 'Prendas que no alcanzan con las que hay disponibles en tus ubicaciones.' },
    ]),
    { id: 'prestadas', nombre: 'Prestadas por recibir', valor: prestadas, icono: Undo2, alerta: true, explica: 'Prendas que se prestaron para esta ceremonia y todavía no han vuelto.' },
  ];
  return <>
    <CifrasSeccion etiqueta="Prendas físicas en cifras" opciones={opciones} actual={cifra} alElegir={id => {
      alElegirCifra(id === opciones[0].id ? '' : id);
      irA(id === 'prestadas' && prestadas > 0 ? 'titulo-prestamos-ceremonia' : 'titulo-prendas-fisicas');
    }} />
    <PrendasFisicas actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={ceremonia.nombre} abrirId={abrirId} alAbrirTrabajo={alAbrirTrabajo} alContar={alContar} />
  </>;
}

const clasificaciones = { lista: '', confirmados: 'efectivo', provisionales: 'provisional' };

function Graduandos({ actorId, ceremoniaId, ceremonia, filtros, actualizar }) {
  const cifra = Object.hasOwn(clasificaciones, filtros.cifra) ? filtros.cifra : 'lista';
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inscritos', { q: filtros.buscar, clasificacion: clasificaciones[cifra], page: filtros.paginaPersonas || '1' });
  const lista = datosAutorizados(consulta);
  const { inscritos_efectivos: confirmados, inscripciones_provisionales: provisionales } = ceremonia;
  // * Un enlace directo puede traer a alguien de otra página: se muestra aparte, arriba.
  const enLista = lista?.data.some(persona => String(persona.id) === filtros.inscrito);
  const directa = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inscritos/' + filtros.inscrito, {}, Boolean(filtros.inscrito && lista && !enLista));
  const suelta = filtros.inscrito && lista && !enLista ? datosAutorizados(directa)?.data : null;
  const alternar = id => actualizar({ inscrito: String(id) === filtros.inscrito ? '' : id });
  return <>
    <h2 id="titulo-graduandos" className="scroll-mt-20 font-heading text-xl font-semibold">Graduandos</h2>
    <CifrasSeccion etiqueta="Graduandos en cifras" actual={cifra} alElegir={id => actualizar({ cifra: id === 'lista' ? '' : id, paginaPersonas: '', inscrito: '' })} opciones={[
      { id: 'lista', nombre: 'En la lista', valor: confirmados + provisionales, icono: UsersRound, explica: `Todas las personas anotadas: ${confirmados} ${confirmados === 1 ? 'confirmada' : 'confirmadas'} y ${provisionales} ${provisionales === 1 ? 'provisional' : 'provisionales'}.` },
      { id: 'confirmados', nombre: 'Confirmados', valor: confirmados, icono: CircleCheck, explica: 'Su inscripción es firme: ya se les puede poner una prenda a su nombre.' },
      { id: 'provisionales', nombre: 'Provisionales', valor: provisionales, icono: CircleHelp, explica: 'Están anotados, pero falta que Administración los confirme. Todavía no se les hace prenda a su nombre.' },
    ]} />
    <form className="panel-busqueda" onSubmit={evento => {
      evento.preventDefault();
      actualizar({ buscar: String(new FormData(evento.currentTarget).get('buscar') ?? '').trim(), paginaPersonas: '', inscrito: '' });
    }}>
      <label className="!text-base" htmlFor="buscar-graduando">Nombre del graduando<input id="buscar-graduando" name="buscar" type="search" placeholder="Ejemplo: María Gómez" defaultValue={filtros.buscar} className={control} autoComplete="off" /></label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <AvisoConsulta consulta={consulta} />
    {filtros.inscrito && lista && !enLista && <AvisoConsulta consulta={directa} noExiste="Esa persona no está en esta ceremonia o no tienes permiso para verla." />}
    {suelta && <ul><FilaGraduando actorId={actorId} ceremoniaId={ceremoniaId} persona={suelta} abierta alAlternar={() => alternar(suelta.id)} /></ul>}
    {lista?.total === 0 && <p className="rounded-xl border bg-card p-4 text-base">{filtros.buscar ? 'No hay graduandos con ese nombre.' : cifra === 'lista' ? 'Esta ceremonia todavía no tiene graduandos.' : 'No hay ninguno en este grupo.'}</p>}
    <ul key={cifra} className="aparece grid gap-2">{lista?.data.map(persona => <FilaGraduando key={persona.id} actorId={actorId} ceremoniaId={ceremoniaId} persona={persona}
      abierta={String(persona.id) === filtros.inscrito} alAlternar={() => alternar(persona.id)} />)}</ul>
    {lista && <Paginador pagina={lista.current_page} ultima={lista.last_page} total={lista.total} desde={lista.from} hasta={lista.to} ocupado={consulta.isFetching} etiqueta="Páginas de graduandos"
      cambiar={pagina => actualizar({ paginaPersonas: pagina <= 1 ? '' : pagina, inscrito: '' })} />}
  </>;
}

function FilaGraduando({ actorId, ceremoniaId, persona, abierta, alAlternar }) {
  const panel = 'graduando-' + persona.id;
  return <li className="rounded-xl border bg-card">
    <button type="button" aria-expanded={abierta} aria-controls={abierta ? panel : undefined} onClick={alAlternar}
      className="flex min-h-14 w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition duration-150 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="block text-base font-semibold">{persona.nombre}</span>
        <span className="block text-base text-muted-foreground">{persona.programa || 'Sin programa'}</span>
      </span>
      <span className="flex shrink-0 flex-wrap justify-end gap-2">
        {persona.clasificacion === 'provisional' && <EstadoOperativo tono="aviso">Provisional</EstadoOperativo>}
        {persona.coincidencia === 'indistinguible' && <EstadoOperativo tono="aviso">Nombre repetido</EstadoOperativo>}
      </span>
      <ChevronDown aria-hidden="true" className={'size-5 shrink-0 text-muted-foreground transition-transform duration-200' + (abierta ? ' rotate-180' : '')} />
    </button>
    {abierta && <div id={panel} className="aparece border-t p-4"><DetalleGraduando actorId={actorId} ceremoniaId={ceremoniaId} registroId={persona.id} /></div>}
  </li>;
}

function entregaDe(prenda) {
  const fecha = prenda.salida_en ? ` el ${fechaColombiana(prenda.salida_en)}` : '';
  if (prenda.prestadas > 0) return prenda.devueltas >= prenda.prestadas ? `Se prestó${fecha} y ya la devolvió.` : `Se prestó${fecha}. Falta que la devuelva.`;
  if (prenda.entregadas > 0) return `Se entregó${fecha}.`;
  return prenda.se_presta ? 'Todavía no se le ha prestado.' : 'Todavía no se le ha entregado.';
}

function DetalleGraduando({ actorId, ceremoniaId, registroId }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inscritos/' + registroId + '/preparacion', {});
  const datos = datosAutorizados(consulta)?.data;
  if (!datos) return <AvisoConsulta consulta={consulta} noExiste="Esa persona no está en esta ceremonia o no tienes permiso para verla." />;
  return <div className="grid gap-3 text-base">
    <p>{datos.clasificacion === 'provisional' ? 'Inscripción provisional' : 'Inscripción confirmada'}{datos.inscrito_en ? `, anotada el ${fechaColombiana(datos.inscrito_en)}` : ''}.</p>
    {datos.aviso && <p role="status" className="rounded-lg border border-aviso bg-aviso-suave p-3">{datos.aviso}</p>}
    {datos.prendas.length === 0 && !datos.aviso && <p>Todavía no tiene una prenda a su nombre.</p>}
    {datos.prendas.length > 0 && <ul className="grid gap-3 lg:grid-cols-2">{datos.prendas.map(prenda => <li key={prenda.id} className="grid content-start gap-2 rounded-lg border p-4">
      <EncabezadoTarjeta estado={<EstadoOperativo tono={prenda.estado === 'lista' ? 'exito' : 'info'}>{etiquetasFabricacion[prenda.estado]}</EstadoOperativo>}>
        <p className="font-semibold">{[prenda.articulo, prenda.variante].filter(Boolean).join(' ')}{prenda.cantidad > 1 ? ` (${prenda.cantidad})` : ''}</p>
      </EncabezadoTarjeta>
      {textoEspecificacion(prenda.especificacion) && <p className="break-words">{textoEspecificacion(prenda.especificacion)}</p>}
      {prenda.estado !== 'lista' && <p>{prenda.plazo ? `Debe estar terminada el ${fechaColombiana(prenda.plazo)}.` : 'Todavía no tiene fecha para estar terminada.'}</p>}
      <p>{entregaDe(prenda)}</p>
    </li>)}</ul>}
  </div>;
}
