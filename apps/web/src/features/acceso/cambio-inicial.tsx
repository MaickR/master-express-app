import { useEffect, useRef, useState, type FormEvent } from 'react';
import Button from './BotonAcceso';
import { cambiarContrasenaPropia, ErrorSesion, mensajeSesion } from './cliente-sesion';
import CampoContrasena from './campo-contrasena';
import { validarContrasenaNueva } from './validar-contrasena';

export default function CambioInicial({ alTerminar, alCerrar, alRevalidar }: {
  alTerminar: () => Promise<void>;
  alCerrar: () => void;
  alRevalidar: () => void;
}) {
  const enCurso = useRef(false);
  const encabezado = useRef<HTMLHeadingElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  useEffect(() => { encabezado.current?.focus(); }, []);
  function validar(formulario: HTMLFormElement) {
    const campos = new FormData(formulario);
    const nueva = String(campos.get('password') ?? '');
    return validarContrasenaNueva(nueva)
      || (nueva !== campos.get('password_confirmation') ? 'Las contraseñas deben coincidir.' : '');
  }
  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enCurso.current) return;
    const formulario = evento.currentTarget;
    const errorValidacion = validar(formulario);
    if (errorValidacion) { setAviso(errorValidacion); return; }
    const campos = new FormData(formulario);
    enCurso.current = true;
    setOcupado(true);
    setAviso('');
    try {
      await cambiarContrasenaPropia('contrasena-inicial', {
        password: campos.get('password'),
        password_confirmation: campos.get('password_confirmation'),
      });
      formulario.reset();
      await alTerminar();
    } catch (error) {
      if (error instanceof ErrorSesion && [401, 403, 419].includes(error.estado)) alRevalidar();
      if (error instanceof ErrorSesion && error.estado === 409) setAviso(error.aviso || 'Recarga para comprobar el estado de tu cuenta.');
      else if (error instanceof ErrorSesion && error.estado === 422) setAviso('Elige una contraseña diferente de la temporal y confirma el nuevo valor.');
      else setAviso(mensajeSesion(error));
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  }

  return (
    <main className="mx-auto my-8 w-[calc(100%-2rem)] max-w-md space-y-4 rounded-xl border bg-card p-5 text-card-foreground sm:p-8">
      <h1 ref={encabezado} tabIndex={-1} className="text-xl font-semibold">Cambia tu contraseña temporal</h1>
      <p className="text-sm text-muted-foreground" id="requisitos-clave-inicial">Usa al menos 12 caracteres y elige una contraseña diferente de la temporal.</p>
      <form className="space-y-4" onSubmit={guardar} onChange={evento => { if (aviso) setAviso(validar(evento.currentTarget)); }}>
        {[['password', 'Nueva contraseña'], ['password_confirmation', 'Confirma la nueva contraseña']].map(([campo, etiqueta]) => (
          <div className="space-y-2" key={campo}>
            <label className="text-sm font-medium" htmlFor={campo}>{etiqueta}</label>
            <CampoContrasena className="min-h-11 w-full" id={campo} name={campo} etiqueta={etiqueta.toLowerCase()}
              required minLength={12} autoComplete="new-password" disabled={ocupado}
              aria-describedby={campo === 'password' ? 'requisitos-clave-inicial' : undefined} />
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
