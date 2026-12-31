import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Eye, Package, ShoppingBag, UsersRound, Wallet } from 'lucide-react';
import { AvatarIniciales, EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { PlegarFiltros } from '@/shared/components/plegar-filtros';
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
import { FichaPaquete, TarjetaPaquete } from './tarjeta-paquete';
import { BotonWhatsApp } from '@/shared/components/boton-whatsapp';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { GrupoEtiquetas } from '@/shared/components/composicion-operativa';

const campos = {
  ceremonias: ['buscar', 'institucion_id', 'programacion', 'desde', 'hasta'],
  graduandos: ['buscar', 'institucion_id', 'ceremonia_id'],
  catalogo: ['buscar'],
  ventas: ['buscar', 'institucion_id', 'ceremonia_id', 'atencion', 'desde', 'hasta'],
  recibos: ['buscar', 'estado', 'desde', 'hasta'],
};
const titulos = { panel: 'Inicio', vender: 'Vender', ceremonias: 'Ceremonias', graduandos: 'Graduandos',
  catalogo: 'Paquetes', ventas: 'Ventas y saldos', recibos: 'Recibos', pendientes: 'Sin enviar' };
const estadosCeremonia = {
  proximo: ['Próxima', 'info'], en_ejecucion: ['Es hoy', 'exito'],
  finalizado: ['Ya pasó', 'neutro'], cancelado: ['Cancelada', 'error'],
};
const estiloSelector = 'campo-base';

function useListado(seccion) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const filtros = Object.fromEntries(campos[seccion].filter(campo => parametros.get(campo)).map(campo => [campo, parametros.get(campo)]));
  const pagina = Number(parametros.get('page'));
  const seleccion = seccion !== 'ceremonias' ? Object.fromEntries(
    ['registro_id', 'paquete_id', 'paquetes', 'borrador', 'nueva', 'contexto_ceremonia', 'alta_operativa']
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
  return <label>{texto}
    <select name={campo} value={valor} className={estiloSelector} onChange={editar}>
      <option value="">{inicial}</option>
      {valor && !vigente && <option value={valor}>Ya no está disponible</option>}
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
    className="panel-filtros">
    <label>
      {catalogo ? 'Buscar por nombre o referencia' : ceremonia ? 'Buscar ceremonia, institución o sede' : seccion === 'graduandos' ? 'Buscar por nombre o documento' : 'Buscar por nombre'}
      <Input name="buscar" type="search" placeholder={catalogo ? 'Busca por nombre o referencia' : 'Busca por nombre'} value={borrador.buscar ?? ''} onChange={editar} maxLength={catalogo ? 120 : 150} />
    </label>
    {!catalogo && <PlegarFiltros activos={Object.keys(listado.filtros).filter(campo => campo !== 'buscar').length} />}
    {!catalogo && <SelectorFiltro campo="institucion_id" valor={borrador.institucion_id ?? ''} texto="Institución"
      opciones={instituciones} inicial="Todas las instituciones" editar={editar} />}
    {seccion === 'ventas' && <SelectorFiltro campo="atencion" valor={borrador.atencion ?? ''} texto="Pagos"
      opciones={[{ id: 'por-cobrar', nombre: 'Falta por cobrar' }, { id: 'abonos-por-confirmar', nombre: 'Con pagos por confirmar' },
        { id: 'pagada', nombre: 'Pagadas y confirmadas' }, { id: 'en-canceladas', nombre: 'De ceremonias canceladas' }, { id: 'anuladas', nombre: 'Anuladas' }]} inicial="Todas" editar={editar} />}
    {['graduandos', 'ventas'].includes(seccion) && <SelectorFiltro campo="ceremonia_id" valor={borrador.ceremonia_id ?? ''} texto="Ceremonia"
      opciones={ceremonias} inicial="Todas las ceremonias" editar={editar} />}
    {ceremonia && <SelectorFiltro campo="programacion" valor={borrador.programacion ?? ''} texto="Cuáles ver"
      opciones={[{ id: 'pasada', nombre: 'Ya pasaron' }, { id: 'historica', nombre: 'Pasadas y canceladas' }]} inicial="Próximas" editar={editar} />}
    {(ceremonia || seccion === 'ventas') && <>
      <label>{ceremonia ? 'Desde' : 'Vendida desde'}
        <CampoFecha name="desde" value={borrador.desde ?? ''} onChange={editar} aria-invalid={rangoInvalido} />
      </label>
      <label>{ceremonia ? 'Hasta' : 'Vendida hasta'}
        <CampoFecha name="hasta" value={borrador.hasta ?? ''} onChange={editar} aria-invalid={rangoInvalido} />
      </label>
    </>}
    {Object.values(borrador).some(Boolean) && <Button type="reset" variant="outline">Limpiar filtros</Button>}
    {rangoInvalido && <p role="alert" className="text-sm text-error sm:col-span-2">La fecha final debe ser igual o posterior a la inicial.</p>}
  </form>;
}

function EstadoConsulta({ consulta, cargando, vacio }) {
  const mensajes = {
    'sin-copia': 'No hay internet y este equipo todavía no guardó tus datos. Conéctate una vez para tenerlos.',
    'copia-vencida': 'Los datos guardados en este equipo tienen más de un día. Conéctate para actualizarlos.',
    'copia-restringida': 'Conéctate a internet para ver esto.',
    'copia-inaccesible': 'Este navegador no deja guardar datos. Conéctate a internet para ver esto.',
    'fuera-copia': 'Esto no está guardado en el equipo. Conéctate para verlo.',
    'sin-red': 'No hay internet. Conéctate para ver esto.',
    'sin-servicio': 'No pudimos conectar. Espera un momento y vuelve a intentar.',
    401: 'Tu sesión venció. Vuelve a iniciar sesión.',
    403: 'Tu cuenta no puede ver esto.',
    404: 'Ya no está disponible para ti. Pregunta en Administración.',
    422: 'Revisa los filtros.',
    503: 'Esto todavía no está disponible.',
  };
  if (consulta.estado === 'local') return <>
    {vacio && <p role="status" className="text-sm text-muted-foreground">Sin internet. Datos guardados el {fechaColombiana(consulta.local.sincronizadaEn)}</p>}
    {vacio && consulta.datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4">{vacio}</p>}
  </>;
  if (consulta.estado === 'comprobando') return <p role="status" className="text-sm text-muted-foreground">Un momento…</p>;
  if (!consulta.disponible || consulta.isError) return <div className="space-y-2 rounded-xl border bg-card p-4">
    <p role="status" className="text-sm text-foreground">{mensajes[consulta.estado] ?? 'No pudimos cargar esto.'}</p>
    {consulta.disponible && ![403, 404, 422].includes(consulta.estado) &&
      <Button variant="outline" disabled={consulta.isFetching} onClick={() => consulta.refetch()}>Volver a intentar</Button>}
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
    ['Sede', ceremonia.sede || 'Sin sede registrada'],
    ['Fecha', fechaColombiana(ceremonia.fecha)],
    ['Hora', horaColombiana(ceremonia.hora) || 'Por definir'],
    [ceremonia.lugar_particular ? 'Lugar' : 'Lugar', ceremonia.lugar || 'Por definir'],
    ['Graduandos', ceremonia.con_compra === undefined ? ceremonia.inscripciones_asignadas : `${ceremonia.con_compra} de ${ceremonia.inscripciones_asignadas} ya compraron`],
  ]} />;
}

