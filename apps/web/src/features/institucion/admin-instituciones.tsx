import { useEffect, useRef, useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CalendarPlus, ChevronLeft, Hash, List, MailPlus, MapPin, Pencil, Plus, ShieldCheck, ShieldOff, UserRoundX, Users } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { z } from 'zod';
import { reintentarAvisoInstitucional, type ErrorSesion } from '@/features/acceso/cliente-sesion';
import { AvatarIniciales, EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { CorregirCorreo } from '@/features/personal/corregir-correo';
import { avisoNit, leerNit } from './nit';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from './peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, Campo, CampoTexto, control, Dialogo, EstadoConsulta, Fila, Opciones, SelectorVistas, Vacio } from './piezas';
import { nombreTipoInstitucion, tiposInstitucion, type TipoInstitucion } from './tipos';

const RUTA = '/api/administracion/instituciones';
const tipo = z.enum(['colegio', 'universidad']);
const base = { id: z.number().int(), nombre: z.string(), tipo, nit: z.string().nullable(), ciudad: z.string().nullable() };
const fila = z.object({ ...base, total_sedes: z.number(), cuenta: z.enum(['con_cuenta', 'invitada', 'sin_cuenta']), graduaciones_proximas: z.number(), proxima_graduacion: z.string().nullable() });
const listado = z.object({ data: z.array(fila), current_page: z.number(), last_page: z.number(), total: z.number(), from: z.number().nullable(), to: z.number().nullable() });
const sede = z.object({ id: z.number().int(), nombre: z.string() });
const representante = z.object({
  id: z.number().int(), solicitud_id: z.number().int(), cuenta_id: z.number().int(), nombre: z.string(), correo: z.string(), cargo: z.string().nullable(),
  nivel: z.enum(['principal', 'apoyo']), sedes: z.array(sede), estado_acceso: z.enum(['suspendido', 'pendiente_activacion', 'habilitado', 'sin_acceso']),
  motivo_suspension: z.string().nullable(), puede_renovar_activacion: z.boolean(), aviso_reintentable: z.boolean(),
});
const ficha = z.object({ data: z.object({
  ...base, nit_numero: z.string().nullable(), contacto_nombre: z.string().nullable(), contacto_dato: z.string().nullable(), revision: z.number().int(),
  sedes: z.array(sede), eventos_activos: z.number(), graduandos_inscritos: z.number(), representantes: z.array(representante),
}) });
type Ficha = z.infer<typeof ficha>['data'];
type Representante = z.infer<typeof representante>;
type Parecida = { id: number; nombre: string; nit?: string | null; ciudad?: string | null };
type Navegar = (destino: string, filtro?: string | Record<string, string>, origen?: null, etiquetas?: Record<string, string>) => void;

const cuentas = { con_cuenta: ['Con cuenta', 'exito'], invitada: ['Invitada', 'info'], sin_cuenta: ['Sin cuenta', 'neutro'] } as const;
const accesos = { habilitado: ['Puede entrar', 'exito'], pendiente_activacion: ['Falta que active su cuenta', 'aviso'], suspendido: ['Suspendido', 'error'], sin_acceso: ['Sin acceso', 'neutro'] } as const;
const vistas = [
  { id: 'todas', nombre: 'Todas', icono: List }, { id: 'sin_cuenta', nombre: 'Sin cuenta', icono: UserRoundX }, { id: 'sin_nit', nombre: 'Falta el NIT', icono: Hash },
];
const CLAVE = 'instituciones-admin';

export default function AdminInstituciones({ actorId, navegar, inicial }: { actorId: number; navegar: Navegar; inicial?: string }) {
  const [vista, cambiarVista] = useState('todas');
  const [pagina, cambiarPagina] = useState(1);
  const [buscar, cambiarBusqueda] = useState('');
  const [abierta, abrir] = useState<{ id: number; accion?: 'invitar' | 'editar' } | null>(inicial ? { id: Number(inicial) } : null);
  const [creando, crear] = useState(false);
  const { formulario, modificado } = useFiltrosAutomaticos(({ buscar: texto = '' }: Record<string, string>) => { cambiarBusqueda(texto); cambiarPagina(1); });
  const consulta = useQuery({
    queryKey: [CLAVE, actorId, 'listado', vista, pagina, buscar],
    queryFn: ({ signal }) => leer(`${RUTA}?${parametros({ vista, buscar, page: pagina })}`, listado, signal),
    placeholderData: keepPreviousData, retry: false, refetchInterval: 30000,
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;

  if (abierta) return <DetalleInstitucion key={abierta.id} id={abierta.id} accionInicial={abierta.accion} actorId={actorId} navegar={navegar} volver={() => abrir(null)} />;

  return <section aria-label="Instituciones" className="grid gap-4">
    <EncabezadoOperativo titulo="Instituciones" icono={Building2} ayuda={<AyudaModulo id="instituciones" />}
      descripcion="Colegios y universidades, con cuenta o sin ella."
      acciones={<Boton icono={Plus} onClick={() => crear(true)}>Crear institución</Boton>} />
    <div className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:p-4">
      <SelectorVistas etiqueta="Filtrar instituciones" opciones={vistas.map(opcion => ({ ...opcion, cantidad: opcion.id === vista ? datos?.total : undefined }))}
        actual={vista} alElegir={id => { cambiarVista(id); cambiarPagina(1); }} />
      <form aria-label="Buscar instituciones" className="panel-busqueda" {...formulario}>
        <label>Buscar por nombre, NIT o ciudad<input name="buscar" type="search" maxLength={120} placeholder="Busca por nombre" className={control} /></label>
        {modificado && <Boton variante="outline" type="reset">Limpiar filtros</Boton>}
      </form>
    </div>
    <EstadoConsulta consulta={consulta} cargando="Buscando instituciones…" />
    {datos && !datos.data.length && <Vacio titulo={modificado || vista !== 'todas' ? 'Ninguna institución con ese filtro' : 'Todavía no hay instituciones'}>
      {!modificado && vista === 'todas' && <Boton icono={Plus} onClick={() => crear(true)}>Crear institución</Boton>}
    </Vacio>}
    <ul key={vista} className="aparece grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {datos?.data.map(institucion => {
        const accion = !institucion.nit ? 'editar' : institucion.cuenta === 'sin_cuenta' ? 'invitar' : undefined;
        const [texto, tono] = institucion.nit ? cuentas[institucion.cuenta] : ['Falta el NIT', 'aviso'] as const;
        return <li key={institucion.id} className="grid content-between gap-4 rounded-xl border border-border bg-card p-4">
          <div className="grid gap-2">
            <EncabezadoTarjeta estado={<span className="text-sm text-muted-foreground">{nombreTipoInstitucion(institucion.tipo)}</span>}><EstadoOperativo tono={tono}>{texto}</EstadoOperativo></EncabezadoTarjeta>
            <h3 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{institucion.nombre}</h3>
            <p className="text-base text-muted-foreground">{[institucion.nit ? 'NIT ' + institucion.nit : 'Sin NIT', institucion.ciudad].filter(Boolean).join(' · ')}</p>
            <p className="text-base">{institucion.proxima_graduacion ? 'Próxima graduación: ' + fechaColombiana(institucion.proxima_graduacion) : 'Sin graduaciones próximas'}</p>
          </div>
          <div className="grid gap-2">
            {accion && <Boton key="accion" ancho icono={accion === 'editar' ? Pencil : MailPlus} onClick={() => abrir({ id: institucion.id, accion })}>{accion === 'editar' ? 'Completar' : 'Invitar'}</Boton>}
            <Boton key="ver" ancho variante="outline" aria-label={'Ver ' + institucion.nombre} onClick={() => abrir({ id: institucion.id })}>Ver institución</Boton>
          </div>
        </li>;
      })}
    </ul>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={cambiarPagina} ocupado={consulta.isFetching} />}
    {creando && <FormularioInstitucion cerrar={() => crear(false)} abrirExistente={id => { crear(false); abrir({ id }); }}
      alGuardar={(nueva, programar) => {
        crear(false);
        if (programar) navegar('eventos', { institucion_id: String(nueva.id), nueva: '1' });
        else abrir({ id: nueva.id });
      }} />}
  </section>;
}

