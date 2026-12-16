import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ClipboardList, Eye, Package, UsersRound } from 'lucide-react';
import { AccionIcono, AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { omitirTooltipAlRestaurarFoco } from '@/shared/ui/tooltip';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { consultarPaqueteActivo, listarPaquetes } from './cliente-paquetes';
import { RegistroOperativo } from './registro-operativo';
import { idsCarrito, leerComercial, maximoPaquetesVenta, rutaVendedor, useConsultaVendedor, useInscripcionAsignada } from './consultas-vendedor';
import { DatosPaquete, TarjetaPaquete } from './tarjeta-paquete';

const campos = {
  ceremonias: ['buscar', 'institucion_id', 'programacion', 'desde', 'hasta'],
  graduandos: ['buscar', 'institucion_id', 'ceremonia_id'],
  catalogo: ['buscar'],
  ventas: ['buscar', 'institucion_id', 'ceremonia_id', 'atencion', 'desde', 'hasta'],
};
const titulos = { panel: 'Panel Principal', ceremonias: 'Ceremonias', graduandos: 'Graduandos',
  catalogo: 'Catálogo de paquetes', ventas: 'Ventas y recibos', pendientes: 'Operaciones pendientes' };
const estadosCeremonia = {
  proximo: ['Próxima', 'info'], en_ejecucion: ['En ejecución', 'exito'],
  finalizado: ['Finalizada', 'neutro'], cancelado: ['Cancelada', 'error'],
};
const estiloSelector = 'min-h-11 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function useListado(seccion) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const filtros = Object.fromEntries(campos[seccion].filter(campo => parametros.get(campo)).map(campo => [campo, parametros.get(campo)]));
  const pagina = Number(parametros.get('page'));
  const seleccion = seccion !== 'ceremonias' ? Object.fromEntries(
    ['registro_id', 'paquete_id', 'paquetes', 'borrador', 'nueva', 'contexto_ceremonia', 'alta_operativa',
      'vista', 'rpage', 'rbuscar', 'restado', 'rdesde', 'rhasta']
      .filter(campo => parametros.get(campo)).map(campo => [campo, parametros.get(campo)])) : {};
  return {
    filtros, seleccion, estado: ubicacion.state, url: ubicacion.pathname + ubicacion.search,
    pagina: Number.isInteger(pagina) && pagina >= 1 && pagina <= 1000000 ? pagina : 1,
    cambiar: (nuevos, page = 1) => navegar(rutaVendedor(seccion, { ...seleccion, ...nuevos, page: page > 1 ? page : '' }),
      { replace: true, state: ubicacion.state }),
  };
}