function MarcasInscripcion({ inscripcion }) {
  if (inscripcion.comercializable !== false && inscripcion.revision_operativa !== 'pendiente') return null;
  return <GrupoEtiquetas>
    {inscripcion.revision_operativa === 'pendiente' && <EstadoOperativo tono="info">Registro nuevo</EstadoOperativo>}
    {inscripcion.comercializable === false && <EstadoOperativo tono="neutro">En revisión, no se puede vender</EstadoOperativo>}
  </GrupoEtiquetas>;
}

function DatosInscripcion({ inscripcion }) {
  return <DatosEtiquetados campos={[
    ['Institución', inscripcion.institucion],
    ['Ceremonia', inscripcion.ceremonia],
    ['Fecha', fechaColombiana(inscripcion.fecha)],
    ['Hora', horaColombiana(inscripcion.hora) || 'Por definir'],
    ['Sede', inscripcion.sede || 'Sin sede registrada'],
  ]} />;
}

function EstadoCeremonia({ ceremonia }) {
  const [etiqueta, tono] = estadosCeremonia[ceremonia.estado];
  return <EstadoOperativo tono={tono}>{etiqueta}</EstadoOperativo>;
}

function FichaCeremonia({ ceremonia, acciones }) {
  return <Card className="h-full">
    <CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
      <header className="flex items-start gap-3">
        <span className="panel-indicador__icono shrink-0"><CalendarDays aria-hidden="true" className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm text-muted-foreground">{ceremonia.institucion}</p>
          <h3 className="break-words font-heading font-semibold">{ceremonia.nombre}</h3>
        </div>
        <EstadoCeremonia ceremonia={ceremonia} />
      </header>
      <DatosCeremonia ceremonia={ceremonia} />
      {acciones && <footer className="acciones mt-auto border-t pt-3">{acciones}</footer>}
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
      <div className="flex justify-end"><EstadoCeremonia ceremonia={ceremonia} /></div>
      <DatosCeremonia ceremonia={ceremonia} />
      {ceremonia.estado === 'cancelado' ? <p className="text-sm text-muted-foreground">Fue cancelada. Ya no se puede vender en ella.</p>
        : accionGraduandos && <div className="acciones">{accionGraduandos(ceremonia)}</div>}
    </div>}
  </DetalleConsulta>;
}

