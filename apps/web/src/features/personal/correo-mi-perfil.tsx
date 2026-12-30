import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { z } from 'zod';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Boton, Campo, Dialogo } from '@/features/institucion/piezas';
import { avisar } from '@/shared/utils/avisar';

const vacio = z.unknown();
const CAMPOS = ['email', 'codigo', 'codigo_actual', 'identificador_sin_buzon'];
const correoValido = (correo: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);

/** Tres pasos: el correo nuevo, el código del correo de ahora y el código del nuevo. La sesión sigue abierta. */
export function CambiarCorreo({ correo, alActualizar }: { correo: string; alActualizar?: () => Promise<unknown> | void }) {
  const [abierto, abrir] = useState(false);
  return <>
    <Boton variante="outline" icono={Pencil} onClick={() => abrir(true)}>Cambiar correo</Boton>
    {abierto && <VentanaCorreo correo={correo} alActualizar={alActualizar} cerrar={() => abrir(false)} />}
  </>;
}

function VentanaCorreo({ correo, alActualizar, cerrar }: { correo: string; alActualizar?: () => Promise<unknown> | void; cerrar: () => void }) {
  const { actualizarIdentidad } = useSesion();
  const [paso, ir] = useState<'nuevo' | 'actual' | 'confirmar'>('nuevo');
  const [nuevo, escribirNuevo] = useState('');
  const [codigo, escribirCodigo] = useState('');
  const [falta, marcar] = useState('');
  const envio = useEnvio<unknown>();
  const email = nuevo.trim();
  const error = falta || Object.values(envio.errores)[0];
  const avanzar = (a: typeof paso) => { escribirCodigo(''); marcar(''); envio.limpiar(); ir(a); };
  const alCorreoActual = () => enviar('/api/mi-perfil/correo/codigo-actual', { email }, vacio, CAMPOS);
  const guardar = () => {
    if (paso === 'nuevo') {
      if (!correoValido(email)) { marcar('Escribe un correo completo.'); return; }
      void envio.enviarSinClave(alCorreoActual, () => avanzar('actual'));
      return;
    }
    if (!/^\d{6}$/.test(codigo)) { marcar('Escribe los 6 dígitos del código.'); return; }
    if (paso === 'actual') void envio.enviarSinClave(() => enviar('/api/mi-perfil/correo/codigo', { email, codigo_actual: codigo }, vacio, CAMPOS), () => avanzar('confirmar'));
    else void envio.enviarSinClave(() => enviar('/api/mi-perfil/correo/confirmacion', { email, codigo }, vacio, CAMPOS), async () => {
      cerrar();
      avisar.exito('Cambiaste tu correo', 'Desde ahora entras con ' + email + '. Cerramos tus otras sesiones.');
      await actualizarIdentidad();
      await alActualizar?.();
    });
  };
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo="Cambiar correo" descripcion={{
    nuevo: `Primero te enviamos un código a ${correo}, para saber que eres tú.`,
    actual: `Paso 1 de 2. Escribe el código que llegó a ${correo}.`,
    confirmar: `Paso 2 de 2. Escribe el código que llegó a ${email}.`,
  }[paso]}>
    <form key={paso} noValidate className="grid gap-4" onSubmit={evento => { evento.preventDefault(); guardar(); }}>
      {paso === 'nuevo' ? <Campo etiqueta="Correo nuevo" type="email" indicacion="Escribe el correo nuevo" autoComplete="email" maxLength={254} autoFocus value={nuevo} error={error} disabled={envio.ocupado}
        ayuda="Tu correo de ahora sirve hasta que termines." onChange={evento => { escribirNuevo(evento.target.value); marcar(''); envio.quitarError('email'); }} />
        : <>
          <Campo etiqueta={paso === 'actual' ? 'Código del correo de ahora' : 'Código del correo nuevo'} indicacion="Escribe los 6 dígitos" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={codigo} error={error} disabled={envio.ocupado}
            onChange={evento => { escribirCodigo(evento.target.value.replace(/\D/g, '')); marcar(''); envio.limpiar(); }} />
          <button type="button" disabled={envio.ocupado} className="min-h-11 w-fit text-left text-base font-semibold text-[hsl(var(--interactivo))] underline underline-offset-4 disabled:opacity-60"
            onClick={() => avanzar('nuevo')}>¿No llegó? Empieza otra vez</button>
          {paso === 'actual' && <p className="text-base text-muted-foreground">Si ya no puedes abrir ese correo, pídele a Master Express que lo cambie.</p>}
        </>}
      <AccionesEnvio envio={{ ...envio, incierto: false }} accion={paso === 'nuevo' ? 'Enviar código' : paso === 'actual' ? 'Continuar' : 'Cambiar correo'} ocupadoTexto="Un momento…" cancelar={cerrar} />
    </form>
  </Dialogo>;
}

export function CambiarIdentificador({ correo, alActualizar }: { correo: string; alActualizar: () => Promise<void> }) {
  const [abierto, abrir] = useState(false);
  const [nuevo, escribir] = useState(correo);
  const envio = useEnvio<unknown>();
  const cerrar = () => { envio.limpiar(); abrir(false); };
  return <>
    <Boton variante="outline" icono={Pencil} onClick={() => { escribir(correo); abrir(true); }}>Cambiar identificador</Boton>
    {abierto && <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo="Cambiar identificador de acceso"
      descripcion="Con él entras a tu cuenta. No tiene buzón, por eso no enviamos un código. Tus otras sesiones se cierran.">
      <form noValidate className="grid gap-4" onSubmit={evento => {
        evento.preventDefault();
        void envio.enviarSinClave(() => enviar('/api/mi-perfil/identificador', { email: nuevo.trim() }, vacio, CAMPOS), async () => { cerrar(); await alActualizar(); });
      }}>
        <Campo etiqueta="Identificador nuevo" type="email" indicacion="Escribe el identificador nuevo" autoComplete="username" maxLength={254} value={nuevo} disabled={envio.ocupado}
          error={envio.errores.email ?? envio.errores.identificador_sin_buzon} onChange={evento => { escribir(evento.target.value); envio.quitarError('email'); }} />
        <AccionesEnvio envio={{ ...envio, incierto: false }} accion="Guardar" cancelar={cerrar} />
      </form>
    </Dialogo>}
  </>;
}
