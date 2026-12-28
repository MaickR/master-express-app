import { useEffect, useRef, useState, type ComponentProps, type ComponentType, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import AvisoAcceso, { tonoFalloAcceso, type TonoAcceso } from './aviso-acceso';
import Button from './BotonAcceso';
import CampoContrasena from './campo-contrasena';
import { ErrorSesion, mensajeSesion, solicitar } from './cliente-sesion';
import { MarcoAcceso } from './Home';

const Etiqueta = Label as ComponentType<ComponentProps<'label'>>;
const Campo = Input as ComponentType<ComponentProps<'input'>>;

const RUTA = '/activar-institucion';
const ENLACE_NO_DISPONIBLE = 'El enlace venció o ya se usó. Pídele a Master Express uno nuevo.';
const contratoInvitacion = z.object({ data: z.object({
  invitada: z.boolean(),
  institucion: z.object({ nombre: z.string(), tipo: z.string(), nit: z.string().nullable(), ciudad: z.string().nullable() }),
  sede: z.string(),
  representante: z.string().nullable(),
  cargo: z.string().nullable(),
}) });
type Invitacion = z.infer<typeof contratoInvitacion>['data'];
type CampoActivacion = 'nombre' | 'cargo' | 'dato_por_corregir' | 'password' | 'password_confirmation';
const camposActivacion = ['email', 'token', 'nombre', 'cargo', 'dato_por_corregir', 'password', 'password_confirmation', 'solicitud'];

function leerEnlace() {
  if (location.pathname !== RUTA || !location.hash) return;
  const fragmento = new URLSearchParams(location.hash.slice(1));
  history.replaceState(history.state, '', RUTA);
  const token = fragmento.get('token');
  const email = fragmento.get('email');
  if (token && email) return { token, email };
}

let enlacePendiente = leerEnlace();

export default function ActivacionInstitucion() {
  const [enlace, establecerEnlace] = useState(() => enlacePendiente);
  const [exito, establecerExito] = useState(false);
  const [errores, establecerErrores] = useState<Partial<Record<CampoActivacion, string>>>({});
  const [invitacion, establecerInvitacion] = useState<Invitacion | null>(null);
  const [datoMal, abrirDatoMal] = useState(false);
  const [intento, reintentar] = useState(0);
  const [aviso, establecerAviso] = useState('');
  const [tono, establecerTono] = useState<TonoAcceso>('error');
  const [ocupado, establecerOcupado] = useState(false);
  const [espera, establecerEspera] = useState(0);
  const operacion = useRef<AbortController | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    enlacePendiente = undefined;
    const politica = document.createElement('meta');
    politica.name = 'referrer';
    politica.content = 'same-origin';
    document.head.append(politica);
    const actualizar = () => {
      if (!location.hash) return;
      establecerEnlace(leerEnlace());
      establecerExito(false);
      establecerInvitacion(null);
      establecerAviso('');
      establecerErrores({});
    };
    window.addEventListener('hashchange', actualizar);
    return () => {
      politica.remove();
      window.removeEventListener('hashchange', actualizar);
      operacion.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!enlace) return;
    const control = new AbortController();
    (async () => {
      try {
        await solicitar('/sanctum/csrf-cookie', control.signal);
        const respuesta = await solicitar('/api/registro-institucion/invitacion', control.signal, enlace, ['email', 'token']);
        const lectura = contratoInvitacion.safeParse(await respuesta.json().catch(() => null));
        if (!lectura.success) throw new ErrorSesion(0);
        establecerInvitacion(lectura.data.data);
        establecerAviso('');
      } catch (error) {
        if (control.signal.aborted) return;
        if (error instanceof ErrorSesion && error.estado === 422) {
          establecerEnlace(undefined);
          establecerTono('advertencia');
          establecerAviso(ENLACE_NO_DISPONIBLE);
          return;
        }
        establecerAviso(mensajeSesion(error));
        establecerTono(tonoFalloAcceso(error));
      }
    })();
    return () => control.abort();
  }, [enlace, intento]);

  useEffect(() => titulo.current?.focus(), [exito, enlace, invitacion]);

  useEffect(() => {
    if (espera === 0) return;
    const id = window.setTimeout(() => establecerEspera(0), espera * 1000);
    return () => window.clearTimeout(id);
  }, [espera]);

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!enlace || !invitacion || operacion.current || espera) return;
    const datos = new FormData(evento.currentTarget);
    const password = String(datos.get('password') ?? '');
    const confirmacion = String(datos.get('password_confirmation') ?? '');
    const nombre = String(datos.get('nombre') ?? '').trim();
    const cargo = String(datos.get('cargo') ?? '').trim();
    const dato = String(datos.get('dato_por_corregir') ?? '').trim();
    const nuevos: typeof errores = {};
    if (!nombre) nuevos.nombre = 'Escribe tu nombre completo.';
    if (!cargo) nuevos.cargo = 'Escribe tu cargo.';
    if (datoMal && !dato) nuevos.dato_por_corregir = 'Cuéntanos qué dato está mal o cierra esta parte.';
    if ([...password].length < 12) nuevos.password = 'Usa al menos 12 caracteres.';
    else if (new TextEncoder().encode(password).length > 72 || password.includes('\0')) {
      nuevos.password = 'Usa una contraseña más corta.';
    }
    if (!confirmacion || confirmacion !== password) nuevos.password_confirmation = 'Confirma la contraseña con el mismo valor.';
    establecerErrores(nuevos);
    establecerAviso('');
    const primero = Object.keys(nuevos)[0];
    if (primero) {
      const campo = evento.currentTarget.elements.namedItem(primero);
      if (campo instanceof HTMLElement) campo.focus();
      return;
    }

    const control = new AbortController();
    operacion.current = control;
    establecerOcupado(true);
    try {
      await solicitar('/sanctum/csrf-cookie', control.signal);
      await solicitar('/api/registro-institucion/activacion', control.signal, {
        email: enlace.email, token: enlace.token, nombre, cargo, password,
        password_confirmation: confirmacion, ...(dato ? { dato_por_corregir: dato } : {}),
      }, camposActivacion);
      if (!control.signal.aborted) {
        establecerEnlace(undefined);
        establecerExito(true);
      }
    } catch (error) {
      if (control.signal.aborted) return;
      if (error instanceof ErrorSesion && error.estado === 422 && (error.campos.includes('token') || error.campos.includes('email'))) {
        establecerEnlace(undefined);
        establecerTono('advertencia');
        establecerAviso(ENLACE_NO_DISPONIBLE);
        return;
      }
      if (error instanceof ErrorSesion && error.estado === 422 && error.campos.length) {
        establecerErrores(error.mensajes);
        return;
      }
      if (error instanceof ErrorSesion && error.estado === 409) {
        establecerTono('advertencia');
        establecerAviso(error.aviso || 'No pudimos crear tu acceso. Pídele ayuda a Master Express.');
        return;
      }
      if (error instanceof ErrorSesion && error.estado === 403) {
        establecerAviso('Este correo no puede activarse con este enlace. Pídele ayuda a Master Express.');
        establecerTono('error');
        return;
      }
      if (error instanceof ErrorSesion && error.estado === 401) {
        establecerAviso('La sesión actual no corresponde a esta activación. Cierra la sesión e inténtalo de nuevo.');
        establecerTono('advertencia');
        return;
      }
      establecerAviso(mensajeSesion(error));
      establecerTono(tonoFalloAcceso(error));
      if (error instanceof ErrorSesion && error.estado === 429) establecerEspera(error.espera ?? 60);
    } finally {
      if (operacion.current === control) operacion.current = null;
      if (!control.signal.aborted) establecerOcupado(false);
    }
  };

  const quitarError = (campo: CampoActivacion) => errores[campo]
    ? () => establecerErrores(actual => ({ ...actual, [campo]: undefined })) : undefined;
  const errorDe = (campo: CampoActivacion) => errores[campo]
    && <p id={`${campo}-error`} role="alert" className="text-sm text-error">{errores[campo]}</p>;

  if (exito) return (
    <MarcoAcceso>
      <h1 ref={titulo} tabIndex={-1} className="acceso__titulo">Tu cuenta está lista</h1>
      <div className="aparece mt-4 grid gap-4">
        <AvisoAcceso tono="confirmacion">Ya puedes entrar con tu correo y tu contraseña.</AvisoAcceso>
        <Link to="/" className="acceso__accion inline-flex min-h-12 w-full items-center justify-center rounded-md px-4 text-sm font-semibold">
          Entrar
        </Link>
      </div>
    </MarcoAcceso>
  );

  return (
    <MarcoAcceso>
      <h1 ref={titulo} tabIndex={-1} className="acceso__titulo">
        {!invitacion ? 'Activa tu cuenta' : invitacion.invitada ? 'Master Express te invitó' : 'Tu solicitud fue aprobada'}
      </h1>
      {!enlace ? (
        <div className="mt-4"><AvisoAcceso tono="advertencia">{aviso || ENLACE_NO_DISPONIBLE}</AvisoAcceso></div>
      ) : !invitacion ? (
        aviso ? (
          <div className="mt-4 grid gap-4">
            <AvisoAcceso tono={tono}>{aviso}</AvisoAcceso>
            <Button type="button" className="acceso__accion min-h-12 w-full" onClick={() => reintentar(valor => valor + 1)}>Volver a intentar</Button>
          </div>
        ) : <p role="status" className="mt-4 text-sm text-muted-foreground">Abriendo tus datos…</p>
      ) : (
        <form noValidate onSubmit={evento => void enviar(evento)} className="aparece mt-2 grid gap-4" aria-busy={ocupado}>
          <p className="text-sm text-muted-foreground">Tus datos ya están. Solo falta tu contraseña.</p>
          <section aria-labelledby="revisa-tus-datos" className="grid gap-3 rounded-lg border border-border bg-background p-4 text-sm">
            <h2 id="revisa-tus-datos" className="font-semibold">Revisa tus datos</h2>
            <dl className="grid gap-2">
              <div><dt className="text-muted-foreground">Institución</dt><dd className="font-medium [overflow-wrap:anywhere]">{invitacion.institucion.nombre}</dd></div>
              <div><dt className="text-muted-foreground">NIT</dt><dd className="font-medium">{invitacion.institucion.nit ?? 'Todavía no lo tenemos'}</dd></div>
              <div><dt className="text-muted-foreground">Sede</dt><dd className="font-medium [overflow-wrap:anywhere]">{[invitacion.sede, invitacion.institucion.ciudad].filter(Boolean).join(', ')}</dd></div>
              <div><dt className="text-muted-foreground">Correo para entrar</dt><dd className="font-medium [overflow-wrap:anywhere]">{enlace.email}</dd></div>
            </dl>
            <Button type="button" variant="ghost" className="min-h-11 w-full border border-border" aria-expanded={datoMal}
              onClick={() => { abrirDatoMal(abierto => !abierto); quitarError('dato_por_corregir')?.(); }}>
              {datoMal ? 'Mis datos están bien' : 'Hay un dato mal'}
            </Button>
            {datoMal && (
              <div className="grid gap-2">
                <Etiqueta htmlFor="dato_por_corregir">¿Qué dato está mal?</Etiqueta>
                <Campo id="dato_por_corregir" name="dato_por_corregir" maxLength={500} disabled={ocupado} autoFocus
                  placeholder="Ejemplo: el NIT termina en 457" className="acceso__campo h-12 px-3.5 md:text-base"
                  aria-invalid={Boolean(errores.dato_por_corregir)} onChange={quitarError('dato_por_corregir')} />
                {errorDe('dato_por_corregir') || <p className="text-muted-foreground">Se lo contamos a Master Express. Puedes seguir y crear tu cuenta.</p>}
              </div>
            )}
          </section>
          <div className="grid gap-2">
            <Etiqueta htmlFor="nombre">Tu nombre completo</Etiqueta>
            <Campo id="nombre" name="nombre" required maxLength={150} disabled={ocupado} autoComplete="name" placeholder="Ejemplo: Rosa Díaz"
              defaultValue={invitacion.representante ?? ''} className="acceso__campo h-12 px-3.5 md:text-base"
              aria-invalid={Boolean(errores.nombre)} aria-describedby={errores.nombre ? 'nombre-error' : undefined} onChange={quitarError('nombre')} />
            {errorDe('nombre')}
          </div>
          <div className="grid gap-2">
            <Etiqueta htmlFor="cargo">Tu cargo</Etiqueta>
            <Campo id="cargo" name="cargo" required maxLength={100} disabled={ocupado} autoComplete="organization-title"
              placeholder="Ejemplo: secretaria académica" defaultValue={invitacion.cargo ?? ''} className="acceso__campo h-12 px-3.5 md:text-base"
              aria-invalid={Boolean(errores.cargo)} aria-describedby={errores.cargo ? 'cargo-error' : undefined} onChange={quitarError('cargo')} />
            {errorDe('cargo')}
          </div>
          <div className="grid gap-2">
            <Etiqueta htmlFor="password">Crea una contraseña de 12 caracteres o más</Etiqueta>
            <CampoContrasena id="password" name="password" required disabled={ocupado} autoComplete="new-password"
              placeholder="Ejemplo: mis flores azules" etiqueta="contraseña" aria-invalid={Boolean(errores.password)}
              aria-describedby={errores.password ? 'password-error' : undefined} onChange={quitarError('password')} />
            {errorDe('password')}
          </div>
          <div className="grid gap-2">
            <Etiqueta htmlFor="password_confirmation">Escríbela otra vez</Etiqueta>
            <CampoContrasena id="password_confirmation" name="password_confirmation" required disabled={ocupado}
              autoComplete="new-password" etiqueta="confirmación de contraseña" aria-invalid={Boolean(errores.password_confirmation)}
              aria-describedby={errores.password_confirmation ? 'password_confirmation-error' : undefined}
              onChange={quitarError('password_confirmation')} />
            {errorDe('password_confirmation')}
          </div>
          {aviso && <AvisoAcceso tono={tono}>{aviso}</AvisoAcceso>}
          {espera > 0 && <p role="status" className="text-sm text-muted-foreground">Podrás intentar de nuevo en {espera} segundos.</p>}
          <Button type="submit" disabled={ocupado || espera > 0} className="acceso__accion min-h-12 w-full">
            {ocupado ? 'Creando tu cuenta…' : 'Crear mi cuenta'}
          </Button>
        </form>
      )}
      <Link to="/" className="acceso__enlace mt-3 inline-flex min-h-11 items-center text-sm">Volver al inicio</Link>
    </MarcoAcceso>
  );
}
