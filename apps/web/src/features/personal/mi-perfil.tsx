import type { ComponentType, HTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, ButtonHTMLAttributes } from 'react';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Circle, Home, LockKeyhole, UserRound } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { paneles } from '@/features/acceso/destinos';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Card as CardBase, CardContent as CardContentBase, CardHeader as CardHeaderBase, CardTitle as CardTitleBase } from '@/shared/ui/card';
import { Button as ButtonBase } from '@/shared/ui/button';
import { Input as InputBase } from '@/shared/ui/input';
import { Label as LabelBase } from '@/shared/ui/label';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { ErrorSesion, type Identidad } from '@/features/acceso/cliente-sesion';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import { validarContrasenaNueva } from '@/features/acceso/validar-contrasena';
import { Dialog, DialogContent as ContenidoDialogo, DialogDescription as DescripcionDialogo,
  DialogTitle as TituloDialogo } from '@/shared/ui/dialog';
import { CambiarCorreo, RecuperarDesdePerfil } from './correo-mi-perfil';
import { consultarPerfil, cambiarPersonal, errorPersonal, etiquetasRoles } from './cliente-personal';
const Card = CardBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardHeader = CardHeaderBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardTitle = CardTitleBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardContent = CardContentBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const Input = InputBase as ComponentType<InputHTMLAttributes<HTMLInputElement>>;
const Label = LabelBase as ComponentType<LabelHTMLAttributes<HTMLLabelElement>>;
const Button = ButtonBase as ComponentType<ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'outline' }>;
const estiloPestana = 'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-2 py-2 text-sm font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm';
const DialogContent = ContenidoDialogo as ComponentType<import('@radix-ui/react-dialog').DialogContentProps>;
const DialogTitle = TituloDialogo as ComponentType<HTMLAttributes<HTMLHeadingElement>>;
const DialogDescription = DescripcionDialogo as ComponentType<HTMLAttributes<HTMLParagraphElement>>;
const inicial = { password: '', password_confirmation: '' };
const camposClave = [
  ['password', 'Nueva contraseña', 'new-password'],
  ['password_confirmation', 'Confirmar contraseña', 'new-password'],
] as const;

