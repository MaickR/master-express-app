import { useState, type ComponentType, type ComponentProps, type FormEvent } from 'react';
import { Pencil } from 'lucide-react';
import { Button as ButtonBase } from '@/shared/ui/button';
import { Dialog, DialogContent as ContenidoBase, DialogDescription as DescripcionBase, DialogHeader as EncabezadoBase,
  DialogTitle as TituloBase, DialogTrigger } from '@/shared/ui/dialog';
import { Input as InputBase } from '@/shared/ui/input';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { cambiarPersonal, errorPersonal } from './cliente-personal';

const Button = ButtonBase as ComponentType<ComponentProps<'button'> & { variant?: 'outline' }>;
const Input = InputBase as ComponentType<ComponentProps<'input'>>;
const DialogContent = ContenidoBase as ComponentType<ComponentProps<'div'>>;
const DialogHeader = EncabezadoBase as ComponentType<ComponentProps<'div'>>;
const DialogTitle = TituloBase as ComponentType<ComponentProps<'h2'>>;
const DialogDescription = DescripcionBase as ComponentType<ComponentProps<'p'>>;

export function CambiarCorreo({ correo, requiereCorreoActual }: { correo: string; requiereCorreoActual: boolean }) {
  const { finalizarCambioDeCredencial } = useSesion();
  const [abierto, abrir] = useState(false);
  const [pendiente, esperar] = useState(false);
  const [destino, elegir] = useState('');
  const [error, avisar] = useState('');
  const [aviso, informar] = useState('');
  function cambiarVentana(siguiente: boolean) {
    if (pendiente) return;
    elegir('');
    avisar('');
    informar('');
    abrir(siguiente);
  }
  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (pendiente) return;
    const formulario = evento.currentTarget;
    const campos = new FormData(formulario);
    const email = destino || String(campos.get('email') ?? '').trim();
    const solicitaActual = !destino && (evento.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'codigo-actual';
    const ruta = destino ? '/confirmacion' : solicitaActual ? '/codigo-actual' : '/codigo';
    const datos = destino ? { email, codigo: campos.get('codigo') } : {
      email, current_password: campos.get('current_password'),
      ...(!solicitaActual && requiereCorreoActual && { codigo_actual: campos.get('codigo_actual') }),
    };
    esperar(true);
    avisar('');
    informar('');
    try {
      await cambiarPersonal('/api/mi-perfil/correo' + ruta, datos, ['email', 'current_password', 'codigo', 'codigo_actual']);
      if (solicitaActual) {
        informar('Código solicitado al correo actual. Escríbelo para verificar el nuevo buzón.');
        formulario.querySelector<HTMLInputElement>('[name="codigo_actual"]')?.focus();
      } else {
        formulario.reset();
        if (destino) await finalizarCambioDeCredencial('Correo actualizado. Ingresa con tu nuevo correo.');
        else elegir(email);
      }
    } catch (fallo) {
      if (fallo instanceof ErrorSesion && fallo.estado === 422) {
        avisar(fallo.campos.includes('current_password') ? 'Verifica tu contraseña actual.'
          : fallo.campos.includes('codigo_actual') ? 'Verifica el código del correo actual. Debe corresponder al nuevo correo indicado.'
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
    <DialogTrigger asChild><Button type="button" variant="outline" className="min-h-11"><Pencil aria-hidden="true" /> Cambiar correo</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Cambiar correo electrónico</DialogTitle>
        <DialogDescription>{destino ? `Revisa ${destino} e ingresa el código. Tendrás que iniciar sesión de nuevo.`
          : 'Tu correo actual seguirá vigente hasta que confirmes el nuevo.'}</DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} className="space-y-4" key={destino ? 'confirmar' : 'solicitar'}>
        {destino ? <label className="block space-y-2"><span>Código de verificación</span>
          <Input name="codigo" placeholder="Ejemplo: 123456" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" autoFocus />
        </label> : <>
          <label className="block space-y-2"><span>Nuevo correo</span>
            <Input name="email" placeholder="Ejemplo: nombre@correo.com" type="email" autoComplete="email" maxLength={254} required defaultValue={correo} />
          </label>
          <label className="block space-y-2" htmlFor="correo-clave-actual"><span>Contraseña actual</span>
            <CampoContrasena id="correo-clave-actual" name="current_password" required autoComplete="current-password" etiqueta="contraseña actual" />
          </label>
          {requiereCorreoActual && <label className="block space-y-2"><span>Código del correo actual</span>
            <Input name="codigo_actual" placeholder="Ejemplo: 123456" inputMode="numeric" maxLength={6} autoComplete="one-time-code" aria-describedby="instruccion-codigo-actual" />
            <span id="instruccion-codigo-actual" className="block text-sm text-muted-foreground">Usa el código solicitado por el administrador para esta dirección o pide uno al correo actual.</span>
          </label>}
        </>}
        {aviso && <p role="status" className="text-sm">{aviso}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pendiente}>{destino ? 'Confirmar correo' : requiereCorreoActual ? 'Verificar y enviar nuevo código' : 'Solicitar código'}</Button>
          {!destino && requiereCorreoActual && <Button type="submit" value="codigo-actual" disabled={pendiente}>Pedir código al correo actual</Button>}
          {destino && <Button type="button" disabled={pendiente} onClick={() => { elegir(''); avisar(''); }}>Cambiar dirección o pedir otro código</Button>}
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

export function CambiarIdentificador({ correo, alActualizar }: { correo: string; alActualizar: () => Promise<void> }) {
  const [abierto, abrir] = useState(false);
  const [pendiente, esperar] = useState(false);
  const [error, avisar] = useState('');
  function cambiarVentana(siguiente: boolean) {
    if (pendiente) return;
    avisar('');
    abrir(siguiente);
  }
  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (pendiente) return;
    const campos = new FormData(evento.currentTarget);
    esperar(true);
    avisar('');
    try {
      await cambiarPersonal('/api/mi-perfil/identificador', {
        email: String(campos.get('email') ?? '').trim(),
        current_password: campos.get('current_password'),
      }, ['email', 'current_password', 'identificador_sin_buzon']);
      await alActualizar();
      abrir(false);
    } catch (fallo) {
      if (fallo instanceof ErrorSesion && fallo.estado === 422) {
        avisar(fallo.campos.includes('identificador_sin_buzon')
          ? 'No puedes cambiar la clasificación de tu cuenta.'
          : 'Revisa el identificador. Debe ser válido y estar disponible.');
      } else if (fallo instanceof ErrorSesion && fallo.estado === 409 && fallo.aviso) {
        avisar(fallo.aviso);
      } else {
        avisar(errorPersonal(fallo));
      }
    } finally {
      esperar(false);
    }
  }
  return <Dialog open={abierto} onOpenChange={cambiarVentana}>
    <DialogTrigger asChild><Button type="button" variant="outline" className="min-h-11"><Pencil aria-hidden="true" /> Cambiar identificador</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Cambiar identificador de acceso</DialogTitle>
        <DialogDescription>Esta dirección identifica la cuenta y no tiene buzón. No enviaremos un código. La sesión actual continúa y las demás se cierran.</DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} className="space-y-4">
        <label className="block space-y-2"><span>Nuevo identificador</span>
          <Input name="email" placeholder="Ejemplo: nombre@correo.com" type="email" autoComplete="username" maxLength={254} required defaultValue={correo} />
        </label>
        <label className="block space-y-2" htmlFor="identificador-clave-actual"><span>Contraseña actual</span>
          <CampoContrasena id="identificador-clave-actual" name="current_password" required autoComplete="current-password" etiqueta="contraseña actual" />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pendiente}>{pendiente ? 'Actualizando…' : 'Actualizar identificador'}</Button>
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
    <DialogTrigger asChild><Button type="button" variant="outline" className="min-h-11">Recuperar mi contraseña</Button></DialogTrigger>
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