const vacia = { nombre: '', nit: '', ciudad: '', sede: 'Principal', contacto_nombre: '', contacto_dato: '' };
const errorDe = (errores: Readonly<Record<string, string>>, campo: string) => errores['institucion.' + campo];
const camposInstitucion = ['nombre', 'tipo', 'nit', 'ciudad', 'sede', 'contacto_nombre', 'contacto_dato'].map(campo => 'institucion.' + campo);

function FormularioInstitucion({ actual, cerrar, alGuardar, abrirExistente }: {
  actual?: Ficha; cerrar: () => void; alGuardar: (ficha: Ficha, programar: boolean) => void; abrirExistente: (id: number) => void;
}) {
  const cliente = useQueryClient();
  const [datos, cambiar] = useState(actual ? {
    ...vacia, nombre: actual.nombre, nit: actual.nit ?? '', ciudad: actual.ciudad ?? '', contacto_nombre: actual.contacto_nombre ?? '', contacto_dato: actual.contacto_dato ?? '',
  } : vacia);
  const [clase, elegirClase] = useState<TipoInstitucion | ''>(actual?.tipo ?? '');
  const [faltas, marcar] = useState<Record<string, string>>({});
  const [repetida, mostrarRepetida] = useState<{ codigo: string; mensaje: string; instituciones: Parecida[]; programar: boolean } | null>(null);
  const programar = useRef(false);
  const envio = useEnvio<{ data: Ficha }>((error: ErrorSesion) => {
    if (!['nit_repetido', 'nombre_parecido'].includes(error.codigo)) return false;
    mostrarRepetida({ codigo: error.codigo, mensaje: error.aviso, instituciones: (error.datos.instituciones as Parecida[] | undefined) ?? [], programar: programar.current });
    return true;
  });
  const fijar = (campo: keyof typeof vacia) => (evento: { target: { value: string } }) => {
    cambiar(previo => ({ ...previo, [campo]: evento.target.value }));
    marcar(({ [campo]: _, ...resto }) => resto);
    envio.quitarError('institucion.' + campo);
    mostrarRepetida(null);
  };
  const error = (campo: string) => faltas[campo] ?? errorDe(envio.errores, campo);

  function guardar(evento?: FormEvent, confirmar = false) {
    evento?.preventDefault();
    const vacios: Record<string, string> = {};
    if (!clase) vacios.tipo = 'Elige si es colegio o universidad.';
    if (!datos.nombre.trim()) vacios.nombre = 'Escribe el nombre de la institución.';
    if (!datos.ciudad.trim()) vacios.ciudad = 'Escribe la ciudad.';
    if (!actual && !datos.sede.trim()) vacios.sede = 'Escribe la sede. Si solo hay una, deja «Principal».';
    const nit = datos.nit.trim() ? leerNit(datos.nit) : null;
    if (nit?.error) vacios.nit = nit.error;
    marcar(vacios);
    if (Object.keys(vacios).length) return;
    const cuerpo = {
      nombre: datos.nombre.trim(), tipo: clase, nit: nit?.numero ?? null, ciudad: datos.ciudad.trim(),
      contacto_nombre: datos.contacto_nombre.trim() || null, contacto_dato: datos.contacto_dato.trim() || null,
    };
    const logrado = (respuesta: { data: Ficha }) => {
      avisar.exito(actual ? 'Guardamos los datos.' : 'Creamos la institución.', actual ? 'La institución ya los ve en su portal.' : 'Ya puedes crear su graduación o invitarla.');
      void cliente.invalidateQueries({ queryKey: [CLAVE] });
      void cliente.invalidateQueries({ queryKey: ['programacion'] });
      alGuardar(respuesta.data, programar.current);
    };
    if (actual) void envio.enviarSinClave(() => enviar(`${RUTA}/${actual.id}`, { ...cuerpo, revision: actual.revision }, ficha, camposInstitucion), logrado);
    else void envio.enviar({ ...cuerpo, sede: datos.sede.trim(), ...(confirmar ? { confirmar_parecida: true } : {}) }, listo => enviar(RUTA, listo, ficha, camposInstitucion), logrado);
  }

  const nit = avisoNit(datos.nit);
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} amplio titulo={actual ? 'Editar institución' : 'Crear institución'}
    descripcion={actual ? undefined : 'Para cuando el trato se cerró en persona. Después puedes crear su graduación e invitarla.'}>
    <form noValidate className="grid gap-5" onSubmit={evento => { programar.current = false; guardar(evento); }}>
      <fieldset disabled={envio.ocupado || envio.incierto} className="grid min-w-0 gap-5">
        <Opciones etiqueta="¿Qué es?" opciones={tiposInstitucion} valor={clase} alElegir={valor => { elegirClase(valor); marcar(({ tipo: _, ...resto }) => resto); }} error={error('tipo')} />
        <Campo etiqueta="Nombre" indicacion="Escribe el nombre" maxLength={200} value={datos.nombre} onChange={fijar('nombre')} error={error('nombre')} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="NIT, si ya lo tienes" indicacion="Escribe el NIT" maxLength={20} value={datos.nit} onChange={fijar('nit')}
            error={error('nit') ?? (nit.tono === 'error' ? nit.texto : undefined)} ayuda={<span className={nit.tono === 'correcto' ? 'text-exito' : undefined}>{nit.texto}</span>} />
          <Campo etiqueta="Ciudad" indicacion="Escribe la ciudad" maxLength={100} value={datos.ciudad} onChange={fijar('ciudad')} error={error('ciudad')} />
          {!actual && <Campo etiqueta="Sede" indicacion="Escribe el nombre de la sede" maxLength={150} value={datos.sede} onChange={fijar('sede')} error={error('sede')} ayuda="Si solo hay una, deja «Principal»." />}
          <Campo etiqueta="Persona de contacto" opcional indicacion="Escribe el nombre completo" maxLength={150} value={datos.contacto_nombre} onChange={fijar('contacto_nombre')} error={error('contacto_nombre')} />
          <Campo etiqueta="Celular o correo" opcional indicacion="Escribe el celular o el correo" maxLength={254} value={datos.contacto_dato} onChange={fijar('contacto_dato')} error={error('contacto_dato')} />
        </div>
      </fieldset>
      {repetida && <section aria-label="Institución parecida" className="aparece grid gap-3 rounded-xl border border-border bg-aviso-suave p-4">
        <p role="alert" className="text-base font-semibold text-aviso">{repetida.mensaje}</p>
        {repetida.instituciones.map(otra => <div key={otra.id} className="grid gap-2 rounded-lg bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <p className="min-w-0"><strong>{otra.nombre}</strong><br /><span className="text-muted-foreground">{[otra.nit ? 'NIT ' + otra.nit : 'Sin NIT', otra.ciudad].filter(Boolean).join(' · ')}</span></p>
          <Boton variante="outline" onClick={() => abrirExistente(otra.id)}>Abrir la que existe</Boton>
        </div>)}
        {repetida.codigo === 'nombre_parecido' && <Boton key="otra" ancho onClick={() => { programar.current = repetida.programar; mostrarRepetida(null); guardar(undefined, true); }}>Es otra: guardar</Boton>}
      </section>}
      {actual || envio.incierto ? <AccionesEnvio envio={envio} accion="Guardar" cancelar={cerrar} /> : <>
        {envio.aviso && <Aviso>{envio.aviso}</Aviso>}
        {!repetida && <div className="grid gap-2 sm:grid-cols-2">
          <Boton key="graduacion" ancho icono={CalendarPlus} disabled={envio.ocupado} onClick={() => { programar.current = true; guardar(); }}>{envio.ocupado && programar.current ? 'Guardando…' : 'Guardar y crear graduación'}</Boton>
          <Boton key="solo" ancho type="submit" variante="outline" disabled={envio.ocupado}>{envio.ocupado && !programar.current ? 'Guardando…' : 'Solo guardar'}</Boton>
        </div>}
      </>}
    </form>
  </Dialogo>;
}