export default function MiPerfil({ identidad }: { identidad: Identidad }) {
  useEffect(() => { document.getElementById('titulo-mi-perfil')?.focus(); }, []);
  const { comprobar } = useSesion();
  const cliente = useQueryClient();
  const [aviso, setAviso] = useState('');
  const [nombre, setNombre] = useState<string | null>(null);
  const datos = useQuery({ queryKey: ['mi-perfil', identidad.id], queryFn: ({ signal }) => consultarPerfil(signal), retry: false });
  const guardar = useMutation({
    mutationFn: () => cambiarPersonal('/api/mi-perfil', { nombre: nombre ?? datos.data?.nombre }, ['perfil.nombre']),
    onSuccess: async () => {
      setAviso('Tu perfil se guardó correctamente.');
      setNombre(null);
      await cliente.invalidateQueries({ queryKey: ['mi-perfil', identidad.id] });
      comprobar();
    },
  });
  const [pestana, cambiarPestana] = useState('personal');
  const [clave, escribirClave] = useState(inicial);
  const [intentado, marcarIntento] = useState(false);
  const [confirmar, abrirConfirmacion] = useState(false);
  const [actual, escribirActual] = useState('');
  const [avisoClave, setAvisoClave] = useState('');
  const [errorActual, avisarActual] = useState('');
  const [repetida, marcarRepetida] = useState(false);
  const [ocupado, ocupar] = useState(false);
  const enCurso = useRef(false);
  const destinoFoco = useRef('actualizar-contrasena');
  const campoActual = useRef<HTMLInputElement>(null);
  const erroresClave = {
    password: repetida ? 'Elige una contraseña diferente.'
      : clave.password || intentado ? validarContrasenaNueva(clave.password) : undefined,
    password_confirmation: (clave.password_confirmation || intentado) && clave.password_confirmation !== clave.password
      ? 'Las contraseñas deben coincidir.' : undefined,
  };
  const [parametros] = useSearchParams();
  const rol = identidad.roles.find(codigo => codigo === parametros.get('panel'))
    ?? (identidad.roles.length === 1 ? identidad.roles[0] : undefined);
  const panel = rol ? paneles[rol] : null;
  const grupos = [{ id: 'cuenta', destinos: [
    { id: 'panel', label: panel ? 'Volver al panel' : 'Elegir panel', icon: Home, url: panel?.ruta ?? '/' },
    { id: 'perfil', label: 'Mi perfil', icon: UserRound, url: rol ? '/MiPerfil?panel=' + rol : '/MiPerfil' },
  ] }];
  function cambiarClave(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    marcarIntento(true);
    setAvisoClave('');
    if (ocupado || validarContrasenaNueva(clave.password) || clave.password !== clave.password_confirmation || repetida) return;
    destinoFoco.current = 'actualizar-contrasena';
    avisarActual('');
    abrirConfirmacion(true);
  }
  function cerrarConfirmacion(abierta: boolean) {
    if (abierta || enCurso.current) return;
    escribirActual('');
    avisarActual('');
    abrirConfirmacion(false);
  }
  async function aplicarClave(evento: FormEvent<HTMLFormElement>) {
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
      await cambiarPersonal('/api/mi-perfil/contrasena', { ...clave, current_password: actual },
        ['clave.current_password', 'clave.password', 'clave.password_confirmation']);
      escribirClave(inicial);
      abrirConfirmacion(false);
      marcarIntento(false);
      setAvisoClave('Contraseña actualizada correctamente. Tu sesión permanece activa.');
    } catch (error) {
      if (error instanceof ErrorSesion && error.campos.includes('clave.password')) {
        marcarRepetida(true);
        destinoFoco.current = 'perfil-password';
        abrirConfirmacion(false);
      } else if (error instanceof ErrorSesion && error.campos.includes('clave.current_password')) {
        avisarActual('Verifica tu contraseña actual.');
      } else {
        avisarActual('No se pudo actualizar la contraseña. Vuelve a intentarlo.');
      }
    } finally {
      escribirActual('');
      enCurso.current = false;
      ocupar(false);
    }
  }
  const roles = (datos.data?.roles ?? identidad.roles).map(codigo => etiquetasRoles.find(([valor]) => valor === codigo)?.[1] ?? codigo);
  const requisitos = [
    ['Al menos 12 caracteres', Array.from(clave.password).length >= 12],
    ['Longitud y caracteres admitidos', new TextEncoder().encode(clave.password).length <= 72 && !clave.password.includes('\0')],
    ['Confirmación coincidente', clave.password === clave.password_confirmation],
  ] as const;
  return (
    <PanelOperativo grupos={grupos} activo="perfil" rol={panel?.nombre ?? 'Mi perfil'} nombre={identidad.nombre}
      alAbrirPerfil={() => document.getElementById('titulo-mi-perfil')?.focus()}>
      <div className="panel-pagina max-w-5xl space-y-5 [&_input]:min-h-11 [&_button]:min-h-11">
        <EncabezadoOperativo nivel={1} id="titulo-mi-perfil" titulo="Mi perfil" icono={UserRound}
          descripcion="Actualiza tus datos personales y protege el acceso a tu cuenta." />
        {datos.isPending && <p role="status">Cargando tu perfil…</p>}
        {datos.isError && <div role="alert">{errorPersonal(datos.error)} <Button onClick={() => void datos.refetch()}>Reintentar</Button></div>}
        {datos.data && <>
          <section aria-label="Identidad de la cuenta" className="flex items-center gap-4 rounded-xl border bg-card p-4 sm:gap-6 sm:p-6">
            <AvatarIniciales nombre={datos.data.nombre} className="size-16 text-xl sm:size-20 sm:text-2xl" />
            <div className="min-w-0 space-y-1">
              <h2 className="break-words font-heading text-xl font-bold">{datos.data.nombre}</h2>
              <p className="break-words text-sm text-muted-foreground">{datos.data.correo}</p>
              <div className="flex flex-wrap gap-1.5">{roles.map(rol => <EstadoOperativo key={rol} tono="info">{rol}</EstadoOperativo>)}</div>
            </div>
          </section>
          <Tabs.Root value={pestana} onValueChange={valor => {
            cambiarPestana(valor);
            if (valor !== 'seguridad') { escribirClave(inicial); marcarIntento(false); marcarRepetida(false); }
          }}>
            <Tabs.List aria-label="Opciones de Mi perfil" className="mb-4 flex flex-wrap gap-1 rounded-lg bg-muted p-1 sm:w-fit">
              <Tabs.Trigger className={estiloPestana} value="personal"><UserRound aria-hidden="true" className="size-4 shrink-0" /> Información personal</Tabs.Trigger>
              <Tabs.Trigger className={estiloPestana} value="seguridad"><LockKeyhole aria-hidden="true" className="size-4 shrink-0" /> Seguridad de acceso</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="personal" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card><CardHeader><CardTitle>Información personal</CardTitle></CardHeader><CardContent className="space-y-5">
                <form className="space-y-4" onSubmit={evento => { evento.preventDefault(); setAviso(''); guardar.mutate(); }}>
                  <div className="max-w-xl space-y-2"><Label htmlFor="nombre-perfil">Nombre completo</Label>
                    <Input id="nombre-perfil" name="nombre" autoComplete="name" required maxLength={255}
                      value={nombre ?? datos.data.nombre} onChange={evento => setNombre(evento.target.value)}
                      aria-invalid={guardar.isError} aria-describedby={guardar.isError ? 'error-nombre' : undefined} />
                    {guardar.isError && <p id="error-nombre" role="alert" className="text-sm text-destructive">{guardar.error instanceof ErrorSesion && guardar.error.estado === 422 ? 'Ingresa un nombre entre 1 y 255 caracteres.' : errorPersonal(guardar.error)}</p>}
                  </div>
                  <Button disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar cambios'}</Button>
                  {aviso && <p role="status" className="text-sm text-exito">{aviso}</p>}
                </form>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <dl className="min-w-0 text-sm [overflow-wrap:anywhere]">
                    <div><dt className="text-muted-foreground">Correo electrónico</dt><dd className="font-medium">{datos.data.correo}</dd></div>
                    <div className="mt-2"><dt className="text-muted-foreground">Rol</dt><dd className="font-medium">{roles.join(', ')}</dd></div>
                  </dl>
                  <CambiarCorreo correo={datos.data.correo} requiereCorreoActual={datos.data.requiere_correo_actual} />
                </div>
              </CardContent></Card>
            </Tabs.Content>
            <Tabs.Content value="seguridad" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card><CardHeader><CardTitle>Seguridad de acceso</CardTitle></CardHeader><CardContent className="space-y-5">
                <form onSubmit={cambiarClave} className="space-y-5" noValidate>
                  <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(13rem,0.75fr)]">
                    <div className="space-y-4">{camposClave.map(([campo, etiqueta, auto]) => <div key={campo} className="space-y-2">
                      <Label htmlFor={`perfil-${campo}`}>{etiqueta}</Label>
                      <CampoContrasena id={`perfil-${campo}`} name={campo} autoComplete={auto} etiqueta={etiqueta.toLowerCase()} required
                        value={clave[campo]} onChange={evento => {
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
                  <Button id="actualizar-contrasena" disabled={ocupado}>Actualizar contraseña</Button>
                  {avisoClave && <p role="status" className="text-sm text-exito">{avisoClave}</p>}
                </form>
                <Dialog open={confirmar} onOpenChange={cerrarConfirmacion}>
                  <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl"
                    onOpenAutoFocus={evento => { evento.preventDefault(); campoActual.current?.focus(); }}
                    onCloseAutoFocus={evento => {
                      const destino = document.getElementById(destinoFoco.current);
                      if (destino) { evento.preventDefault(); destino.focus(); }
                    }}>
                    <DialogTitle className="pr-8">Confirma tu identidad</DialogTitle>
                    <DialogDescription>Ingresa tu contraseña actual para confirmar el cambio.</DialogDescription>
                    <form className="space-y-4" noValidate onSubmit={aplicarClave}>
                      <div className="space-y-2">
                        <Label htmlFor="perfil-current_password">Contraseña actual</Label>
                        <CampoContrasena ref={campoActual} id="perfil-current_password" name="current_password"
                          autoComplete="current-password" etiqueta="contraseña actual" required disabled={ocupado}
                          value={actual} onChange={evento => { escribirActual(evento.target.value); avisarActual(''); }}
                          aria-invalid={Boolean(errorActual)} aria-describedby={errorActual ? 'error-clave-actual' : undefined} />
                        {errorActual && <p id="error-clave-actual" className="text-sm text-destructive" role="alert">{errorActual}</p>}
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" variant="outline" className="min-h-11"
                          onClick={() => cerrarConfirmacion(false)} disabled={ocupado}>Cancelar</Button>
                        <Button className="min-h-11" disabled={ocupado}>{ocupado ? 'Actualizando…' : 'Confirmar cambio'}</Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
                <div className="border-t pt-4"><RecuperarDesdePerfil correo={datos.data.correo} verificado={datos.data.correo_verificado} /></div>
              </CardContent></Card>
            </Tabs.Content>
          </Tabs.Root>
        </>}
      </div>
    </PanelOperativo>
  );
}
