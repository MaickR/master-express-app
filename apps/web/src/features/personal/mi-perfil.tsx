import type { ComponentType, HTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, ButtonHTMLAttributes } from 'react';
import { useState, useEffect, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Home, UserRound } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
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
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { CambiarCorreo, RecuperarDesdePerfil } from './correo-mi-perfil';
import { consultarPerfil, cambiarPersonal, errorPersonal, etiquetasRoles } from './cliente-personal';
const Card = CardBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardHeader = CardHeaderBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardTitle = CardTitleBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardContent = CardContentBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const Input = InputBase as ComponentType<InputHTMLAttributes<HTMLInputElement>>;
const Label = LabelBase as ComponentType<LabelHTMLAttributes<HTMLLabelElement>>;
const Button = ButtonBase as ComponentType<ButtonHTMLAttributes<HTMLButtonElement>>;
const inicial = { current_password: '', password: '', password_confirmation: '' };
const camposClave = [
  ['current_password', 'Contraseña actual', 'current-password'],
  ['password', 'Nueva contraseña', 'new-password'],
  ['password_confirmation', 'Confirma la nueva contraseña', 'new-password'],
] as const;

export default function MiPerfil({ identidad }: { identidad: Identidad }) {
  useEffect(() => { document.getElementById('titulo-mi-perfil')?.focus(); }, []);
  const { comprobar, finalizarCambioDeCredencial } = useSesion();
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
  const [clave, escribirClave] = useState(inicial);
  const [intentado, marcarIntento] = useState(false);
  const [confirmar, abrirConfirmacion] = useState(false);
  const [ocupado, ocupar] = useState(false);
  const [errorClave, avisarClave] = useState<unknown>(null);
  const erroresServidor = errorClave instanceof ErrorSesion ? errorClave.campos : [];
  const erroresClave = {
    current_password: erroresServidor.includes('clave.current_password') ? 'Verifica tu contraseña actual.'
      : !clave.current_password && intentado ? 'Ingresa tu contraseña actual.' : undefined,
    password: clave.password || intentado
      ? validarContrasenaNueva(clave.password) || (clave.password === clave.current_password ? 'Elige una contraseña distinta de la actual.' : undefined)
        || (erroresServidor.includes('clave.password') ? 'Revisa la nueva contraseña.' : undefined) : undefined,
    password_confirmation: (clave.password_confirmation || intentado) && clave.password_confirmation !== clave.password
      ? 'La confirmación debe coincidir.' : undefined,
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
    if (!ocupado && clave.current_password && clave.password_confirmation && !Object.values(erroresClave).some(Boolean)) abrirConfirmacion(true);
  }
  async function aplicarClave() {
    ocupar(true);
    avisarClave(null);
    try {
      await cambiarPersonal('/api/mi-perfil/contrasena', clave, camposClave.map(([campo]) => `clave.${campo}`));
      escribirClave(inicial);
      await finalizarCambioDeCredencial('Contraseña actualizada. Ingresa con tu nueva contraseña.');
    } catch (error) {
      avisarClave(error);
    } finally {
      ocupar(false);
    }
  }
  return (
    <PanelOperativo grupos={grupos} activo="perfil" rol={panel?.nombre ?? 'Mi perfil'} nombre={identidad.nombre}
      alAbrirPerfil={() => document.getElementById('titulo-mi-perfil')?.focus()}>
      <div className="panel-pagina space-y-6 [&_input]:min-h-11 [&_button]:min-h-11">
        <div className="portal-encabezado"><h1 id="titulo-mi-perfil" tabIndex={-1}>Mi perfil</h1><p>Administra tus datos y la seguridad de tu cuenta.</p></div>
        {datos.isPending && <p role="status">Cargando tu perfil…</p>}
        {datos.isError && <div role="alert">{errorPersonal(datos.error)} <Button onClick={() => void datos.refetch()}>Reintentar</Button></div>}
        {datos.data && <div className="grid min-w-0 gap-6 xl:grid-cols-2">
          <Card><CardHeader><CardTitle>Información personal</CardTitle></CardHeader><CardContent className="space-y-5">
            <form className="space-y-4" onSubmit={evento => { evento.preventDefault(); setAviso(''); guardar.mutate(); }}>
              <div className="space-y-2"><Label htmlFor="nombre-perfil">Nombre completo</Label>
                <Input id="nombre-perfil" name="nombre" autoComplete="name" required maxLength={255}
                  value={nombre ?? datos.data.nombre} onChange={evento => setNombre(evento.target.value)}
                  aria-invalid={guardar.isError} aria-describedby={guardar.isError ? 'error-nombre' : undefined} />
                {guardar.isError && <p id="error-nombre" role="alert" className="text-sm text-destructive">{guardar.error instanceof ErrorSesion && guardar.error.estado === 422 ? 'Ingresa un nombre entre 1 y 255 caracteres.' : errorPersonal(guardar.error)}</p>}
              </div>
              <Button disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar cambios'}</Button>
              <p role="status" className="text-sm">{aviso}</p>
            </form>
            <dl className="space-y-3 text-sm [overflow-wrap:anywhere]">
              <div><dt className="text-muted-foreground">Correo electrónico</dt><dd>{datos.data.correo}</dd></div>
              {!datos.data.correo_verificado && <div><dt className="text-muted-foreground">Verificación del correo</dt><dd>Pendiente</dd></div>}
              <div><dt className="text-muted-foreground">Roles asignados</dt>
                <dd>{datos.data.roles.map(rol => etiquetasRoles.find(([codigo]) => codigo === rol)?.[1] ?? rol).join(', ')}</dd></div>
            </dl>
            <CambiarCorreo correo={datos.data.correo} requiereCorreoActual={datos.data.requiere_correo_actual} />
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Seguridad de acceso</CardTitle></CardHeader><CardContent className="space-y-5">
            <p className="text-sm text-muted-foreground">Usa al menos 12 caracteres. Puedes usar una frase fácil de recordar.</p>
            <form onSubmit={cambiarClave} className="space-y-4" noValidate>
              {camposClave.map(([campo, etiqueta, auto]) => <div key={campo} className="space-y-2">
                <Label htmlFor={`perfil-${campo}`}>{etiqueta}</Label>
                <CampoContrasena id={`perfil-${campo}`} name={campo} autoComplete={auto} etiqueta={etiqueta.toLowerCase()} required
                  value={clave[campo]} onChange={evento => { escribirClave({ ...clave, [campo]: evento.target.value }); avisarClave(null); }}
                  aria-invalid={Boolean(erroresClave[campo])}
                  aria-describedby={erroresClave[campo] ? `error-${campo}` : undefined} />
                {erroresClave[campo] && <p id={`error-${campo}`} className="text-sm text-destructive">{erroresClave[campo]}</p>}
              </div>)}
              {errorClave != null && !erroresServidor.length && <p role="alert" className="text-sm text-destructive">No se pudo cambiar la contraseña. Vuelve a intentarlo.</p>}
              <Button disabled={ocupado}>{ocupado ? 'Cambiando…' : 'Cambiar contraseña'}</Button>
            </form>
            <ConfirmacionAccion abierta={confirmar} cambiar={abrirConfirmacion} titulo="¿Cambiar tu contraseña?"
              descripcion="Por seguridad, tendrás que volver a iniciar sesión." accion="Cambiar contraseña" confirmar={() => void aplicarClave()} />
            <RecuperarDesdePerfil correo={datos.data.correo} verificado={datos.data.correo_verificado} />
          </CardContent></Card>
        </div>}
      </div>
    </PanelOperativo>
  );
}