function SelectorFiltro({ campo, valor, texto, opciones, inicial, editar }) {
  const vigente = opciones.some(opcion => String(opcion.id) === valor);
  return <label className="grid min-w-0 gap-1 text-sm font-medium">{texto}
    <select name={campo} value={valor} className={estiloSelector} onChange={editar}>
      <option value="">{inicial}</option>
      {valor && !vigente && <option value={valor}>Selección no disponible</option>}
      {opciones.map(opcion => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}
    </select>
  </label>;
}

function FiltrosVendedor({ seccion, listado, opciones }) {
  const filtroAplicado = JSON.stringify(listado.filtros);
  const [borrador, cambiar] = useState(listado.filtros);
  const { formulario, rangoInvalido } = useFiltrosAutomaticos(filtros => listado.cambiar(filtros));
  useEffect(() => { cambiar(JSON.parse(filtroAplicado)); }, [filtroAplicado]);
  const instituciones = opciones?.instituciones ?? [];
  const ceremonias = (opciones?.ceremonias ?? []).map(ceremonia => ({
    id: ceremonia.id, nombre: [ceremonia.nombre, ceremonia.institucion, fechaColombiana(ceremonia.fecha)].join(' · '),
  }));
  const ceremonia = seccion === 'ceremonias';
  const catalogo = seccion === 'catalogo';
  function editar(evento) {
    const campo = evento.target;
    const form = campo.form;
    const nuevos = { ...borrador, [campo.name]: campo.value };
    if (campo.name === 'institucion_id' && form.elements.ceremonia_id) {
      form.elements.ceremonia_id.value = '';
      nuevos.ceremonia_id = '';
    }
    cambiar(nuevos);
    formulario.onChange({ currentTarget: form, target: campo });
  }

  return <form aria-label="Filtros de consulta" onSubmit={formulario.onSubmit}
    onReset={evento => { evento.preventDefault(); cambiar({}); formulario.onReset(); }}
    className="grid min-w-0 items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 xl:grid-cols-3">
    <label className="grid min-w-0 gap-1 text-sm font-medium">
      {catalogo ? 'Buscar por nombre o referencia' : ceremonia ? 'Buscar ceremonia, institución o sede' : seccion === 'graduandos' ? 'Buscar por nombre o documento' : 'Buscar por nombre'}
      <Input name="buscar" type="search" value={borrador.buscar ?? ''} onChange={editar} maxLength={catalogo ? 120 : 150} className="min-h-11" />
    </label>
    {!catalogo && <SelectorFiltro campo="institucion_id" valor={borrador.institucion_id ?? ''} texto="Institución"
      opciones={instituciones} inicial="Todas las instituciones" editar={editar} />}
    {seccion === 'ventas' && <SelectorFiltro campo="atencion" valor={borrador.atencion ?? ''} texto="Estado financiero"
      opciones={[{ id: 'saldo-pendiente', nombre: 'Con saldo pendiente' }, { id: 'abonos-por-confirmar', nombre: 'Con abonos por verificar' },
        { id: 'pagada', nombre: 'Recaudo confirmado' }]} inicial="Todos los estados" editar={editar} />}
    {['graduandos', 'ventas'].includes(seccion) && <SelectorFiltro campo="ceremonia_id" valor={borrador.ceremonia_id ?? ''} texto="Ceremonia"
      opciones={ceremonias} inicial="Todas las ceremonias" editar={editar} />}
    {ceremonia && <SelectorFiltro campo="programacion" valor={borrador.programacion ?? ''} texto="Programación"
      opciones={[{ id: 'historica', nombre: 'Historial' }]} inicial="Programación activa" editar={editar} />}
    {(ceremonia || seccion === 'ventas') && <>
      <label className="grid min-w-0 gap-1 text-sm font-medium">{ceremonia ? 'Desde' : 'Venta registrada desde'}
        <Input name="desde" type="date" value={borrador.desde ?? ''} onChange={editar} className="min-h-11" aria-invalid={rangoInvalido} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium">{ceremonia ? 'Hasta' : 'Venta registrada hasta'}
        <Input name="hasta" type="date" value={borrador.hasta ?? ''} onChange={editar} className="min-h-11" aria-invalid={rangoInvalido} />
      </label>
    </>}
    <div><Button type="reset" variant="outline" className="min-h-11">Limpiar filtros</Button></div>
    {rangoInvalido && <p role="alert" className="text-sm text-error sm:col-span-2">La fecha final debe ser igual o posterior a la inicial.</p>}
  </form>;
}

function EstadoConsulta({ consulta, cargando, vacio }) {
  const mensajes = {
    'sin-copia': 'Sin copia local. Conéctate para prepararla desde Conectividad.',
    'copia-vencida': 'La copia venció. Conéctate para actualizarla desde Conectividad.',
    'copia-restringida': 'Conéctate para verificar el acceso a esta consulta.',
    'copia-inaccesible': 'El almacenamiento del dispositivo no está disponible.',
    'fuera-copia': 'Este registro está fuera de la programación guardada.',
    'sin-red': 'Sin conexión. Esta consulta requiere conexión con el servicio.',
    'sin-servicio': 'El servicio no está disponible en este momento.',
    401: 'Tu sesión venció. Vuelve a iniciar sesión.',
    403: 'Tu cuenta no tiene permiso para esta consulta.',
    404: 'El registro ya no está disponible en tu ámbito.',
    422: 'Revisa los filtros de la consulta.',
    503: 'Esta consulta todavía no está habilitada.',
  };
  if (consulta.estado === 'local') return <>
    {vacio && <p role="status" className="text-sm text-muted-foreground">Copia local · {fechaColombiana(consulta.local.sincronizadaEn)}</p>}
    {vacio && consulta.datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4">{vacio}</p>}
  </>;
  if (consulta.estado === 'comprobando') return <p role="status" className="text-sm text-muted-foreground">Comprobando sesión…</p>;
  if (!consulta.disponible || consulta.isError) return <div className="space-y-2 rounded-xl border bg-card p-4">
    <p role="status" className="text-sm text-foreground">{mensajes[consulta.estado] ?? 'No pudimos completar la consulta.'}</p>
    {consulta.disponible && ![403, 404, 422].includes(consulta.estado) &&
      <Button className="min-h-11" variant="outline" disabled={consulta.isFetching} onClick={() => consulta.refetch()}>Volver a intentar</Button>}
  </div>;
  if (consulta.isPending) return <p role="status" className="text-sm text-muted-foreground">{cargando}</p>;
  if (vacio && consulta.datos?.data.length === 0) return <Card><CardContent className="p-5 text-muted-foreground">{vacio}</CardContent></Card>;
  return null;
}

function PaginasConsulta({ listado, datos, ocupado, etiqueta }) {
  if (!datos) return null;
  return <Paginador pagina={listado.pagina} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to}
    cambiar={pagina => listado.cambiar(listado.filtros, pagina)} ocupado={ocupado} etiqueta={etiqueta} />;
}

function DatosEtiquetados({ campos }) {
  return <dl className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-3 min-[390px]:grid-cols-2">
    {campos.map(([etiqueta, dato]) => <div key={etiqueta} className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{etiqueta}</dt>
      <dd className="break-words text-sm font-medium">{dato}</dd>
    </div>)}
  </dl>;
}

function DatosCeremonia({ ceremonia }) {
  return <DatosEtiquetados campos={[
    ['Sede o ámbito', ceremonia.sede || 'Ámbito institucional'],
    ['Fecha', fechaColombiana(ceremonia.fecha)],
    ['Hora', horaColombiana(ceremonia.hora) || 'Por definir'],
    [ceremonia.lugar_particular ? 'Lugar de la ceremonia' : 'Lugar general del evento', ceremonia.lugar || 'Por definir'],
    ['Inscripciones elegibles', ceremonia.inscripciones_asignadas],
  ]} />;
}

function MarcasInscripcion({ inscripcion }) {
  if (inscripcion.origen_operativo !== 'provisional' && inscripcion.comercializable !== false && inscripcion.revision_operativa !== 'pendiente') return null;
  return <div className="flex flex-wrap gap-2">
    {inscripcion.origen_operativo === 'provisional' && <EstadoOperativo tono="info">Alta operativa</EstadoOperativo>}
    {inscripcion.revision_operativa === 'pendiente' && <EstadoOperativo tono="aviso">Pendiente de revisión</EstadoOperativo>}
    {inscripcion.comercializable === false && <EstadoOperativo tono="neutro">Sin habilitación de venta</EstadoOperativo>}
  </div>;
}

function DatosInscripcion({ inscripcion }) {
  return <DatosEtiquetados campos={[
    ['Inscripción', inscripcion.id], ['Institución', inscripcion.institucion],
    ['Ceremonia', inscripcion.ceremonia],
    ['Fecha', fechaColombiana(inscripcion.fecha)],
    ['Hora', horaColombiana(inscripcion.hora) || 'Por definir'],
    ['Sede o ámbito', inscripcion.sede || 'Ámbito institucional'],
  ]} />;
}

function EstadoCeremonia({ ceremonia }) {
  const [etiqueta, tono] = estadosCeremonia[ceremonia.estado];
  return <EstadoOperativo tono={tono}>{etiqueta}</EstadoOperativo>;
}

function FichaCeremonia({ ceremonia, acciones }) {
  return <Card className="h-full">
    <CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
      <header className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 min-[380px]:grid-cols-[auto_minmax(0,1fr)_auto]">
        <span className="panel-indicador__icono shrink-0"><CalendarDays aria-hidden="true" className="size-5" /></span>
        <div className="min-w-0">
          <p className="break-words text-sm text-muted-foreground">{ceremonia.institucion}</p>
          <h3 className="break-words font-heading font-semibold">{ceremonia.nombre}</h3>
        </div>
        <div className="col-start-2 min-[380px]:col-start-3"><EstadoCeremonia ceremonia={ceremonia} /></div>
      </header>
      <DatosCeremonia ceremonia={ceremonia} />
      {acciones && <footer className="mt-auto flex flex-wrap justify-end gap-1 border-t pt-2">{acciones}</footer>}
    </CardContent>
  </Card>;
}

function DetalleConsulta({ consulta, titulo, descripcion, cerrar, activador, children }) {
  return <Dialog open onOpenChange={abierto => { if (!abierto) cerrar(); }}>
    <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6"
      onCloseAutoFocus={evento => {
        evento.preventDefault();
        if (activador?.isConnected) {
          omitirTooltipAlRestaurarFoco(activador);
          activador.focus();
        } else {
          document.querySelector('#contenido-panel [data-titulo-operativo]')?.focus();
        }
      }}>
      <DialogHeader className="min-w-0 pr-8">
        <DialogTitle className="break-words">{titulo}</DialogTitle>
        <DialogDescription className="break-words">{descripcion}</DialogDescription>
      </DialogHeader>
      <EstadoConsulta consulta={consulta} cargando="Consultando detalle…" />
      {consulta.datos && children(consulta.datos)}
    </DialogContent>
  </Dialog>;
}

function useDetalle() {
  const [id, abrir] = useState(null);
  const activador = useRef(null);
  return { id, activador: activador.current, cerrar: () => abrir(null), mostrar: (evento, id) => {
    activador.current = evento.currentTarget;
    abrir(id);
  } };
}

function DetalleCeremonia({ actorId, detalle, accionGraduandos }) {
  const ficha = useConsultaVendedor(actorId, ['ceremonia', detalle.id],
    signal => leerComercial('ceremonias/' + detalle.id, signal, { cuenta_consulta: actorId }));
  return <DetalleConsulta {...detalle} consulta={ficha} titulo={ficha.datos?.nombre ?? 'Detalle de ceremonia'}
    descripcion={ficha.datos?.institucion ?? 'Programación asignada'}>
    {ceremonia => <div className="space-y-4">
      <EstadoCeremonia ceremonia={ceremonia} />
      <DatosCeremonia ceremonia={ceremonia} />
      {ceremonia.estado === 'cancelado' ? <p className="text-sm text-muted-foreground">Las inscripciones de esta ceremonia cancelada no están disponibles para atención.</p>
        : accionGraduandos && <div className="flex justify-end">{accionGraduandos(ceremonia)}</div>}
    </div>}
  </DetalleConsulta>;
}

function VolverAlOrigen({ origen }) {
  if (!origen || !titulos[origen.seccion]) return null;
  const parametros = new URLSearchParams(origen.url.split('?')[1]);
  const etiqueta = origen.seccion === 'ventas' && parametros.has('nueva') ? 'Nueva venta'
    : origen.seccion === 'ventas' && parametros.get('vista') === 'recibos' ? 'Recibos' : titulos[origen.seccion];
  return <Button variant="outline" className="min-h-11" asChild>
    <Link to={origen.url} state={origen.estado}><ArrowLeft aria-hidden="true" /> Volver a {etiqueta}</Link>
  </Button>;
}

export function MisCeremonias({ actorId }) {
  const listado = useListado('ceremonias');
  const { filtros, pagina } = listado;
  const navegar = useNavigate();
  const detalle = useDetalle();
  const consulta = useConsultaVendedor(actorId, ['ceremonias', filtros, pagina],
    signal => leerComercial('ceremonias', signal, { ...filtros, page: pagina, opciones: '1', cuenta_consulta: actorId }));
  function abrirGraduandos(ceremonia) {
    navegar(rutaVendedor('graduandos', { institucion_id: ceremonia.institucion_id, ceremonia_id: ceremonia.id }),
      { state: { origen: { seccion: 'ceremonias', url: listado.url, estado: listado.estado } } });
  }
  const accionGraduandos = ceremonia => ceremonia.estado !== 'cancelado' &&
    <AccionIcono icono={UsersRound} etiqueta="Consultar graduandos" aria-label={'Consultar graduandos de ' + ceremonia.nombre}
      onClick={() => abrirGraduandos(ceremonia)} />;

  return <section className="space-y-5">
    <EncabezadoOperativo nivel={1} titulo="Ceremonias" descripcion="Consulta la programación y el historial de tu ámbito vigente." ayuda={<AyudaModulo id="ceremonias" />}
      icono={CalendarDays} acciones={<VolverAlOrigen origen={listado.estado?.origen} />} />
    <FiltrosVendedor seccion="ceremonias" listado={listado} opciones={consulta.datos?.opciones} />
    <EstadoConsulta consulta={consulta} cargando="Consultando ceremonias…" vacio={consulta.local && filtros.programacion === 'historica'
      ? 'El historial requiere conexión. La copia cubre la programación activa.' : 'No hay ceremonias en tu ámbito para estos filtros.'} />
    {consulta.datos?.data.length > 0 && <ul className="grid min-w-0 gap-4 md:grid-cols-2">
      {consulta.datos.data.map(ceremonia => <li key={ceremonia.id} className="min-w-0">
        <FichaCeremonia ceremonia={ceremonia} acciones={<>
          <AccionIcono icono={Eye} etiqueta="Ver detalle" aria-label={'Ver detalle de ' + ceremonia.nombre}
            aria-haspopup="dialog" onClick={evento => detalle.mostrar(evento, ceremonia.id)} />
          {accionGraduandos(ceremonia)}
        </>} />
      </li>)}
    </ul>}
    <PaginasConsulta listado={listado} datos={consulta.datos} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias" />
    {detalle.id !== null && <DetalleCeremonia actorId={actorId} detalle={detalle} accionGraduandos={accionGraduandos} />}
  </section>;
}

export function MisGraduandos({ actorId }) {
  const listado = useListado('graduandos');
  const { filtros, pagina } = listado;
  const navegar = useNavigate();
  const detalle = useDetalle();
  const consulta = useConsultaVendedor(actorId, ['graduandos', filtros, pagina],
    signal => leerComercial('inscripciones', signal, { ...filtros, page: pagina, opciones: '1', cuenta_consulta: actorId }));
  const ficha = useInscripcionAsignada(actorId, detalle.id);
  const [aviso, avisar] = useState('');
  function atender(inscripcion) {
    navegar(rutaVendedor('ventas', { ...listado.seleccion, nueva: 1, registro_id: inscripcion.id,
      contexto_ceremonia: listado.filtros.ceremonia_id || inscripcion.ceremonia_id || '' }),
      { state: listado.estado?.origen?.seccion === 'ventas' ? listado.estado.origen.estado : { origen: { seccion: 'graduandos', url: listado.url, estado: listado.estado } } });
  }
  function alRegistrar(resultado) {
    avisar(resultado.mensaje);
    if (resultado.registro_id && resultado.comercializable !== false && resultado.resultado !== 'pendiente') atender({ id: resultado.registro_id });
  }
  const accionAtender = inscripcion => inscripcion.comercializable === false ? null : <AccionIcono icono={ClipboardList} etiqueta="Atender inscripción"
    aria-label={'Atender inscripción de ' + inscripcion.nombre} onClick={() => atender(inscripcion)} />;

  return <section className="space-y-5">
    <EncabezadoOperativo nivel={1} titulo="Graduandos" descripcion="Consulta las inscripciones de tu ámbito y continúa la atención comercial." icono={UsersRound} ayuda={<AyudaModulo id="graduandos-vendedor" />}
      acciones={<div className="flex flex-wrap gap-2">
        <RegistroOperativo actorId={actorId} ceremonias={consulta.datos?.opciones?.ceremonias} ceremoniaId={filtros.ceremonia_id}
          enLinea={consulta.disponible} alRegistrar={alRegistrar} />
        <VolverAlOrigen origen={listado.estado?.origen} />
      </div>} />
    <FiltrosVendedor seccion="graduandos" listado={listado} opciones={consulta.datos?.opciones} />
    {consulta.local && /^\d+$/.test(filtros.buscar ?? '') && <p role="status" className="text-sm">La búsqueda por documento requiere conexión. La copia no guarda documentos.</p>}
    {aviso && <p role="status">{aviso}</p>}
    <EstadoConsulta consulta={consulta} cargando="Consultando inscripciones…" vacio="No hay inscripciones en tu ámbito para estos filtros." />
    {consulta.datos?.data.length > 0 && <ul className="grid min-w-0 gap-4 md:grid-cols-2">
      {consulta.datos.data.map(inscripcion => <li key={inscripcion.id} className="min-w-0">
        <Card className="h-full"><CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
          <header className="flex min-w-0 items-center gap-3">
            <AvatarIniciales nombre={inscripcion.nombre} />
            <div className="min-w-0">
              <h3 className="break-words font-heading font-semibold">{inscripcion.nombre}</h3>
              {inscripcion.programa && <p className="break-words text-sm text-muted-foreground">{inscripcion.programa}</p>}
            </div>
          </header>
          <MarcasInscripcion inscripcion={inscripcion} />
          <DatosInscripcion inscripcion={inscripcion} />
          <footer className="mt-auto flex justify-end gap-1 border-t pt-2">
            <AccionIcono icono={Eye} etiqueta="Ver detalle" aria-label={'Ver detalle de la inscripción de ' + inscripcion.nombre}
              aria-haspopup="dialog" onClick={evento => detalle.mostrar(evento, inscripcion.id)} />
            {accionAtender(inscripcion)}
          </footer>
        </CardContent></Card>
      </li>)}
    </ul>}
    <PaginasConsulta listado={listado} datos={consulta.datos} ocupado={consulta.isFetching} etiqueta="Páginas de inscripciones" />
    {detalle.id !== null && <DetalleConsulta {...detalle} consulta={ficha} titulo={ficha.datos?.nombre ?? 'Detalle de inscripción'}
      descripcion={ficha.datos?.programa || 'Inscripción del ámbito'}>
      {inscripcion => <div className="space-y-4">
        <MarcasInscripcion inscripcion={inscripcion} />
        <DatosInscripcion inscripcion={inscripcion} />
        <div className="flex justify-end">{accionAtender(inscripcion)}</div>
      </div>}
    </DetalleConsulta>}
  </section>;
}

export function CatalogoVendedor({ actorId }) {
  const listado = useListado('catalogo');
  const { filtros, pagina, seleccion, estado } = listado;
  const detalle = useDetalle();
  const consulta = useConsultaVendedor(actorId, ['catalogo-vendedor', filtros, pagina],
    signal => listarPaquetes(pagina, { ...filtros, estado: 'activo', cuenta_consulta: String(actorId) }, signal));
  const ficha = useConsultaVendedor(actorId, ['paquete-activo', detalle.id],
    signal => consultarPaqueteActivo(detalle.id, signal, actorId), detalle.id !== null);
  const inscripcion = useInscripcionAsignada(actorId, seleccion.registro_id);
  const desdeVenta = estado?.origen?.seccion === 'ventas';
  const ids = idsCarrito(seleccion);
  function agregarPaquete(paquete) {
    const id = String(paquete.id);
    if (!ids.includes(id) && ids.length >= maximoPaquetesVenta) return null;
    const siguientes = ids.includes(id) ? ids : [...ids, id];
    return <Button variant={ids.includes(id) ? 'outline' : 'default'} className="min-h-11 flex-1" asChild>
      <Link to={rutaVendedor('ventas', { nueva: 1, registro_id: seleccion.registro_id, paquetes: siguientes.join(','),
        borrador: seleccion.borrador, contexto_ceremonia: seleccion.contexto_ceremonia, alta_operativa: seleccion.alta_operativa })}
        state={desdeVenta ? estado.origen.estado : { origen: { seccion: 'catalogo', url: listado.url, estado } }}>
        <Package aria-hidden="true" />{ids.includes(id) ? 'Ver en la venta' : 'Agregar paquete'}
        <span className="sr-only"> {paquete.nombre}</span>
      </Link>
    </Button>;
  }
  function consultarDetalle(paquete) {
    return <Button variant="outline" className="min-h-11 flex-1" aria-haspopup="dialog" aria-label={'Ver detalle de ' + paquete.nombre}
      onClick={evento => detalle.mostrar(evento, paquete.id)}><Eye aria-hidden="true" />Ver detalle</Button>;
  }
  const permitirSeleccion = consulta.datos && (!seleccion.registro_id || inscripcion.datos);

  return <section className="space-y-5">
    <EncabezadoOperativo nivel={1} titulo="Catálogo de paquetes" icono={Package} ayuda={<AyudaModulo id="catalogo" />}
      acciones={<VolverAlOrigen origen={estado?.origen} />} />
    {seleccion.registro_id && <aside aria-label="Inscripción seleccionada">
      {/^[1-9]\d{0,19}$/.test(seleccion.registro_id)
        ? <EstadoConsulta consulta={inscripcion} cargando="Consultando inscripción seleccionada…" />
        : <p role="status">La inscripción seleccionada no está disponible.</p>}
      {inscripcion.datos && <div className="space-y-2 rounded-xl border bg-card p-4">
        <p className="font-medium">Inscripción seleccionada · {inscripcion.datos.nombre}</p>
        <DatosInscripcion inscripcion={inscripcion.datos} />
      </div>}
    </aside>}
    {ids.length >= maximoPaquetesVenta && <p role="status" className="text-sm">
      El carrito admite hasta {maximoPaquetesVenta} paquetes. Retira uno para agregar otro.
    </p>}
    <FiltrosVendedor seccion="catalogo" listado={listado} />
    <EstadoConsulta consulta={consulta} cargando="Consultando catálogo…" vacio="No hay paquetes activos para esta búsqueda." />
    {consulta.datos?.data.length > 0 && <ul className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {consulta.datos.data.map(paquete => <li key={paquete.id} className="min-w-0">
        <TarjetaPaquete paquete={paquete} mostrarDescripcion mostrarEstado={false} acciones={<>
          {consultarDetalle(paquete)}
          {permitirSeleccion && agregarPaquete(paquete)}
        </>} />
      </li>)}
    </ul>}
    <PaginasConsulta listado={listado} datos={consulta.datos?.meta} ocupado={consulta.isFetching} etiqueta="Páginas del catálogo" />
    {detalle.id !== null && <DetalleConsulta {...detalle} consulta={ficha} titulo={ficha.datos?.nombre ?? 'Detalle de paquete'}
      descripcion={ficha.datos ? 'Referencia ' + ficha.datos.referencia : 'Paquete del catálogo activo'}>
      {paquete => <div className="space-y-4"><DatosPaquete paquete={paquete} />
        {permitirSeleccion && <div className="flex flex-wrap gap-2">{agregarPaquete(paquete)}</div>}</div>}
    </DetalleConsulta>}
  </section>;
}

export { useListado, useDetalle, FiltrosVendedor, PaginasConsulta, EstadoConsulta, FichaCeremonia, DetalleCeremonia, VolverAlOrigen };