function VolverAlOrigen({ origen }) {
  if (!origen || !titulos[origen.seccion]) return null;
  const parametros = new URLSearchParams(origen.url.split('?')[1]);
  const etiqueta = origen.seccion === 'ventas' && parametros.has('nueva') ? 'la venta' : titulos[origen.seccion];
  return <Button variant="outline" asChild>
    <Link to={origen.url} state={origen.estado}><ArrowLeft aria-hidden="true" /> Volver a {etiqueta}</Link>
  </Button>;
}

export function MisCeremonias({ actorId }) {
  const listado = useListado('ceremonias');
  const { filtros, pagina } = listado;
  const navegar = useNavigate();
  const consulta = useConsultaVendedor(actorId, ['ceremonias', filtros, pagina],
    signal => leerComercial('ceremonias', signal, { ...filtros, page: pagina, por_pagina: 10, con_compra: 1, opciones: '1', cuenta_consulta: actorId }));
  function abrirGraduandos(ceremonia) {
    navegar(rutaVendedor('graduandos', { institucion_id: ceremonia.institucion_id, ceremonia_id: ceremonia.id }),
      { state: { origen: { seccion: 'ceremonias', url: listado.url, estado: listado.estado } } });
  }
  const accionGraduandos = ceremonia => ceremonia.estado !== 'cancelado' && <>
    <Button variant="outline" className="min-h-11" aria-label={'Ver graduandos de ' + ceremonia.nombre} onClick={() => abrirGraduandos(ceremonia)}><UsersRound aria-hidden="true" />Graduandos</Button>
    <Button className="min-h-11" asChild><Link to={rutaVendedor('vender', { ceremonia: ceremonia.id })} aria-label={'Vender en ' + ceremonia.nombre}
      state={{ origen: { seccion: 'ceremonias', url: listado.url, estado: listado.estado } }}><ShoppingBag aria-hidden="true" />Vender</Link></Button>
  </>;

  return <section className="space-y-5">
    <EncabezadoOperativo nivel={1} titulo="Ceremonias" descripcion="Las que te asignaron. Elige una para vender." ayuda={<AyudaModulo id="ceremonias" />}
      icono={CalendarDays} acciones={<VolverAlOrigen origen={listado.estado?.origen} />} />
    <FiltrosVendedor seccion="ceremonias" listado={listado} opciones={consulta.datos?.opciones} />
    <EstadoConsulta consulta={consulta} cargando="Consultando ceremonias…" vacio={consulta.local && filtros.programacion === 'historica'
      ? 'Para ver las ceremonias pasadas necesitas internet.' : 'No encontramos ceremonias con esos filtros.'} />
    {consulta.datos?.data.length > 0 && <ul className="grid min-w-0 gap-4 md:grid-cols-2">
      {consulta.datos.data.map(ceremonia => <li key={ceremonia.id} className="min-w-0">
        <FichaCeremonia ceremonia={ceremonia} acciones={<>
          {accionGraduandos(ceremonia)}
        </>} />
      </li>)}
    </ul>}
    <PaginasConsulta listado={listado} datos={consulta.datos} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias" />
  </section>;
}

const nombresCompra = { debe: ['aviso', 'Debe'], pagado: ['exito', 'Pagado'], 'sin-compra': ['neutro', 'Sin compra'] };