type Accion = { clase: 'invitar' | 'editar' | 'sede' } | { clase: 'renombrar'; lugar: z.infer<typeof sede> } | { clase: 'alcance' | 'suspender'; quien: Representante };

function DetalleInstitucion({ id, accionInicial, actorId, navegar, volver }: { id: number; accionInicial?: 'invitar' | 'editar'; actorId: number; navegar: Navegar; volver: () => void }) {
  const cliente = useQueryClient();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [accion, abrirAccion] = useState<Accion | null>(accionInicial ? { clase: accionInicial } : null);
  const consulta = useQuery({ queryKey: [CLAVE, actorId, 'detalle', id], queryFn: ({ signal }) => leer(`${RUTA}/${id}`, ficha, signal), retry: false, refetchInterval: 30000 });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  const envio = useEnvio<{ data: Ficha } | void>();
  const visible = Boolean(datos);
  useEffect(() => { if (visible) titulo.current?.focus(); }, [visible]);

  function guardado(respuesta?: { data: Ficha } | void, mensaje = 'Guardamos los cambios.', queSigue = 'Ya están en la ficha de la institución.') {
    if (respuesta) cliente.setQueryData([CLAVE, actorId, 'detalle', id], respuesta);
    void cliente.invalidateQueries({ queryKey: [CLAVE] });
    avisar.exito(mensaje, queSigue);
    abrirAccion(null);
  }
  const filtro = { institucion_id: String(id) };

  return <section aria-label="Institución" className="aparece grid gap-4">
    <Boton variante="ghost" icono={ChevronLeft} className="justify-self-start" onClick={volver}>Instituciones</Boton>
    <EstadoConsulta consulta={consulta} cargando="Abriendo la institución…" />
    {datos && <>
      <EncabezadoOperativo titulo={datos.nombre} icono={Building2} referencia={titulo}
        descripcion={[nombreTipoInstitucion(datos.tipo), datos.nit ? 'NIT ' + datos.nit : 'Falta el NIT', datos.ciudad].filter(Boolean).join(' · ')}
        acciones={<Boton icono={CalendarPlus} onClick={() => navegar('eventos', { ...filtro, nueva: '1' })}>Crear graduación</Boton>} />
      {envio.aviso && <Aviso>{envio.aviso}</Aviso>}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="grid content-start gap-4 rounded-xl border border-border bg-card p-4">
          <h3 className="text-lg font-semibold">Datos</h3>
          <dl className="grid grid-cols-2 gap-3">
            <Fila titulo="NIT">{datos.nit ?? 'Falta'}</Fila><Fila titulo="Ciudad">{datos.ciudad}</Fila>
            <Fila titulo="Persona de contacto">{datos.contacto_nombre}</Fila><Fila titulo="Celular o correo">{datos.contacto_dato}</Fila>
            <Fila titulo="Graduaciones próximas">{String(datos.eventos_activos)}</Fila><Fila titulo="Graduandos inscritos">{String(datos.graduandos_inscritos)}</Fila>
          </dl>
          <Boton ancho variante="outline" icono={Pencil} onClick={() => abrirAccion({ clase: 'editar' })}>{datos.nit ? 'Editar datos' : 'Completar datos'}</Boton>
          <div className="grid gap-2 sm:grid-cols-2">
            <Boton ancho variante="outline" onClick={() => navegar('eventos', filtro)}>Ver graduaciones</Boton>
            <Boton ancho variante="outline" onClick={() => navegar('registros', filtro, null, { institucion_id: datos.nombre })}>Ver graduandos</Boton>
          </div>
        </section>
        <section className="grid content-start gap-4 rounded-xl border border-border bg-card p-4">
          <h3 className="text-lg font-semibold">Sedes</h3>
          <ul className="grid gap-2">{datos.sedes.map(lugar => <li key={lugar.id} className="flex items-center gap-2 rounded-lg border border-border p-3 text-base"><MapPin aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{lugar.nombre}</span>
            <Boton variante="outline" icono={Pencil} className="w-auto" aria-label={'Cambiar el nombre de ' + lugar.nombre} onClick={() => abrirAccion({ clase: 'renombrar', lugar })}>Renombrar</Boton></li>)}</ul>
          <Boton ancho variante="outline" icono={Plus} onClick={() => abrirAccion({ clase: 'sede' })}>Agregar sede</Boton>
        </section>
      </div>
      <section className="grid gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Quién puede entrar</h3>
          <Boton icono={MailPlus} onClick={() => abrirAccion({ clase: 'invitar' })}>Invitar</Boton>
        </div>
        {!datos.representantes.length && <Vacio icono={Users} titulo="Sin cuenta todavía">Invita al representante cuando quiera entrar a la app.</Vacio>}
        <ul className="grid gap-3 lg:grid-cols-2">
          {datos.representantes.map(quien => <TarjetaRepresentante key={quien.id} quien={quien} ocupado={envio.ocupado} varias={datos.sedes.length > 1} alElegir={abrirAccion} alCambiarCorreo={() => void cliente.invalidateQueries({ queryKey: [CLAVE] })}
            reactivar={() => void envio.enviarSinClave(() => enviar(`${RUTA}/representantes/${quien.id}/reactivacion`, {}, ficha), respuesta => guardado(respuesta, 'Reactivamos el acceso.', 'La persona ya puede volver a entrar.'))}
            reenviar={renovar => void envio.enviarSinClave(() => reintentarAvisoInstitucional(quien.solicitud_id, renovar), () => guardado(undefined, 'Enviamos otro enlace.', 'La persona lo recibe en su correo y crea su contraseña.'))} />)}
        </ul>
      </section>
      {accion?.clase === 'editar' && <FormularioInstitucion actual={datos} cerrar={() => abrirAccion(null)} abrirExistente={() => abrirAccion(null)} alGuardar={nueva => guardado({ data: nueva })} />}
      {accion?.clase === 'sede' && <NombreSede id={id} cerrar={() => abrirAccion(null)} alGuardar={respuesta => guardado(respuesta, 'Agregamos la sede.', 'Ya puedes programar graduaciones en ella.')} />}
      {accion?.clase === 'renombrar' && <NombreSede id={id} actual={accion.lugar} cerrar={() => abrirAccion(null)} alGuardar={respuesta => guardado(respuesta, 'Cambiamos el nombre de la sede.', 'Todos la ven con el nombre nuevo.')} />}
      {accion?.clase === 'invitar' && <Invitacion institucion={datos} cerrar={() => abrirAccion(null)} alGuardar={respuesta => guardado(respuesta, 'Enviamos la invitación.', 'La persona la recibe en su correo y crea su contraseña.')} />}
      {accion?.clase === 'alcance' && <Alcance institucion={datos} quien={accion.quien} cerrar={() => abrirAccion(null)} alGuardar={guardado} />}
      {accion?.clase === 'suspender' && <Suspension quien={accion.quien} cerrar={() => abrirAccion(null)} alGuardar={respuesta => guardado(respuesta, 'Suspendimos el acceso.', 'La persona ya no puede entrar. Puedes reactivar su acceso aquí.')} />}
    </>}
  </section>;
}

