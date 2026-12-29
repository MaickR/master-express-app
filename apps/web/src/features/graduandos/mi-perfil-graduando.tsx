import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { cambiarContrasenaPropia, ErrorSesion } from '@/features/acceso/cliente-sesion';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import { validarContrasenaNueva } from '@/features/acceso/validar-contrasena';
import { CambiarCorreo } from '@/features/personal/correo-mi-perfil';
import { enviar, mensajeInstitucion, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, Boton, CampoCelular, Dialogo, Fila } from '@/features/institucion/piezas';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { FALTA_CELULAR, celularCompleto } from '@/shared/utils/numeros-escritos';
import { recibido } from './portal-contrato';
import type { Portal } from './portal-comun';

const tarjeta = 'grid min-w-0 content-start gap-5 rounded-xl border border-border bg-card p-4 sm:p-5';

export function MiPerfil({ portal }: { portal: Portal }) {
  const { cuenta, ceremonias } = portal.inicio;
  const [primera] = ceremonias;
  const documento = tiposDocumentoIdentidad.find(tipo => tipo.registro === cuenta.tipo_documento)?.codigo ?? '';
  const [abierta, abrir] = useState(false);
  return <>
    <EncabezadoOperativo nivel={1} titulo="Mi perfil" referencia={portal.titulo} descripcion="Tus datos para entrar y los de tu graduación." />
    <div className="grid gap-5 lg:grid-cols-2">
      <section aria-labelledby="mi-cuenta" className={tarjeta}>
        <h2 id="mi-cuenta" className="font-heading text-xl font-semibold">Mi cuenta</h2>
        <Celular key={cuenta.celular} portal={portal} />
        <div className="grid gap-3 border-t border-border pt-5">
          <dl><Fila titulo="Correo para entrar">{cuenta.correo}</Fila></dl>
          <p className="text-base text-muted-foreground">Si cambias el correo, te enviamos un código al nuevo.</p>
          <div className="acciones">
            <CambiarCorreo correo="" requiereCorreoActual={false} />
            <Boton variante="outline" icono={KeyRound} onClick={() => abrir(true)}>Cambiar contraseña</Boton>
          </div>
        </div>
        {abierta && <CambiarContrasena cerrar={() => abrir(false)} />}
      </section>
      <section aria-labelledby="mi-graduacion" className={tarjeta}>
        <h2 id="mi-graduacion" className="font-heading text-xl font-semibold">Mi graduación</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fila titulo="Nombre">{nombreHumano(cuenta.nombre)}</Fila>
          <Fila titulo="Documento">{[documento, cuenta.numero_documento].filter(Boolean).join(' ')}</Fila>
          <Fila titulo="Institución">{primera?.institucion ?? (portal.inicio.union === 'unida' ? 'Todavía sin ceremonia' : 'Sin unir')}</Fila>
          <Fila titulo="Grado o programa">{primera?.programa}</Fila>
          {cuenta.acudiente && <Fila titulo="Acudiente">{cuenta.acudiente}</Fila>}
        </dl>
        <p className="text-base text-muted-foreground">Estos datos los corrige Master Express.</p>
      </section>
    </div>
  </>;
}

function Celular({ portal }: { portal: Portal }) {
  const guardado = portal.inicio.cuenta.celular ?? '';
  const [celular, escribir] = useState(guardado);
  const [falta, marcar] = useState('');
  const envio = useEnvio<unknown>();
  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!celularCompleto(celular)) { marcar(FALTA_CELULAR); evento.currentTarget.querySelector('input')?.focus(); return; }
    envio.enviarSinClave(() => enviar('/api/mi-graduacion/celular', { celular }, recibido, ['celular']), () => {
      avisar.exito('Guardamos tu celular.', 'Lo usamos si necesitamos hablar contigo.');
      portal.refrescar();
    });
  }
  return <form noValidate onSubmit={guardar} className="grid gap-4">
    <CampoCelular etiqueta="Celular" autoComplete="tel-national" value={celular} error={falta || envio.errores.celular} alCambiar={valor => { escribir(valor); marcar(''); }} />
    <AccionesEnvio envio={envio} accion="Guardar celular" deshabilitado={celular === guardado} />
  </form>;
}

const NUEVA = { password: '', password_confirmation: '' };
function CambiarContrasena({ cerrar }: { cerrar: () => void }) {
  const { actualizarIdentidad } = useSesion();
  const [actual, escribirActual] = useState('');
  const [nueva, escribir] = useState(NUEVA);
  const [errores, marcar] = useState<Partial<Record<'actual' | keyof typeof NUEVA, string>>>({});
  const [aviso, avisarFallo] = useState('');
  const [ocupado, ocupar] = useState(false);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado) return;
    const formulario = evento.currentTarget;
    const revisar = (faltan: typeof errores) => {
      marcar(faltan);
      requestAnimationFrame(() => formulario.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return Object.values(faltan).some(Boolean);
    };
    if (revisar({
      actual: actual ? undefined : 'Escribe tu contraseña actual.', password: validarContrasenaNueva(nueva.password),
      password_confirmation: nueva.password === nueva.password_confirmation ? undefined : 'Escribe la misma contraseña nueva.',
    })) return;
    ocupar(true);
    avisarFallo('');
    let paso = 'identidad';
    try {
      await enviar('/api/mi-perfil/identidad', { current_password: actual }, recibido, ['current_password']);
      paso = 'cambio';
      await cambiarContrasenaPropia('contrasena', nueva);
      await actualizarIdentidad();
      avisar.exito('Cambiaste tu contraseña.', 'Desde ahora entras con la nueva.');
      cerrar();
    } catch (fallo) {
      if (paso === 'identidad' && fallo instanceof ErrorSesion && fallo.estado === 409) revisar({ actual: 'Esa no es tu contraseña actual.' });
      else if (fallo instanceof ErrorSesion && fallo.estado === 422) revisar({ password: 'Elige una contraseña diferente a la actual.' });
      else avisarFallo(mensajeInstitucion(fallo));
    } finally {
      ocupar(false);
    }
  }

  return <Dialogo abierto cerrar={cerrar} bloqueado={ocupado} titulo="Cambiar contraseña" descripcion="Usa al menos 12 caracteres.">
    <form noValidate onSubmit={guardar} className="grid gap-4">
      {([['actual', 'Contraseña actual', 'current-password'], ['password', 'Contraseña nueva', 'new-password'], ['password_confirmation', 'Repite la contraseña nueva', 'new-password']] as const).map(([campo, etiqueta, completar]) =>
        <div key={campo} className="grid gap-2">
          <label htmlFor={'clave-' + campo} className="text-base font-semibold">{etiqueta}</label>
          <CampoContrasena id={'clave-' + campo} etiqueta={etiqueta.toLowerCase()} autoComplete={completar} maxLength={128} disabled={ocupado}
            value={campo === 'actual' ? actual : nueva[campo]} aria-invalid={Boolean(errores[campo])} aria-describedby={errores[campo] ? 'falta-' + campo : undefined}
            onChange={evento => { const { value } = evento.target; if (campo === 'actual') escribirActual(value); else escribir({ ...nueva, [campo]: value }); marcar({ ...errores, [campo]: undefined }); }} />
          {errores[campo] && <p id={'falta-' + campo} role="alert" className="text-sm font-medium text-error">{errores[campo]}</p>}
        </div>)}
      {aviso && <Aviso>{aviso}</Aviso>}
      <div className="acciones">
        <Boton variante="outline" disabled={ocupado} onClick={cerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Cambiar contraseña'}</Boton>
      </div>
    </form>
  </Dialogo>;
}