export function MisGraduandos({ actorId }) {
  const listado = useListado('graduandos');
  const { filtros, pagina } = listado;
  const navegar = useNavigate();
  const detalle = useDetalle();
  const consulta = useConsultaVendedor(actorId, ['graduandos', { ...filtros, por_pagina: 10 }, pagina],
    signal => leerComercial('inscripciones', signal, { ...filtros, page: pagina, por_pagina: 10, con_compra: 1, opciones: '1', cuenta_consulta: actorId }));
  const ficha = useInscripcionAsignada(actorId, detalle.id);
  const origen = { origen: { seccion: 'graduandos', url: listado.url, estado: listado.estado } };
  const vender = id => navegar(rutaVendedor('vender', { registro_id: id }), { state: origen });
  const acciones = persona => <>
    {persona.venta_por_cobrar && <Button variant="outline" className="min-h-11" asChild><Link to={rutaVendedor('ventas', { venta_id: persona.venta_por_cobrar, cobrar: 1 })} state={origen}
      aria-label={'Cobrar a ' + persona.nombre}><Wallet aria-hidden="true" />Cobrar {formatoCOP(persona.por_cobrar_cop)}</Link></Button>}
    {persona.comercializable !== false && <Button className="min-h-11" aria-label={'Vender a ' + persona.nombre} onClick={() => vender(persona.id)}><ShoppingBag aria-hidden="true" />Vender</Button>}
  </>;

  return <section className="space-y-5">
    <EncabezadoOperativo nivel={1} titulo="Graduandos" descripcion="Las personas a las que puedes venderles." icono={UsersRound} ayuda={<AyudaModulo id="graduandos-vendedor" />}
      acciones={<div className="flex w-full flex-wrap gap-2 [&>*]:flex-1 sm:w-auto">
        <VolverAlOrigen origen={listado.estado?.origen} />
        <RegistroOperativo key={filtros.ceremonia_id} actorId={actorId} ceremonias={consulta.datos?.opciones?.ceremonias} ceremoniaId={filtros.ceremonia_id}
          enLinea={consulta.disponible} alRegistrar={resultado => { if (resultado.registro_id && resultado.comercializable !== false) vender(resultado.registro_id); }} />
      </div>} />
    <FiltrosVendedor seccion="graduandos" listado={listado} opciones={consulta.datos?.opciones} />
    {consulta.local && /^\d+$/.test(filtros.buscar ?? '') && <p role="status" className="text-sm">Para buscar por documento necesitas internet. Busca por nombre.</p>}
    <EstadoConsulta consulta={consulta} cargando="Buscando graduandos…" vacio="No encontramos a nadie con esos filtros. Si falta alguien, usa «Registrar graduando»." />
    {consulta.datos?.data.length > 0 && <ul className="grid min-w-0 gap-3 md:grid-cols-2">
      {consulta.datos.data.map(persona => {
        const [tono, compra] = nombresCompra[persona.compra] ?? [];
        return <li key={persona.id} className="tarjeta min-w-0 gap-3 rounded-xl border bg-card p-4 [overflow-wrap:anywhere]">
          <EncabezadoTarjeta estado={compra && <EstadoOperativo tono={tono}>{compra}</EstadoOperativo>}>
            <div className="flex min-w-0 items-center gap-3"><AvatarIniciales nombre={persona.nombre} /><div className="min-w-0">
              <h3 className="font-heading font-semibold leading-snug">{persona.nombre}</h3>
              {persona.programa && <p className="text-sm text-muted-foreground">{persona.programa}</p>}</div></div>
          </EncabezadoTarjeta>
          <p className="text-sm">{persona.ceremonia}<span className="block text-muted-foreground">{[persona.institucion, fechaColombiana(persona.fecha)].join(' · ')}</span></p>
          <MarcasInscripcion inscripcion={persona} />
          <div className="acciones border-t pt-3">
            <Button variant="outline" className="min-h-11" aria-haspopup="dialog" aria-label={'Ver a ' + persona.nombre} onClick={evento => detalle.mostrar(evento, persona.id)}><Eye aria-hidden="true" />Ver</Button>
            {acciones(persona)}
          </div>
        </li>;
      })}
    </ul>}
    <PaginasConsulta listado={listado} datos={consulta.datos} ocupado={consulta.isFetching} etiqueta="Páginas de graduandos" />
    {detalle.id !== null && <DetalleConsulta {...detalle} consulta={ficha} titulo={ficha.datos?.nombre ?? 'Graduando'}
      descripcion={ficha.datos?.programa || 'Su ceremonia y lo que ha comprado.'}>
      {persona => <div className="space-y-4">
        <DatosInscripcion inscripcion={persona} />
        <MarcasInscripcion inscripcion={persona} />
        {persona.paquetes_comprados && <div className="border-t pt-3 text-sm"><h3 className="font-semibold">Sus compras</h3>
          {persona.paquetes_comprados.length === 0 ? <p className="text-muted-foreground">Todavía no ha comprado.</p>
            : <ul className="mt-2 grid gap-2">{[...new Map(persona.paquetes_comprados.map(uno => [(uno.folio ?? uno.estado + uno.paquete_id), uno])).values()].map(uno => <li key={uno.folio ?? uno.estado + uno.paquete_id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{uno.estado === 'vendido' ? 'Venta ' + uno.folio : uno.estado === 'pago_avisado' ? 'Avisó un pago en su portal' : 'Pidió un paquete en su portal y no lo ha pagado'}</span>
              {uno.venta_id && <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" to={rutaVendedor('ventas', { venta_id: uno.venta_id })} state={origen}>Abrir</Link>}</li>)}</ul>}</div>}
        <div className="acciones">
          {persona.comercializable !== false && <Button className="min-h-11" onClick={() => vender(persona.id)}><ShoppingBag aria-hidden="true" />Vender</Button>}
          <BotonWhatsApp celular={persona.celular} nombre={persona.nombre} texto={`Hola ${persona.nombre.split(' ')[0]}. Te escribimos de Master Express por tu ceremonia de grado.`} />
        </div>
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
  // Al terminar una venta guardada se vuelve a ella; en los demás casos empieza una nueva con este paquete.
  const enVenta = estado?.origen?.seccion === 'ventas' && (seleccion.nueva || seleccion.borrador);
  const ids = idsCarrito(seleccion);
  function vender(paquete) {
    const id = String(paquete.id);
    if (enVenta && !ids.includes(id) && ids.length >= maximoPaquetesVenta) return null;
    const siguientes = ids.includes(id) ? ids : [...ids, id];
    return <Button className="min-h-11" asChild>
      <Link to={enVenta ? rutaVendedor('ventas', { nueva: 1, registro_id: seleccion.registro_id, paquetes: siguientes.join(','), borrador: seleccion.borrador,
        contexto_ceremonia: seleccion.contexto_ceremonia, alta_operativa: seleccion.alta_operativa }) : rutaVendedor('vender', { paquete: id })}
        state={enVenta ? estado.origen.estado : { origen: { seccion: 'catalogo', url: listado.url, estado } }}>
        <ShoppingBag aria-hidden="true" />{enVenta ? ids.includes(id) ? 'Ya está en la venta' : 'Agregar a la venta' : 'Vender este'}<span className="sr-only"> {paquete.nombre}</span>
      </Link>
    </Button>;
  }

  return <section className="space-y-5">
    <EncabezadoOperativo nivel={1} titulo="Paquetes" descripcion="Lo que puedes ofrecer, qué trae y cuánto cuesta." icono={Package} ayuda={<AyudaModulo id="catalogo" />}
      acciones={<VolverAlOrigen origen={estado?.origen} />} />
    <FiltrosVendedor seccion="catalogo" listado={listado} />
    <EstadoConsulta consulta={consulta} cargando="Buscando los paquetes…" vacio={filtros.buscar ? 'No encontramos paquetes con ese nombre.' : 'No hay paquetes para vender. Pide a Administración que los active.'} />
    {consulta.datos?.data.length > 0 && <ul className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {consulta.datos.data.map(paquete => <li key={paquete.id} className="min-w-0">
        <TarjetaPaquete paquete={paquete} paraVender mostrarDescripcion mostrarEstado={false} acciones={<>
          <Button variant="outline" className="min-h-11" aria-haspopup="dialog" aria-label={'Ver todo lo que trae ' + paquete.nombre}
            onClick={evento => detalle.mostrar(evento, paquete.id)}><Eye aria-hidden="true" />Ver todo</Button>
          {vender(paquete)}
        </>} />
      </li>)}
    </ul>}
    <PaginasConsulta listado={listado} datos={consulta.datos?.meta} ocupado={consulta.isFetching} etiqueta="Páginas de paquetes" />
    {detalle.id !== null && <DetalleConsulta {...detalle} consulta={ficha} titulo={ficha.datos?.nombre ?? 'Paquete'}
      descripcion="Todo lo que recibe el graduando.">
      {paquete => <div className="space-y-4"><FichaPaquete paquete={paquete} />
        <div className="acciones">{vender(paquete)}</div></div>}
    </DetalleConsulta>}
  </section>;
}

export { useListado, useDetalle, FiltrosVendedor, PaginasConsulta, EstadoConsulta, FichaCeremonia, DetalleCeremonia, VolverAlOrigen };