function TarjetaRepresentante({ quien, ocupado, varias, alElegir, reactivar, reenviar, alCambiarCorreo }: {
  quien: Representante; ocupado: boolean; varias: boolean; alElegir: (accion: Accion) => void; reactivar: () => void; reenviar: (renovar: boolean) => void; alCambiarCorreo: () => void;
}) {
  const [texto, tono] = accesos[quien.estado_acceso];
  return <li className="grid content-between gap-3 rounded-lg border border-border p-4">
    <div className="grid gap-2">
      <div className="flex items-center gap-3"><AvatarIniciales nombre={quien.nombre} />
        <div className="min-w-0"><p className="text-base font-semibold">{quien.nombre}</p><p className="text-sm text-muted-foreground">{quien.cargo}</p></div></div>
      <EstadoOperativo tono={tono}>{texto}</EstadoOperativo>
      <p className="text-sm [overflow-wrap:anywhere]">{quien.correo}</p>
      <p className="text-base">{quien.nivel === 'principal' ? 'Principal · Toda la institución' : 'Apoyo · Solo ' + (quien.sedes.map(lugar => lugar.nombre).join(', ') || 'sin sedes')}</p>
      {quien.motivo_suspension && <p className="text-sm text-muted-foreground">Motivo: {quien.motivo_suspension}</p>}
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {quien.estado_acceso === 'suspendido' ? <Boton key="reactivar" ancho icono={ShieldCheck} disabled={ocupado} onClick={reactivar}>Reactivar acceso</Boton> : <>
        {(quien.puede_renovar_activacion || quien.aviso_reintentable) && <Boton key="enlace" ancho variante="outline" icono={MailPlus} disabled={ocupado} onClick={() => reenviar(quien.puede_renovar_activacion)}>Enviar otro enlace</Boton>}
        {(varias || quien.nivel === 'apoyo') && <Boton key="alcance" ancho variante="outline" disabled={ocupado} onClick={() => alElegir({ clase: 'alcance', quien })}>Cambiar qué ve</Boton>}
        {quien.estado_acceso === 'habilitado' && <CorregirCorreo ancho cuentaId={quien.cuenta_id} nombre={quien.nombre} correo={quien.correo} alCambiar={alCambiarCorreo} />}
        <Boton key="suspender" ancho variante="outline" icono={ShieldOff} disabled={ocupado} onClick={() => alElegir({ clase: 'suspender', quien })}>Suspender acceso</Boton>
      </>}
    </div>
  </li>;
}

