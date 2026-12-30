import { useRef, useState, type FormEvent } from 'react';
import { Mail } from 'lucide-react';
import { z } from 'zod';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Boton, Campo, CampoTexto, Dialogo } from '@/features/institucion/piezas';
import { avisar } from '@/shared/utils/avisar';

const vacio = z.unknown();

/** Para quien perdió su correo: Administración lo cambia con un motivo. Queda registrado y cierra las sesiones de esa cuenta. */
export function CorregirCorreo({ cuentaId, nombre, correo, ancho, alCambiar }: { cuentaId: number; nombre: string; correo: string; ancho?: boolean; alCambiar: () => void }) {
  const [abierta, abrir] = useState(false);
  return <>
    <Boton ancho={ancho} variante="outline" icono={Mail} aria-haspopup="dialog" onClick={() => abrir(true)}>Cambiar correo</Boton>
    {abierta && <Ventana {...{ cuentaId, nombre, correo, alCambiar }} cerrar={() => abrir(false)} />}
  </>;
}

function Ventana({ cuentaId, nombre, correo, alCambiar, cerrar }: Parameters<typeof CorregirCorreo>[0] & { cerrar: () => void }) {
  const [nuevo, escribirNuevo] = useState('');
  const [motivo, escribirMotivo] = useState('');
  const [faltan, marcar] = useState<{ correo?: string; motivo?: string }>({});
  const formulario = useRef<HTMLFormElement>(null);
  const envio = useEnvio<unknown>();
  const quieto = envio.ocupado || envio.incierto;

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    evento.stopPropagation();
    const direccion = nuevo.trim().toLowerCase();
    const revision = {
      correo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(direccion) ? undefined : 'Escribe el correo nuevo completo.',
      motivo: motivo.trim().length >= 5 ? undefined : 'Escribe por qué lo cambias.',
    };
    marcar(revision);
    requestAnimationFrame(() => formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    if (revision.correo || revision.motivo) return;
    void envio.enviarSinClave(() => enviar(`/api/administracion/cuentas/${cuentaId}/correo`, { correo: direccion, motivo: motivo.trim() }, vacio, ['correo', 'motivo']), () => {
      cerrar();
      avisar.exito('Cambiaste el correo', `${nombre} entra desde ahora con ${direccion}. Cerramos sus sesiones y avisamos a los dos correos.`);
      alCambiar();
    });
  }

  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo="Cambiar correo de la cuenta"
    descripcion={`${nombre} entra hoy con ${correo}. Hazlo solo si perdió ese correo y ya comprobaste quién es.`}>
    <form ref={formulario} noValidate onSubmit={guardar} className="grid gap-4">
      <Campo etiqueta="Correo nuevo" type="email" indicacion="Escribe el correo nuevo" maxLength={254} disabled={quieto} value={nuevo}
        error={faltan.correo ?? envio.errores.correo} onChange={evento => { escribirNuevo(evento.target.value); marcar({ ...faltan, correo: undefined }); envio.quitarError('correo'); }} />
      <CampoTexto etiqueta="Motivo" indicacion="Escribe por qué lo cambias" ayuda="Queda en el registro de actividad." maxLength={300} disabled={quieto} value={motivo}
        error={faltan.motivo ?? envio.errores.motivo} onChange={evento => { escribirMotivo(evento.target.value); marcar({ ...faltan, motivo: undefined }); envio.quitarError('motivo'); }} />
      <AccionesEnvio envio={envio} accion="Cambiar correo" cancelar={cerrar} peligro />
    </form>
  </Dialogo>;
}
