import { useRef, useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { z } from 'zod';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import { cambiarContrasenaPropia } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { validarContrasenaNueva } from '@/features/acceso/validar-contrasena';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Boton, Campo, Dialogo } from '@/features/institucion/piezas';
import { avisar } from '@/shared/utils/avisar';

const vacio = z.unknown();
const NUEVA = { codigo: '', password: '', password_confirmation: '' };
type Errores = Partial<Record<keyof typeof NUEVA, string>>;

/** Nadie escribe la contraseña actual: el código al correo prueba quién es. Sin buzón, basta con haber entrado hace poco. */
export function CambiarContrasena({ correo, sinBuzon = false }: { correo: string; sinBuzon?: boolean }) {
  const [abierta, abrir] = useState(false);
  return <>
    <Boton variante="outline" icono={KeyRound} onClick={() => abrir(true)}>Cambiar contraseña</Boton>
    {abierta && <Ventana correo={correo} sinBuzon={sinBuzon} cerrar={() => abrir(false)} />}
  </>;
}

function Ventana({ correo, sinBuzon, cerrar }: { correo: string; sinBuzon: boolean; cerrar: () => void }) {
  const { actualizarIdentidad } = useSesion();
  const [enviado, marcarEnviado] = useState(false);
  const [datos, escribir] = useState(NUEVA);
  const [faltan, marcar] = useState<Errores>({});
  const formulario = useRef<HTMLFormElement>(null);
  const pedido = useEnvio<unknown>();
  const envio = useEnvio<unknown>();
  const quieto = envio.ocupado || pedido.ocupado;
  const errores: Errores = {
    codigo: faltan.codigo ?? envio.errores['clave.codigo'], password: faltan.password ?? envio.errores['clave.password'],
    password_confirmation: faltan.password_confirmation ?? envio.errores['clave.password_confirmation'],
  };
  const pedir = () => pedido.enviarSinClave(() => enviar('/api/mi-perfil/contrasena/codigo', {}, vacio), () => {
    if (enviado) avisar.info('Enviamos otro código', 'Usa el más reciente. Los anteriores ya no sirven.');
    marcarEnviado(true);
  });

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const revision: Errores = {
      codigo: sinBuzon || /^\d{6}$/.test(datos.codigo) ? undefined : 'Escribe los 6 dígitos del código.',
      password: validarContrasenaNueva(datos.password) || undefined,
      password_confirmation: datos.password === datos.password_confirmation ? undefined : 'Escribe la misma contraseña nueva.',
    };
    marcar(revision);
    requestAnimationFrame(() => formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    if (Object.values(revision).some(Boolean)) return;
    const { codigo, ...nueva } = datos;
    void envio.enviarSinClave(() => cambiarContrasenaPropia('contrasena', sinBuzon ? nueva : { ...nueva, codigo }), async () => {
      cerrar();
      avisar.exito('Cambiaste tu contraseña', 'Desde ahora entras con la nueva. Cerramos tus otras sesiones.');
      await actualizarIdentidad();
    });
  }
  const cambiar = (campo: keyof typeof NUEVA, valor: string) => { escribir({ ...datos, [campo]: valor }); marcar({ ...faltan, [campo]: undefined }); envio.quitarError('clave.' + campo); };

  if (!sinBuzon && !enviado) return <Dialogo abierto cerrar={cerrar} bloqueado={quieto} titulo="Cambiar contraseña" descripcion={`Te enviamos un código a ${correo} para saber que eres tú.`}>
    <form noValidate className="grid gap-4" onSubmit={evento => { evento.preventDefault(); void pedir(); }}>
      <AccionesEnvio envio={{ ...pedido, incierto: false }} accion="Enviar código" ocupadoTexto="Enviando…" cancelar={cerrar} />
    </form>
  </Dialogo>;
  return <Dialogo abierto cerrar={cerrar} bloqueado={quieto} titulo="Cambiar contraseña" descripcion={(sinBuzon ? '' : `Escribe el código que llegó a ${correo}. `) + 'La contraseña nueva lleva 12 caracteres o más.'}>
    <form ref={formulario} noValidate onSubmit={guardar} className="grid gap-4">
      {!sinBuzon && <div className="grid gap-1">
        <Campo etiqueta="Código" indicacion="Escribe los 6 dígitos" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus disabled={quieto}
          value={datos.codigo} error={errores.codigo} onChange={evento => cambiar('codigo', evento.target.value.replace(/\D/g, ''))} />
        <button type="button" disabled={quieto} className="min-h-11 w-fit text-base font-semibold text-[hsl(var(--interactivo))] underline underline-offset-4 disabled:opacity-60" onClick={() => void pedir()}>{pedido.ocupado ? 'Enviando…' : 'Enviar otro código'}</button>
        {pedido.aviso && <p role="alert" className="text-sm font-medium text-error">{pedido.aviso}</p>}
      </div>}
      {([['password', 'Contraseña nueva'], ['password_confirmation', 'Repite la contraseña nueva']] as const).map(([campo, etiqueta]) =>
        <div key={campo} className="grid gap-2">
          <label htmlFor={'clave-' + campo} className="text-base font-semibold">{etiqueta}</label>
          <CampoContrasena id={'clave-' + campo} etiqueta={etiqueta.toLowerCase()} autoComplete="new-password" maxLength={128} disabled={quieto}
            value={datos[campo]} aria-invalid={Boolean(errores[campo])} aria-describedby={errores[campo] ? 'falta-' + campo : undefined}
            onChange={evento => cambiar(campo, evento.target.value)} />
          {errores[campo] && <p id={'falta-' + campo} role="alert" className="text-sm font-medium text-error">{errores[campo]}</p>}
        </div>)}
      <AccionesEnvio envio={{ ...envio, aviso: Object.values(errores).some(Boolean) ? '' : envio.aviso }} accion="Cambiar contraseña" cancelar={cerrar} />
    </form>
  </Dialogo>;
}