type AlGuardar = (respuesta: { data: Ficha }) => void;

function NombreSede({ id, actual, cerrar, alGuardar }: { id: number; actual?: z.infer<typeof sede>; cerrar: () => void; alGuardar: AlGuardar }) {
  const [nombre, escribir] = useState(actual?.nombre ?? '');
  const envio = useEnvio<{ data: Ficha }>();
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={actual ? 'Cambiar el nombre de la sede' : 'Agregar sede'}>
    <form noValidate className="grid gap-5" onSubmit={evento => {
      evento.preventDefault();
      if (!nombre.trim()) return envio.avisar('Escribe el nombre de la sede.');
      void envio.enviarSinClave(() => enviar(`${RUTA}/${id}/sedes${actual ? '/' + actual.id : ''}`, { nombre: nombre.trim() }, ficha, ['nombre']), alGuardar);
    }}>
      <Campo etiqueta="Nombre de la sede" indicacion="Escribe el nombre de la sede" maxLength={150} value={nombre} disabled={envio.ocupado || envio.incierto} onChange={evento => escribir(evento.target.value)} error={envio.errores.nombre} />
      <AccionesEnvio envio={envio} accion={actual ? 'Guardar' : 'Agregar sede'} cancelar={cerrar} />
    </form>
  </Dialogo>;
}

