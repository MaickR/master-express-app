import { avisar } from '@/shared/utils/avisar';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import type { ComponentProps, ComponentType, HTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes } from 'react';
import { useState, useRef, type FormEvent } from 'react';
import { Copy, Eye, EyeOff, History, Pencil, Shield, UserPlus, Users } from 'lucide-react';
import { AccionIcono, AvatarIniciales, EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Link } from 'react-router-dom';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Input as InputBase } from '@/shared/ui/input';
import { Label as LabelBase } from '@/shared/ui/label';
import { Dialog, DialogContent as ContenidoDialogo, DialogHeader as EncabezadoDialogo, DialogTitle as TituloDialogo, DialogDescription as DescripcionDialogo } from '@/shared/ui/dialog';
import { cambiarPersonal, leerFormulario, errorPersonal, rolesPersonal } from './cliente-personal';
import { buttonVariants } from '@/shared/ui/button';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { consultarCuentas, ErrorSesion, mensajeSesion } from '@/features/acceso/cliente-sesion';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import ConfirmacionAccionBase from '@/shared/components/confirmacion-accion';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import RegistroActividadBase from './registro-actividad';
import CamposNombre from './campos-nombre';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { ListaMetricas } from '@/shared/components/metrica';
const ConfirmacionAccion = ConfirmacionAccionBase as ComponentType<Omit<ComponentProps<typeof ConfirmacionAccionBase>, 'accion'> & { accion?: string }>;
type CredencialEmitida = { password_temporal?: string; nombre: string; correo: string; roles: string[] };
type Cuenta = Awaited<ReturnType<typeof consultarCuentas>>['data'][number];
const RegistroActividad = RegistroActividadBase as ComponentType<{ actorId: number; cuenta?: Cuenta }>;
const Input = InputBase as ComponentType<InputHTMLAttributes<HTMLInputElement>>;
const Label = LabelBase as ComponentType<LabelHTMLAttributes<HTMLLabelElement>>;
const DialogContent = ContenidoDialogo as ComponentType<import('@radix-ui/react-dialog').DialogContentProps>;
const DialogHeader = EncabezadoDialogo as ComponentType<HTMLAttributes<HTMLDivElement>>;
const DialogTitle = TituloDialogo as ComponentType<HTMLAttributes<HTMLHeadingElement>>;
const DialogDescription = DescripcionDialogo as ComponentType<HTMLAttributes<HTMLParagraphElement>>;


const mensajes: Record<string, [string, string]> = {
  suspender: ['Cuenta suspendida.', 'Sus sesiones se cerraron. No puede entrar hasta que la reactives.'],
  reactivar: ['Cuenta reactivada.', 'Ya puede entrar con su contraseña.'],
  'revocar-sesiones': ['Sesiones cerradas.', 'Tiene que volver a entrar en todos sus equipos.'],
  recuperar: ['Pedimos el correo de recuperación.', 'Le llega un enlace para crear otra contraseña.'],
  editar: ['Nombre actualizado.', 'Se ve así desde ahora en toda la aplicación.'],
  'cambiar-rol': ['Rol actualizado.', 'Sus sesiones se cerraron. Al entrar verá el panel nuevo.'],
  'solicitar-cambio-correo': ['Código pedido al correo actual.', 'La persona termina el cambio en Mi perfil.'],
  'restablecer-clave': ['Contraseña temporal generada.', 'Sus sesiones se cerraron. Entrégasela para que entre.'],
  'clasificar-identificador': ['Cuenta actualizada.', 'El cambio ya se aplicó.'],
};
const contadores = [['Cuentas', {}], ['Activas', { estado: 'activa' }], ['Suspendidas', { estado: 'suspendida' }]] as const;
const estiloCampo = 'campo-base';

function mensajeError(error: unknown): string {
  if (error instanceof ErrorSesion) {
    switch (error.estado) {
      case 403: return errorPersonal(error);
      case 404: return 'La cuenta interna ya no está disponible. Actualiza la lista.';
      case 409: return error.aviso || 'La cuenta está protegida.';
      case 503: return 'La verificación por correo no está disponible en este momento.';
      case 422: return 'La acción de cuenta no es válida.';
    }
  }
  return mensajeSesion(error);
}

