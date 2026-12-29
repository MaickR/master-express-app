import { avisar } from '@/shared/utils/avisar';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { Eye, GraduationCap, Pencil, SlidersHorizontal } from 'lucide-react';
import { AccionIcono, AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { useEffect, useRef, useState, type ChangeEvent, type ComponentProps, type ComponentType, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { CampoCelular } from '@/shared/components/campo-numerico';
import { FALTA_CELULAR } from '@/shared/utils/numeros-escritos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { escribirDocumento, nombreTipoDocumento, tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogHeader } from '@/shared/ui/dialog';
import { listarGraduandos, listarFiltrosGraduandos, consultarGraduando, guardarGraduando, listarInscripciones, listarProgramacion,
  inscribirGraduando, mensajeGraduandos, type DatosGraduando, type PerfilGraduando } from './cliente-graduandos';
import { buttonVariants } from '@/shared/ui/button';

const EncabezadoDialogo = DialogHeader as ComponentType<ComponentProps<'div'>>;
const TituloDialogo = DialogTitle as ComponentType<ComponentProps<'h2'>>;
const DescripcionDialogo = DialogDescription as ComponentType<ComponentProps<'p'>>;
const ContenidoDialogo = DialogContent as ComponentType<ComponentProps<'div'> & { children: ReactNode; onCloseAutoFocus?: (evento: Event) => void }>;
const estiloCampo = 'campo-base';
const vacio: DatosGraduando = { nombre_completo: '', tipo_documento: '', numero_documento: '', correo: '', telefono: '' };

export default function GestionGraduandos({ actorId, contexto, etiquetasContexto }: { actorId: number; contexto?: Record<string, string>; etiquetasContexto?: Record<string, string> }) {
  const [pagina, cambiarPagina] = useState(1);
  const [filtros, cambiarFiltros] = useState<Record<string, string>>(() => contexto ?? {});
  const [busqueda, escribirBusqueda] = useState('');
  const [filtrosAbiertos, abrirFiltros] = useState(false);
  useEffect(() => {
    const espera = setTimeout(() => {
      cambiarFiltros(previo => ({ ...previo, buscar: busqueda.trim() }));
      cambiarPagina(1);
    }, 300);
    return () => clearTimeout(espera);
  }, [busqueda]);
  const [seleccion, seleccionar] = useState<PerfilGraduando | null>(null);
  const [editar, cambiarEditar] = useState(false);
  const [datos, cambiarDatos] = useState<DatosGraduando>(vacio);
  const [abierto, cambiarAbierto] = useState(false);
  const [confirmado, confirmar] = useState(false);
  const [conectado, conectar] = useState(navigator.onLine);
  const [paginaRegistros, cambiarPaginaRegistros] = useState(1);
  const [paginaEventos, cambiarPaginaEventos] = useState(1);
  const [evento, cambiarEvento] = useState('');
  const [ceremonia, cambiarCeremonia] = useState('');
  const [programa, cambiarPrograma] = useState('');
  const activador = useRef<HTMLElement | null>(null);
  const operacion = useRef('');
  const operacionInscripcion = useRef('');
  const cliente = useQueryClient();
  const clave = ['gestion-graduandos', actorId];
  useEffect(() => {
    const actualizar = () => conectar(navigator.onLine);
    window.addEventListener('online', actualizar); window.addEventListener('offline', actualizar);
    return () => { window.removeEventListener('online', actualizar); window.removeEventListener('offline', actualizar); };
  }, []);
  const opciones = { retry: false, gcTime: 0, refetchOnWindowFocus: 'always' as const, refetchOnReconnect: 'always' as const };
  const lista = useQuery({ queryKey: [...clave, 'lista', pagina, filtros], queryFn: ({ signal }) => listarGraduandos(pagina, filtros, signal), ...opciones });
  const catalogo = useQuery({ queryKey: [...clave, 'filtros'], queryFn: ({ signal }) => listarFiltrosGraduandos(signal), ...opciones });
  const detalle = useQuery({ queryKey: [...clave, 'detalle', seleccion?.id], queryFn: ({ signal }) => consultarGraduando(seleccion!.id, signal), enabled: abierto && !!seleccion, ...opciones });
  const registros = useQuery({ queryKey: [...clave, 'inscripciones', seleccion?.id, paginaRegistros], queryFn: ({ signal }) => listarInscripciones(seleccion!.id, paginaRegistros, signal), enabled: abierto && !!seleccion && !editar, ...opciones });
  const programacion = useQuery({ queryKey: [...clave, 'programacion', paginaEventos], queryFn: ({ signal }) => listarProgramacion(paginaEventos, signal), enabled: abierto && !!seleccion?.puede_editar && !editar, ...opciones });
  async function invalidar() {
    await cliente.invalidateQueries({ queryKey: clave });
    await cliente.invalidateQueries({ queryKey: ['vinculos-graduandos'] });
    await cliente.invalidateQueries({ queryKey: ['programacion'] });
  }
  const guardar = useMutation({ mutationFn: (confirmarDocumento: boolean) => guardarGraduando(datos, operacion.current, seleccion, confirmarDocumento), onError: (error) => {
    if (error instanceof ErrorSesion && error.campos.length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    }
  }, onSuccess: async () => {
    cambiarAbierto(false); avisar.exito('El perfil quedó guardado.', 'Ya puedes inscribirlo en una ceremonia.'); await invalidar();
  } });
  const inscribir = useMutation({ mutationFn: (confirmarMismoDia: boolean) => inscribirGraduando(seleccion!.id, Number(evento), Number(ceremonia), programa, operacionInscripcion.current, confirmarMismoDia),
    onSuccess: async () => { avisar.exito('La inscripción quedó confirmada.', 'El graduando ya aparece en el listado de la ceremonia.'); confirmar(false); await invalidar(); } });
  const ocupado = guardar.isPending || inscribir.isPending;
  const porConfirmar = (error: unknown, codigo: string) => error instanceof ErrorSesion && error.codigo === codigo;
  const otraPersona = guardar.error instanceof ErrorSesion ? guardar.error.datos.coincidencia as { id: number; nombre: string; tipo_documento: string } | null | undefined : null;
  function abrir(fila: PerfilGraduando | null, edicion: boolean, origen?: HTMLElement) {
    activador.current = origen ?? document.activeElement as HTMLElement;
    seleccionar(fila); cambiarEditar(edicion); cambiarDatos(fila ? { nombre_completo: fila.nombre_completo,
      tipo_documento: fila.tipo_documento ?? '', numero_documento: fila.numero_documento ?? '', correo: fila.correo ?? '', telefono: fila.telefono ?? '' } : vacio);
    operacion.current = crypto.randomUUID(); operacionInscripcion.current = crypto.randomUUID();
    cambiarEvento(''); cambiarCeremonia(''); cambiarPrograma(''); cambiarPaginaRegistros(1); cambiarPaginaEventos(1);
    guardar.reset(); inscribir.reset(); confirmar(false); cambiarAbierto(true);
  }
  function filtrar(campo: string, valor: string) {
    cambiarFiltros(previo => {
      const nuevos = { ...previo, [campo]: valor };
      if (campo === 'institucion_id') { nuevos.sede_id = ''; nuevos.evento_id = ''; nuevos.ceremonia_id = ''; }
      if (campo === 'sede_id') { nuevos.evento_id = ''; nuevos.ceremonia_id = ''; }
      if (campo === 'evento_id') nuevos.ceremonia_id = '';
      return nuevos;
    }); cambiarPagina(1);
  }
  const eventosFiltro = (catalogo.data?.data ?? []).filter(fila => (!filtros.institucion_id || fila.institucion.id === Number(filtros.institucion_id))
    && (!filtros.sede_id || fila.sede?.id === Number(filtros.sede_id)));
  const unicas = (opciones: Array<{ id: number; nombre: string }>) => [...new Map(opciones.map(fila => [fila.id, fila])).values()];
  const opcionesFiltro = {
    institucion_id: unicas((catalogo.data?.data ?? []).map(fila => fila.institucion)),
    sede_id: unicas((catalogo.data?.data ?? []).filter(fila => !filtros.institucion_id || fila.institucion.id === Number(filtros.institucion_id)).flatMap(fila => fila.sede ? [fila.sede] : [])),
    evento_id: eventosFiltro,
    ceremonia_id: eventosFiltro.filter(fila => !filtros.evento_id || fila.id === Number(filtros.evento_id)).flatMap(fila => fila.ceremonias),
  };
  const filtrosActivos = Object.entries(filtros).filter(([campo, valor]) => campo !== 'buscar' && valor).length;
  const invalido = (campo: keyof DatosGraduando) => guardar.error instanceof ErrorSesion && guardar.error.campos.includes('graduando.' + campo);
  const erroresCampo = (campo: keyof DatosGraduando) => ({ 'aria-invalid': invalido(campo) || undefined, 'aria-describedby': invalido(campo) ? 'error-perfil-graduando' : undefined });
  const datosLista = lista.isError ? undefined : lista.data;
  const datosRegistros = registros.isError ? undefined : registros.data;
  const actual = detalle.data?.data ?? seleccion;
  const eventoVisible = programacion.data?.data.find(fila => fila.id === Number(evento));
  const ceremoniaVisible = eventoVisible?.ceremonias.find(fila => fila.id === Number(ceremonia));
  const nombreEvento = (nombre: string) => nombre.replace(/ · (\d{4}-\d{2}-\d{2})(?= · |$)/, (_, fecha) => ' · ' + fechaColombiana(fecha));
  return <section aria-label="Gestión de graduandos" className="space-y-4 [overflow-wrap:anywhere]">
    <EncabezadoOperativo titulo="Graduandos e inscripciones" icono={GraduationCap} ayuda={<AyudaModulo id="graduandos-admin" />}
      descripcion="Consulta datos personales y la participación del graduando en cada ceremonia."
      acciones={<button type="button" className="panel-accion disabled:cursor-not-allowed disabled:opacity-50"
        disabled={!conectado} onClick={evento => abrir(null, true, evento.currentTarget)}>Registrar graduando</button>} />
    {!conectado && <p role="status" className="rounded-md border border-border bg-muted p-3">Sin conexión. Los datos visibles pueden estar desactualizados. Conéctate para guardar o confirmar inscripciones.</p>}
    <div className="panel-filtros">
      <label className="grid gap-1 text-sm font-medium">Buscar graduando<input className={estiloCampo} value={busqueda} type="search" maxLength={150} id="gestion-buscar-graduando" placeholder="Busca por nombre, documento o correo" onChange={e => escribirBusqueda(e.target.value)} /></label>
      <button type="button" aria-expanded={filtrosAbiertos} className={buttonVariants({ variant: 'outline' }) + ' w-full sm:hidden'} onClick={() => abrirFiltros(!filtrosAbiertos)}>
        <SlidersHorizontal aria-hidden="true" />{filtrosAbiertos ? 'Ocultar filtros' : 'Filtros'}{filtrosActivos > 0 && <span className="pestana-cantidad">{filtrosActivos}</span>}
      </button>
      <label className={(filtrosAbiertos ? 'grid' : '!hidden sm:!grid') + ' gap-1 text-sm font-medium'}>Estado de vinculación<select className={estiloCampo} value={filtros.vinculacion ?? ''} onChange={e => filtrar('vinculacion', e.target.value)}><option value="">Todos</option><option value="activa">Con vínculo activo</option><option value="sin_vinculo">Sin vínculo activo</option></select></label>
      {(['institucion_id', 'sede_id', 'evento_id', 'ceremonia_id'] as const).map((campo, indice) => {
        const valor = filtros[campo] ?? '';
        const opciones = opcionesFiltro[campo];
        const etiqueta = etiquetasContexto?.[campo];
        // * Un filtro con una sola opción no acota nada: no se muestra.
        if (opciones.length < 2 && !valor) return null;
        return <label className={(filtrosAbiertos ? 'grid' : '!hidden sm:!grid') + ' gap-1 text-sm font-medium'} key={campo}>{['Institución', 'Sede', 'Evento', 'Ceremonia'][indice]}
          <select className={estiloCampo} value={valor} onChange={e => filtrar(campo, e.target.value)}>
            <option value="">Todas</option>
            {valor && valor === contexto?.[campo] && etiqueta && !opciones.some(fila => String(fila.id) === valor) &&
              <option value={valor}>{etiqueta}</option>}
            {opciones.map(fila => <option key={fila.id} value={fila.id}>{campo === 'evento_id' ? nombreEvento(fila.nombre) : fila.nombre}</option>)}
          </select>
        </label>;
      })}
      {(busqueda || Object.values(filtros).some(Boolean)) && <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={() => {
        escribirBusqueda(''); cambiarFiltros({}); cambiarPagina(1);
      }}>Limpiar filtros</button>}
    </div>
    {lista.isPending && <p role="status">Consultando graduandos…</p>}
    {filtros.graduando_id && <p role="status" className="text-sm text-muted-foreground">Mostrando el perfil seleccionado en Vinculación.</p>}
    {lista.isError && <div role="alert"><p>{mensajeGraduandos(lista.error)}</p><button className="panel-accion disabled:cursor-not-allowed disabled:opacity-50" onClick={() => void lista.refetch()}>Volver a intentar</button></div>}
    {datosLista && <p className="text-sm text-muted-foreground">{datosLista.total === 1 ? '1 graduando' : datosLista.total + ' graduandos'} · Página {pagina}{lista.isFetching ? ' · Actualizando…' : ''}</p>}
    {!lista.isFetching && datosLista?.data.length === 0 && <p>No hay graduandos para estos filtros.</p>}
    <ul className="grid gap-3 lg:grid-cols-2">{datosLista?.data.map(fila =>
      <li key={fila.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card">
        <header className="flex items-start gap-3 border-b bg-muted/35 p-4">
          <AvatarIniciales nombre={fila.nombre_completo} />
          <h3 className="min-w-0 flex-1 font-heading font-semibold">{fila.nombre_completo}</h3>
          <EstadoOperativo tono={fila.vinculado ? 'exito' : 'aviso'}>{fila.vinculado ? 'Vinculada' : 'Sin vínculo'}</EstadoOperativo>
        </header>
        <dl className="grid grow content-start gap-3 p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Documento</dt><dd>{fila.tipo_documento ? `${fila.tipo_documento} ${fila.numero_documento}` : 'Sin registrar'}</dd></div>
          {fila.correo && <div><dt className="text-muted-foreground">Correo</dt><dd>{fila.correo}</dd></div>}
        </dl>
        <footer className="flex justify-end gap-1 border-t px-2 py-1">
          <AccionIcono etiqueta="Ver detalle" aria-label={'Ver detalle de ' + fila.nombre_completo} icono={Eye} aria-haspopup="dialog"
            onClick={evento => abrir(fila, false, evento.currentTarget)} />
          {fila.puede_editar && <AccionIcono etiqueta="Editar perfil" aria-label={'Editar perfil de ' + fila.nombre_completo} icono={Pencil}
            aria-haspopup="dialog" disabled={!conectado} onClick={evento => abrir(fila, true, evento.currentTarget)} />}
        </footer>
      </li>)}</ul>
    {datosLista && <Paginador pagina={pagina} hayMas={datosLista.hayMas} total={datosLista.total}
      desde={datosLista.desde} hasta={datosLista.hasta} ocupado={lista.isFetching} cambiar={cambiarPagina} /> }
    <Dialog open={abierto} onOpenChange={(valor: boolean) => { if (!ocupado) cambiarAbierto(valor); }}>
      <ContenidoDialogo onCloseAutoFocus={evento => { evento.preventDefault(); (activador.current?.isConnected ? activador.current : document.getElementById('gestion-buscar-graduando'))?.focus(); }} aria-busy={ocupado} className="max-h-[90dvh] min-w-0 overflow-y-auto [overflow-wrap:anywhere] [&>*]:min-w-0 sm:max-w-2xl">
        <EncabezadoDialogo><TituloDialogo>{editar ? seleccion ? 'Editar perfil operativo' : 'Registrar graduando' : 'Detalle del graduando'}</TituloDialogo><DescripcionDialogo>Los históricos se conservan. Revisa la identidad antes de confirmar.</DescripcionDialogo></EncabezadoDialogo>
        {editar ? <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (confirmado && conectado && !ocupado) guardar.mutate(false); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium sm:col-span-2">Nombre completo<input placeholder="Escribe el nombre completo" autoFocus className={estiloCampo} required maxLength={255} {...erroresCampo('nombre_completo')} value={datos.nombre_completo} onChange={e => cambiarDatos({ ...datos, nombre_completo: e.target.value })} /></label>
            <label className="grid gap-1 text-sm font-medium">Tipo de documento<select className={estiloCampo} {...erroresCampo('tipo_documento')} value={datos.tipo_documento} onChange={e => cambiarDatos({ ...datos, tipo_documento: e.target.value, numero_documento: '' })}><option value="">Sin documento</option>{tiposDocumentoIdentidad.map(tipo => <option key={tipo.codigo} value={tipo.codigo}>{tipo.nombre}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-medium">Número de documento<input placeholder="Escribe el número" className={estiloCampo} disabled={!datos.tipo_documento} required={!!datos.tipo_documento} inputMode={datos.tipo_documento === 'PA' ? 'text' : 'numeric'} pattern={datos.tipo_documento === 'PA' ? '[A-Z0-9]{1,30}' : '[0-9]{1,30}'} maxLength={30} {...erroresCampo('numero_documento')} value={datos.numero_documento} onChange={e => cambiarDatos({ ...datos, numero_documento: escribirDocumento(datos.tipo_documento, e.target.value) })} /></label>
            <label className="grid gap-1 text-sm font-medium">Correo<input placeholder="Escribe el correo" className={estiloCampo} type="email" maxLength={254} {...erroresCampo('correo')} value={datos.correo} onChange={e => cambiarDatos({ ...datos, correo: e.target.value })} /></label>
            <label className="grid gap-1 text-sm font-medium">Celular<CampoCelular className={estiloCampo} pattern="[0-9]{10}" title={FALTA_CELULAR} {...erroresCampo('telefono')} value={datos.telefono} onChange={(e: ChangeEvent<HTMLInputElement>) => cambiarDatos({ ...datos, telefono: e.target.value })} /></label>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" required checked={confirmado} onChange={e => confirmar(e.target.checked)} />Confirmé la identidad. Un nombre o correo coincidente requiere revisión y no fusiona personas.</label>
          {guardar.isError && <p id="error-perfil-graduando" role="alert" className="text-destructive">{mensajeGraduandos(guardar.error)}</p>}
          {porConfirmar(guardar.error, 'documento_con_otro_tipo') && <div className="aparece grid gap-2 rounded-lg border border-border bg-aviso-suave p-3 text-sm">
            <p>{otraPersona ? `${otraPersona.nombre} ya tiene ese número como ${nombreTipoDocumento(otraPersona.tipo_documento)}. Le pasa a quien cumple 18 años y cambia de documento.` : 'La persona que ya tiene ese número está fuera de tu consulta.'}</p>
            {otraPersona && <button type="button" key="misma" className="panel-accion" disabled={ocupado} onClick={() => consultarGraduando(otraPersona.id, AbortSignal.timeout(12000)).then(({ data }) => abrir(data, true)).catch(error => avisar.peligro('No pudimos abrir su registro.', mensajeGraduandos(error)))}>Es la misma persona: abrir su registro</button>}
            <button type="button" key="otra" className="panel-accion" disabled={ocupado || !confirmado} onClick={() => guardar.mutate(true)}>Es otra persona: guardar</button>
          </div>}
          <button type="submit" className="panel-accion disabled:cursor-not-allowed disabled:opacity-50" disabled={ocupado || !conectado || !confirmado}>{guardar.isPending ? 'Guardando…' : 'Guardar perfil'}</button>
        </form> : <div className="space-y-4">
          {detalle.isError ? <p role="alert">{mensajeGraduandos(detalle.error)}</p> : <section className="space-y-2 rounded-lg border bg-muted/35 p-4">
            <h3 className="font-semibold">{actual?.nombre_completo}</h3>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Documento</dt><dd>{actual?.tipo_documento && actual.numero_documento ? actual.tipo_documento + ' ' + actual.numero_documento : 'Sin registrar'}</dd></div>
              <div><dt className="text-muted-foreground">Correo</dt><dd>{actual?.correo || 'Sin registrar'}</dd></div>
              <div><dt className="text-muted-foreground">Celular</dt><dd>{actual?.telefono || 'Sin registrar'}</dd></div>
            </dl>
          </section>}
          <h3 className="font-semibold">Inscripciones autorizadas</h3>
          {registros.isPending && <p role="status">Consultando inscripciones…</p>}
          {registros.isError && <p role="alert">{mensajeGraduandos(registros.error)}</p>}
          {datosRegistros?.data.length === 0 && <p>No hay inscripciones autorizadas.</p>}
          <ul className="space-y-2">{datosRegistros?.data.map(fila => <li key={fila.id} className="rounded-md border border-border p-3"><span className="block font-semibold">{fila.programa_academico || 'Sin programa académico'}</span>
            <span className="block text-sm text-muted-foreground">{[fila.ceremonia.institucion, fechaColombiana(fila.ceremonia.fecha), fila.ceremonia.sede, fila.ceremonia.nombre].filter(Boolean).join(' · ')}</span>
            {fila.ceremonia.cancelada && <span className="block text-sm text-aviso">Ceremonia cancelada</span>}</li>)}</ul>
          <div className="flex flex-wrap gap-2"><button className="panel-accion disabled:cursor-not-allowed disabled:opacity-50" disabled={paginaRegistros === 1 || registros.isFetching} onClick={() => cambiarPaginaRegistros(paginaRegistros - 1)}>Inscripciones anteriores</button><button className="panel-accion disabled:cursor-not-allowed disabled:opacity-50" disabled={!datosRegistros?.links.next || registros.isFetching} onClick={() => cambiarPaginaRegistros(paginaRegistros + 1)}>Más inscripciones</button></div>
          {actual?.puede_editar && !detalle.isError && <form className="space-y-3 border-t border-border pt-4" onSubmit={e => { e.preventDefault(); if (confirmado && conectado && !ocupado) inscribir.mutate(false); }}>
            <h3 className="font-semibold">Inscribir en ceremonia</h3>
            {programacion.isError && <p role="alert">{mensajeGraduandos(programacion.error)}</p>}
            <label className="grid gap-1 text-sm font-medium">Evento disponible<select className={estiloCampo} required value={evento} onChange={e => { cambiarEvento(e.target.value); cambiarCeremonia(''); confirmar(false); operacionInscripcion.current = crypto.randomUUID(); inscribir.reset(); }}><option value="" className="texto-indicacion">Selecciona un evento</option>{programacion.data?.data.map(fila => <option key={fila.id} value={fila.id}>{nombreEvento(fila.nombre)}</option>)}</select></label>
            <div className="flex flex-wrap gap-2"><button type="button" className="panel-accion disabled:cursor-not-allowed disabled:opacity-50" disabled={paginaEventos === 1} onClick={() => cambiarPaginaEventos(paginaEventos - 1)}>Eventos anteriores</button><button type="button" className="panel-accion disabled:cursor-not-allowed disabled:opacity-50" disabled={!programacion.data?.hayMas} onClick={() => cambiarPaginaEventos(paginaEventos + 1)}>Más eventos</button></div>
            <label className="grid gap-1 text-sm font-medium">Ceremonia<select className={estiloCampo} required value={ceremonia} onChange={e => { cambiarCeremonia(e.target.value); confirmar(false); operacionInscripcion.current = crypto.randomUUID(); }}><option value="" className="texto-indicacion">Selecciona una ceremonia</option>{eventoVisible?.ceremonias.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-medium">Programa académico (opcional)<input placeholder="Escribe el programa" className={estiloCampo} maxLength={255} value={programa} onChange={e => { cambiarPrograma(e.target.value); confirmar(false); operacionInscripcion.current = crypto.randomUUID(); }} /></label>
            {eventoVisible && ceremoniaVisible && <p className="text-sm">{nombreEvento(eventoVisible.nombre)} · {ceremoniaVisible.nombre}</p>}
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" required checked={confirmado} onChange={e => confirmar(e.target.checked)} />Confirmo el graduando y la ceremonia seleccionados.</label>
            {inscribir.isError && <p role="alert" className="text-destructive">{mensajeGraduandos(inscribir.error)}</p>}
            {porConfirmar(inscribir.error, 'otra_ceremonia_ese_dia') && <button type="button" key="dos" className="panel-accion" disabled={ocupado || !conectado || !confirmado} onClick={() => inscribir.mutate(true)}>Sí, va en las dos ceremonias</button>}
            <button className="panel-accion disabled:cursor-not-allowed disabled:opacity-50" disabled={!conectado || ocupado || !confirmado || !evento || !ceremonia}>{inscribir.isPending ? 'Confirmando…' : 'Confirmar inscripción'}</button>
          </form>}
        </div>}
      </ContenidoDialogo>
    </Dialog>
  </section>;
}
