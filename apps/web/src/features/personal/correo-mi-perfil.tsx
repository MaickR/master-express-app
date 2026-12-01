import { useState, type ComponentType, type ComponentProps, type FormEvent } from 'react';
import { Button as ButtonBase } from '@/shared/ui/button';
import { Dialog, DialogContent as ContenidoBase, DialogDescription as DescripcionBase, DialogHeader as EncabezadoBase,
  DialogTitle as TituloBase, DialogTrigger } from '@/shared/ui/dialog';
import { Input as InputBase } from '@/shared/ui/input';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { cambiarPersonal, errorPersonal } from './cliente-personal';

const Button = ButtonBase as ComponentType<ComponentProps<'button'>>;
const Input = InputBase as ComponentType<ComponentProps<'input'>>;
const DialogContent = ContenidoBase as ComponentType<ComponentProps<'div'>>;
const DialogHeader = EncabezadoBase as ComponentType<ComponentProps<'div'>>;
const DialogTitle = TituloBase as ComponentType<ComponentProps<'h2'>>;
const DialogDescription = DescripcionBase as ComponentType<ComponentProps<'p'>>;

export function CambiarCorreo({ correo }: { correo: string }) {
  const { finalizarCambioDeCredencial } = useSesion();
  const [abierto, abrir] = useState(false);
  const [pendiente, esperar] = useState(false);
  const [destino, elegir] = useState('');
  const [error, avisar] = useState('');
  function cambiarVentana(siguiente: boolean) {
    if (pendiente) return;
    elegir('');
    avisar('');
    abrir(siguiente);
  }
  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (pendiente) return;
    const formulario = evento.currentTarget;
    const campos = new FormData(formulario);
    const email = destino || String(campos.get('email') ?? '').trim();
    const ruta = destino ? '/confirmacion' : '/codigo';
    const datos = destino ? { email, codigo: campos.get('codigo') } : { email, current_password: campos.get('current_password') };
    esperar(true);
    avisar('');
    try {
      await cambiarPersonal('/api/mi-perfil/correo' + ruta, datos, ['email', 'current_password', 'codigo']);
      formulario.reset();
      if (destino) await finalizarCambioDeCredencial('Correo actualizado. Ingresa con tu nuevo correo.');
      else elegir(email);
    } catch (fallo) {
      if (fallo instanceof ErrorSesion && fallo.estado === 422) {
        avisar(fallo.campos.includes('current_password') ? 'Verifica tu contraseña actual.'
          : fallo.campos.includes('codigo') ? 'El código es incorrecto o venció.'
            : 'Revisa el correo. Debe ser válido y estar disponible.');
      } else if (fallo instanceof ErrorSesion && fallo.estado === 503) {
        avisar('El correo de verificación no está disponible para esa dirección en este entorno.');
      } else {
        avisar(errorPersonal(fallo));
      }
    } finally {
      esperar(false);
    }
  }
  return <Dialog open={abierto} onOpenChange={cambiarVentana}>
    <DialogTrigger asChild><Button type="button" className="min-h-11 underline">Cambiar correo</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Cambiar correo electrónico</DialogTitle>
        <DialogDescription>{destino ? `Revisa ${destino} e ingresa el código. Tendrás que iniciar sesión de nuevo.`
          : 'Tu correo actual seguirá vigente hasta que confirmes el nuevo.'}</DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} className="space-y-4" key={destino ? 'confirmar' : 'solicitar'}>
        {destino ? <label className="block space-y-2"><span>Código de verificación</span>
          <Input name="codigo" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" autoFocus />
        </label> : <>
          <label className="block space-y-2"><span>Nuevo correo</span>
            <Input name="email" type="email" autoComplete="email" maxLength={254} required defaultValue={correo} />
          </label>
          <label className="block space-y-2" htmlFor="correo-clave-actual"><span>Contraseña actual</span>
            <CampoContrasena id="correo-clave-actual" name="current_password" required autoComplete="current-password" etiqueta="contraseña actual" />
          </label>
        </>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pendiente}>{destino ? 'Confirmar correo' : 'Solicitar código'}</Button>
          {destino && <Button type="button" disabled={pendiente} onClick={() => { elegir(''); avisar(''); }}>Cambiar dirección o pedir otro código</Button>}
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

export function RecuperarDesdePerfil({ correo, verificado }: { correo: string; verificado: boolean }) {
  const [estado, cambiar] = useState<'listo' | 'enviando' | 'recibido' | 'error'>('listo');
  async function solicitar() {
    cambiar('enviando');
    try {
      await cambiarPersonal('/forgot-password', { email: correo });
      cambiar('recibido');
    } catch {
      cambiar('error');
    }
  }
  return <Dialog onOpenChange={abierto => { if (!abierto && estado !== 'enviando') cambiar('listo'); }}>
    <DialogTrigger asChild><Button type="button" className="min-h-11 underline">Recuperar mi contraseña</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader><DialogTitle>Recuperar contraseña</DialogTitle>
        <DialogDescription>{verificado ? 'Puedes solicitar un enlace temporal al correo registrado.'
          : 'Verifica un correo al que tengas acceso desde Información personal. Si desconoces tu contraseña actual, solicita ayuda al responsable de cuentas.'}</DialogDescription>
      </DialogHeader>
      {verificado && estado !== 'recibido' && <Button type="button" disabled={estado === 'enviando'} onClick={() => void solicitar()}>Solicitar enlace</Button>}
      {estado === 'recibido' && <p role="status">Recibimos tu solicitud. Si el correo está habilitado para recuperar el acceso, recibirás un enlace.</p>}
      {estado === 'error' && <p role="alert">No pudimos recibir la solicitud. Vuelve a intentarlo.</p>}
    </DialogContent>
  </Dialog>;
}
