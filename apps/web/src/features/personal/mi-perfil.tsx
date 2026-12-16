import { toast } from 'sonner';
import type { ComponentType, HTMLAttributes, LabelHTMLAttributes, ButtonHTMLAttributes } from 'react';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Circle, Home, LockKeyhole, UserRound } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { paneles } from '@/features/acceso/destinos';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Card as CardBase, CardContent as CardContentBase, CardHeader as CardHeaderBase, CardTitle as CardTitleBase } from '@/shared/ui/card';
import { Button as ButtonBase } from '@/shared/ui/button';
import { Label as LabelBase } from '@/shared/ui/label';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { cambiarContrasenaPropia, ErrorSesion, mensajeSesion, type Identidad } from '@/features/acceso/cliente-sesion';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import { validarContrasenaNueva } from '@/features/acceso/validar-contrasena';
import { CambiarCorreo, CambiarIdentificador, RecuperarDesdePerfil } from './correo-mi-perfil';
import { consultarPerfil, cambiarPersonal, errorPersonal, etiquetasRoles } from './cliente-personal';
import { BienvenidaRol, rolesConGuia } from '@/shared/components/bienvenida-rol';
import CamposNombre, { type PartesDelNombre } from './campos-nombre';
const Card = CardBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardHeader = CardHeaderBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardTitle = CardTitleBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardContent = CardContentBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const Label = LabelBase as ComponentType<LabelHTMLAttributes<HTMLLabelElement>>;
const Button = ButtonBase as ComponentType<ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'outline' }>;
const estiloPestana = 'flex min-h-11 grow basis-auto items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm';
const inicial = { password: '', password_confirmation: '' };
const camposClave = [
  ['password', 'Nueva contraseña', 'new-password'],
  ['password_confirmation', 'Confirmar contraseña', 'new-password'],
] as const;

