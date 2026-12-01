import type { ComponentProps, ComponentType, HTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes } from 'react';
import { useState, useRef, type FormEvent } from 'react';
import { History, Pencil, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
const ConfirmacionAccion = ConfirmacionAccionBase as ComponentType<Omit<ComponentProps<typeof ConfirmacionAccionBase>, 'accion'> & { accion?: string }>;
type Cuenta = Awaited<ReturnType<typeof consultarCuentas>>['data'][number];
const RegistroActividad = RegistroActividadBase as ComponentType<{ actorId: number; cuenta?: Cuenta }>;
const Input = InputBase as ComponentType<InputHTMLAttributes<HTMLInputElement>>;
const Label = LabelBase as ComponentType<LabelHTMLAttributes<HTMLLabelElement>>;
const DialogContent = ContenidoDialogo as ComponentType<import('@radix-ui/react-dialog').DialogContentProps>;
const DialogHeader = EncabezadoDialogo as ComponentType<HTMLAttributes<HTMLDivElement>>;
const DialogTitle = TituloDialogo as ComponentType<HTMLAttributes<HTMLHeadingElement>>;
const DialogDescription = DescripcionDialogo as ComponentType<HTMLAttributes<HTMLParagraphElement>>;


const mensajes: Record<string, string> = {
  suspender: 'Cuenta suspendida y sesiones revocadas.',
  reactivar: 'Cuenta reactivada.',
  'revocar-sesiones': 'Sesiones revocadas.',
  recuperar: 'Solicitud de recuperación recibida.',
  editar: 'Nombre actualizado.',
  'cambiar-rol': 'Rol actualizado y sesiones revocadas.',
  'solicitar-cambio-correo': 'Código solicitado al correo vigente. El titular completa el cambio en Mi perfil.',
  'restablecer-clave': 'Contraseña temporal generada y sesiones revocadas.',
};
const estiloCampo = 'min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground';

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
  const [formulario, setFormulario] = useState<{ cuenta: Cuenta; campo: 'nombre' | 'correo' } | 'crear'>();
  const [temporal, setTemporal] = useState('');
  const [manual, setManual] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [confirmacion, confirmarAccion] = useState<{ id: number; nombre: string; accion: string; descripcion: string; rol?: string }>();
  const [error, setError] = useState<unknown>();
  const [filtros, setFiltros] = useState<Parameters<typeof consultarCuentas>[2]>({});
  const [actividad, verActividad] = useState<Cuenta | true>();
  const [gestion, abrirGestion] = useState<{ cuenta: Cuenta; vista: 'editar' | 'acceso' }>();
  const [pagina, establecerPagina] = useState(1);
  const { formulario: filtroAutomatico, modificado, rangoInvalido } = useFiltrosAutomaticos((nuevos: Parameters<typeof consultarCuentas>[2]) => {
    setFiltros(nuevos);
    establecerPagina(1);
  });
  const [aviso, establecerAviso] = useState('');
  const cliente = useQueryClient();
  const { comprobar } = useSesion();
  const clave = ['cuentas-internas', actorId];
  const cuentas = useQuery({
    queryKey: [...clave, pagina, filtros],
    queryFn: ({ signal }) => consultarCuentas(pagina, signal, filtros),
    retry: false,
    enabled: !rangoInvalido,
  });
  async function guardar(id: number | null, datos: Record<string, string>) {
    if (ocupado) return;
    setOcupado(true);
    setError(undefined);
    establecerAviso('');
    try {
      const ruta = '/api/administracion/cuentas' + (id === null ? '' : '/' + id);
      const respuesta = await cambiarPersonal(ruta, datos, ['cuenta.nombre', 'cuenta.correo', 'cuenta.rol', 'cuenta.password', 'operacion.nombre', 'operacion.rol', 'operacion.correo']);
      if (respuesta.status !== 204) {
        const resultado = await respuesta.json() as { data: { password_temporal?: string } };
        setTemporal(resultado.data.password_temporal ?? '');
      }
      setFormulario(undefined);
      establecerAviso(id === null ? 'Cuenta creada. El titular debe cambiar la contraseña temporal al ingresar.' : mensajes[datos.accion]);
      if (id === actorId && ['suspender', 'revocar-sesiones', 'cambiar-rol'].includes(datos.accion)) comprobar();
      await Promise.all([
        cliente.invalidateQueries({ queryKey: clave }),
        cliente.invalidateQueries({ queryKey: ['registro-actividad'] }),
      ]);
    } catch (problema) {
      setError(problema);
    } finally {
      setOcupado(false);
    }
  }
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = leerFormulario(evento.currentTarget);
    if (formulario === 'crear') {
      if (!manual) delete datos.password;
      void guardar(null, datos);
    } else if (formulario) {
      const { cuenta, campo } = formulario;
      void guardar(cuenta.id, campo === 'correo' ? { accion: 'solicitar-cambio-correo', correo: datos.correo }
        : { accion: 'editar', nombre: datos.nombre });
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
    };
    confirmarAccion({ id, nombre, accion, descripcion: '¿Quieres ' + confirmaciones[accion] + ' de ' + nombre + '?', rol });
  }

  const erroresCampo = error instanceof ErrorSesion ? error.campos : [];
  const cambiaCorreo = formulario && formulario !== 'crear' && formulario.campo === 'correo';
  const altaDisponible = cuentas.data?.alta_disponible !== false;
  return (
    <section aria-label="Gestión de cuentas internas" className="space-y-4 [&_button]:min-h-11">
      <div className="portal-encabezado"><h1 tabIndex={-1}>Cuentas internas</h1><p>Administra las cuentas y el acceso del personal.</p></div>
      <div className="flex flex-wrap gap-2">
        <button ref={crearBoton} type="button" disabled={!altaDisponible} className={buttonVariants()} onClick={() => { retornoFoco.current = crearBoton.current; setError(undefined); setManual(false); setFormulario('crear'); }}>Crear cuenta interna</button>
        <button type="button" className={buttonVariants({ variant: 'outline' })} aria-haspopup="dialog" onClick={evento => { retornoFoco.current = evento.currentTarget; verActividad(true); }}>Registro de actividad</button>
      </div>
      {!altaDisponible && <p role="status" className="text-sm text-muted-foreground">El alta con contraseña temporal todavía no está disponible.</p>}
      <Dialog open={Boolean(formulario)} onOpenChange={abierta => { if (!abierta && !ocupado) setFormulario(undefined); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto" onCloseAutoFocus={evento => {
          evento.preventDefault();
          if (!document.querySelector('output')) retornoFoco.current?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>{formulario === 'crear' ? 'Crear cuenta interna' : cambiaCorreo ? 'Solicitar cambio de correo' : 'Editar nombre'}</DialogTitle>
            <DialogDescription>{formulario === 'crear' ? 'Usa el correo del titular. Podrá iniciar sesión con la contraseña temporal.' : cambiaCorreo
              ? 'Enviaremos un código al correo vigente. Informa al titular de la nueva dirección. El titular ingresará el código en Mi perfil y verificará el nuevo buzón.'
              : 'El cambio se aplica al nombre que aparece en el panel.'}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4 [&_input]:min-h-11" onSubmit={enviar}>
            {!cambiaCorreo && <div className="space-y-1">
              <Label htmlFor="crear-nombre">Nombre completo</Label>
              <Input id="crear-nombre" name="nombre" required maxLength={255} defaultValue={formulario && formulario !== 'crear' ? formulario.cuenta.nombre : ''} />
              {erroresCampo.some(campo => campo.endsWith('.nombre')) && <p role="alert" className="text-sm text-destructive">Ingresa un nombre válido.</p>}
            </div>}
            {cambiaCorreo && <div className="space-y-1">
              <p className="break-all text-sm text-muted-foreground">Correo vigente · {formulario.cuenta.correo}</p>
              <Label htmlFor="cuenta-correo-nuevo">Nuevo correo electrónico</Label>
              <Input id="cuenta-correo-nuevo" name="correo" type="email" maxLength={254} required
                aria-invalid={erroresCampo.includes('operacion.correo')} aria-describedby={erroresCampo.includes('operacion.correo') ? 'invalidar-correo' : undefined} />
              {erroresCampo.includes('operacion.correo') && <p id="invalidar-correo" role="alert" className="text-sm text-destructive">Usa un correo válido, disponible y sin identificadores reservados.</p>}
            </div>}
            {formulario === 'crear' && <>
              <div className="space-y-1">
                <Label htmlFor="crear-correo">Correo electrónico</Label>
                <Input id="crear-correo" name="correo" type="email" required maxLength={255} aria-invalid={erroresCampo.includes('cuenta.correo')} aria-describedby={erroresCampo.includes('cuenta.correo') ? 'crear-correo-error' : undefined} />
                {erroresCampo.includes('cuenta.correo') && <p id="crear-correo-error" role="alert" className="text-sm text-destructive">Usa un correo válido, disponible y sin identificadores reservados.</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="crear-rol">Rol</Label>
                <select id="crear-rol" name="rol" className={estiloCampo} defaultValue="colaborador">
                  {rolesPersonal.map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
                </select>
              </div>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={manual} onChange={evento => setManual(evento.target.checked)} /> Establecer la contraseña temporal manualmente</label>
              {manual && <div className="space-y-1">
                <Label htmlFor="crear-password">Contraseña temporal</Label>
                <CampoContrasena id="crear-password" name="password" etiqueta="contraseña temporal" autoComplete="new-password" required minLength={12} aria-describedby="crear-password-ayuda" />
                <p id="crear-password-ayuda" className="text-sm text-muted-foreground">Usa al menos 12 caracteres.</p>
              </div>}
              {!manual && <p className="text-sm text-muted-foreground">La contraseña se genera al crear la cuenta.</p>}
            </>}
            {Boolean(error) && !erroresCampo.includes('operacion.correo') && <p role="alert" className="text-sm text-destructive">{erroresCampo.includes('cuenta.password') ? 'Revisa los requisitos de la contraseña temporal.' : mensajeError(error)}</p>}
            <button className={buttonVariants()} disabled={ocupado}>{ocupado ? 'Guardando…' : formulario === 'crear' ? 'Crear cuenta' : cambiaCorreo ? 'Solicitar verificación' : 'Guardar nombre'}</button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(temporal)} onOpenChange={abierta => { if (!abierta) setTemporal(''); }}>
        <DialogContent className="w-[calc(100%-2rem)]" onCloseAutoFocus={evento => { evento.preventDefault(); crearBoton.current?.focus(); }}>
          <DialogHeader><DialogTitle>Contraseña temporal</DialogTitle><DialogDescription>Compártela con el titular por un canal privado. Se muestra una sola vez.</DialogDescription></DialogHeader>
          <output className="block break-all rounded-md border bg-muted p-3 font-mono text-foreground">{temporal}</output>
          <button type="button" className={buttonVariants()} onClick={() => setTemporal('')}>Listo</button>
        </DialogContent>
      </Dialog>
      <form className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="Filtrar cuentas internas" {...filtroAutomatico}>
        <label className="space-y-1 text-sm font-medium">Buscar por nombre o correo
          <Input className="min-h-11" name="q" type="search" maxLength={255} />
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
          <Input className="min-h-11 min-w-0" type="date" name={campo} aria-invalid={rangoInvalido} />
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
      <p role="status">{aviso || (ocupado ? 'Aplicando el cambio…' : '')}</p>
      {!rangoInvalido && !cuentas.isError && cuentas.data && (
        <>
          {cuentas.data.total !== undefined && <p className="text-sm text-muted-foreground">{cuentas.data.total} cuentas</p>}
          {!cuentas.isFetching && cuentas.data.data.length === 0 && <p>No hay cuentas en esta página.</p>}
          <ul className="space-y-3">
            {cuentas.data.data.map(cuenta => (
              <li key={cuenta.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
                <div className="min-w-0">
                  <p className="font-medium">{cuenta.nombre}{cuenta.id === actorId && ' (tu cuenta)'}</p>
                  <p className="break-all text-sm text-muted-foreground">{cuenta.correo}</p>
                  <div className="my-1 flex flex-wrap gap-1 text-xs font-medium">
                    <span className={'rounded-full px-2 py-1 ' + (cuenta.activa ? 'bg-exito-suave text-exito' : 'bg-aviso-suave text-aviso')}>{cuenta.activa ? 'Activa' : 'Suspendida'}</span>
                    {cuenta.roles.map(rol => <span className="rounded-full bg-muted px-2 py-1 text-foreground" key={rol}>{rolesPersonal.find(([codigo]) => codigo === rol)?.[1] ?? rol}</span>)}
                    {cuenta.principal && <span className="rounded-full bg-muted px-2 py-1 text-foreground">Principal protegida</span>}
                  </div>
                  <p className="text-sm text-muted-foreground">{cuenta.acceso_disponible ? 'Acceso disponible' : 'Acceso no disponible'}{cuenta.cambio_clave_pendiente && ' · Cambio de contraseña pendiente'}{cuenta.creada_en && ' · Alta ' + fechaColombiana(cuenta.alta_en ?? cuenta.creada_en)}</p>
                </div>
                <div className="flex max-w-full flex-wrap gap-2">
                  {(!cuenta.principal || cuenta.id === actorId) && cuenta.roles.every(rol => rolesPersonal.some(([codigo]) => codigo === rol)) && ([
                    ['editar', 'Editar cuenta', Pencil], ['acceso', 'Administrar acceso', Shield],
                  ] as const).map(([vista, etiqueta, Icono]) => <button key={vista} type="button"
                    className={buttonVariants({ variant: 'outline' })} disabled={ocupado} aria-haspopup="dialog" aria-label={etiqueta + ' · ' + cuenta.nombre}
                    onClick={evento => { retornoFoco.current = evento.currentTarget; abrirGestion({ vista, cuenta }); }}>
                    <Icono size={16} aria-hidden="true" /> {etiqueta}
                  </button>)}
                  <button type="button" className={buttonVariants({ variant: 'ghost' })} aria-haspopup="dialog" aria-label={'Registro de actividad de ' + cuenta.nombre}
                    onClick={evento => { retornoFoco.current = evento.currentTarget; verActividad(cuenta); }}>
                    <History size={16} aria-hidden="true" /> Registro de actividad</button>
                </div>
              </li>
            ))}
          </ul>
          {(pagina > 1 || cuentas.data.hayMas) && (
            <nav aria-label="Páginas de cuentas" className="flex flex-wrap items-center gap-3">
              <button type="button" className={buttonVariants({ variant: 'outline' })}
                disabled={pagina === 1 || ocupado}
                onClick={() => establecerPagina(pagina - 1)}>Anterior</button>
              <span>Página {pagina}</span>
              <button type="button" className={buttonVariants({ variant: 'outline' })}
                disabled={!cuentas.data.hayMas || ocupado}
                onClick={() => establecerPagina(pagina + 1)}>Siguiente</button>
            </nav>
          )}
        </>
      )}
      <Dialog open={Boolean(gestion)} onOpenChange={abierta => { if (!abierta) abrirGestion(undefined); }}>
        {gestion && <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto rounded-lg" onCloseAutoFocus={evento => {
          evento.preventDefault(); retornoFoco.current?.focus();
        }}>
          <DialogHeader className="pr-7">
            <DialogTitle>{gestion.vista === 'editar' ? 'Editar cuenta' : 'Administrar acceso'}</DialogTitle>
            <DialogDescription>{gestion.cuenta.nombre}</DialogDescription>
          </DialogHeader>
          <p className="break-words text-sm">{gestion.cuenta.correo}</p>
          <div className="flex flex-wrap gap-2">
            {gestion.vista === 'editar' && <>
              {!gestion.cuenta.principal && <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={() => {
                abrirGestion(undefined); setError(undefined); setFormulario({ cuenta: gestion.cuenta, campo: 'nombre' });
              }}>Editar nombre</button>}
              {!gestion.cuenta.principal && gestion.cuenta.id !== actorId && gestion.cuenta.acceso_disponible && !gestion.cuenta.cambio_clave_pendiente &&
                <button type="button" className={buttonVariants({ variant: 'outline' })} onClick={() => {
                  abrirGestion(undefined); setError(undefined); setFormulario({ cuenta: gestion.cuenta, campo: 'correo' });
                }}>Solicitar cambio de correo</button>}
              {gestion.cuenta.id === actorId && <Link className={buttonVariants({ variant: 'outline' })} to="/MiPerfil?panel=administrador">Editar mi perfil</Link>}
            </>}
            {gestion.vista === 'acceso' && <>
              {altaDisponible && !gestion.cuenta.principal && gestion.cuenta.id !== actorId &&
                <button type="button" className={buttonVariants({ variant: 'outline' })}
                  onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'restablecer-clave')}>Generar nueva temporal</button>}
              <button type="button" className={buttonVariants({ variant: 'outline' })}
                onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'recuperar')}>Recuperar por correo</button>
              {!gestion.cuenta.principal && <button type="button" className={buttonVariants({ variant: 'outline' })}
                onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, gestion.cuenta.activa ? 'suspender' : 'reactivar')}>
                {gestion.cuenta.activa ? 'Suspender' : 'Reactivar'}
              </button>}
              {gestion.cuenta.activa && <button type="button" className={buttonVariants({ variant: 'outline' })}
                onClick={() => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'revocar-sesiones')}>Revocar sesiones</button>}
            </>}
          </div>
          {gestion.vista === 'acceso' && !gestion.cuenta.principal && <label className="space-y-1 text-sm font-medium">Rol
            <select className={estiloCampo} value="" onChange={evento => ejecutar(gestion.cuenta.id, gestion.cuenta.nombre, 'cambiar-rol', evento.target.value)}>
              <option value="">Reemplazar rol actual</option>
              {rolesPersonal.filter(([codigo]) => gestion.cuenta.roles.length !== 1 || !gestion.cuenta.roles.includes(codigo))
                .map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
            </select>
          </label>}
        </DialogContent>}
      </Dialog>
      {confirmacion && <ConfirmacionAccion abierta cambiar={(abierta: boolean) => { if (!abierta) confirmarAccion(undefined); }}
        titulo="Confirmar acción de cuenta" descripcion={confirmacion.descripcion} confirmar={() => {
          const { id, accion, rol } = confirmacion;
          abrirGestion(undefined);
          void guardar(id, { accion, ...(rol ? { rol } : {}) });
        }} />}
    </section>
  );
}
