import { useState, type FormEvent } from 'react';
import Button from './BotonAcceso';
import { ErrorSesion, solicitar } from './cliente-sesion';
import CampoContrasena from './campo-contrasena';
import { validarContrasenaNueva } from './validar-contrasena';

export default function CambioInicial({ alTerminar, alCerrar }: { alTerminar: () => void; alCerrar: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  function validar(formulario: HTMLFormElement) {
    const campos = new FormData(formulario);
    const vigente = String(campos.get('current_password') ?? '');
    const nueva = String(campos.get('password') ?? '');
    return !vigente ? 'Ingresa la contraseña temporal.'
      : validarContrasenaNueva(nueva) || (nueva === vigente ? 'Elige una contraseña distinta de la temporal.'
        : nueva !== campos.get('password_confirmation') ? 'Confirma la contraseña con el mismo valor.' : '');
  }
  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado) return;
    const formulario = evento.currentTarget;
    const errorValidacion = validar(formulario);
    if (errorValidacion) { setAviso(errorValidacion); return; }
    const campos = new FormData(formulario);
    setOcupado(true);
    setAviso('');
    try {
      const signal = AbortSignal.timeout(15000);
      await solicitar('/sanctum/csrf-cookie', signal);
      await solicitar('/api/mi-perfil/contrasena', signal, {
        current_password: campos.get('current_password'),
        password: campos.get('password'),
        password_confirmation: campos.get('password_confirmation'),
      }, ['clave.current_password', 'clave.password', 'clave.password_confirmation']);
      formulario.reset();
      alTerminar();
    } catch (error) {
      setAviso(error instanceof ErrorSesion && error.estado === 422
        ? 'Revisa la contraseña temporal y confirma la nueva.'
        : 'No se pudo guardar. Vuelve a intentar o cierra sesión.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="mx-auto my-8 w-[calc(100%-2rem)] max-w-md space-y-4 rounded-xl border bg-card p-5 text-card-foreground sm:p-8">
      <h1 className="text-xl font-semibold">Cambia tu contraseña temporal</h1>
      <p className="text-sm text-muted-foreground">Elige tu contraseña definitiva para continuar. Después deberás iniciar sesión con ella.</p>
      <form className="space-y-4" onSubmit={guardar} onChange={evento => { if (aviso) setAviso(validar(evento.currentTarget)); }}>
        {[['current_password', 'Contraseña temporal'], ['password', 'Nueva contraseña'], ['password_confirmation', 'Confirma la nueva contraseña']].map(([campo, etiqueta]) => (
          <div className="space-y-2" key={campo}>
            <label className="text-sm font-medium" htmlFor={campo}>{etiqueta}</label>
            <CampoContrasena className="min-h-11 w-full" id={campo} name={campo} etiqueta={etiqueta.toLowerCase()}
              required minLength={campo === 'current_password' ? undefined : 12}
              autoComplete={campo === 'current_password' ? 'current-password' : 'new-password'} />
          </div>
        ))}
        {aviso && <p role="alert" className="text-sm text-destructive">{aviso}</p>}
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <Button className="min-h-11" type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar contraseña'}</Button>
          <Button className="min-h-11" variant="ghost" type="button" disabled={ocupado} onClick={alCerrar}>Cerrar sesión</Button>
        </div>
      </form>
    </main>
  );
}