export default function MiPerfil({ identidad }: { identidad: Identidad }) {
  useEffect(() => { document.getElementById('titulo-mi-perfil')?.focus(); }, []);
  const { comprobar, actualizarIdentidad } = useSesion();
  const cliente = useQueryClient();
  const [nombre, setNombre] = useState<PartesDelNombre>({});
  const datos = useQuery({ queryKey: ['mi-perfil', identidad.id], queryFn: ({ signal }) => consultarPerfil(signal), retry: false });
  const nombreEditado = { nombres: nombre.nombres ?? datos.data?.nombres ?? '', apellidos: nombre.apellidos ?? datos.data?.apellidos ?? '' };
  const nombreModificado = nombreEditado.nombres !== (datos.data?.nombres ?? '') || nombreEditado.apellidos !== (datos.data?.apellidos ?? '');
  const guardar = useMutation({
    mutationFn: () => cambiarPersonal('/api/mi-perfil', nombreEditado, ['perfil.nombres', 'perfil.apellidos']),
    onSuccess: async () => {
      toast.success('Tu perfil se guardó correctamente.');
      await cliente.invalidateQueries({ queryKey: ['mi-perfil', identidad.id] });
      setNombre({});
      await actualizarIdentidad();
    },
  });
  const [pestana, cambiarPestana] = useState('personal');
  const [clave, escribirClave] = useState(inicial);
  const [intentado, marcarIntento] = useState(false);
  const [actual, escribirActual] = useState('');
  const [errorActual, avisarActual] = useState('');
  const [errorSeguridad, avisarSeguridad] = useState('');
  const [repetida, marcarRepetida] = useState(false);
  const [ocupado, ocupar] = useState(false);
  const [guia, abrirGuia] = useState<string | false>(false);
  const enCurso = useRef(false);
  const campoActual = useRef<HTMLInputElement>(null);
  const erroresClave = {
    password: repetida ? 'Elige una contraseña diferente.'
      : clave.password || intentado ? validarContrasenaNueva(clave.password) : undefined,
    password_confirmation: (clave.password_confirmation || intentado) && clave.password_confirmation !== clave.password
      ? 'Las contraseñas deben coincidir.' : undefined,
  };
  const [parametros] = useSearchParams();
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const rol = identidad.roles.find(codigo => codigo === parametros.get('panel'))
    ?? (identidad.roles.length === 1 ? identidad.roles[0] : undefined);
  const panel = rol ? paneles[rol] : null;
  const grupos = [{ id: 'inicio', destinos: [{ id: 'panel', label: panel ? 'Volver al panel' : 'Elegir panel', icon: Home }] }];
  function volver() {
    const origen = ubicacion.state?.origenPerfil;
    if (panel && typeof origen?.ruta === 'string' && origen.ruta.split('?')[0] === panel.ruta) {
      if (rol === 'finanzas') navegar(-1);
      else navegar(origen.ruta, { state: origen.estado });
    } else {
      navegar(panel?.ruta ?? '/');
    }
  }
  async function confirmarIdentidad(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enCurso.current) return;
    if (!actual) {
      avisarActual('Ingresa tu contraseña actual.');
      campoActual.current?.focus();
      return;
    }
    enCurso.current = true;
    ocupar(true);
    avisarActual('');
    try {
      await cambiarPersonal('/api/mi-perfil/identidad', { current_password: actual }, ['current_password']);
      escribirActual('');
      await cliente.invalidateQueries({ queryKey: ['mi-perfil', identidad.id] });
    } catch (error) {
      avisarActual(error instanceof ErrorSesion && error.estado === 409 ? 'Verifica tu contraseña actual.' : mensajeSesion(error));
    } finally {
      enCurso.current = false;
      ocupar(false);
    }
  }
  async function aplicarClave(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enCurso.current) return;
    marcarIntento(true);
    avisarSeguridad('');
    if (validarContrasenaNueva(clave.password) || clave.password !== clave.password_confirmation || repetida) return;
    enCurso.current = true;
    ocupar(true);
    try {
      await cambiarContrasenaPropia('contrasena', clave);
      escribirClave(inicial);
      marcarIntento(false);
      await actualizarIdentidad();
      toast.success('Contraseña actualizada correctamente.');
    } catch (error) {
      if (error instanceof ErrorSesion && error.campos.includes('clave.password')) {
        marcarRepetida(true);
        document.getElementById('perfil-password')?.focus();
      } else if (error instanceof ErrorSesion && error.campos.includes('clave.current_password')) {
        avisarActual('Verifica tu contraseña actual.');
      } else {
        if (error instanceof ErrorSesion && [401, 403, 419].includes(error.estado)) comprobar();
        avisarSeguridad(error instanceof ErrorSesion && error.estado === 409 && error.aviso ? error.aviso : mensajeSesion(error));
      }
    } finally {
      escribirActual('');
      enCurso.current = false;
      ocupar(false);
    }
  }
  const roles = (datos.data?.roles ?? identidad.roles).map(codigo => etiquetasRoles.find(([valor]) => valor === codigo)?.[1] ?? codigo);
  const persona = nombreHumano(datos.data?.nombre, datos.data?.correo);
  const requisitos = [
    ['Al menos 12 caracteres', Array.from(clave.password).length >= 12],
    ['Longitud y caracteres admitidos', new TextEncoder().encode(clave.password).length <= 72 && !clave.password.includes('\0')],
    ['Confirmación coincidente', clave.password === clave.password_confirmation],
  ] as const;
  return (
    <PanelOperativo grupos={grupos} activo="perfil" rol={panel?.nombre ?? 'Mi perfil'} nombre={identidad.nombre} alSeleccionar={volver}
      alAbrirPerfil={() => document.getElementById('titulo-mi-perfil')?.focus()}>
      <div className="panel-pagina max-w-5xl space-y-5 [&_input]:min-h-11 [&_button]:min-h-11 [&_button]:h-auto [&_button]:whitespace-normal">
        <EncabezadoOperativo nivel={1} id="titulo-mi-perfil" titulo="Mi perfil" icono={UserRound}
          descripcion="Actualiza tus datos personales y protege el acceso a tu cuenta." />
        {datos.isPending && <p role="status">Cargando tu perfil…</p>}
        {datos.isError && <div role="alert">{errorPersonal(datos.error)} <Button onClick={() => void datos.refetch()}>Reintentar</Button></div>}
        {datos.data && <>
          <section aria-label="Identidad de la cuenta" className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4 sm:gap-6 sm:p-6">
            {persona ? <AvatarIniciales nombre={persona} nombres={datos.data.nombres} apellidos={datos.data.apellidos} className="size-16 text-xl sm:size-20 sm:text-2xl" />
              : <span aria-hidden="true" className="panel-avatar size-16 sm:size-20"><UserRound className="size-7" /></span>}
            <div className="min-w-[min(100%,12rem)] flex-1 space-y-1">
              <h2 className="break-words font-heading text-xl font-bold">{persona || 'Mi cuenta'}</h2>
              <p className="break-words text-sm text-muted-foreground">{datos.data.correo}</p>
              <div className="flex flex-wrap gap-1.5">{roles.map(nombreRol => <EstadoOperativo key={nombreRol} tono="info">{nombreRol}</EstadoOperativo>)}</div>
              {(rol ? [rol] : identidad.roles).filter(codigo => rolesConGuia.includes(codigo)).map(codigo =>
                <Button id={'guia-' + codigo} key={codigo} variant="outline" onClick={() => abrirGuia(codigo)}>
                  {(rol ? [rol] : identidad.roles).filter(item => rolesConGuia.includes(item)).length === 1 ? 'Guía de mi rol' : 'Guía de ' + (paneles[codigo]?.nombre ?? codigo)}
                </Button>)}
              {guia && <BienvenidaRol codigo={guia} identidad={identidad} voluntaria restaurar={'guia-' + guia} alCerrar={() => abrirGuia(false)} />}
            </div>
          </section>
          <Tabs.Root value={pestana} onValueChange={valor => {
            cambiarPestana(valor);
            if (valor !== 'seguridad') {
              escribirClave(inicial); escribirActual(''); marcarIntento(false); marcarRepetida(false); avisarActual(''); avisarSeguridad('');
            }
          }}>
            <Tabs.List aria-label="Opciones de Mi perfil" className="mb-4 flex flex-wrap gap-1 rounded-lg bg-muted p-1 sm:w-fit">
              <Tabs.Trigger className={estiloPestana} value="personal"><UserRound aria-hidden="true" className="size-4 shrink-0" /> Información personal</Tabs.Trigger>
              <Tabs.Trigger className={estiloPestana} value="seguridad"><LockKeyhole aria-hidden="true" className="size-4 shrink-0" /> Seguridad de acceso</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="personal" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card><CardHeader><CardTitle>Información personal</CardTitle></CardHeader><CardContent className="space-y-5">
                {datos.data.puede_editar_nombre && <form className="space-y-4" onSubmit={evento => {
                  evento.preventDefault();
                  if (!guardar.isPending && nombreModificado) guardar.mutate();
                }}>
                    {(!datos.data.nombres || !datos.data.apellidos) && <p className="text-sm text-muted-foreground">Completa tus nombres y apellidos para identificarlos por separado.</p>}
                    <CamposNombre id="perfil" nombre={nombreEditado} editar={(campo, valor) => { guardar.reset(); setNombre({ ...nombre, [campo]: valor }); }}
                      errores={guardar.error instanceof ErrorSesion ? guardar.error.campos : []} deshabilitado={guardar.isPending} />
                    {guardar.isError && !(guardar.error instanceof ErrorSesion && guardar.error.campos.length > 0) &&
                      <p role="alert" className="text-sm text-destructive">{errorPersonal(guardar.error)}</p>}
                    <Button disabled={guardar.isPending || !nombreModificado}>{guardar.isPending ? 'Guardando…' : 'Guardar cambios'}</Button>
                </form>}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <dl className="min-w-0 text-sm [overflow-wrap:anywhere]">
                    <div><dt className="text-muted-foreground">{datos.data.identificador_sin_buzon ? 'Identificador de acceso' : 'Correo de acceso'}</dt><dd className="font-medium">{datos.data.correo}</dd></div>
                    <div className="mt-2"><dt className="text-muted-foreground">Rol</dt><dd className="font-medium">{roles.join(', ')}</dd></div>
                  </dl>
                  {datos.data.identificador_sin_buzon
                    ? <CambiarIdentificador correo={datos.data.correo} alActualizar={async () => {
                      toast.success('Identificador actualizado. Esta sesión continúa activa.');
                      await cliente.invalidateQueries({ queryKey: ['mi-perfil', identidad.id] });
                      await actualizarIdentidad();
                    }} />
                    : <CambiarCorreo correo={datos.data.correo} requiereCorreoActual={datos.data.requiere_correo_actual} />}
                </div>
              </CardContent></Card>
            </Tabs.Content>
            <Tabs.Content value="seguridad" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card><CardHeader><CardTitle>Seguridad de acceso</CardTitle></CardHeader><CardContent className="space-y-5">
                {datos.data.prueba_vigente ? <form onSubmit={aplicarClave} className="space-y-5" noValidate>
                  <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(13rem,0.75fr)]">
                    <div className="space-y-4">
                      {camposClave.map(([campo, etiqueta, auto]) => <div key={campo} className="space-y-2">
                      <Label htmlFor={`perfil-${campo}`}>{etiqueta}</Label>
                      <CampoContrasena id={`perfil-${campo}`} name={campo} autoComplete={auto} etiqueta={etiqueta.toLowerCase()} required
                        value={clave[campo]} disabled={ocupado} onChange={evento => {
                          escribirClave({ ...clave, [campo]: evento.target.value });
                          if (campo === 'password') marcarRepetida(false);
                        }}
                        aria-invalid={Boolean(erroresClave[campo])}
                        aria-describedby={['requisitos-clave', erroresClave[campo] && `error-${campo}`].filter(Boolean).join(' ') || undefined} />
                      {erroresClave[campo] && <p id={`error-${campo}`} className="text-sm text-destructive">{erroresClave[campo]}</p>}
                    </div>)}</div>
                    <div id="requisitos-clave" className="self-start rounded-lg bg-muted p-4">
                      <p className="text-sm font-semibold">Requisitos de la nueva contraseña</p>
                      <ul className="mt-2 space-y-2.5 text-sm">{requisitos.map(([texto, valido]) => {
                        const completo = Boolean(clave.password) && valido;
                        const Icono = completo ? Check : Circle;
                        return <li key={texto} className={'flex items-start gap-2 ' + (completo ? 'text-exito' : 'text-muted-foreground')}>
                          <Icono className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{texto} <span className="sr-only">{completo ? 'Cumplido' : 'Pendiente'}</span></span>
                        </li>;
                      })}</ul>
                    </div>
                  </div>
                  {errorSeguridad && <p role="alert" className="text-sm text-destructive">{errorSeguridad}</p>}
                  <Button id="actualizar-contrasena" disabled={ocupado}>{ocupado ? 'Actualizando…' : 'Actualizar contraseña'}</Button>
                </form> : <form onSubmit={confirmarIdentidad} className="space-y-4" noValidate>
                  <p className="text-sm text-muted-foreground">La comprobación del ingreso ya no está vigente. Confirma tu identidad una vez y después solo escribirás la contraseña nueva.</p>
                  <div className="space-y-2">
                    <Label htmlFor="perfil-current_password">Contraseña actual</Label>
                    <CampoContrasena ref={campoActual} id="perfil-current_password" name="current_password"
                      autoComplete="current-password" etiqueta="contraseña actual" required disabled={ocupado}
                      value={actual} onChange={evento => { escribirActual(evento.target.value); avisarActual(''); }}
                      aria-invalid={Boolean(errorActual)} aria-describedby={errorActual ? 'error-clave-actual' : undefined} />
                    {errorActual && <p id="error-clave-actual" className="text-sm text-destructive" role="alert">{errorActual}</p>}
                  </div>
                  <Button disabled={ocupado}>{ocupado ? 'Confirmando…' : 'Confirmar identidad'}</Button>
                </form>}
                <div className="border-t pt-4">{datos.data.identificador_sin_buzon
                  ? <p className="text-sm text-muted-foreground">Esta cuenta no recupera la contraseña por correo. Un administrador puede generar una contraseña temporal.</p>
                  : <RecuperarDesdePerfil correo={datos.data.correo} verificado={datos.data.correo_verificado} />}</div>
              </CardContent></Card>
            </Tabs.Content>
          </Tabs.Root>
        </>}
      </div>
    </PanelOperativo>
  );
}