export function ElegirAlcance({ sedes, nivel, elegidas, cambiarNivel, cambiarSedes, error }: {
  sedes: { id: number; nombre: string }[]; nivel: 'principal' | 'apoyo'; elegidas: number[]; cambiarNivel: (nivel: 'principal' | 'apoyo') => void; cambiarSedes: (sedes: number[]) => void; error?: string;
}) {
  return <div className="grid gap-4">
    <Opciones etiqueta="¿Qué puede ver?" valor={nivel} alElegir={cambiarNivel} opciones={[
      { valor: 'principal', etiqueta: 'Principal', detalle: 'Toda la institución' }, { valor: 'apoyo', etiqueta: 'Apoyo', detalle: 'Solo las sedes que elijas' },
    ]} />
    {nivel === 'apoyo' && <fieldset className="aparece grid gap-2">
      <legend className="mb-2 text-base font-semibold">Sedes que puede ver</legend>
      {sedes.map(lugar => <label key={lugar.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 text-base hover:border-ring">
        <input type="checkbox" className="size-5 accent-[hsl(var(--primary))]" checked={elegidas.includes(lugar.id)}
          onChange={evento => cambiarSedes(evento.target.checked ? [...elegidas, lugar.id] : elegidas.filter(otra => otra !== lugar.id))} />{lugar.nombre}
      </label>)}
      {error && <p role="alert" className="text-sm font-medium text-error">{error}</p>}
    </fieldset>}
  </div>;
}

function Invitacion({ institucion, cerrar, alGuardar }: { institucion: Ficha; cerrar: () => void; alGuardar: AlGuardar }) {
  const tienePrincipal = institucion.representantes.some(quien => quien.nivel === 'principal' && quien.estado_acceso !== 'suspendido');
  const contactoConCorreo = institucion.contacto_dato?.includes('@') ? institucion.contacto_dato : '';
  const [datos, cambiar] = useState({ representante: tienePrincipal ? '' : institucion.contacto_nombre ?? '', cargo: '', email: tienePrincipal ? '' : contactoConCorreo });
  const [nivel, cambiarNivel] = useState<'principal' | 'apoyo'>(tienePrincipal && institucion.sedes.length > 1 ? 'apoyo' : 'principal');
  const [sedes, cambiarSedes] = useState<number[]>([]);
  const [faltas, marcar] = useState<Record<string, string>>({});
  const envio = useEnvio<{ data: Ficha }>();
  const fijar = (campo: keyof typeof datos) => (evento: { target: { value: string } }) => {
    cambiar(previo => ({ ...previo, [campo]: evento.target.value }));
    marcar(({ [campo]: _, ...resto }) => resto);
    envio.quitarError(campo);
  };
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={'Invitar a ' + institucion.nombre}
    descripcion="Le llega un enlace con sus datos ya llenos. Solo revisa y crea su contraseña.">
    <form noValidate className="grid gap-5" onSubmit={evento => {
      evento.preventDefault();
      const vacios: Record<string, string> = {};
      if (!/^\S+@\S+\.\S+$/.test(datos.email.trim())) vacios.email = 'Escribe un correo válido.';
      if (!datos.representante.trim()) vacios.representante = 'Escribe el nombre de la persona.';
      if (nivel === 'apoyo' && !sedes.length) vacios.sedes = 'Elige al menos una sede.';
      marcar(vacios);
      if (Object.keys(vacios).length) return;
      void envio.enviarSinClave(() => enviar(`${RUTA}/${institucion.id}/invitaciones`, {
        email: datos.email.trim(), representante: datos.representante.trim(), ...(datos.cargo.trim() ? { cargo: datos.cargo.trim() } : {}), nivel, sedes: nivel === 'apoyo' ? sedes : [],
      }, ficha, ['email', 'representante', 'cargo']), alGuardar);
    }}>
      <fieldset disabled={envio.ocupado || envio.incierto} className="grid min-w-0 gap-5">
        <Campo etiqueta="Correo del representante" type="email" indicacion="Escribe el correo" maxLength={254} value={datos.email} onChange={fijar('email')} error={faltas.email ?? envio.errores.email} />
        <Campo etiqueta="Nombre completo" indicacion="Escribe el nombre completo" maxLength={150} value={datos.representante} onChange={fijar('representante')} error={faltas.representante ?? envio.errores.representante} />
        <Campo etiqueta="Cargo" opcional indicacion="Escribe el cargo" maxLength={100} value={datos.cargo} onChange={fijar('cargo')} error={envio.errores.cargo} />
        {(institucion.sedes.length > 1 || tienePrincipal) && <ElegirAlcance sedes={institucion.sedes} nivel={nivel} elegidas={sedes} cambiarNivel={cambiarNivel} cambiarSedes={cambiarSedes} error={faltas.sedes} />}
      </fieldset>
      <AccionesEnvio envio={envio} accion="Enviar invitación" ocupadoTexto="Enviando…" cancelar={cerrar} />
    </form>
  </Dialogo>;
}

function Alcance({ institucion, quien, cerrar, alGuardar }: { institucion: Ficha; quien: Representante; cerrar: () => void; alGuardar: AlGuardar }) {
  const [nivel, cambiarNivel] = useState(quien.nivel);
  const [sedes, cambiarSedes] = useState(quien.sedes.map(lugar => lugar.id));
  const envio = useEnvio<{ data: Ficha }>();
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={'Qué puede ver ' + quien.nombre}>
    <form className="grid gap-5" onSubmit={evento => {
      evento.preventDefault();
      if (nivel === 'apoyo' && !sedes.length) return envio.avisar('Elige al menos una sede.');
      void envio.enviarSinClave(() => enviar(`${RUTA}/representantes/${quien.id}/alcance`, { nivel, sedes: nivel === 'apoyo' ? sedes : [] }, ficha), alGuardar);
    }}>
      <ElegirAlcance sedes={institucion.sedes} nivel={nivel} elegidas={sedes} cambiarNivel={cambiarNivel} cambiarSedes={cambiarSedes} />
      <AccionesEnvio envio={envio} accion="Guardar" cancelar={cerrar} />
    </form>
  </Dialogo>;
}

function Suspension({ quien, cerrar, alGuardar }: { quien: Representante; cerrar: () => void; alGuardar: AlGuardar }) {
  const [motivo, escribir] = useState('');
  const envio = useEnvio<{ data: Ficha }>();
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={'Suspender a ' + quien.nombre}
    descripcion="Deja de ver los datos de inmediato. La institución y su historial quedan.">
    <form noValidate className="grid gap-5" onSubmit={evento => {
      evento.preventDefault();
      if (motivo.trim().length < 5) return envio.avisar('Escribe por qué suspendes el acceso.');
      void envio.enviarSinClave(() => enviar(`${RUTA}/representantes/${quien.id}/suspension`, { motivo: motivo.trim() }, ficha, ['motivo']), alGuardar);
    }}>
      <CampoTexto etiqueta="¿Por qué?" indicacion="Escribe el motivo" maxLength={500} value={motivo} disabled={envio.ocupado || envio.incierto} onChange={evento => escribir(evento.target.value)} />
      <AccionesEnvio envio={envio} accion="Suspender acceso" cancelar={cerrar} peligro />
    </form>
  </Dialogo>;
}