export default function GestionCuentasInternas({ actorId }: { actorId: number }) {
  const crearBoton = useRef<HTMLButtonElement>(null);
  const retornoFoco = useRef<HTMLElement | null>(null);
  const [formulario, setFormulario] = useState<{ cuenta: Cuenta } | 'crear'>();
  const [temporal, setTemporal] = useState<CredencialEmitida>();
  const [visibleTemporal, mostrarTemporal] = useState(false);
  const [errorCopia, avisarCopia] = useState(false);
  const [manual, setManual] = useState(false);
  const [sinBuzon, setSinBuzon] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const guardando = useRef(false);
  const [confirmacion, confirmarAccion] = useState<{ id: number; nombre: string; accion: string; descripcion: string; rol?: string; identificador?: string }>();
  const [error, setError] = useState<unknown>();
  const [filtros, setFiltros] = useState<Parameters<typeof consultarCuentas>[2]>({});
  const [actividad, verActividad] = useState<Cuenta | true>();
  const [gestion, abrirGestion] = useState<{ cuenta: Cuenta; vista: 'acceso' }>();
  const [pagina, establecerPagina] = useState(1);
  const { formulario: filtroAutomatico, modificado, rangoInvalido } = useFiltrosAutomaticos((nuevos: Parameters<typeof consultarCuentas>[2]) => {
    setFiltros(nuevos);
    establecerPagina(1);
  });
  const cliente = useQueryClient();
  const { comprobar } = useSesion();
  const clave = ['cuentas-internas', actorId];
  const cuentas = useQuery({
    queryKey: [...clave, pagina, filtros],
    queryFn: ({ signal }) => consultarCuentas(pagina, signal, filtros),
    retry: false,
    enabled: !rangoInvalido,
  });
  const totales = useQueries({ queries: contadores.map(([, filtro]) => ({
    queryKey: [...clave, 1, filtro], queryFn: ({ signal }: { signal: AbortSignal }) => consultarCuentas(1, signal, filtro), retry: false,
  })) });
  async function guardar(id: number | null, datos: Record<string, string>) {
    if (guardando.current) return;
    guardando.current = true;
    setOcupado(true);
    setError(undefined);
    try {
      const ruta = '/api/administracion/cuentas' + (id === null ? '' : '/' + id);
      const respuesta = await cambiarPersonal(ruta, datos, ['cuenta.nombres', 'cuenta.apellidos', 'cuenta.correo', 'cuenta.rol', 'cuenta.password', 'operacion.nombres', 'operacion.apellidos', 'operacion.rol', 'operacion.correo']);
      if (respuesta.status !== 204) {
        const resultado = await respuesta.json() as { data: CredencialEmitida };
        if (resultado.data.password_temporal) {
          mostrarTemporal(false);
          avisarCopia(false);
          setTemporal(resultado.data);
        }
      }
      setFormulario(undefined);
      if (datos.accion === 'clasificar-identificador') {
        avisar.exito(datos.identificador_sin_buzon === '1' ? 'La cuenta quedó marcada sin buzón.' : 'La cuenta quedó marcada con buzón.',
          datos.identificador_sin_buzon === '1' ? 'No recibe correos: su contraseña se restablece desde aquí.' : 'Ya puede recuperar su contraseña por correo.');
      } else if (datos.accion !== 'restablecer-clave') {
        const [quePaso, queSigue] = id === null ? ['Cuenta creada.', 'Entrega la contraseña temporal a la persona: la cambia al entrar.'] : mensajes[datos.accion];
        avisar.exito(quePaso, queSigue);
      }
      if (id === actorId && ['editar', 'suspender', 'revocar-sesiones', 'cambiar-rol'].includes(datos.accion)) comprobar();
      await Promise.all([
        cliente.invalidateQueries({ queryKey: clave }),
        cliente.invalidateQueries({ queryKey: ['registro-actividad'] }),
      ]);
    } catch (problema) {
      setError(problema);
    } finally {
      guardando.current = false;
      setOcupado(false);
    }
  }
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = leerFormulario(evento.currentTarget);
    if (formulario === 'crear') {
      delete datos.modo;
      if (!manual) delete datos.password;
      if (sinBuzon) datos.identificador_sin_buzon = '1';
      void guardar(null, datos);
    } else if (formulario) {
      const { cuenta } = formulario;
      const campo = evento.currentTarget.dataset.accion;
      void guardar(cuenta.id, campo === 'correo' ? { accion: 'solicitar-cambio-correo', correo: datos.correo }
        : { accion: 'editar', nombres: datos.nombres, apellidos: datos.apellidos });
    }
  }
  function ejecutar(id: number, nombre: string, accion: string, rol?: string) {
    const confirmaciones: Record<string, string> = {
      suspender: 'suspender la cuenta y cerrar sus sesiones',
      reactivar: 'reactivar la cuenta',
      'revocar-sesiones': 'cerrar todas las sesiones',
      recuperar: 'solicitar un enlace de recuperación por correo',
      'restablecer-clave': 'generar una contraseña temporal y cerrar todas las sesiones',
      'cambiar-rol': 'cambiar el rol y cerrar todas las sesiones',
      'clasificar-identificador': 'actualizar la clasificación del identificador y cerrar sus sesiones',
    };
    confirmarAccion({ id, nombre, accion, descripcion: '¿Quieres ' + confirmaciones[accion] + ' de ' + nombre + '?', rol });
  }

  const erroresCampo = error instanceof ErrorSesion ? error.campos : [];
  const cuentaEditada = formulario && formulario !== 'crear' ? formulario.cuenta : undefined;
  const puedeSolicitarCorreo = cuentaEditada && !cuentaEditada.principal && cuentaEditada.id !== actorId &&
    cuentaEditada.acceso_disponible && !cuentaEditada.cambio_clave_pendiente;
  const altaDisponible = cuentas.data?.alta_disponible !== false;
  return (
    <section aria-label="Gestión de cuentas internas" className="space-y-4 [&_button:not([data-ayuda])]:min-h-11">
      <EncabezadoOperativo ayuda={<AyudaModulo id="cuentas-internas" />} nivel={1} titulo="Cuentas internas" icono={Users}
        descripcion="Consulta el personal, administra permisos y revisa la actividad de las cuentas." acciones={<>
          <button ref={crearBoton} type="button" disabled={!altaDisponible} className={buttonVariants()} onClick={() => { retornoFoco.current = crearBoton.current; setError(undefined); setManual(false); setSinBuzon(false); setFormulario('crear'); }}>
            <UserPlus aria-hidden="true" /> Crear cuenta
          </button>
          <button type="button" className={buttonVariants({ variant: 'outline' })} aria-haspopup="dialog" onClick={evento => { retornoFoco.current = evento.currentTarget; verActividad(true); }}>
            <History aria-hidden="true" /> Registro de actividad
          </button>
        </>} />
      {totales.some(consulta => consulta.data?.total !== undefined) && <ListaMetricas etiqueta="Totales globales de cuentas" className="grid-cols-3"
        filas={contadores.flatMap(([etiqueta], indice) => totales[indice].data?.total === undefined ? [] : [[etiqueta, totales[indice].data.total]])} />}
      {!altaDisponible && <p role="status" className="text-sm text-muted-foreground">El alta con contraseña temporal todavía no está disponible.</p>}
      <Dialog open={Boolean(formulario)} onOpenChange={abierta => { if (!abierta && !ocupado) setFormulario(undefined); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto" onCloseAutoFocus={evento => {
          evento.preventDefault();
          if (!document.querySelector('[aria-label="Mostrar contraseña temporal"]')) retornoFoco.current?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>{formulario === 'crear' ? 'Crear cuenta interna' : 'Editar cuenta'}</DialogTitle>
            <DialogDescription>{formulario === 'crear' ? 'Entrega la contraseña temporal a la persona titular por un canal privado.' : cuentaEditada?.nombre}</DialogDescription>
          </DialogHeader>
          {cuentaEditada?.principal ? <Link className={buttonVariants({ variant: 'outline' })} to="/MiPerfil?panel=administrador">Editar mi perfil</Link> :
          <form className="space-y-4 [&_input]:min-h-11" onSubmit={enviar}>
            <CamposNombre id="cuenta" nombre={cuentaEditada} errores={erroresCampo} deshabilitado={ocupado} />
            {formulario === 'crear' && <>
              <fieldset disabled={ocupado} className="space-y-2">
                <legend className="text-sm font-medium">Clasificación del identificador</legend>
                <label className="flex min-h-11 items-start gap-3 text-sm">
                  <input className="!min-h-0 mt-1 size-4 accent-primary" type="checkbox" checked={sinBuzon} onChange={evento => setSinBuzon(evento.target.checked)} />
                  <span>Identificador sin buzón. La dirección solo sirve para ingresar y no recibe códigos ni enlaces. Márcalo solo si la organización lo confirma; no se infiere del rol ni del dominio.</span>
                </label>
              </fieldset>
              <div className="space-y-1">
                <Label htmlFor="crear-correo">{sinBuzon ? 'Identificador de acceso' : 'Correo de acceso'}</Label>
                <Input id="crear-correo" placeholder="Escribe el correo de acceso" name="correo" type="email" required maxLength={254} aria-invalid={erroresCampo.includes('cuenta.correo')} aria-describedby={erroresCampo.includes('cuenta.correo') ? 'crear-correo-error' : undefined} />
                {erroresCampo.includes('cuenta.correo') && <p id="crear-correo-error" role="alert" className="text-sm text-destructive">Usa un correo válido, disponible y sin identificadores reservados.</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="crear-rol">Rol</Label>
                <select id="crear-rol" name="rol" className={estiloCampo} defaultValue="colaborador">
                  {rolesPersonal.map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
                </select>
              </div>
              <fieldset disabled={ocupado}>
                <legend className="text-sm font-medium">Contraseña temporal</legend>
                <label className="flex min-h-11 items-center gap-3 text-sm"><input className="!min-h-0 size-4 accent-primary" type="radio" name="modo" value="automatica" checked={!manual} onChange={() => setManual(false)} /> Generar automáticamente</label>
                <label className="flex min-h-11 items-center gap-3 text-sm"><input className="!min-h-0 size-4 accent-primary" type="radio" name="modo" value="manual" checked={manual} onChange={() => setManual(true)} /> Establecer manualmente</label>
              </fieldset>
              {manual && <div className="space-y-1">
                <Label htmlFor="crear-password">Contraseña temporal</Label>
                <CampoContrasena id="crear-password" name="password" etiqueta="contraseña temporal" autoComplete="new-password" required minLength={12} aria-describedby="crear-password-ayuda" />
                <p id="crear-password-ayuda" className="text-sm text-muted-foreground">Usa al menos 12 caracteres.</p>
              </div>}
            </>}
            {Boolean(error) && !erroresCampo.includes('operacion.correo') && <p role="alert" className="text-sm text-destructive">{erroresCampo.includes('cuenta.password') ? 'Revisa los requisitos de la contraseña temporal.' : mensajeError(error)}</p>}
            <button className={buttonVariants()} disabled={ocupado}>{ocupado ? 'Guardando…' : formulario === 'crear' ? 'Crear cuenta' : 'Guardar nombre'}</button>
          </form>}
          {cuentaEditada && !cuentaEditada.principal && <button type="button" className={buttonVariants({ variant: 'outline' })}
            onClick={() => { setFormulario(undefined); abrirGestion({ cuenta: cuentaEditada, vista: 'acceso' }); }}>Gestionar rol y permisos</button>}
          {cuentaEditada && <section className="space-y-3 border-t pt-4" aria-labelledby="editar-correo-titulo">
            <h3 className="font-semibold" id="editar-correo-titulo">Correo electrónico</h3>
            <p className="break-words text-sm text-muted-foreground">Correo vigente · {cuentaEditada.correo}</p>
            {cuentaEditada.identificador_sin_buzon && <p className="text-sm text-muted-foreground">El titular cambia este identificador desde Mi perfil. No se envía un código porque la dirección no tiene buzón.</p>}
            {puedeSolicitarCorreo && !cuentaEditada.identificador_sin_buzon && <form className="space-y-2" data-accion="correo" onSubmit={enviar}>
              <Label htmlFor="cuenta-correo-nuevo">Nuevo correo electrónico</Label>
              <Input id="cuenta-correo-nuevo" placeholder="Escribe el correo nuevo" name="correo" type="email" maxLength={254} required
                aria-invalid={erroresCampo.includes('operacion.correo')} aria-describedby="instruccion-editar-correo" />
              <p id="instruccion-editar-correo" className="text-sm text-muted-foreground">El titular recibirá un código en el buzón vigente y completará el cambio desde Mi perfil.</p>
              {erroresCampo.includes('operacion.correo') && <p role="alert" className="text-sm text-destructive">Usa un correo válido, disponible y sin identificadores reservados.</p>}
              <button value="correo" className={buttonVariants({ variant: 'outline' })} disabled={ocupado}>Solicitar cambio de correo</button>
            </form>}
            {cuentaEditada.id === actorId && !cuentaEditada.principal && <Link className={buttonVariants({ variant: 'outline' })} to="/MiPerfil?panel=administrador">Editar mi perfil</Link>}
          </section>}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(temporal)} onOpenChange={abierta => { if (!abierta) setTemporal(undefined); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto" onCloseAutoFocus={evento => {
          evento.preventDefault();
          (retornoFoco.current?.isConnected ? retornoFoco.current : crearBoton.current)?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>Contraseña temporal</DialogTitle>
            <DialogDescription>Compártela por un canal privado. El titular deberá cambiarla al ingresar.</DialogDescription>
          </DialogHeader>
          {temporal && <dl className="space-y-2 break-words text-sm">
            <div><dt className="text-muted-foreground">Titular</dt><dd className="font-medium">{temporal.nombre}</dd></div>
            <div><dt className="text-muted-foreground">Rol</dt><dd>{temporal.roles.map(rol => rolesPersonal.find(([codigo]) => codigo === rol)?.[1] ?? rol).join(', ')}</dd></div>
            <div><dt className="text-muted-foreground">Correo de acceso</dt><dd>{temporal.correo}</dd></div>
          </dl>}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 rounded-md border bg-muted p-3 font-mono text-foreground">
              {visibleTemporal ? <code className="block break-all" aria-label="Contraseña temporal emitida">{temporal?.password_temporal}</code>
                : <span aria-label="Contraseña oculta" aria-live="off">••••••••••••••••</span>}
            </div>
            <AccionIcono etiqueta={visibleTemporal ? 'Ocultar contraseña temporal' : 'Mostrar contraseña temporal'}
              icono={visibleTemporal ? EyeOff : Eye} onClick={() => mostrarTemporal(actual => !actual)} />
            <AccionIcono etiqueta="Copiar contraseña temporal" icono={Copy} onClick={async () => {
              try {
                if (!temporal?.password_temporal) return;
                await navigator.clipboard.writeText(temporal.password_temporal);
                avisarCopia(false);
                avisar.exito('Contraseña temporal copiada.', 'Pégala en un mensaje privado para la persona.');
              } catch {
                avisarCopia(true);
              }
            }} />
          </div>
          {errorCopia && <p role="alert" className="text-sm text-destructive">No fue posible copiarla. Puedes mostrarla y copiarla manualmente.</p>}
          <p className="text-sm text-muted-foreground">Al cerrar, se descarta la contraseña mostrada. Si la pierdes, genera una nueva.</p>
          <button type="button" className={buttonVariants()} onClick={() => setTemporal(undefined)}>Finalizar</button>
        </DialogContent>
      </Dialog>
      <form className="panel-filtros"
        aria-label="Filtrar cuentas internas" {...filtroAutomatico}>
        <label>Buscar por nombre o correo
          <Input name="q" placeholder="Busca por nombre o correo" type="search" maxLength={255} />
        </label>
        {([
          ['rol', 'Rol', rolesPersonal],
          ['estado', 'Estado', [['activa', 'Activa'], ['suspendida', 'Suspendida']]],
          ['acceso', 'Acceso', [['disponible', 'Disponible'], ['no-disponible', 'No disponible']]],
        ] as const).map(([campo, etiqueta, opciones]) => <label key={campo} className="space-y-1 text-sm font-medium">{etiqueta}
          <select className={estiloCampo} name={campo}>
            <option value="">Todos</option>
            {opciones.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        </label>)}
        {(['desde', 'hasta'] as const).map(campo => <label key={campo} className="space-y-1 text-sm font-medium">Creación {campo}
          <CampoFecha name={campo} aria-invalid={rangoInvalido} />
        </label>)}
        {rangoInvalido && <p role="alert" className="text-sm text-destructive sm:col-span-2">La fecha final debe ser igual o posterior a la inicial.</p>}
        {modificado && <button type="reset" className={buttonVariants({ variant: 'outline' })}>Limpiar filtros</button>}
      </form>
      {Boolean(error) && !formulario && <p role="alert">{mensajeError(error)}</p>}
      <Dialog open={Boolean(actividad)} onOpenChange={abierta => { if (!abierta) verActividad(undefined); }}>
        {actividad && <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg"
          onCloseAutoFocus={evento => { evento.preventDefault(); retornoFoco.current?.focus(); }}>
          <DialogHeader className="pr-6">
            <DialogTitle>Registro de actividad{actividad !== true && ' · ' + actividad.nombre}</DialogTitle>
            <DialogDescription>Consulta las operaciones registradas y sus resultados.</DialogDescription>
          </DialogHeader>
          <RegistroActividad key={actividad === true ? 'global' : actividad.id} actorId={actorId} cuenta={actividad === true ? undefined : actividad} />
        </DialogContent>}
      </Dialog>
      {!rangoInvalido && cuentas.isPending && <p role="status">Cargando cuentas…</p>}
      {cuentas.isError && (
        <div className="space-y-2">
          <p role="alert">{mensajeError(cuentas.error)}</p>
          <button type="button" className={buttonVariants({ variant: 'outline' })}
            onClick={() => void cuentas.refetch()}>Actualizar lista</button>
        </div>
      )}
      {ocupado && <p role="status">Aplicando el cambio…</p>}
      {!rangoInvalido && !cuentas.isError && cuentas.data && (
        <>
          {modificado && cuentas.data.total !== undefined && <p className="text-sm text-muted-foreground">{cuentas.data.total === 1 ? '1 cuenta coincide con los filtros' : cuentas.data.total + ' cuentas coinciden con los filtros'}</p>}
          {!cuentas.isFetching && cuentas.data.data.length === 0 && <p>No hay cuentas en esta página.</p>}
          <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {cuentas.data.data.map(cuenta => (
              <li key={cuenta.id} className="flex min-w-0 flex-col rounded-xl border bg-card">
                <header className="flex items-start gap-3 p-4">
                  <AvatarIniciales nombre={cuenta.nombre} />
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words font-semibold">{cuenta.nombre}{cuenta.id === actorId && ' (tu cuenta)'}</h2>
                    {cuenta.identificador_sin_buzon && <p className="text-xs text-muted-foreground">Identificador sin buzón</p>}
                    <p className="text-xs text-muted-foreground">Cuenta interna {cuenta.id}</p>
                  </div>
                  <EstadoOperativo tono={cuenta.activa ? 'exito' : 'aviso'}>{cuenta.activa ? 'Activa' : 'Suspendida'}</EstadoOperativo>
                </header>
                <dl className="grid grow grid-cols-2 content-start gap-3 px-4 pb-4 text-sm">
                  <div className="col-span-2"><dt className="text-muted-foreground">Correo</dt>
                    <dd className="font-medium [overflow-wrap:anywhere]">{cuenta.correo}</dd></div>
                  <div><dt className="text-muted-foreground">Rol</dt>
                    <dd className="font-medium">{cuenta.roles.map(rol => rolesPersonal.find(([codigo]) => codigo === rol)?.[1] ?? rol).join(', ')}</dd></div>
                  <div><dt className="text-muted-foreground">Acceso</dt>
                    <dd className="font-medium">{cuenta.acceso_disponible ? 'Disponible' : 'No disponible'}</dd>
                    {cuenta.cambio_clave_pendiente && <dd className="text-xs text-aviso">Cambio de contraseña pendiente</dd>}</div>
                  <div className="col-span-2"><dt className="text-muted-foreground">Alta</dt>
                    <dd className="font-medium">{fechaColombiana(cuenta.alta_en ?? cuenta.creada_en) || 'Sin fecha registrada'}</dd></div>
                </dl>
                <footer className="flex justify-end gap-0.5 rounded-b-xl border-t bg-muted/30 px-2 py-1">
                  {(!cuenta.principal || cuenta.id === actorId) && cuenta.roles.every(rol => rolesPersonal.some(([codigo]) => codigo === rol)) && <>
                    <AccionIcono etiqueta="Editar cuenta" icono={Pencil} disabled={ocupado} aria-haspopup="dialog" aria-label={'Editar cuenta · ' + cuenta.nombre}
                      onClick={evento => { retornoFoco.current = evento.currentTarget; setError(undefined); setFormulario({ cuenta }); }} />
                    <AccionIcono etiqueta="Administrar acceso" icono={Shield} disabled={ocupado} aria-haspopup="dialog" aria-label={'Administrar acceso · ' + cuenta.nombre}
                      onClick={evento => { retornoFoco.current = evento.currentTarget; abrirGestion({ vista: 'acceso', cuenta }); }} />
                  </>}
                  <AccionIcono etiqueta="Registro de actividad" icono={History} aria-haspopup="dialog" aria-label={'Registro de actividad de ' + cuenta.nombre}
                    onClick={evento => { retornoFoco.current = evento.currentTarget; verActividad(cuenta); }} />
                </footer>
              </li>
            ))}
          </ul>
          <Paginador pagina={pagina} hayMas={cuentas.data.hayMas} total={cuentas.data.total}
            desde={cuentas.data.desde} hasta={cuentas.data.hasta} ocupado={ocupado || cuentas.isFetching}
            cambiar={establecerPagina} etiqueta="Páginas de cuentas" />
        </>
      )}
      <Dialog open={Boolean(gestion)} onOpenChange={abierta => { if (!abierta) abrirGestion(undefined); }}>
        {gestion && <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto rounded-lg" onCloseAutoFocus={evento => {
          evento.preventDefault(); retornoFoco.current?.focus();
        }}>
          <DialogHeader className="pr-7">
            <DialogTitle>Administrar acceso</DialogTitle>
            <DialogDescription>{gestion.cuenta.nombre}</DialogDescription>
          </DialogHeader>
          <p className="break-words text-sm text-muted-foreground">{gestion.cuenta.correo}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="space-y-2 rounded-lg border p-3">
              <h3 className="font-semibold">Rol y permisos</h3>
              <p className="text-sm text-muted-foreground">El rol determina qué módulos puede usar. Cambiarlo cierra sus sesiones.</p>
              <p className="text-sm text-muted-foreground">{gestion.cuenta.roles.map(rol => rolesPersonal.find(([codigo]) => codigo === rol)?.[1] ?? rol).join(', ')}</p>
              {!gestion.cuenta.principal && <label className="block space-y-1 text-sm font-medium">Reemplazar rol actual
                <select className={estiloCampo} value="" onChange={evento => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'cambiar-rol', evento.target.value)}>
                  <option value="" className="texto-indicacion">Selecciona un rol</option>
                  {rolesPersonal.filter(([codigo]) => gestion.cuenta.roles.length !== 1 || !gestion.cuenta.roles.includes(codigo))
                    .map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
                </select>
              </label>}
            </section>
            <section className="space-y-2 rounded-lg border p-3">
              <EncabezadoTarjeta estado={<EstadoOperativo tono={gestion.cuenta.activa ? 'exito' : 'aviso'}>{gestion.cuenta.activa ? 'Activa' : 'Suspendida'}</EstadoOperativo>}><h3 className="font-semibold">Estado de la cuenta</h3></EncabezadoTarjeta>
              <p className="text-sm text-muted-foreground">Suspender impide el ingreso y cierra las sesiones.</p>
              {!gestion.cuenta.principal && <button type="button" className={buttonVariants({ variant: 'outline' })}
                onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, gestion.cuenta.activa ? 'suspender' : 'reactivar')}>
                {gestion.cuenta.activa ? 'Suspender' : 'Reactivar'}
              </button>}
            </section>
          </div>
          <section className="space-y-2 rounded-lg border p-3">
            <h3 className="font-semibold">Sesiones iniciadas</h3>
            <p className="text-sm text-muted-foreground">Revocar obliga al titular a iniciar sesión de nuevo.</p>
            {gestion.cuenta.activa ? <button type="button" className={buttonVariants({ variant: 'outline' })}
              onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'revocar-sesiones')}>Revocar sesiones</button>
              : <p className="text-sm text-muted-foreground">El acceso está suspendido.</p>}
          </section>
          <section className="space-y-2 rounded-lg border p-3">
            <EncabezadoTarjeta estado={<EstadoOperativo tono={gestion.cuenta.cambio_clave_pendiente ? 'aviso' : 'neutro'}>
              {gestion.cuenta.cambio_clave_pendiente ? 'Cambio pendiente' : 'Sin cambio pendiente'}
            </EstadoOperativo>}><h3 className="font-semibold">Contraseña temporal</h3></EncabezadoTarjeta>
            <dl className="text-sm">
              <dt className="text-muted-foreground">Última actualización registrada</dt>
              <dd className="font-medium">{fechaColombiana(gestion.cuenta.ultima_credencial_en) || 'Sin fecha registrada'}</dd>
            </dl>
            {altaDisponible && !gestion.cuenta.principal && gestion.cuenta.id !== actorId &&
              <p className="text-sm text-muted-foreground">Generar una nueva cierra las sesiones y exige cambiarla al ingresar.</p>}
            {altaDisponible && !gestion.cuenta.principal && gestion.cuenta.id !== actorId &&
              <button type="button" className={buttonVariants({ variant: 'outline' })}
                onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'restablecer-clave')}>Generar nueva temporal</button>}
          </section>
          {!gestion.cuenta.principal && gestion.cuenta.id !== actorId && <section className="space-y-2 rounded-lg border p-3">
            <h3 className="font-semibold">Clasificación del identificador</h3>
            <p className="text-sm text-muted-foreground">{gestion.cuenta.identificador_sin_buzon
              ? 'El identificador no tiene buzón. El titular lo cambia desde Mi perfil y la recuperación es una contraseña temporal.'
              : 'Sin clasificación explícita. El correo conserva la verificación y la recuperación vigentes.'}</p>
            <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={() => {
              const marcar = !gestion.cuenta.identificador_sin_buzon;
              confirmarAccion({
                id: gestion.cuenta.id, nombre: gestion.cuenta.nombre, accion: 'clasificar-identificador', identificador: marcar ? '1' : '0',
                descripcion: marcar
                  ? '¿Quieres clasificar el identificador de ' + gestion.cuenta.nombre + ' como acceso sin buzón? No se enviarán códigos ni enlaces a esa dirección y se cerrarán sus sesiones.'
                  : '¿Quieres retirar la clasificación sin buzón de ' + gestion.cuenta.nombre + '? La verificación y la recuperación por correo vuelven a exigir un buzón real y se cerrarán sus sesiones.',
              });
            }}>{gestion.cuenta.identificador_sin_buzon ? 'Retirar clasificación sin buzón' : 'Clasificar como identificador sin buzón'}</button>
          </section>}
          <section className="space-y-2 rounded-lg border p-3">
            <h3 className="font-semibold">Recuperación por correo</h3>
            {gestion.cuenta.identificador_sin_buzon
              ? <p className="text-sm text-muted-foreground">Esta cuenta no recupera la contraseña por correo. Genera una contraseña temporal.</p>
              : <>
                <p className="text-sm text-muted-foreground">Solicita un enlace al buzón registrado. El titular completa el cambio.</p>
                <button type="button" className={buttonVariants({ variant: 'outline' })}
                  onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'recuperar')}>Recuperar por correo</button>
              </>}
          </section>
        </DialogContent>}
      </Dialog>
      {confirmacion && <ConfirmacionAccion peligro={['suspender', 'revocar-sesiones'].includes(confirmacion.accion)} abierta cambiar={(abierta: boolean) => { if (!abierta) confirmarAccion(undefined); }}
        titulo="Confirmar acción de cuenta" descripcion={confirmacion.descripcion} confirmar={() => {
          const { id, accion, rol, identificador } = confirmacion;
          abrirGestion(undefined);
          void guardar(id, { accion, ...(rol ? { rol } : {}), ...(identificador !== undefined ? { identificador_sin_buzon: identificador } : {}) });
        }} />}
    </section>
  );
}
